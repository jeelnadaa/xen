import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const { VERSION: version, GITHUB_REPOSITORY: repo } = process.env
if (!/^\d+\.\d+\.\d+$/.test(version) || !repo) throw Error('Missing release metadata')
const targets = {
  'windows-x86_64': 'windows-x64-setup.exe',
  'linux-x86_64': 'linux-x64.AppImage',
  'darwin-aarch64': 'macos-arm64.app.tar.gz',
  'darwin-x86_64': 'macos-x64.app.tar.gz',
}
const platforms = {}
for (const suffix of [
  ...Object.values(targets),
  'windows-x64.zip',
  'macos-arm64.dmg',
  'macos-x64.dmg',
  'linux-x64.deb',
  'linux-x64.rpm',
]) {
  const name = 'Xen-' + version + '-' + suffix,
    path = 'release-assets/' + name
  if (statSync(path).size < 1000000) throw Error('Invalid ' + name)
  execFileSync(
    process.execPath,
    ['node_modules/@tauri-apps/cli/tauri.js', 'signer', 'sign', '--app-version', version, path],
    {
      stdio: 'inherit',
      env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY: process.env.TAURI_SIGNING_PRIVATE_KEY.trim() },
    },
  )
  const signature = readFileSync(path + '.sig', 'utf8').trim()
  const platform = Object.keys(targets).find((key) => targets[key] === suffix)
  if (platform)
    platforms[platform] = {
      url: 'https://github.com/' + repo + '/releases/download/v' + version + '/' + name,
      signature,
    }
}
writeFileSync(
  'release-assets/latest.json',
  JSON.stringify(
    {
      version,
      notes: readFileSync('RELEASE.md', 'utf8'),
      pub_date: new Date().toISOString(),
      platforms,
    },
    null,
    2,
  ),
)
