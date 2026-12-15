// Cloudflare serves matched static files before invoking this Worker.
const repo = 'jeelnadaa/xen'
export async function currentVersion(request = fetch) {
  const result = await request('https://api.github.com/repos/' + repo + '/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Xen-release-index' },
    signal: AbortSignal.timeout(4500),
  })
  if (!result.ok) throw Error('GitHub unavailable')
  const { tag_name, assets } = await result.json()
  if (!/^v\d+\.\d+\.\d+$/.test(tag_name)) throw Error('Unknown tag')
  const version = tag_name.slice(1)
  const names = new Set(assets.map((a) => a.name))
  for (const file of [
    'windows-x64-setup.exe',
    'windows-x64.zip',
    'macos-arm64.dmg',
    'macos-x64.dmg',
    'linux-x64.AppImage',
    'linux-x64.deb',
    'linux-x64.rpm',
  ]) {
    if (!names.has('Xen-' + version + '-' + file)) throw Error('Incomplete release')
  }
  return version
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (url.pathname !== '/release.json') return new Response('Page not found', { status: 404 })
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } })
    url.search = ''
    const cached = await caches.default.match(url.toString())
    if (cached) return cached
    let version
    try {
      version = await currentVersion()
    } catch {
      return Response.json({ version: '0.1.3' }, { headers: { 'Cache-Control': 'public, max-age=60' } })
    }
    const response = Response.json({ version }, { headers: { 'Cache-Control': 'public, max-age=300' } })
    ctx.waitUntil(caches.default.put(url.toString(), response.clone()))
    return response
  },
}
