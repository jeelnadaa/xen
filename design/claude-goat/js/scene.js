/* Code-built "films": original animated scenes drawn on canvas.
   SCENE.draw(ctx, w, h, t, opts) — t in seconds of media time; opts.film picks the film, opts.hue tints episodes. */
window.SCENE = (() => {
  const TAU = Math.PI * 2;
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(1234567);
  const stars = Array.from({ length: 140 }, () => [rnd(), rnd() * .55, rnd() * 1.2 + .3, rnd() * TAU]);
  const lerp = (a, b, k) => a + (b - a) * k;
  const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

  function sky(ctx, w, h, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  function ridge(ctx, w, h, base, amp, seed, color, freq = 3) {
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 60) {
      const k = x / w;
      const y = base + Math.sin(k * freq * TAU + seed) * amp * .5 + Math.sin(k * freq * 2.7 * TAU + seed * 2) * amp * .25 + Math.sin(k * 13 + seed) * amp * .1;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  }

  /* ---------- Tidewater · Part A: night lake, moon, pier, lantern ---------- */
  function lake(ctx, w, h, t, hue) {
    const H = hue ?? 190;
    sky(ctx, w, h, [[0, hsl(H + 15, 55, 7)], [.45, hsl(H, 45, 18)], [.62, hsl(H - 10, 40, 24)], [1, hsl(H, 50, 6)]]);
    stars.forEach(([x, y, r, p]) => { ctx.fillStyle = `rgba(230,245,242,${.35 + .35 * Math.sin(t * 1.3 + p)})`; ctx.fillRect(x * w, y * h * .9, r * w / 900, r * w / 900); });
    const mx = w * .68, my = h * .24, mr = h * .075;
    const halo = ctx.createRadialGradient(mx, my, mr * .6, mx, my, mr * 5);
    halo.addColorStop(0, 'rgba(220,245,240,.35)'); halo.addColorStop(1, 'rgba(220,245,240,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h * .62);
    ctx.fillStyle = '#EAF6F2'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
    ridge(ctx, w, h, h * .54, h * .12, 1.3, hsl(H, 35, 12));
    ridge(ctx, w, h, h * .585, h * .06, 4.1, hsl(H, 40, 9), 5);
    const wy = h * .62;
    const water = ctx.createLinearGradient(0, wy, 0, h);
    water.addColorStop(0, hsl(H, 45, 14)); water.addColorStop(1, hsl(H + 10, 55, 4));
    ctx.fillStyle = water; ctx.fillRect(0, wy, w, h - wy);
    // moon reflection shimmer
    for (let i = 0; i < 26; i++) {
      const yy = wy + 6 + i * (h - wy) / 30;
      const ww = (mr * 1.6) * (1 - i / 40) * (0.6 + 0.4 * Math.sin(t * 2.1 + i * 1.7));
      ctx.fillStyle = `rgba(220,245,240,${.5 - i / 60})`;
      ctx.fillRect(mx - ww / 2 + Math.sin(t * 1.4 + i) * 6, yy, ww, Math.max(1.5, h / 360));
    }
    // second light: harbour lamp (warm) far left
    const lx = w * .18, ly = h * .56;
    const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, h * .05);
    lg.addColorStop(0, 'rgba(255,190,140,.95)'); lg.addColorStop(1, 'rgba(255,190,140,0)');
    ctx.fillStyle = lg; ctx.fillRect(lx - h * .06, ly - h * .06, h * .12, h * .12);
    for (let i = 0; i < 12; i++) { ctx.fillStyle = `rgba(255,170,120,${.35 - i / 40})`; ctx.fillRect(lx - 6 + Math.sin(t * 1.8 + i) * 3, wy + 8 + i * 9 * h / 500, 12 - i * .6, 2); }
    // pier
    ctx.fillStyle = hsl(H, 30, 4);
    const py = h * .8;
    ctx.fillRect(w * .3, py, w * .34, h * .018);
    for (let i = 0; i < 6; i++) ctx.fillRect(w * .31 + i * w * .064, py, w * .006, h * .2);
    // figure + lantern
    const fx = w * .53;
    ctx.beginPath(); ctx.arc(fx, py - h * .085, h * .016, 0, TAU); ctx.fill();
    ctx.fillRect(fx - h * .012, py - h * .07, h * .024, h * .07);
    const lan = .75 + .25 * Math.sin(t * 6) * Math.sin(t * 2.3);
    const lgl = ctx.createRadialGradient(fx + h * .03, py - h * .03, 0, fx + h * .03, py - h * .03, h * .07);
    lgl.addColorStop(0, `rgba(255,200,140,${lan})`); lgl.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = lgl; ctx.fillRect(fx - h * .05, py - h * .11, h * .16, h * .16);
    ctx.fillStyle = '#FFD9A3'; ctx.fillRect(fx + h * .024, py - h * .04, h * .012, h * .016);
    // drifting ripples
    ctx.strokeStyle = 'rgba(200,235,230,.18)'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const r = ((t * 18 + i * 40) % 120) * w / 900;
      ctx.beginPath(); ctx.ellipse(fx + h * .03, py + h * .03, r, r * .22, 0, 0, TAU); ctx.globalAlpha = 1 - r / (120 * w / 900); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  /* ---------- Part B: harbour at dusk, boats bobbing, lighthouse beam ---------- */
  function harbour(ctx, w, h, t, hue) {
    const H = (hue ?? 190) - 170;
    sky(ctx, w, h, [[0, hsl(250 + H, 35, 18)], [.4, hsl(330 + H, 45, 42)], [.6, hsl(20 + H, 80, 62)], [.62, hsl(20, 40, 30)], [1, hsl(220, 40, 8)]]);
    const sx = w * .3, sy = h * .58;
    ctx.fillStyle = 'rgba(255,214,160,.9)'; ctx.beginPath(); ctx.arc(sx, sy, h * .07, Math.PI, 0); ctx.fill();
    ridge(ctx, w, h, h * .56, h * .05, 2.2, hsl(260, 25, 22), 2);
    ctx.fillStyle = hsl(225, 40, 12); ctx.fillRect(0, h * .6, w, h * .4);
    for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(255,190,150,${.3 - i / 70})`; ctx.fillRect(sx - 40 + Math.sin(t + i) * 5, h * .61 + i * h / 70, 80 - i * 3, 2); }
    // lighthouse
    const lx = w * .82, base = h * .6;
    ctx.fillStyle = '#E9E2D6'; ctx.beginPath(); ctx.moveTo(lx - w * .018, base); ctx.lineTo(lx - w * .011, base - h * .26); ctx.lineTo(lx + w * .011, base - h * .26); ctx.lineTo(lx + w * .018, base); ctx.fill();
    ctx.fillStyle = '#B4482D'; ctx.fillRect(lx - w * .014, base - h * .16, w * .028, h * .03);
    const a = (t * .9) % TAU;
    ctx.save(); ctx.translate(lx, base - h * .27); ctx.rotate(Math.sin(a) * .9 + Math.PI);
    const beam = ctx.createLinearGradient(0, 0, 0, w * .7); beam.addColorStop(0, 'rgba(255,240,200,.55)'); beam.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-w * .06, w * .7); ctx.lineTo(w * .06, w * .7); ctx.fill(); ctx.restore();
    // boats
    for (let i = 0; i < 4; i++) {
      const bx = w * (.12 + i * .17) + Math.sin(t * .2 + i) * 8, by = h * (.7 + (i % 2) * .08) + Math.sin(t * 1.6 + i * 2) * h * .008;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(t * 1.3 + i) * .04);
      ctx.fillStyle = '#0d1418'; ctx.beginPath(); ctx.moveTo(-w * .05, 0); ctx.lineTo(w * .05, 0); ctx.lineTo(w * .035, h * .03); ctx.lineTo(-w * .035, h * .03); ctx.fill();
      ctx.fillRect(-1.5, -h * .12, 3, h * .12);
      ctx.fillStyle = i % 2 ? '#ED8063' : '#F6FAFC'; ctx.beginPath(); ctx.moveTo(2, -h * .115); ctx.lineTo(w * .035, -h * .01); ctx.lineTo(2, -h * .01); ctx.fill();
      ctx.fillStyle = 'rgba(255,210,150,.9)'; ctx.fillRect(-w * .02, h * .006, 4, 3);
      ctx.restore();
    }
  }

  /* ---------- Opening: kinetic title over wave lines ---------- */
  function opening(ctx, w, h, t) {
    ctx.fillStyle = '#081418'; ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = Math.max(1, w / 700);
    for (let j = 0; j < 22; j++) {
      ctx.strokeStyle = j % 5 === 0 ? 'rgba(237,128,99,.6)' : `rgba(79,209,197,${.12 + j / 60})`;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) { const y = h * (.15 + j * .035) + Math.sin(x / w * 7 + t * .9 + j * .4) * h * .02 * (1 + j / 10); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    const k = Math.min(1, t / 6);
    ctx.fillStyle = '#F6FAFC'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${h * .2}px "Mozilla Headline", sans-serif`;
    ctx.globalAlpha = k; ctx.fillText('TIDEWATER', w / 2, h * .5 + (1 - k) * 20); ctx.globalAlpha = 1;
    ctx.font = `600 ${h * .035}px Satoshi, sans-serif`; ctx.fillStyle = '#9EE5DD';
    ctx.globalAlpha = Math.max(0, Math.min(1, (t - 3) / 3)); ctx.fillText('Episode 5 · The Long Reflection', w / 2, h * .67); ctx.globalAlpha = 1;
  }

  /* ---------- Ending: credits over drifting waves ---------- */
  function ending(ctx, w, h, t) {
    ctx.fillStyle = '#07090b'; ctx.fillRect(0, 0, w, h);
    lake(ctx, w * .45, h, t, 200);
    ctx.fillStyle = 'rgba(7,9,11,.55)'; ctx.fillRect(0, 0, w * .45, h);
    const lines = ['TIDEWATER', '', 'Episode 5', 'The Long Reflection', '', 'Ending theme', '“Low Tide”', '', 'Original scenes built in code', 'for the Xen design prototype', '', 'Next: Harbour Lights'];
    ctx.textAlign = 'center'; ctx.fillStyle = '#F6FAFC';
    lines.forEach((l, i) => { const y = h * .16 - ((t * 18) % (h * .9)) + i * h * .065; ctx.font = `${i === 0 ? 700 : 500} ${h * (i === 0 ? .06 : .032)}px ${i === 0 ? '"Mozilla Headline"' : 'Satoshi'}, sans-serif`; if (y > h * .06 && y < h * .7) ctx.fillText(l, w * .72, y); });
  }

  /* ---------- other films ---------- */
  function diner(ctx, w, h, t) {
    sky(ctx, w, h, [[0, '#05030f'], [.7, '#1a0f33'], [1, '#2a1240']]);
    stars.forEach(([x, y, r]) => { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x * w, y * h, r, r); });
    ctx.fillStyle = '#3b8bd9'; ctx.beginPath(); ctx.arc(w * .85, h * 1.25, h * .7, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(w * .42, h * .5 + Math.sin(t * .6) * h * .02); ctx.rotate(Math.sin(t * .3) * .05);
    ctx.fillStyle = '#e9e2d6'; ctx.fillRect(-w * .2, -h * .1, w * .4, h * .2);
    ctx.fillStyle = '#ED8063'; ctx.fillRect(-w * .2, -h * .02, w * .4, h * .03);
    ctx.fillStyle = '#ffd27a';
    for (let i = 0; i < 6; i++) ctx.fillRect(-w * .18 + i * w * .062, -h * .075, w * .045, h * .045);
    ctx.fillStyle = '#ff6fae'; ctx.font = `700 ${h * .05}px "Mozilla Headline"`; ctx.textAlign = 'center'; ctx.fillText('DINER', 0, h * .17);
    ctx.restore();
  }
  function lanterns(ctx, w, h, t) {
    sky(ctx, w, h, [[0, '#120a1a'], [1, '#3a1d22']]);
    for (let i = 0; i < 40; i++) {
      const x = (i * 97 % 100) / 100 * w, y = h - ((t * (10 + i % 7 * 4) + i * 53) % (h + 80));
      const g = ctx.createRadialGradient(x, y, 0, x, y, h * .05); g.addColorStop(0, 'rgba(255,190,110,.9)'); g.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = g; ctx.fillRect(x - h * .05, y - h * .05, h * .1, h * .1);
      ctx.fillStyle = '#ffcf8a'; ctx.fillRect(x - 3, y - 4, 6, 8);
    }
    ctx.fillStyle = '#0a0608'; ridge(ctx, w, h, h * .85, h * .05, 3, '#0a0608', 4);
  }
  function audio(ctx, w, h, t) {
    sky(ctx, w, h, [[0, '#0b2124'], [1, '#05080a']]);
    ctx.strokeStyle = '#4FD1C5'; ctx.lineWidth = 2;
    for (let j = 0; j < 3; j++) { ctx.beginPath(); for (let x = 0; x <= w; x += 4) { const y = h / 2 + Math.sin(x / 30 + t * 3 + j) * h * .12 * Math.sin(x / w * Math.PI); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.globalAlpha = .4 + j * .2; ctx.stroke(); }
    ctx.globalAlpha = 1;
  }

  function preview(ctx, w, h, t) { harbour(ctx, w, h, t + 40, 205); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `700 ${h * .07}px "Mozilla Headline"`; ctx.fillText('NEXT · HARBOUR LIGHTS', w / 2, h * .5); }

  function draw(ctx, w, h, t, opts = {}) {
    const film = opts.film || 'tidewater';
    ctx.save();
    if (film === 'diner') diner(ctx, w, h, t);
    else if (film === 'lanterns') lanterns(ctx, w, h, t);
    else if (film === 'audio') audio(ctx, w, h, t);
    else if (t < 92) opening(ctx, w, h, t);
    else if (t < 1180) lake(ctx, w, h, t, opts.hue);
    else if (t < 2280) harbour(ctx, w, h, t, opts.hue);
    else if (t < 2402) ending(ctx, w, h, t - 2280);
    else preview(ctx, w, h, t - 2402);
    ctx.restore();
  }

  /* render a still into a canvas element (thumbnails) */
  function still(canvas, t, opts) {
    const r = Math.min(2, devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(w * r); canvas.height = Math.round(h * r);
    draw(canvas.getContext('2d'), canvas.width, canvas.height, t, opts);
  }

  /* ambient caustics for the home screen (Nightswim signature) */
  function caustics(canvas) {
    const ctx = canvas.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0, t0 = performance.now(), isDark = true, accent = '#4FD1C5';
    const visible = () => !document.hidden && canvas.getClientRects().length > 0 && document.getElementById('app')?.dataset.view !== 'player';
    function readTheme() {   /* computed styles are read once per theme change, not per frame */
      const scheme = document.querySelector('meta[name=color-scheme]').content;
      isDark = scheme === 'dark' || (scheme === 'light dark' && matchMedia('(prefers-color-scheme: dark)').matches) || !!document.documentElement.dataset.contrast;
      accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#4FD1C5';
    }
    function frame(now) {
      raf = 0;
      const r = Math.min(1.5, devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = 1.2 * r;
      for (let j = 0; j < 9; j++) {
        ctx.strokeStyle = accent; ctx.globalAlpha = (isDark ? .13 : .1) + (j % 3) * .02;
        ctx.beginPath();
        for (let x = -20; x <= canvas.width + 20; x += 14 * r) {
          const y = canvas.height * (.12 + j * .1) + Math.sin(x / (canvas.width * .22) + t * .25 + j) * canvas.height * .035 + Math.sin(x / (canvas.width * .09) - t * .4 + j * 2) * canvas.height * .012;
          x <= -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!reduce.matches && visible()) raf = requestAnimationFrame(frame);
    }
    /* exactly one loop at a time: cancel any pending frame before (re)starting */
    function restart() { readTheme(); cancelAnimationFrame(raf); raf = 0; if (visible() || reduce.matches) frame(performance.now()); }
    restart();
    reduce.addEventListener('change', restart);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', restart);
    document.addEventListener('visibilitychange', restart);
    return { redraw: restart };
  }

  return { draw, still, caustics };
})();
