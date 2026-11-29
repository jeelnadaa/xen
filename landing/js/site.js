/* Xen landing: hero frame-rate demo, upscaling compare, live GitHub downloads. No dependencies. */

const REPO = 'jeelnadaa/xen';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function detectOS() {
  const hint = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
  if (/win/i.test(hint)) return 'windows';
  if (/mac|iphone|ipad/i.test(hint)) return 'macos';
  if (/linux|x11|cros/i.test(hint)) return 'linux';
  return null;
}
const OS = detectOS();
const OS_NAME = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };

/* ---------- Split sliders (shared by the demo and the compare) ---------- */
function bindSplit(input, stage, onChange) {
  const apply = () => {
    const v = Number(input.value);
    stage.style.setProperty('--split', `${v}%`);
    input.setAttribute('aria-valuetext', `Split at ${v} percent`);
    onChange?.(v / 100);
  };
  input.addEventListener('input', apply);
  // Drag directly on the picture too (pointer users); the range stays the accessible control.
  let dragging = false;
  const fromPointer = (e) => {
    const r = stage.getBoundingClientRect();
    input.value = String(Math.round(Math.min(Math.max((e.clientX - r.left) / r.width, input.min / 100), input.max / 100) * 100));
    apply();
  };
  stage.addEventListener('pointerdown', (e) => { dragging = true; stage.setPointerCapture(e.pointerId); fromPointer(e); });
  stage.addEventListener('pointermove', (e) => dragging && fromPointer(e));
  stage.addEventListener('pointerup', () => { dragging = false; });
  stage.addEventListener('pointercancel', () => { dragging = false; });
  apply();
}

/* ---------- Hero demo: the same pan at 24 fps and at display rate ---------- */
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ridge(seed, points, min, max) {
  const r = mulberry(seed);
  return Array.from({ length: points }, () => min + r() * (max - min));
}

function initDemo() {
  const canvas = document.getElementById('demo-canvas');
  const stage = document.getElementById('demo-stage');
  const split = document.getElementById('demo-split');
  const pauseBtn = document.getElementById('demo-pause');
  const hzOut = document.getElementById('demo-hz');
  if (!canvas || !stage) return;
  const ctx = canvas.getContext('2d', { alpha: false });
  let W = 960, H = 600, dpr = 1;
  let splitAt = 0.5;
  const stars = Array.from({ length: 90 }, (_, i) => { const r = mulberry(i + 7); return [r(), r() * 0.55, r() * 1.2 + 0.3]; });
  const far = ridge(11, 24, 0.42, 0.62);
  const near = ridge(29, 18, 0.55, 0.7);

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(rect.width * dpr));
    H = Math.max(200, Math.round(rect.height * dpr));
    canvas.width = W; canvas.height = H;
    draw(lastT);
  };

  function mountains(profile, offset, color, horizon) {
    const n = profile.length;
    const seg = W / (n - 6);
    const shift = ((offset % (seg * n)) + seg * n) % (seg * n);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-seg, horizon);
    for (let i = -1; i <= n + 1; i++) {
      const x = i * seg - (shift % seg);
      const idx = (((i + Math.floor(shift / seg)) % n) + n) % n;
      ctx.lineTo(x, profile[idx] * H);
    }
    ctx.lineTo(W + seg, horizon);
    ctx.closePath();
    ctx.fill();
  }

  function scene(t) {
    const horizon = H * 0.68;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#071214');
    sky.addColorStop(1, '#2A6870');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon);
    ctx.fillStyle = 'rgba(246,250,252,0.75)';
    for (const [x, y, s] of stars) ctx.fillRect(((x * W - t * 6 * dpr) % W + W) % W, y * H, s * dpr, s * dpr);
    // Moon drifts slowly (camera pan)
    const mx = ((W * 0.7 - t * 14 * dpr) % (W * 1.3) + W * 1.3) % (W * 1.3) - W * 0.15;
    const glow = ctx.createRadialGradient(mx, H * 0.24, 0, mx, H * 0.24, H * 0.32);
    glow.addColorStop(0, 'rgba(223,244,240,0.35)');
    glow.addColorStop(1, 'rgba(223,244,240,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, horizon);
    ctx.fillStyle = '#EAF8F5';
    ctx.beginPath(); ctx.arc(mx, H * 0.24, H * 0.075, 0, Math.PI * 2); ctx.fill();
    mountains(far, t * 38 * dpr, '#1E5057', horizon);
    mountains(near, t * 110 * dpr, '#0B2125', horizon);
    // Water
    const water = ctx.createLinearGradient(0, horizon, 0, H);
    water.addColorStop(0, '#174047');
    water.addColorStop(1, '#071214');
    ctx.fillStyle = water;
    ctx.fillRect(0, horizon, W, H - horizon);
    // Moon reflection
    ctx.fillStyle = 'rgba(223,244,240,0.55)';
    for (let i = 0; i < 14; i++) {
      const y = horizon + 8 * dpr + i * (H - horizon) / 15;
      const w = (H * 0.09) * (1 - i / 18) * (0.6 + 0.4 * Math.sin(i * 1.7 + t * 2));
      ctx.fillRect(mx - w / 2, y, w, 2 * dpr);
    }
    // Lantern boat crossing fast: the clearest judder cue.
    const bx = ((t * 230 * dpr) % (W + 200 * dpr)) - 100 * dpr;
    const by = horizon + (H - horizon) * 0.42;
    const lg = ctx.createRadialGradient(bx, by - 26 * dpr, 0, bx, by - 26 * dpr, 60 * dpr);
    lg.addColorStop(0, 'rgba(237,170,99,0.55)');
    lg.addColorStop(1, 'rgba(237,170,99,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(bx - 70 * dpr, by - 90 * dpr, 140 * dpr, 140 * dpr);
    ctx.fillStyle = '#05100F';
    ctx.beginPath();
    ctx.moveTo(bx - 46 * dpr, by); ctx.lineTo(bx + 46 * dpr, by); ctx.lineTo(bx + 30 * dpr, by + 12 * dpr); ctx.lineTo(bx - 30 * dpr, by + 12 * dpr);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(bx - 2 * dpr, by - 34 * dpr, 4 * dpr, 34 * dpr);
    ctx.fillStyle = '#FFD9A0';
    ctx.fillRect(bx + 3 * dpr, by - 30 * dpr, 8 * dpr, 11 * dpr);
  }

  let lastT = 0;
  function draw(t) {
    const cut = Math.round(W * splitAt);
    // Left: time quantised to 24 fps, exactly what a 24 fps source shows.
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, cut, H); ctx.clip();
    scene(Math.floor(t * 24) / 24);
    ctx.restore();
    // Right: continuous time, what frame generation aims for.
    ctx.save(); ctx.beginPath(); ctx.rect(cut, 0, W - cut, H); ctx.clip();
    scene(t);
    ctx.restore();
  }

  // Estimate the display refresh rate for the label.
  const deltas = [];
  let playing = !reduceMotion.matches;
  let visible = true;
  let raf = 0, prev = 0, clock = 0;
  const loop = (now) => {
    raf = 0;
    if (prev) {
      const dt = (now - prev) / 1000;
      if (dt < 0.1) {
        clock += dt;
        if (deltas.length < 90) {
          deltas.push(dt);
          if (deltas.length === 90) {
            const med = [...deltas].sort((a, b) => a - b)[45];
            const hz = [60, 75, 90, 100, 120, 144, 165, 240].reduce((b, h) => (Math.abs(1 / med - h) < Math.abs(1 / med - b) ? h : b), 60);
            hzOut.textContent = String(hz);
          }
        }
      }
    }
    prev = now;
    lastT = clock;
    draw(clock);
    if (playing && visible) raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!raf && playing && visible) { prev = 0; raf = requestAnimationFrame(loop); } };

  bindSplit(split, stage, (v) => { splitAt = v; if (!raf) draw(lastT); });
  pauseBtn.addEventListener('click', () => {
    playing = !playing;
    pauseBtn.setAttribute('aria-pressed', String(!playing));
    pauseBtn.textContent = playing ? 'Pause' : 'Play';
    start();
  });
  if (!playing) { pauseBtn.setAttribute('aria-pressed', 'true'); pauseBtn.textContent = 'Play'; clock = 1.3; lastT = clock; }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(stage);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; start(); });
  new ResizeObserver(resize).observe(canvas);
  resize();
  start();
}

