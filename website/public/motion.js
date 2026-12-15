const $ = (s) => document.querySelector(s)
const wrap = (n, m) => ((n % m) + m) % m
const clock = (t) => '00:' + String(Math.floor(t)).padStart(2, '0')
const motion = matchMedia('(prefers-reduced-motion: no-preference)')
const tau = Math.PI * 2
const duration = 36

// Slowly moving chords. Create the audio graph only on an explicit sound gesture.
function soundscape() {
  let audio,
    master,
    notes = []
  function mix(audible, scene) {
    if (!audio && !audible) return
    if (!audio) {
      audio = new AudioContext()
      master = audio.createGain()
      master.gain.value = 0
      master.connect(audio.destination)
      for (let i = 0; i < 6; i++) {
        const source = audio.createOscillator(),
          gain = audio.createGain()
        const lfo = audio.createOscillator(),
          amount = audio.createGain()
        lfo.frequency.value = 0.047 + i * 0.023
        amount.gain.value = 0.06
        gain.gain.value = 0.086
        lfo.connect(amount).connect(gain.gain)
        source.connect(gain).connect(master)
        source.start()
        lfo.start()
        notes.push(source)
      }
    }
    if (audible) audio.resume().catch(() => {})
    const chord = [
      [55, 110, 164.81, 220.45, 329.63, 493.88],
      [65.41, 98, 130.81, 196.27, 293.66, 392],
      [73.42, 110, 146.83, 220.1, 277.18, 369.99],
    ][scene]
    notes.forEach((n, i) => n.frequency.setTargetAtTime(chord[i], audio.currentTime, 0.45))
    master.gain.setTargetAtTime(audible ? 0.32 : 0, audio.currentTime, audible ? 0.4 : 0.06)
  }
  return mix
}

function scaleCanvas(canvas, ctx) {
  const { clientWidth: w, clientHeight: h } = canvas
  const density = Math.min(2, devicePixelRatio)
  canvas.width = Math.ceil(w * density)
  canvas.height = Math.ceil(h * density)
  ctx.setTransform(density, 0, 0, density, 0, 0)
  return [w, h]
}

// Procedural 3D dust, rainfall and tumbling leaves projected through a moving camera.
function weather() {
  const canvas = $('#atmosphere'),
    ctx = canvas.getContext('2d')
  let w, h
  let seed = 241
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const particles = Array.from({ length: 510 }, () => ({
    x: random(),
    y: random(),
    z: random(),
    phase: random() * tau,
    speed: random() + 0.25,
    scale: random() ** 3,
  }))
  const glow = document.createElement('canvas')
  glow.width = glow.height = 80
  const g = glow.getContext('2d'),
    flare = g.createRadialGradient(40, 40, 0, 40, 40, 40)
  flare.addColorStop(0, '#fff5d4')
  flare.addColorStop(0.1, '#ffae5f')
  flare.addColorStop(0.25, '#ff7c2d82')
  flare.addColorStop(1, '#e24d0500')
  g.fillStyle = flare
  g.fillRect(0, 0, 80, 80)
  function resize() {
    ;[w, h] = scaleCanvas(canvas, ctx)
  }
  function render(scene, t, mx, my) {
    ctx.clearRect(0, 0, w, h)
    const rain = scene === 1,
      leaf = scene === 2
    const count = (leaf ? 92 : rain ? 510 : 350) * (w < 650 ? 0.62 : 1)
    for (let i = 0; i < count; i++) {
      const p = particles[i]
      const z = 1.03 + wrap(p.z * 7 - (rain ? 0 : t * 0.049 * p.speed), 7)
      const depth = 2.2 / z
      const phase = p.phase + t * p.speed
      const wind = leaf ? 0.055 * Math.sin(phase) : 0
      const x =
        w * (0.61 + ((p.x - 0.58) * 2.7 + wind - mx * 0.028) * depth) +
        (leaf ? Math.sin(phase / 3) * 100 : 0)
      const speed = rain ? 490 : leaf ? 42 : -5
      const y =
        wrap(h * (0.4 + ((p.y - 0.5) * 2.4 - my * 0.03) * depth) + t * speed * depth * p.speed, h + 70) -
        35
      if (x < 0 || x > w || (x < w * 0.34 && w > 680)) continue
      const r = (0.52 + p.scale * 1.42) * depth
      ctx.globalAlpha = Math.min(
        0.93,
        (0.48 + 0.36 * Math.cos(phase)) * Math.min(1, (z - 1) * 1.4, (8.03 - z) * 1.6),
      )
      if (rain) {
        ctx.beginPath()
        ctx.strokeStyle = '#a8ecff77'
        ctx.lineWidth = Math.min(r * 0.54, 1.2)
        ctx.moveTo(x, y)
        ctx.lineTo(x - r * 2, y + r * 14)
        ctx.stroke()
      } else if (leaf) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(phase)
        ctx.fillStyle = i % 2 ? '#ff4d15' : '#f77827'
        ctx.beginPath()
        ctx.ellipse(0, 0, r * 3, Math.max(0.15, Math.abs(Math.sin(phase * 0.58)) * r * 1.22), 0, 0, tau)
        ctx.fill()
        ctx.restore()
      } else {
        const size = r * 7
        ctx.drawImage(glow, x - size / 2, y - size / 2, size, size)
      }
    }
    ctx.globalAlpha = 1
  }
  return { resize, render }
}

