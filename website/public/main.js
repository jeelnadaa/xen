import { cinema } from './motion.js'

const $ = (s) => document.querySelector(s)
const all = (s) => [...document.querySelectorAll(s)]
const releases = 'https://github.com/jeelnadaa/xen/releases'
const platform = navigator.userAgentData?.platform || navigator.platform
const mobile =
  /Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const system = mobile
  ? ''
  : /^Win/.test(platform)
    ? 'Windows'
    : /^Mac/.test(platform)
      ? 'macOS'
      : /^Linux/.test(platform)
        ? 'Linux'
        : ''
const primary = $('#primary'),
  downloads = $('#downloadModal'),
  demo = $('#preview')
function refresh() {
  const compact = matchMedia('(max-width: 540px)').matches
  primary.querySelector('span').textContent =
    system && !compact ? 'Download for ' + system : 'Download Xen'
  const os = primary.querySelector('i')
  os.className = 'os ' + ({ Windows: 'windows', macOS: 'apple', Linux: 'linux' }[system] || '')
  os.style.display = system ? '' : 'none'
}
refresh()
matchMedia('(max-width: 540px)').addEventListener('change', refresh)
const versions = $('#platforms').cloneNode(true)
versions.removeAttribute('id')
downloads.append(versions)
if (system) {
  const match = [...versions.children].find((group) => group.querySelector('h3').textContent === system)
  if (match) match.style.borderColor = 'var(--accent)'
}
function setVersion(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) return
  const base = releases + '/download/v' + version + '/Xen-' + version + '-'
  for (const a of all('[data-file]')) a.href = base + a.dataset.file
  if (system === 'Windows') primary.href = base + 'windows-x64-setup.exe'
}
setVersion('0.1.3')
fetch('/release.json')
  .then((r) => r.json())
  .then(({ version }) => setVersion(version))
  .catch(() => {})
if (system !== 'Windows')
  primary.addEventListener('click', (event) => {
    event.preventDefault()
    downloads.showModal()
  })
for (const b of all('[data-downloads]')) b.addEventListener('click', () => downloads.showModal())
for (const dialog of [downloads, demo]) {
  dialog.querySelector('button').addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return
    const b = dialog.getBoundingClientRect()
    if (
      event.clientX < b.left ||
      event.clientX > b.right ||
      event.clientY < b.top ||
      event.clientY > b.bottom
    )
      dialog.close()
  })
}
const menu = $('.menu'),
  nav = $('#nav')
function showNav(open) {
  menu.setAttribute('aria-expanded', String(open))
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation')
  menu.querySelector('use').setAttribute('href', open ? '#close' : '#menu')
  nav.classList.toggle('open', open)
}
menu.onclick = () => showNav(!nav.classList.contains('open'))
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target)) showNav(false)
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    showNav(false)
    menu.focus()
  }
})
const screen = $('.screenWrap')
screen.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return
  const r = screen.getBoundingClientRect()
  screen.style.setProperty('--rx', (0.5 - (event.clientY - r.top) / r.height) * 10 + 'deg')
  screen.style.setProperty('--ry', ((event.clientX - r.left) / r.width - 0.5) * 14 + 'deg')
})
const playback = cinema()
for (const d of [demo, downloads]) {
  d.addEventListener('close', () => playback.refresh())
  new MutationObserver(() => playback.refresh()).observe(d, {
    attributes: true,
    attributeFilter: ['open'],
  })
}
// Mount the bundled browser player on demand and stop playback when the dialog closes.
for (const a of all('[data-demo]'))
  a.addEventListener('click', (event) => {
    event.preventDefault()
    const action = a.dataset.demo
    const iframe = document.createElement('iframe')
    iframe.title = 'Xen interactive player'
    iframe.allow = 'fullscreen; picture-in-picture'
    iframe.src = '/demo/'
    demo.append(iframe)
    demo.showModal()
    iframe.addEventListener(
      'load',
      async () => {
        const doc = iframe.contentDocument
        if (!doc) return
        doc.addEventListener('keydown', (e) => {
          if (
            e.key === 'Escape' &&
            !doc.fullscreenElement &&
            !doc.querySelector('.player, dialog[open]')
          )
            demo.close()
        })
        // React may still be mounting when the frame's load event fires.
        async function click(selector) {
          for (let i = 0; i < 80 && iframe.isConnected; i++) {
            const button = selector.startsWith('.')
              ? doc.querySelector(selector)
              : [...doc.querySelectorAll('button')].find(
                  (b) => b.getAttribute('aria-label') === selector || b.textContent.trim() === selector,
                )
            if (button) {
              button.click()
              return
            }
            await new Promise((done) => setTimeout(done, 40))
          }
        }
        if (action === 'Controls') {
          await click('Settings')
          await click('Controls')
        }
        if (action === 'Party') {
          await click('Resume')
          await click('Watch party')
          await click('Preview party')
        }
        if (action === 'Subtitles' || action === 'Enhance') {
          await click('Resume')
          await click(action === 'Subtitles' ? 'Subtitles (C)' : 'Enhance')
        }
      },
      { once: true },
    )
  })
demo.addEventListener('close', () => demo.querySelector('iframe')?.remove())
