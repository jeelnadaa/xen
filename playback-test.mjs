import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve, basename } from 'node:path'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync, copyFileSync } from 'node:fs'
import assert from 'node:assert/strict'

mkdirSync('test-output', { recursive: true })
const first = 'test-output/Episode 2.mp4',
  last = 'test-output/Episode 10.mp4'
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=size=256x144:rate=12:duration=90',
  '-c:v',
  'libx264',
  '-preset',
  'ultrafast',
  first,
])
copyFileSync(first, last)
const browser = await chromium.launch({ channel: process.env.XEN_BROWSER || 'chrome' })
try {
  for (const software of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 850 } })
    page.setDefaultTimeout(14000)
    const errors = []
    page.on('pageerror', (e) => {
      errors.push(e)
      console.error(e)
    })
    if (software)
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
          return kind === 'webgl2' ? null : get.call(this, kind, ...options)
        }
      })
    let corrupt = true
    await page.route(
      'https://raw.githubusercontent.com/jeelnadaa/xen/main/website/public/models/*',
      (route) => {
        const body = readFileSync('website/public/models/' + basename(route.request().url()))
        if (corrupt) body[0] ^= 1
        return route.fulfill({ body, headers: { 'Access-Control-Allow-Origin': '*' } })
      },
    )
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    const auto = page.getByRole('switch', { name: 'Auto-play next', exact: true })
    const option = (name, value) => page.getByLabel(name, { exact: true }).selectOption(value)
    const esc = () => page.keyboard.press('Escape')
    await page.goto(pathToFileURL(resolve('Xen.html')).href)
    await click('Settings')
    await click('Models')
    await click('Download Cinema')
    await page.getByText(/integrity check failed/).waitFor()
    corrupt = false
    for (const name of ['Cinema', 'Action', 'Detail', 'Lines']) {
      await click('Download ' + name)
      await page.getByLabel('Use ' + name, { exact: true }).waitFor()
    }
    await page.screenshot({ path: 'test-output/models.png' })
    await click('Use Cinema')
    await click('Use Detail')
    await esc()
    await click('Playlist')
    await click('New playlist')
    await page.getByLabel('Playlist name').fill('Season one')
    await click('Create')
    await page.locator('input[type=file]').first().setInputFiles([last, first])
    await page.getByLabel('Play Episode 2', { exact: true }).waitFor()
    await page.screenshot({ path: 'test-output/playlists.png' })
    await click('Play from start')
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.1)
    await click('Enhance')
    const info = page.locator('.renderReadout')
    await option('Output size', '2×')
    await page.waitForFunction(() => document.querySelector('.processed canvas')?.width === 512)
    const firstPath = await info.innerText()
    console.log(firstPath)
    assert.match(firstPath, software ? /CPU · Canvas 2D/ : /WebGL 2/)
    await option('Frame model', 'Action')
    await option('Scale preset', 'Lines')
    await page.waitForFunction(
      () => document.querySelector('.processed canvas')?.style.visibility === 'visible',
    )
    await page.waitForTimeout(1500)
    assert.match(await info.innerText(), software ? /CPU · Canvas 2D/ : /WebGL 2/)
    await click('Close')
    const playlist = () =>
      page
        .getByRole('button', { name: /^Playlist/ })
        .first()
        .click()
    await playlist()
    await page.getByText(/1 of 2/).waitFor()
    await auto.click()
    await page.getByRole('switch', { name: 'Repeat playlist' }).click()
    await click('Close')
    const end = () => page.locator('.picture video').evaluate((v) => (v.currentTime = v.duration - 0.2))
    await end()
    await page.waitForFunction(() => document.querySelector('.picture video')?.ended)
    await click('Back (Esc)')
    await click('Settings')
    await click('Playback')
    const setting = page
      .getByRole('dialog', { name: 'Settings' })
      .getByRole('switch', { name: 'Auto-play next' })
    assert.equal(await setting.getAttribute('aria-checked'), 'false')
    await setting.click()
    await esc()
    await click('Play Episode 2')
    await page.waitForFunction(() => document.querySelector('.picture video')?.currentTime > 0.1)
    await playlist()
    assert.equal(await auto.getAttribute('aria-checked'), 'true')
    await click('Close')
    const before = await page.locator('.picture video').evaluate((v) => v.src)
    await end()
    await page.waitForFunction((src) => {
      const el = document.querySelector('.picture video')
      return el && el.currentTime > 0.1 && el.src !== src
    }, before)
    await playlist()
    await page.getByText(/2 of 2/).waitFor()
    await click('Close')
    await click('Back (Esc)')
    await page.reload()
    await click('Playlist')
    assert.equal(await page.getByLabel('Current playlist').inputValue(), 'Season one')
    await click('Settings')
    await click('Models')
    await click('Remove Lines')
    await page.getByLabel('Download Lines').waitFor()
    assert.equal(errors.length, 0)
    await page.close()
    console.log(
      'Passed model integrity, switching, autoplay, storage and removal',
      software ? 'Canvas' : 'WebGL',
    )
  }
} finally {
  await browser.close()
}
