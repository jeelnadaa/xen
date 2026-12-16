// Run after building Xen and running npm test. Only the child app uses a temporary WebView2 profile.
import { chromium } from 'playwright-core'
import { spawn, execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
const processes = []
const exe = resolve(process.argv[2] || 'src-tauri/target/debug/xen.exe')
const mp4 = resolve('test-output/pulse.mp4')
const data = readFileSync(mp4)
const unique = Date.now()
const avi = resolve('test-output', 'test-' + unique + '.avi')
const ff = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', mp4, '-t', '8', ...args])
ff(['-c:v', 'ffv1', avi])
writeFileSync(avi.replace(/\.avi$/, '.srt'), '1\n00:00:00,000 --> 00:00:07,990\nAutomatic caption')
ff(['-c', 'copy', '-f', 'hls', '-hls_time', '3', '-hls_list_size', '0', 'test-output/stream.m3u8'])
const http = createServer((req, res) => {
  if (/^\/stream(?:\.m3u8|\d+\.ts)$/.test(req.url)) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader(
      'Content-Type',
      req.url.endsWith('ts') ? 'video/mp2t' : 'application/vnd.apple.mpegurl',
    )
    return res.end(readFileSync('test-output' + req.url))
  }
  res.setHeader('Content-Type', 'video/mp4')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Accept-Ranges', 'bytes')
  const start = Number(req.headers.range?.match(/bytes=(\d+)/)?.[1] || 0)
  if (req.headers.range) {
    res.statusCode = 206
    res.setHeader('Content-Range', 'bytes ' + start + '-' + (data.length - 1) + '/' + data.length)
  }
  res.setHeader('Content-Length', data.length - start)
  res.end(data.subarray(start))
})
await new Promise((ok) => http.listen(0, '127.0.0.1', ok))
async function launch(...args) {
  const endpoint = createServer()
  await new Promise((ok) => endpoint.listen(0, '127.0.0.1', ok))
  const port = endpoint.address().port
  await new Promise((ok) => endpoint.close(ok))
  const child = spawn(exe, args, {
    windowsHide: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: resolve('test-output/webview-' + port),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=' + port + ' --mute-audio',
    },
  })
  processes.push(child)
  const address = 'http://127.0.0.1:' + port
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw Error('Xen closed on launch ' + child.exitCode)
    if (
      await fetch(address + '/json/version')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await wait(250)
  }
  const browser = await chromium.connectOverCDP(address)
  const context = browser.contexts()[0]
  const page = context.pages()[0] || (await context.waitForEvent('page'))
  page.on('pageerror', (e) => console.log('Page exception', e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 160))
  })
  page.setDefaultTimeout(30000)
  try {
    await page.locator('.app').waitFor()
  } catch (e) {
    console.log(page.url(), (await page.locator('body').innerText()).slice(0, 500))
    throw e
  }
  return page
}
const btn = (p, name) => p.getByRole('button', { name, exact: true }).first()
const media = (p) =>
  p.waitForFunction(() => document.querySelector('.picture video')?.currentTime > 0.15)
try {
  const host = await launch(mp4)
  await media(host)
  console.log('Passed native file launch')
  await host.keyboard.press('Enter')
  await host.waitForFunction(
    () => window.innerHeight === window.screen.height && window.innerWidth === window.screen.width,
  )
  await host.waitForSelector('.hiddenUI', { state: 'attached' })
  await host.mouse.move(20, 20)
  await host.keyboard.press('Escape')
  await host.waitForFunction(() => window.innerHeight < window.screen.height)
  console.log('Passed OS fullscreen, hide and restore')
  await host.keyboard.press('e')
  for (const name of ['Frame generation', 'Upscaling']) await host.getByRole('switch', { name }).click()
  await host.locator('.processed canvas').waitFor()
  await btn(host, 'Close').click()
  await host.keyboard.press('Control+j')
  await host.getByLabel('Watch mode').selectOption('Host streams')
  await btn(host, 'Start party').click()
  await btn(host, 'People').click()
  const code = await host.getByLabel('Invitation', { exact: true }).inputValue()
  assert(code.startsWith('xen://'))
  await btn(host, 'Chat').click()
  const guest = await launch()
  await btn(guest, 'Watch party').click()
  await btn(guest, 'Join').click()
  await guest.getByLabel('Invitation code').fill(code.replace(/^xen:\/\/[^:]+:/, 'xen://127.0.0.1:'))
  await btn(guest, 'Join party').click()
  await media(guest)
  await guest.getByLabel('Message', { exact: true }).fill('Watch together')
  await btn(guest, 'Send').click()
  await host
    .getByText(/Watch together/)
    .last()
    .waitFor()
  await host.locator('.surface').click({ position: { x: 120, y: 200 } })
  await host.keyboard.press('Space')
  await guest.waitForFunction(() => document.querySelector('.picture video').paused)
  const time = (p) => p.locator('.picture video').evaluate((v) => v.currentTime)
  assert(Math.abs((await time(host)) - (await time(guest))) < 0.35)
  await guest.locator('.surface').click({ position: { x: 120, y: 200 } })
  const before = await time(host)
  await guest.keyboard.press('ArrowRight')
  await wait(1400)
  assert(Math.abs((await time(host)) - (await time(guest))) < 0.35)
  assert(Math.abs((await time(host)) - before - 10) < 0.35)
  console.log('Passed native party stream, chat, pause and guest seek synchronization')
  await host.bringToFront()
  await host.keyboard.press('e')
  for (const name of ['Frame generation', 'Upscaling']) await host.getByRole('switch', { name }).click()
  await btn(host, 'Close').click()
  await btn(host, 'Back (Esc)').click()
  await btn(host, 'Open URL').click()
  await host.getByLabel('Media URL').fill('http://127.0.0.1:' + http.address().port + '/test.mp4')
  await host.getByLabel('Media URL').press('Enter')
  await media(host)
  console.log('Passed HTTP media playback')
  await btn(host, 'Back (Esc)').click()
  await host.keyboard.press('Control+u')
  await host.getByLabel('Media URL').fill('http://127.0.0.1:' + http.address().port + '/stream.m3u8')
  await host.getByLabel('Media URL').press('Enter')
  await media(host)
  console.log('Passed HLS playback')
  processes[1].kill()
  const fallback = await launch(avi)
  await media(fallback)
  await fallback.getByText('Automatic caption').waitFor()
  console.log('Passed FFV1 compatibility conversion and matching subtitle file')
  await btn(fallback, 'Back (Esc)').click()
  await btn(fallback, 'Settings').click()
  await btn(fallback, 'Check for updates now').click()
  await fallback.getByRole('dialog', { name: /Xen \d/ }).waitFor()
  const report = fallback.getByRole('dialog').getByRole('status')
  await fallback.waitForFunction(
    () => !document.querySelector('dialog [role=status]')?.innerText.includes('Checking'),
    undefined,
    { timeout: 75000 },
  )
  const status = await report.innerText()
  console.log('Update check', status)
  assert(!status.includes('Could not check'), status)
} finally {
  http.close()
  for (const p of processes) if (!p.killed) p.kill()
  setTimeout(() => process.exit(process.exitCode || 0), 1000).unref()
}
