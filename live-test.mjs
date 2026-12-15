import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
mkdirSync('test-output', { recursive: true })
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  "color=c=black:s=320x180:r=12:d=45,drawbox=color=white:t=fill:enable='mod(n,2)'",
  '-c:v',
  'libx264',
  '-preset',
  'ultrafast',
  '-pix_fmt',
  'yuv420p',
  'test-output/pulse.mp4',
])
const browser = await chromium.launch({ channel: process.env.XEN_BROWSER || 'chrome', headless: true })
try {
  for (const software of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', (e) => {
      console.log(e)
      errors.push(e)
    })
    page.on('console', (e) => {
      if (e.type() === 'error') console.error(e.text())
    })
    await page.addInitScript((software) => {
      const proto = HTMLCanvasElement.prototype,
        get = proto.getContext
      if (software)
        proto.getContext = function (kind, ...args) {
          return kind === 'webgl2' ? null : get.call(this, kind, ...args)
        }
      window.samples = []
      const gl = WebGL2RenderingContext.prototype,
        draw = gl.drawArrays
      gl.drawArrays = function (...args) {
        draw.apply(this, args)
        if (window.samples.length > 30) return
        const px = new Uint8Array(4)
        this.readPixels(0, 0, 1, 1, this.RGBA, this.UNSIGNED_BYTE, px)
        window.samples.push(px[0])
      }
      const ctx = CanvasRenderingContext2D.prototype,
        paint = ctx.drawImage
      ctx.drawImage = function (...args) {
        paint.apply(this, args)
        if (this.canvas.closest('.processed') && window.samples.length < 31)
          window.samples.push(this.getImageData(0, 0, 1, 1).data[0])
      }
    }, software)
    await page.goto(pathToFileURL(resolve('Xen.html')).href)
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    const toggle = (name) => page.getByRole('switch', { name, exact: true }).click()
    const choose = (name, value) => page.getByLabel(name, { exact: true }).selectOption(value)
    await page.locator('input[type=file]').first().setInputFiles('test-output/pulse.mp4')
    await page.waitForFunction(() => document.querySelector('.picture video')?.currentTime > 0.3)
    await click('Enhance')
    await toggle('Frame generation')
    await toggle('Upscaling')
    await choose('Output size', '2×')
    await page.evaluate(() => (window.samples = []))
    await page.waitForTimeout(1800)
    const metrics = page.locator('.renderReadout')
    console.log(await metrics.innerText(), await page.evaluate(() => window.samples))
    await page.screenshot({ path: 'test-output/enhance' + (software ? '2d' : '') + '.png' })
    assert(
      await page.evaluate(() => window.samples.some((p) => p > 10 && p < 245)),
      'No intermediate pixels',
    )
    assert(await page.locator('.processed canvas').evaluate((c) => c.width === 640 && c.height === 360))
    if (software) assert.match(await metrics.innerText(), /Canvas 2D/)
    await click('Fixed')
    await choose('Multiplier', '2×')
    await page.evaluate(() => (window.samples = []))
    await page.waitForTimeout(1300)
    assert(
      await page.evaluate(() => window.samples.some((p) => p > 115 && p < 140)),
      'No midpoint pixels',
    )
    await click('Pause')
    await choose('Scale preset', 'Bicubic')
    await choose('Output size', '3×')
    await page.waitForFunction(() => document.querySelector('.processed canvas')?.width === 960)
    await page.locator('.picture video').evaluate((v) => (v.currentTime = 16))
    await page.waitForFunction(
      () =>
        !document.querySelector('.picture video').seeking &&
        document.querySelector('.processed canvas')?.style.visibility === 'visible',
    )
    await choose('Output size', 'Display')
    await page.setViewportSize({ width: 860, height: 690 })
    await page.waitForFunction(() => document.querySelector('.processed canvas')?.width === 860)
    await page.keyboard.press('Escape')
    await page.keyboard.press('e')
    await page.keyboard.press('v')
    assert.equal(await page.locator('.processed canvas').count(), 0)
    await page.keyboard.press('v')
    await page.locator('.processed canvas').waitFor()
    await toggle('Frame generation')
    await toggle('Upscaling')
    assert.equal(await page.locator('.processed canvas').count(), 0)
    assert.equal(errors.length, 0)
    await page.close()
  }
} finally {
  await browser.close()
}