function timeline() {
  const canvas = $('.wave canvas'),
    ctx = canvas.getContext('2d')
  let w,
    h,
    bars = []
  function resize() {
    ;[w, h] = scaleCanvas(canvas, ctx)
    const n = Math.floor(w / (w > 600 ? 4 : 3))
    bars = Array.from({ length: n }, (_, i) => {
      const x = i / n
      const note = 0.5 + 0.23 * Math.sin(20 * x) + 0.17 * Math.sin(46 * x + 3) + 0.1 * Math.sin(80 * x)
      const tone = wrap(Math.sin(i * 0.53) * 321, 1)
      return [x * w, Math.round(3 + (tone * 0.8 + 0.2) * note * 28)]
    })
  }
  function draw(progress) {
    ctx.clearRect(0, 0, w, h)
    const head = progress * w
    for (const [x, size] of bars) {
      ctx.fillStyle = x < head ? '#ff803e' : 'rgba(246,242,238,.52)'
      ctx.fillRect(Math.round(x), Math.round((h - size) / 2), w > 600 ? 2 : 1.5, size)
    }
    ctx.fillStyle = '#fff9f2'
    ctx.fillRect(Math.round(head), 3, 2, h - 6)
  }
  return { resize, draw }
}

export function cinema() {
  const hero = $('.hero'),
    films = [...document.querySelectorAll('.film')],
    frames = [...document.querySelectorAll('.thumb')]
  const range = $('.wave input'),
    out = $('.wave output'),
    toggle = $('#toggle'),
    mute = $('#mute'),
    expand = $('#expand')
  const particles = weather(),
    wave = timeline(),
    mix = soundscape()
  let scene = 0,
    time = 8,
    playing = motion.matches,
    audible = false,
    visible = true,
    active = false,
    dragging = false
  let previous = 0,
    raf = 0,
    mx = 0,
    my = 0,
    px = 0,
    py = 0
  function button(element, symbol, label) {
    element.setAttribute('aria-label', label)
    element.title = label
    element.querySelector('use').setAttribute('href', '#' + symbol)
  }
  function draw() {
    const t = motion.matches ? time : 0
    mx += (px - mx) * 0.055
    my += (py - my) * 0.055
    if (motion.matches) {
      const zoom = 1.02 + 0.022 * Math.sin(t * 0.12 + scene) + t * 0.00085
      films[scene].style.transform =
        'translate3d(' + mx * 7 + 'px,' + my * 5 + 'px,0) scale(' + Math.max(1.02, zoom) + ')'
    } else films[scene].style.transform = ''
    particles.render(scene, t, mx, my)
    range.value = String(time)
    $('#elapsed').textContent = clock(time)
    wave.draw(time / duration)
  }
  function tick(now) {
    if (!active) return
    if (now - previous >= 1000 / 48) {
      if (previous && !dragging) time += Math.min(0.15, (now - previous) / 1000)
      previous = now
      if (time >= duration) show(scene + 1)
      draw()
    }
    raf = requestAnimationFrame(tick)
  }
  function refresh() {
    const next = playing && visible && !document.hidden && !document.querySelector('dialog[open]')
    button(toggle, playing ? 'pause' : 'play', playing ? 'Pause scene' : 'Play scene')
    button(mute, audible ? 'sound' : 'silent', audible ? 'Mute soundtrack' : 'Enable soundtrack')
    mix(next && audible, scene)
    if (next !== active) {
      active = next
      previous = 0
      cancelAnimationFrame(raf)
      if (next) raf = requestAnimationFrame(tick)
    }
    draw()
  }
  function show(index) {
    scene = wrap(index, 3)
    time = 0
    frames.forEach((b, i) => b.setAttribute('aria-pressed', String(i === scene)))
    films.forEach((film, i) => film.classList.toggle('is-live', scene === i))
    $('#title').textContent = frames[scene].getAttribute('aria-label')
    if (motion.matches)
      $('.caption').animate(
        [
          { opacity: 0.15, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 430, easing: 'ease-out' },
      )
    refresh()
  }
  function fullState(full) {
    hero.classList.toggle('expanded', full)
    button(expand, full ? 'shrink' : 'full', full ? 'Exit fullscreen' : 'Fullscreen scene')
  }
  async function fullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (hero.classList.contains('expanded')) fullState(false)
    else {
      fullState(true)
      if (hero.requestFullscreen)
        try {
          await hero.requestFullscreen()
        } catch {
          /* CSS fills the viewport when fullscreen is blocked. */
        }
    }
  }
  document.addEventListener('fullscreenchange', () => fullState(document.fullscreenElement === hero))
  expand.onclick = fullscreen
  $('#prev').onclick = () => show(scene - 1)
  $('#nextScene').onclick = () => show(scene + 1)
  frames.forEach((b, i) => (b.onclick = () => show(i)))
  toggle.onclick = () => {
    playing = !playing
    refresh()
  }
  mute.onclick = () => {
    audible = !audible
    if (audible) playing = true
    refresh()
  }
  range.oninput = () => {
    time = +range.value
    draw()
  }
  range.onpointerdown = () => {
    dragging = true
  }
  const release = () => {
    dragging = false
  }
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  range.onpointermove = (e) => {
    const fraction = Math.max(0, Math.min(1, e.offsetX / range.clientWidth))
    out.hidden = false
    out.style.left = fraction * 100 + '%'
    out.textContent = clock(fraction * duration)
  }
  range.onpointerleave = () => (out.hidden = true)
  hero.addEventListener('pointermove', (e) => {
    if (!motion.matches || e.pointerType !== 'mouse') return
    px = (e.clientX / innerWidth) * 2 - 1
    py = (e.clientY / innerHeight) * 2 - 1
  })
  document.addEventListener('keydown', (event) => {
    if (
      !visible ||
      document.querySelector('dialog[open]') ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.target.matches('input,button,a,summary')
    )
      return
    if (event.code === 'Space') {
      event.preventDefault()
      toggle.click()
    }
    if (event.code === 'KeyM') mute.click()
    if (event.code === 'KeyF') fullscreen()
    if (event.key === 'Escape' && !document.fullscreenElement) fullState(false)
    if (event.key === 'ArrowLeft') show(scene - 1)
    if (event.key === 'ArrowRight') show(scene + 1)
  })
  new ResizeObserver(() => {
    particles.resize()
    wave.resize()
    draw()
  }).observe(hero)
  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting
      refresh()
    },
    { threshold: 0 },
  ).observe(hero)
  document.addEventListener('visibilitychange', refresh)
  motion.addEventListener('change', () => {
    playing = motion.matches
    refresh()
  })
  particles.resize()
  wave.resize()
  refresh()
  return { refresh }
}
