// Start Wrangler first. Override SITE_URL when testing on a different port.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { currentVersion } from './worker.js'
const url = process.env.SITE_URL || 'http://127.0.0.1:8787'
const browser = await chromium.launch({ channel: process.env.XEN_BROWSER || 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(15000)
  p.setDefaultNavigationTimeout(45000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  const get = (s) => p.locator(s)
  const click = (s) => get(s).first().click()
  const shot = (n) => p.screenshot({ path: 'test-output/site-' + n + '.png' })
  await p.goto(url)
  await p.evaluate(() => document.fonts.ready)
  const payload = await p.request.get(url + '/release.json')
  assert(payload.ok())
  const { version } = await payload.json()
  assert.match(version, /^\d+\.\d+\.\d+$/)
  console.log('Worker version', version)
  const downloads = await get('#platforms a').evaluateAll((links) => links.map((a) => a.href))
  assert.equal(downloads.length, 7)
  for (const link of downloads)
    assert(
      link.startsWith(
        'https://github.com/jeelnadaa/xen/releases/download/v' + version + '/Xen-' + version + '-',
      ),
    )
  const fake = async () =>
    Response.json({
      tag_name: 'v1.2.3',
      assets: downloads.map((link) => ({ name: link.split('/').at(-1).replace(version, '1.2.3') })),
    })
  assert.equal(await currentVersion(fake), '1.2.3')
  await assert.rejects(currentVersion(async () => Response.json({ tag_name: 'v1.2.3', assets: [] })))
  await click('#toggle')
  const time = await get('.wave input').inputValue()
  await p.waitForTimeout(350)
  assert.equal(await get('.wave input').inputValue(), time)
  await click('#nextScene')
  await p.waitForTimeout(1140)
  await shot('rain')
  assert.equal(await get('#title').innerText(), 'Neon Rain')
  await click('.thumb:last-child')
  await p.waitForTimeout(1140)
  await shot('peak')
  assert.equal(await get('#title').innerText(), 'The Last Peak')
  await click('#prev')
  await click('#mute')
  await p.waitForFunction(() => document.querySelector('#mute').title === 'Mute soundtrack')
  await click('#mute')
  await get('.wave input').focus()
  await p.keyboard.press('End')
  await p.waitForFunction(() => document.querySelector('#title').textContent === 'The Last Peak')
  await click('#expand')
  await p.waitForFunction(() => !!document.fullscreenElement)
  await click('#expand')
  await p.waitForFunction(() => !document.fullscreenElement)
  await click('[data-downloads]')
  await get('#downloadModal[open]').waitFor()
  await p.waitForTimeout(500)
  await shot('platforms')
  await p.keyboard.press('Escape')
  console.log('Passed release resolution, playback, scrubbing, fullscreen and download picker')
  const frame = p.frameLocator('#preview iframe')
  async function demo(selector, proof, key) {
    await click(selector)
    await frame.locator(proof).first().waitFor()
    await p.waitForTimeout(600)
    await shot(key)
    await click('[aria-label="Close demo"]')
    await p.locator('#preview iframe').waitFor({ state: 'detached' })
    console.log('Passed:', key)
  }
  await demo('.intro [data-demo]', '.hero .primary', 'library')
  for (const [i, action, proof] of [
    [2, 'Enhance', 'section[aria-label="Enhance"]'],
    [3, 'Subtitles', 'section[aria-label="Subtitles"]'],
    [4, 'Controls', '.keyEditor'],
  ]) {
    await click('.chapters details:nth-child(' + i + ') summary')
    await demo('[data-demo="' + action + '"]', proof, action)
  }
  await demo('[data-demo="Party"]', '.partyDock', 'chat')
  await click('.questions summary')
  assert(await get('.questions details:first-child p').isVisible())
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.setViewportSize({ width: 375, height: 812 })
  await p.goto(url)
  await p.waitForFunction(() => document.querySelector('#toggle').title === 'Play scene')
  await click('.menu')
  await click('nav a[href="#features"]')
  assert.equal(await get('nav').isVisible(), false)
  await click('.screen')
  await frame.locator('.hero .primary').waitFor()
  await shot('mobile-demo')
  await click('[aria-label="Close demo"]')
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [390, 844],
    [540, 812],
    [768, 1024],
    [820, 660],
    [1024, 768],
    [1366, 768],
    [1680, 1050],
    [2560, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    const fit = await p.evaluate(
      () =>
        document.body.scrollWidth <= innerWidth &&
        document.querySelector('.intro .actions').getBoundingClientRect().right <= innerWidth,
    )
    assert(fit, 'overflow at ' + width)
  }
  assert.deepEqual(errors, [])
  console.log('Passed FAQ, mobile navigation, reduced motion and viewport checks')
} finally {
  await browser.close()
}