/* ---------- Upscaling compare ---------- */
function initCompare() {
  const stage = document.getElementById('compare-stage');
  const input = document.getElementById('compare-split');
  if (stage && input) bindSplit(input, stage);
}

/* ---------- Live downloads from GitHub Releases ---------- */
function formatSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

async function initReleases() {
  const box = document.getElementById('release');
  if (!box) return;
  const meta = document.getElementById('release-meta');
  const primary = document.getElementById('release-primary');
  const hero = document.getElementById('hero-download');
  const sums = document.getElementById('release-sums');
  if (OS) {
    box.querySelector(`.platform[data-os="${OS}"]`)?.classList.add('is-yours');
    hero.textContent = `Download for ${OS_NAME[OS]}`;
  }
  let release = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (res.ok) release = await res.json();
    else meta.textContent = res.status === 404 ? 'First release coming soon' : 'GitHub is busy. Links open the Releases page';
  } catch {
    meta.textContent = 'Offline. Links open the Releases page';
  }
  box.removeAttribute('aria-busy');
  if (!release) return;

  const assets = release.assets || [];
  const date = new Date(release.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  meta.textContent = `${release.tag_name} · ${date}${release.prerelease ? ' · pre-release' : ''}`;
  for (const a of box.querySelectorAll('a[data-asset]')) {
    const asset = assets.find((x) => x.name.endsWith(a.dataset.asset));
    if (asset) {
      a.href = asset.browser_download_url;
      const s = document.createElement('span');
      s.className = 'asset-size';
      s.textContent = formatSize(asset.size);
      a.append(s);
    } else {
      a.href = release.html_url;
      a.setAttribute('aria-disabled', 'true');
      a.append(' (not in this release)');
    }
  }
  const sumAsset = assets.find((x) => x.name === 'SHA256SUMS.txt');
  if (sumAsset) sums.href = sumAsset.browser_download_url;
  const preferred = { windows: 'windows-x64-setup.exe', macos: 'macos-arm64.dmg', linux: 'linux-x86_64.AppImage' }[OS];
  const best = preferred && assets.find((x) => x.name.endsWith(preferred));
  if (best) {
    primary.href = best.browser_download_url;
    primary.textContent = `Download for ${OS_NAME[OS]}`;
  } else {
    primary.href = release.html_url;
    primary.textContent = `See ${release.tag_name}`;
  }
}

/* ---------- Accordion fallback for browsers without exclusive <details name> ---------- */
function initFaq() {
  if ('name' in HTMLDetailsElement.prototype) return;
  const all = document.querySelectorAll('details[name="faq"]');
  all.forEach((d) => d.addEventListener('toggle', () => { if (d.open) all.forEach((o) => { if (o !== d) o.open = false; }); }));
}

initDemo();
initCompare();
initReleases();
initFaq();
