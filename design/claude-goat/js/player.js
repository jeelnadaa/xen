/* Playback simulation + OSC + OSD + overlays. Media time is simulated; the film is drawn by SCENE. */
window.PLAYER = (() => {
  const { $, $$, fmt, toast, announce } = UI;
  const app = $('#app'), stage = $('#stage'), film = $('#film'), fctx = film.getContext('2d');
  const D = DATA;
  const S = {
    t: 1002, dur: D.duration, playing: false, speed: 1, vol: 80, muted: false, remaining: false,
    film: 'tidewater', hue: 190, title: 'Tidewater', sub: 'S01E05 · The Long Reflection',
    ab: null, abA: null, fps: 0, compare: false, split: .5, subOn: true, sub2On: true, subDelay: 0, sub2Delay: 0,
    fg: true, fgTier: 'T1', upscale: 'balanced', clean: false, buffered: 1300, synced: false, syncFn: null,
    skipShown: false, upnextShown: false, upnextCancelled: false, stats: { drops: 0, gen: 0, real: 0 }
  };
  const lowres = document.createElement('canvas'), lctx = lowres.getContext('2d');
  let last = performance.now(), idleTimer = 0, osdTimer = 0, statT = 0;

  /* ---------- chapters on the seek bar ---------- */
  function buildChapters() {
    $('#seek-chapters').innerHTML = D.chapters.slice(1).map(c => `<i style="inset-inline-start:${c.t / S.dur * 100}%"></i>`).join('');
  }
  const chapterAt = t => [...D.chapters].reverse().find(c => t >= c.t) || D.chapters[0];

  /* ---------- render loop ---------- */
  function sizeCanvas(c, maxDpr = 1.5) {
    const r = Math.min(maxDpr, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (w && (c.width !== Math.round(w * r) || c.height !== Math.round(h * r))) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  }
  function drawFilm() {
    if (app.dataset.view !== 'player') return;
    sizeCanvas(film);
    const w = film.width, h = film.height;
    /* draw only when the picture changed: paused video costs nothing */
    const key = `${S.t.toFixed(3)}|${S.film}|${S.hue}|${S.compare}|${S.split.toFixed(3)}|${w}x${h}`;
    if (key === lastKey) return;
    lastKey = key;
    // letterbox to 16:9 picture
    let pw = w, ph = w * 9 / 16; if (ph > h) { ph = h; pw = h * 16 / 9; }
    const ox = (w - pw) / 2, oy = (h - ph) / 2;
    fctx.fillStyle = '#000'; fctx.fillRect(0, 0, w, h);
    fctx.save(); fctx.translate(ox, oy); fctx.beginPath(); fctx.rect(0, 0, pw, ph); fctx.clip();
    SCENE.draw(fctx, pw, ph, S.t, { film: S.film, hue: S.hue });
    if (S.compare) {
      // left side: source-res bilinear (simulated 720p soft); right: upscaled
      const lw = Math.round(pw / 5), lh = Math.round(ph / 5);
      if (lowres.width !== lw || lowres.height !== lh) { lowres.width = lw; lowres.height = lh; }
      SCENE.draw(lctx, lowres.width, lowres.height, S.t, { film: S.film, hue: S.hue });
      fctx.imageSmoothingEnabled = true; fctx.imageSmoothingQuality = 'low';
      fctx.save(); fctx.beginPath(); fctx.rect(0, 0, pw * S.split, ph); fctx.clip();
      fctx.filter = 'blur(1.2px)'; fctx.drawImage(lowres, 0, 0, pw, ph); fctx.filter = 'none'; fctx.restore();
    }
    fctx.restore();
    if (!$('#pip').hidden) { const pc = $('#pip-canvas'); pc.getContext('2d').drawImage(film, ox, oy, pw, ph, 0, 0, pc.width, pc.height); }
  }

  function tick(now) {
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (S.playing && !XEN_WAITING()) {
      S.t = Math.min(S.dur, S.t + dt * S.speed);
      if (S.ab && S.t >= S.ab[1]) S.t = S.ab[0];
      S.buffered = Math.min(S.dur, Math.max(S.buffered, S.t + 260));
      if (S.t >= S.dur) { S.playing = false; onEnd(); }
      S.stats.real += dt * 23.976; if (S.fg) S.stats.gen += dt * (59.94 - 23.976);
    }
    drawFilm(); updateUI(); drawStatsGraph(now);
    if (now - statT > 500) { statT = now; renderFps(); }
    requestAnimationFrame(tick);
  }
  const XEN_WAITING = () => !$('#waiting').hidden;

  /* ---------- UI sync ---------- */
  const E = {}; ['seek-fill', 'seek-buffer', 'seek-input', 't-cur', 't-dur', 't-ends', 'now-chapter', 'pip-time', 'sub-1', 'sub-2', 'skip-intro', 'fg-dot'].forEach(id => E[id] = document.getElementById(id));
  let lastSec = -1, lastKey = '', skipTimer = 0;
  function updateUI() {
    if (app.dataset.view !== 'player') return;
    const p = S.t / S.dur * 100;
    E['seek-fill'].style.width = p + '%';
    E['seek-buffer'].style.width = S.buffered / S.dur * 100 + '%';
    const si = E['seek-input']; if (document.activeElement !== si && !si._drag) si.value = S.t;
    const sec = Math.floor(S.t);
    if (sec !== lastSec) {   /* text that only changes once per second */
      lastSec = sec;
      si.setAttribute('aria-valuetext', `${fmt(S.t)} of ${fmt(S.dur)}, ${chapterAt(S.t).name}`);
      E['t-cur'].textContent = S.remaining ? '−' + fmt(S.dur - S.t) : fmt(S.t);
      E['t-dur'].textContent = fmt(S.dur);
      const ends = new Date(Date.now() + (S.dur - S.t) / S.speed * 1000);
      E['t-ends'].textContent = '· ends ' + ends.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const ch = chapterAt(S.t);
      if (E['now-chapter'].textContent !== ch.name) E['now-chapter'].textContent = ch.name;
      E['pip-time'].textContent = fmt(S.t);
    }
    // subtitles
    const d = S.subDelay / 1000, d2 = S.sub2Delay / 1000;
    const line = S.subOn && D.subs.find(l => S.t >= l[0] + d && S.t <= l[1] + d);
    const line2 = S.sub2On && D.subs.find(l => S.t >= l[0] + d2 && S.t <= l[1] + d2);
    const s1 = line ? line[2] : '', s2 = line2 ? line2[3] : '';
    if (E['sub-1'].textContent !== s1) E['sub-1'].textContent = s1;
    if (E['sub-2'].textContent !== s2) E['sub-2'].textContent = s2;
    // skip intro: chapters say "Opening"
    const inOp = S.film === 'tidewater' && S.t > 4 && S.t < 88;
    if (inOp && !S.skipShown) { S.skipShown = true; E['skip-intro'].hidden = false; clearTimeout(skipTimer); skipTimer = setTimeout(() => E['skip-intro'].hidden = true, 8000); }
    if (!inOp) { if (!E['skip-intro'].hidden && S.t > 90) { E['skip-intro'].hidden = true; clearTimeout(skipTimer); } if (S.t > 92) S.skipShown = false; }
    // up next when the ending begins
    if (S.film === 'tidewater' && S.t > 2284 && !S.upnextShown && !S.upnextCancelled) showUpNext();
    // party faces ride the seek bar
    if (app.dataset.party === 'on') XEN.updateSeekFaces(S.t, S.dur);
    // FG dot
    if (E['fg-dot'].hidden !== !S.fg) E['fg-dot'].hidden = !S.fg;
  }

  /* ---------- actions ---------- */
  function setPlaying(v, quiet) {
    S.playing = v; app.dataset.playing = v;
    const b = $('#btn-play');
    b.innerHTML = icon(v ? 'pause' : 'play'); b.dataset.tip = v ? 'Pause' : 'Play'; b.setAttribute('aria-label', v ? 'Pause' : 'Play');
    if (!quiet) osd(v ? 'play' : 'pause', v ? 'Playing' : 'Paused');
    if (app.dataset.party === 'on' && !quiet) XEN.attribute('You', v ? 'resumed' : 'paused');
    poke();
  }
  function seek(t, label) {
    S.t = Math.max(0, Math.min(S.dur - .1, t));
    if (S.t < 88) S.skipShown = false;
    if (label !== false) osd(label?.ico || 'fwd10', label?.text || fmt(S.t) + ' · ' + chapterAt(S.t).name);
    if (S.t < 2280) { S.upnextShown = false; S.upnextCancelled = false; $('#upnext').hidden = true; }
    poke();
  }
  function seekBy(dx) { seek(S.t + dx, { ico: dx < 0 ? 'back10' : 'fwd10', text: (dx > 0 ? '+' : '−') + Math.abs(dx) + ' s · ' + fmt(S.t + dx) }); }
  function setVol(v, show = true) {
    S.vol = Math.max(0, Math.min(200, v)); S.muted = S.vol === 0 ? S.muted : false;
    const vi = $('#vol-input'); vi.value = S.vol; vi.style.setProperty('--control-value', S.vol); vi.style.setProperty('--attr-max', 200);
    vi.setAttribute('aria-valuetext', S.vol + '%' + (S.vol > 100 ? ', boosted' : ''));
    $('#vol-amp').hidden = S.vol <= 100;
    $('#btn-mute').innerHTML = icon(S.muted || S.vol === 0 ? 'mute' : S.vol < 50 ? 'volumeLow' : 'volume');
    if (show) osd(S.muted ? 'mute' : 'volume', `<span>${S.muted ? 'Muted' : S.vol + '%'}</span><span class="osd-meter${S.vol > 100 ? ' boost' : ''}"><span style="width:${S.vol / 2}%"></span></span>`, true);
  }
  function toggleMute() { S.muted = !S.muted; setVol(S.vol); }
  function setSpeed(v) {
    S.speed = Math.round(Math.max(.1, Math.min(8, v)) * 100) / 100;
    $('#speed-label').textContent = S.speed + '×';
    $('[data-menu="m-speed"]').setAttribute('aria-label', 'Speed, ' + S.speed + '×');
    osd('speed', S.speed + '× · pitch corrected');
    if (app.dataset.party === 'on') XEN.attribute('You', 'set speed to ' + S.speed + '×');
  }
  function frameStep(dir) { setPlaying(false, true); S.t += dir / 23.976; osd(dir > 0 ? 'frameFwd' : 'frameBack', `Frame ${Math.round(S.t * 23.976).toLocaleString()}`); }
  function abLoop() {
    const el = $('#seek-ab');
    if (!S.abA && !S.ab) { S.abA = S.t; el.hidden = false; el.style.insetInlineStart = S.t / S.dur * 100 + '%'; el.style.width = '3px'; osd('ab', 'Loop start · A ' + fmt(S.t)); }
    else if (S.abA != null && !S.ab) { const a = Math.min(S.abA, S.t), b = Math.max(S.abA, S.t); S.ab = [a, b]; S.abA = null; el.style.insetInlineStart = a / S.dur * 100 + '%'; el.style.width = (b - a) / S.dur * 100 + '%'; osd('ab', `Looping ${fmt(a)} – ${fmt(b)}`); }
    else { S.ab = null; S.abA = null; el.hidden = true; osd('ab', 'Loop off'); }
  }

  /* ---------- OSD center ---------- */
  function osd(ico, html, raw) {
    const o = $('#osd-center');
    o.innerHTML = icon(ico) + (raw ? html : `<span>${UI.esc(html)}</span>`);
    o.classList.remove('show'); void o.offsetWidth; o.classList.add('show');
    clearTimeout(osdTimer); osdTimer = setTimeout(() => o.classList.remove('show'), 1100);
  }

  /* ---------- idle / cursor auto-hide ---------- */
  function poke() {
    app.dataset.idle = 'false'; clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!stage.matches(':has(.osc:hover)')) app.dataset.idle = 'true'; }, 2600);
  }
  stage.addEventListener('pointermove', poke);
  stage.addEventListener('pointerdown', poke);

  /* ---------- seek bar interactions ---------- */
  const seekEl = $('#seek'), si = $('#seek-input');
  si.max = S.dur;
  si.addEventListener('input', () => { S.t = +si.value; $('#seek-fill').style.width = S.t / S.dur * 100 + '%'; });
  si.addEventListener('pointerdown', () => si._drag = true);
  si.addEventListener('pointerup', () => { si._drag = false; seek(+si.value); if (app.dataset.party === 'on') XEN.attribute('You', 'jumped to ' + fmt(S.t)); });
  si.addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) { e.stopPropagation(); } });
  si.addEventListener('change', () => seek(+si.value, false));
  seekEl.addEventListener('pointermove', e => {
    const r = seekEl.getBoundingClientRect();
    const k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const t = (document.dir === 'rtl' ? 1 - k : k) * S.dur;
    seekEl.classList.add('hovering');
    const hv = $('#seek-hover');
    hv.style.left = Math.max(100, Math.min(r.width - 100, k * r.width)) + 'px';
    $('#sh-time').textContent = fmt(t); $('#sh-chapter').textContent = chapterAt(t).name;
    const c = $('#sh-canvas'); SCENE.draw(c.getContext('2d'), c.width, c.height, t, { film: S.film, hue: S.hue });
  });
  seekEl.addEventListener('pointerleave', () => seekEl.classList.remove('hovering'));
  seekEl.addEventListener('wheel', e => { e.preventDefault(); seekBy((e.deltaY > 0 ? -1 : 1) * (e.shiftKey ? 1 : 5)); }, { passive: false });
  $('#vol').addEventListener('wheel', e => { e.preventDefault(); setVol(S.vol + (e.deltaY > 0 ? -1 : 1) * (e.shiftKey ? 1 : 5)); }, { passive: false });
  $('#vol-input').addEventListener('input', e => setVol(+e.target.value));

  /* single click pauses, double click fullscreen (configurable) */
  let clickT = 0;
  $('#video').parentElement.addEventListener('click', e => {
    if (app.dataset.view !== 'player' || e.target.closest('.osc, .topbar, .upnext, .skip-intro, .info-panel, .fps, .waiting, .cmp-handle, .enhance')) return;
    clearTimeout(clickT);
    clickT = setTimeout(() => setPlaying(!S.playing), 220);
  });
  stage.addEventListener('dblclick', e => { if (e.target.closest('.osc, .dock')) return; clearTimeout(clickT); fullscreen(); });

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {});
  }
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    $('#btn-full').innerHTML = icon(on ? 'unfull' : 'full');
    $('#btn-full').setAttribute('aria-label', on ? 'Exit fullscreen' : 'Fullscreen');
    $('#btn-full').dataset.tip = on ? 'Exit fullscreen' : 'Fullscreen';
  });

  /* ---------- A/B compare divider ---------- */
  const handle = $('#cmp-handle');
  handle.addEventListener('pointerdown', e => {
    handle.setPointerCapture(e.pointerId);
    const move = ev => { const r = stage.getBoundingClientRect(); S.split = Math.max(.05, Math.min(.95, (ev.clientX - r.left) / r.width)); $('#compare').style.setProperty('--split', S.split * 100 + '%'); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', () => handle.removeEventListener('pointermove', move), { once: true });
  });
  handle.tabIndex = 0; handle.setAttribute('role', 'slider'); handle.setAttribute('aria-label', 'Comparison divider'); handle.setAttribute('aria-valuemin', 5); handle.setAttribute('aria-valuemax', 95);
  handle.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); S.split = Math.max(.05, Math.min(.95, S.split + (e.key === 'ArrowLeft' ? -.05 : .05))); $('#compare').style.setProperty('--split', S.split * 100 + '%'); handle.setAttribute('aria-valuenow', Math.round(S.split * 100)); }
  });
  function compare(on = !S.compare) {
    S.compare = on; $('#compare').hidden = !on; $('#video').setAttribute('aria-hidden', 'true');
    osd('split', on ? 'Compare: original | upscaled' : 'Compare off');
  }

  /* ---------- skip intro / up next / end ---------- */
  function skipIntro() { seek(92, { ico: 'fwd10', text: 'Skipped opening · Part A' }); $('#skip-intro').hidden = true; if (app.dataset.party === 'on') XEN.attribute('You', 'skipped the opening'); }
  let unTimer = 0;
  function showUpNext() {
    S.upnextShown = true; const u = $('#upnext'); u.hidden = false;
    const c = document.createElement('canvas'); $('#un-thumb').replaceChildren(c); SCENE.still(c, 1400, { hue: 20 });
    let n = 5; $('#un-count').textContent = n;
    clearInterval(unTimer); unTimer = setInterval(() => { n--; $('#un-count').textContent = Math.max(0, n); if (n <= 0) { clearInterval(unTimer); if (!u.hidden) nextEpisode(); } }, 1000);
  }
  function cancelUpNext() { clearInterval(unTimer); $('#upnext').hidden = true; S.upnextCancelled = true; toast({ text: 'Auto-play off for this episode. Next: Harbour Lights.', ico: 'info', ms: 3500 }); }
  function nextEpisode() {
    clearInterval(unTimer); $('#upnext').hidden = true;
    load({ title: 'Tidewater', sub: 'S01E06 · Harbour Lights', t: 0, hue: 20 });
    toast({ html: 'Playing <b>S01E06</b>. Kept Japanese audio and English + Japanese subtitles from last episode.', ico: 'check', ms: 5000, key: 'track' });
    PANELS?.markCurrent?.(6);
  }
  function onEnd() { if (!S.upnextCancelled) nextEpisode(); }

  /* ---------- loading media ---------- */
  function load(m) {
    Object.assign(S, { film: m.film || 'tidewater', title: m.title, sub: m.sub, t: m.t ?? 0, hue: m.hue ?? 190, upnextShown: false, upnextCancelled: false, skipShown: false, ab: null, abA: null, buffered: (m.t ?? 0) + 200 });
    $('#seek-ab').hidden = true;
    $('#now-title').textContent = m.title; $('#now-sub').firstChild.textContent = m.sub + ' · ';
    $('#tb-title').innerHTML = `<b>${UI.esc(m.title)}</b> · ${UI.esc(m.sub)}`;
    document.title = m.title + ' — Xen';
    $('#audio-only').hidden = S.film !== 'audio';
    app.dataset.view = 'player';
    setPlaying(true, true); poke();
  }

  /* ---------- FPS / performance overlay (§9.4) ---------- */
  const fpsEl = $('#fps');
  const graph = { frames: [], canvas: null };
  function cycleFps() {
    S.fps = (S.fps + 1) % 4; fpsEl.hidden = S.fps === 0;
    osd('gauge', ['Performance overlay off', 'Overlay: minimal', 'Overlay: standard', 'Overlay: detailed'][S.fps]);
    renderFps(true);
  }
  function renderFps(force) {
    if (S.fps === 0 || app.dataset.view !== 'player') return;
    const fg = S.fg && S.playing;
    const out = fg ? 59.94 : 23.976, drops = S.stats.drops;
    const jitter = (Math.random() - .5) * .04;
    const cls = drops > 2 ? 'drop' : 'good';
    const main = `<div class="f-main">${S.film === 'tidewater' ? '23.976' : '29.97'} fps → <b class="${cls}">${(out + jitter).toFixed(2)} fps</b> ${fg ? `<span>(2.5×, FG ${S.fgTier} on)</span>` : '<span>(FG off)</span>'}</div>`;
    if (S.fps === 1) { fpsEl.innerHTML = main; return; }
    const gen = Math.round(S.stats.gen), real = Math.round(S.stats.real);
    let html = main + `<dl class="f-grid">
      <dt>Dropped</dt><dd class="${drops ? 'near' : 'good'}">${drops} total · 0.0/s</dd>
      <dt>Frame time</dt><dd>16.7 ms · 1% low 18.9 · worst 22.4</dd>
      <dt>Decoder</dt><dd>NVDEC · hardware · HEVC Main10</dd>
      <dt>Upscaler</dt><dd>${S.upscale === 'off' ? 'Off' : 'FSRCNNX ×2'} · 720p → 1440p</dd></dl>`;
    if (S.fps === 3) {
      html += `<div class="f-sec"><h4>Frame generation</h4><dl class="f-grid">
        <dt>Status</dt><dd><span class="fg-badge${fg ? '' : ' paused'}">${fg ? 'FG ON' : S.playing ? 'FG OFF' : 'FG PAUSED'}</span> ${fg ? '' : S.playing ? '' : '· paused with playback'}</dd>
        <dt>Tier · model</dt><dd>${S.fgTier} shader flow v2 · Quality</dd>
        <dt>Flow scale</dt><dd>75% · search 24 px</dd>
        <dt>Cost</dt><dd>4.1 ms · queue 3 · +38 ms latency (audio delayed to match)</dd>
        <dt>Frames</dt><dd>${real.toLocaleString()} real · ${gen.toLocaleString()} generated (${fg ? '60' : '0'}%)</dd></dl></div>
        <div class="f-sec"><h4>Display · video</h4><dl class="f-grid">
        <dt>Refresh</dt><dd>59.94 Hz · display-resample · auto-switched</dd>
        <dt>Picture</dt><dd>SDR · BT.709 · 3.8 Mbps</dd></dl></div>
        <div class="f-sec"><h4>Resources</h4><dl class="f-grid">
        <dt>GPU</dt><dd class="good">41% · VRAM 2.1 / 8 GB · 63 °C</dd>
        <dt>CPU · RAM</dt><dd>6% · 182 MB</dd>
        ${app.dataset.party === 'on' ? '<dt>Xen</dt><dd>offset +18 ms · ping 24 ms</dd>' : ''}</dl></div>
        <div class="f-sec"><h4>Frame pacing (last 4 s)</h4><canvas id="fps-graph" aria-label="Frame pacing graph: steady around 16.7 milliseconds"></canvas></div>`;
    }
    fpsEl.innerHTML = html;
    graph.canvas = $('#fps-graph');
  }
  function drawStatsGraph(now) {
    if (S.fps !== 3 || !graph.canvas) return;
    graph.frames.push(16.7 + (Math.random() - .5) * 1.6 + (Math.random() < .01 ? 5 : 0)); if (graph.frames.length > 240) graph.frames.shift();
    const c = graph.canvas; sizeCanvas(c, 2); const g = c.getContext('2d'), w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.strokeStyle = '#6EDC9A'; g.lineWidth = 1.5; g.beginPath();
    graph.frames.forEach((f, i) => { const x = i / 239 * w, y = h - (f / 33.4) * h; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  }

  /* ---------- info panel (§4 key I) ---------- */
  function info(show = $('#info-panel').hidden) {
    const p = $('#info-panel'); p.hidden = !show; if (!show) return;
    p.innerHTML = `<h2 id="info-h">[Kelp] Tidewater - 05 (1080p HEVC 10bit) [A1B2C3].mkv</h2>
      <p style="color:var(--osd-muted);font-size:var(--fs-xs)">D:\\Series\\Tidewater\\Season 1\\</p>
      <dl><dt>Container</dt><dd>Matroska · 1.21 GB</dd><dt>Video</dt><dd>HEVC Main10 · 1280×720 · 23.976 fps · 3.8 Mbps</dd>
      <dt>Color</dt><dd>BT.709 · limited · SDR</dd><dt>Audio</dt><dd>1 · Japanese · Opus 5.1 (default)<br>2 · English · AAC 2.0</dd>
      <dt>Subtitles</dt><dd>1 · English · ASS (embedded fonts)<br>2 · Japanese · SRT (external .ja.srt)</dd><dt>Chapters</dt><dd>5 · Opening, Part A, Part B, Ending, Preview</dd></dl>
      <div class="ip-actions"><button class="btn btn-sm" data-cmd="copy-path">${icon('copy')}Copy path</button><button class="btn btn-sm" data-cmd="copy-time">${icon('clock')}Copy timestamp</button><button class="btn btn-sm" data-cmd="reveal">${icon('folder')}Show in folder</button></div>`;
  }

  /* ---------- screenshot ---------- */
  function screenshot() {
    SOUND.play('shot');
    const flash = document.createElement('div'); flash.style.cssText = 'position:absolute;inset:0;background:#fff;opacity:.35;pointer-events:none;z-index:9;transition:opacity .3s';
    if (!UI.reduceMotion()) { stage.append(flash); requestAnimationFrame(() => { flash.style.opacity = 0; setTimeout(() => flash.remove(), 320); }); }
    toast({ html: `Screenshot saved · <b>Tidewater_S01E05_${fmt(S.t).replace(/:/g, '-')}.png</b> (with subtitles)`, ico: 'camera', actions: [{ label: 'Copy' }, { label: 'Show in folder' }], ms: 5000, key: 'shot' });
  }

  buildChapters(); setVol(80, false); requestAnimationFrame(tick);
  new ResizeObserver(() => drawFilm()).observe(stage);

  return { S, load, setPlaying, seek, seekBy, setVol, toggleMute, setSpeed, frameStep, abLoop, osd, poke, fullscreen, compare, skipIntro, cancelUpNext, nextEpisode, showUpNext, cycleFps, renderFps, info, screenshot, chapterAt };
})();
