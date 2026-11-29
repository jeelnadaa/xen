/* Dock panels: playlist, subtitles (style · two-point sync · find · tools), picture (enhance) panel. */
window.PANELS = (() => {
  const { $, $$, fmt, esc, toast, announce } = UI;
  const P = PLAYER, S = P.S, D = DATA;

  /* ======================= PLAYLIST (§5) ======================= */
  const list = $('#playlist');
  function renderPlaylist() {
    list.innerHTML = D.episodes.map((e, i) => e.gap ? `<li class="pl-gap" role="note">${icon('warn')}Episode ${e.gap} is missing from this folder. <button class="btn btn-ghost btn-sm" data-cmd="find-missing">Locate…</button></li>` : `
      <li class="pl-item${e.current ? ' is-current' : ''}" tabindex="0" draggable="true" data-i="${i}" aria-label="Episode ${e.n}, ${esc(e.title)}, ${e.state === 'watched' ? 'watched' : e.state === 'partial' ? Math.round(e.p * 100) + '% watched' : 'unwatched'}${e.current ? ', now playing' : ''}">
        <span class="pl-grip" aria-hidden="true">${icon('grip')}</span>
        <span class="pl-thumb"><canvas data-t="${600 + e.n * 97}" data-hue="${e.hue}"></canvas><span class="dur">${fmt(e.dur)}</span>${e.p ? `<span class="card-prog"><span style="--p:${e.p * 100}%"></span></span>` : ''}</span>
        <span class="pl-text"><span class="pl-ep">S01E${String(e.n).padStart(2, '0')}</span><span class="pl-name">${esc(e.title)}</span>
          <span class="pl-state ${e.state}">${e.state === 'watched' ? icon('check') + 'Watched' : e.state === 'partial' ? `${icon('clock')}${fmt(e.dur * (1 - e.p))} left` : 'Unwatched'}</span></span>
        <button class="icon-btn pl-more" data-menu="m-plitem" aria-haspopup="menu" aria-label="More for episode ${e.n}" data-tip="Play next, remove, mark watched">${icon('more')}</button>
      </li>`).join('');
    $$('canvas', list).forEach(c => SCENE.still(c, +c.dataset.t, { hue: +c.dataset.hue }));
  }
  function markCurrent(n) { D.episodes.forEach(e => { if (e.n) { e.current = e.n === n; if (e.n === n - 1) { e.state = 'watched'; e.p = 1; } } }); renderPlaylist(); }

  /* drag to reorder: move real DOM nodes (MWG drag-and-drop) + keyboard alternative */
  let dragEl = null;
  list.addEventListener('dragstart', e => { dragEl = e.target.closest('.pl-item'); if (!dragEl) return; dragEl.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragEl.dataset.i); });
  list.addEventListener('dragover', e => {
    if (!dragEl) return; e.preventDefault();
    const over = e.target.closest('.pl-item, .pl-gap'); $$('.drop-before', list).forEach(x => x.classList.remove('drop-before'));
    if (over && over !== dragEl) over.classList.add('drop-before');
  });
  list.addEventListener('drop', e => {
    e.preventDefault(); const over = e.target.closest('.pl-item, .pl-gap');
    $$('.drop-before', list).forEach(x => x.classList.remove('drop-before'));
    if (over && dragEl && over !== dragEl) moveTo(dragEl, over);
  });
  list.addEventListener('dragend', () => { dragEl?.classList.remove('dragging'); dragEl = null; });
  list.addEventListener('keydown', e => {
    const it = e.target.closest('.pl-item'); if (!it) return;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const sib = e.key === 'ArrowUp' ? it.previousElementSibling : it.nextElementSibling?.nextElementSibling;
      if (e.key === 'ArrowDown' && !it.nextElementSibling) return;
      moveTo(it, sib, true); it.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const items = $$('.pl-item', list); const i = items.indexOf(it); items[e.key === 'ArrowDown' ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1)].focus();
    } else if (e.key === 'Enter') { playItem(it); }
  });
  list.addEventListener('dblclick', e => { const it = e.target.closest('.pl-item'); if (it) playItem(it); });
  function moveTo(el, before, kb) {
    const doMove = () => { before ? list.insertBefore(el, before) : list.append(el); if (kb) el.focus(); };
    if (document.startViewTransition && !UI.reduceMotion()) {
      $$('.pl-item', list).forEach((x, i) => x.style.viewTransitionName = 'pl' + x.dataset.i);
      document.startViewTransition(doMove).finished.then(() => $$('.pl-item', list).forEach(x => x.style.viewTransitionName = ''));
    } else doMove();
    const pos = $$('.pl-item', list).indexOf(el) + 1;
    announce(`Moved to position ${pos} of ${$$('.pl-item', list).length}`);
    if (!kb) toast({ text: 'Order saved for this folder. Xen will remember it.', ico: 'check', ms: 2500, key: 'order' });
  }
  function playItem(it) {
    const e = D.episodes[+it.dataset.i];
    P.load({ title: 'Tidewater', sub: `S01E${String(e.n).padStart(2, '0')} · ${e.title}`, t: e.state === 'partial' ? e.dur * e.p : 0, hue: e.hue });
    markCurrent(e.n);
  }

  /* ======================= SUBTITLES (§7) ======================= */
  const style = { font: 'Satoshi', size: 26, color: '#FFFFFF', outline: 3, box: false, pos: 'bottom', override: 'Partial', preset: 'Default' };
  function applySubStyle() {
    const L = $('#subs-layer');
    const v = { '--sub-size': style.size + 'px', '--sub-color': style.color, '--sub-outline': style.outline + 'px', '--sub-box': style.box ? 'rgb(0 0 0 / .62)' : 'transparent', '--sub-font': style.font === 'Satoshi' ? 'var(--font-ui)' : style.font === 'Serif' ? 'Georgia, serif' : 'var(--font-display)' };
    Object.entries(v).forEach(([k, x]) => { L.style.setProperty(k, x); $('#sp-style .sub-preview')?.style.setProperty(k, x); });
    $('#stage').classList.toggle('sub-pos-top', style.pos === 'top');
  }
  function renderStyle() {
    $('#sp-style').innerHTML = `
      <div class="sub-preview"><canvas></canvas><p class="sub">You came back for the lantern.</p></div>
      <div class="track-row">
        <label class="field"><span>Primary (bottom)</span><select id="sub-p"><option>English · ASS · embedded</option><option>English SDH · SRT</option><option>Japanese · SRT</option><option>Off</option></select></label>
        <label class="sw"><input type="checkbox" switch id="sub-p-on" ${S.subOn ? 'checked' : ''}><span class="sr">Show primary subtitles</span></label>
      </div>
      <div class="track-row">
        <label class="field"><span>Secondary (top)</span><select id="sub-s"><option>Japanese · SRT · .ja.srt</option><option>English · ASS</option><option>Off</option></select></label>
        <label class="sw"><input type="checkbox" switch id="sub-s-on" ${S.sub2On ? 'checked' : ''}><span class="sr">Show secondary subtitles</span></label>
      </div>
      <div><h3>Delay</h3>
        <div class="field"><span>Primary</span><div class="delay"><button class="icon-btn" data-cmd="sub-delay -100" aria-label="Primary subtitles 100 ms earlier" data-tip="100 ms earlier" data-keys="Ctrl ←">${icon('minus')}</button><output id="d1" aria-live="polite">${S.subDelay} ms</output><button class="icon-btn" data-cmd="sub-delay 100" aria-label="Primary subtitles 100 ms later" data-tip="100 ms later" data-keys="Ctrl →">${icon('plus')}</button></div></div>
        <div class="field" style="margin-top:8px"><span>Secondary</span><div class="delay"><button class="icon-btn" data-cmd="sub2-delay -100" aria-label="Secondary subtitles 100 ms earlier">${icon('minus')}</button><output id="d2" aria-live="polite">${S.sub2Delay} ms</output><button class="icon-btn" data-cmd="sub2-delay 100" aria-label="Secondary subtitles 100 ms later">${icon('plus')}</button></div></div>
        <p class="enh-help" style="margin-top:6px">Steps: 100 ms · Alt for 10 ms · Shift for 1 s. Saved for this series. <button class="btn btn-ghost btn-sm" data-cmd="sub-delay-reset">${icon('reset')}Reset</button></p>
      </div>
      <div><h3>Presets</h3><div class="chips" role="group" aria-label="Style presets">${['Default', 'Large & boxed', 'Learner · dual', 'Cinema yellow'].map(p => `<button class="chip" aria-pressed="${p === style.preset}" data-preset="${p}">${p}</button>`).join('')}</div>
        <label class="sw" style="margin-top:10px"><input type="checkbox" switch checked><span>Use this preset for every Tidewater episode</span></label></div>
      <div class="style-grid">
        <label class="field"><span>Font</span><select id="sub-font"><option>Satoshi</option><option>Mozilla Headline</option><option>Serif</option></select></label>
        <label class="field"><span>Position</span><select id="sub-pos"><option value="bottom">Bottom</option><option value="top">Top</option></select></label>
        <label class="field field-range"><span>Size <output id="sz-o">${style.size} px</output></span><input type="range" class="range" id="sub-size" aria-label="Subtitle size" min="14" max="48" value="${style.size}"></label>
        <label class="field field-range"><span>Outline <output id="ol-o">${style.outline} px</output></span><input type="range" class="range" id="sub-ol" aria-label="Subtitle outline" min="0" max="8" value="${style.outline}"></label>
      </div>
      <div class="field"><span>Colour</span><div class="swatches" role="radiogroup" aria-label="Subtitle colour">${[['#FFFFFF', 'White'], ['#F3D36B', 'Yellow'], ['#9EE5DD', 'Pool'], ['#FFC4B5', 'Coral']].map(([c, n]) => `<button class="swatch" role="radio" aria-checked="${style.color === c}" aria-label="${n}" data-color="${c}" style="background:${c}"></button>`).join('')}</div></div>
      <label class="sw"><input type="checkbox" switch id="sub-box" ${style.box ? 'checked' : ''}><span>Background box</span></label>
      <div class="field"><span>Override ASS styling</span><div class="seg" role="radiogroup" aria-label="Override ASS styling">${['Off', 'Partial', 'Force'].map(o => `<button role="radio" aria-checked="${style.override === o}" data-ovr="${o}">${o}</button>`).join('')}</div>
        <p class="enh-help">Partial keeps positioning and karaoke, replaces fonts and colours for readability.</p></div>`;
    const c = $('#sp-style .sub-preview canvas'); requestAnimationFrame(() => SCENE.still(c, 1000));
    $('#sub-font').value = style.font; $('#sub-pos').value = style.pos;
    syncRanges($('#sp-style'));
    applySubStyle();
  }
  function syncRanges(root) { $$('.range', root).forEach(r => { r.style.setProperty('--attr-min', r.min); r.style.setProperty('--attr-max', r.max); r.style.setProperty('--control-value', r.value); }); }
  document.addEventListener('input', e => { if (e.target.matches('.range')) e.target.style.setProperty('--control-value', e.target.value); });
  $('#sp-style').addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'sub-size') { style.size = +t.value; $('#sz-o').textContent = t.value + ' px'; }
    if (t.id === 'sub-ol') { style.outline = +t.value; $('#ol-o').textContent = t.value + ' px'; }
    if (t.id === 'sub-box') style.box = t.checked;
    if (t.id === 'sub-font') style.font = t.value;
    if (t.id === 'sub-pos') style.pos = t.value;
    if (t.id === 'sub-p-on') { S.subOn = t.checked; P.osd('cc', t.checked ? 'Subtitles on' : 'Subtitles off'); }
    if (t.id === 'sub-s-on') { S.sub2On = t.checked; }
    applySubStyle();
  });
  $('#sp-style').addEventListener('click', e => {
    const b = e.target.closest('[data-color],[data-ovr],[data-preset]'); if (!b) return;
    if (b.dataset.color) style.color = b.dataset.color;
    if (b.dataset.ovr) style.override = b.dataset.ovr;
    if (b.dataset.preset) {
      style.preset = b.dataset.preset;
      Object.assign(style, { 'Default': { size: 26, color: '#FFFFFF', box: false, outline: 3 }, 'Large & boxed': { size: 36, color: '#FFFFFF', box: true, outline: 0 }, 'Learner · dual': { size: 24, color: '#FFFFFF', box: false, outline: 3 }, 'Cinema yellow': { size: 28, color: '#F3D36B', box: false, outline: 3 } }[style.preset]);
      if (style.preset === 'Learner · dual') S.sub2On = true;
    }
    renderStyle(); SOUND.play('tick');
  });
  function subDelay(which, ms, ev) {
    const k = ev?.altKey ? .1 : ev?.shiftKey ? 10 : 1;
    if (which === 1) S.subDelay += ms * k; else S.sub2Delay += ms * k;
    const v = which === 1 ? S.subDelay : S.sub2Delay;
    if ($('#d' + which)) $('#d' + which).textContent = (v > 0 ? '+' : '') + Math.round(v) + ' ms';
    P.osd('cc', `${which === 1 ? 'Subtitle' : 'Secondary subtitle'} delay ${v > 0 ? '+' : ''}${Math.round(v)} ms`);
  }

  /* ---------- two-point sync (§7) ---------- */
  const sync = { A: { voice: null, line: null }, B: { voice: null, line: null }, sel: null, preview: 'synced', history: [], future: [], applied: false };
  function syncCalc() {
    const L = D.syncLines;
    const pts = ['A', 'B'].filter(k => sync[k].voice != null && sync[k].line != null).map(k => [L[sync[k].line].start, sync[k].voice]);
    if (pts.length === 1) return { a: 1, b: pts[0][1] - pts[0][0], n: 1 };
    if (pts.length === 2) { const [[o1, n1], [o2, n2]] = pts; const a = (n2 - n1) / (o2 - o1); return { a, b: n1 - a * o1, n: 2 }; }
    return null;
  }
  function renderSync() {
    if (document.getElementById('app').dataset.view !== 'player') { $('#sp-sync').innerHTML = `<div class="party-empty"><h2>Open a video first</h2><p>Sync matches subtitle lines to the voices in the video you're playing.</p><div class="pe-actions"><button class="btn btn-accent" data-cmd="open-file">${icon('file')}Open file</button></div></div>`; return; }
    const L = D.syncLines, r = syncCalc();
    const pt = k => { const p = sync[k]; const done = p.voice != null && p.line != null;
      return `<section class="sync-pt${done ? ' done' : ''}" aria-label="Point ${k}"><h4><span class="pt-badge">${k}</span>${k === 'A' ? 'Early line' : 'Late line'}</h4>
      <dl><dt>Voice at</dt><dd>${p.voice != null ? fmt(Math.floor(p.voice)) + '.' + Math.floor(p.voice % 1 * 10) : '—'}</dd><dt>Line</dt><dd>${p.line != null ? '#' + L[p.line].i + ' · ' + fmt(L[p.line].start) : '—'}</dd></dl>
      <button class="btn btn-sm${p.voice == null ? ' btn-accent' : ''}" data-cmd="sync-voice ${k}">${icon('mic')}Mark voice</button>
      <button class="btn btn-sm${p.voice != null && p.line == null ? ' btn-accent' : ''}" data-cmd="sync-line ${k}" ${sync.sel == null ? 'aria-disabled="true"' : ''}>${icon('flag')}Mark subtitle</button></section>`; };
    const warn = r && r.n === 2 && (r.a < .8 || r.a > 1.25);
    $('#sp-sync').innerHTML = `
      <p class="enh-help">1 · Play until a line is <b>spoken</b>, press <b>Mark voice</b>. 2 · Pick that line below, press <b>Mark subtitle</b>. Do it once near the start (A) and once near the end (B) to fix drift too.</p>
      <div class="sync-steps">${pt('A')}${pt('B')}</div>
      <div><h3 style="margin-bottom:6px">Lines in “Tidewater.S01E05.WEB.en.srt”</h3>
      <ul class="lines" id="sync-lines" aria-label="Subtitle lines">${L.map((l, i) => `<li><button aria-pressed="${sync.sel === i}" data-line="${i}" class="${Math.abs(l.start - S.t) < 4 ? 'is-now' : ''}"><time>${fmt(Math.floor(l.start))}.${Math.floor(l.start % 1 * 10)}</time><span>${esc(l.text)}</span></button></li>`).join('')}</ul></div>
      ${r ? `<div class="formula" aria-live="polite"><small>${r.n === 2 ? 'Linear fix (offset + drift)' : 'Constant offset (add point B to fix drift)'}</small>
        new = ${r.a.toFixed(5)} × old ${r.b >= 0 ? '+' : '−'} ${Math.abs(r.b).toFixed(2)} s
        ${r.n === 2 && Math.abs(r.a - 0.95904) < .01 ? '<small>Looks like a 25 → 23.976 fps mismatch. Drift fixed.</small>' : ''}</div>` : ''}
      ${warn ? `<div class="callout warn" role="alert">${icon('warn')}<span>That stretch (${r.a.toFixed(2)}×) is unusual. Check both marks are on the same line of dialogue.</span></div>` : ''}
      <div class="field"><span>Preview</span><div class="seg" role="radiogroup" aria-label="Preview timing">${['original', 'synced'].map(o => `<button role="radio" aria-checked="${sync.preview === o}" data-prev="${o}" ${!r ? 'aria-disabled="true"' : ''}>${o === 'original' ? 'Original timing' : 'Synced timing'}</button>`).join('')}</div></div>
      <div class="row-actions">
        <button class="icon-btn" data-cmd="sync-undo" aria-label="Undo" data-tip="Undo" data-keys="Ctrl Z" ${sync.history.length ? '' : 'aria-disabled="true"'}>${icon('undo')}</button>
        <button class="icon-btn" data-cmd="sync-redo" aria-label="Redo" data-tip="Redo" data-keys="Ctrl Y" ${sync.future.length ? '' : 'aria-disabled="true"'}>${icon('redo')}</button>
        <button class="btn btn-ghost btn-sm" data-cmd="sync-reset">${icon('reset')}Reset</button>
        <span class="grow"></span>
        <button class="btn btn-accent btn-sm" data-menu="m-syncapply" aria-haspopup="menu" ${!r ? 'aria-disabled="true"' : ''}>Apply ${icon('chevDown')}</button>
      </div>
      <details class="fold"><summary>Helpers</summary><div class="fold-body">
        <button class="btn btn-sm" data-cmd="sync-auto">${icon('wand')}Suggest from speech (offline)</button>
        <label class="field"><span>Frame-rate conversion</span><select><option>None</option><option>23.976 → 25</option><option>25 → 23.976</option><option>24 → 25</option></select></label></div></details>`;
  }
  function syncSnap() { sync.history.push(JSON.stringify({ A: sync.A, B: sync.B })); sync.future = []; }
  $('#sp-sync').addEventListener('click', e => {
    const l = e.target.closest('[data-line]'); if (l) { sync.sel = +l.dataset.line; renderSync(); $(`[data-line="${sync.sel}"]`).focus(); return; }
    const pv = e.target.closest('[data-prev]'); if (pv && !pv.hasAttribute('aria-disabled')) { sync.preview = pv.dataset.prev; renderSync(); P.osd('cc', sync.preview === 'synced' ? 'Previewing synced timing' : 'Previewing original timing'); }
  });
  function syncCmd(cmd, k) {
    if (cmd === 'sync-voice') { syncSnap(); sync[k].voice = S.t; P.osd('mic', `Voice ${k} marked at ${fmt(S.t)}`); SOUND.play('tick'); }
    if (cmd === 'sync-line') { if (sync.sel == null) { toast({ text: 'Pick the line in the list first, then mark it.', ico: 'info', ms: 3000 }); return; } syncSnap(); sync[k].line = sync.sel; sync.sel = null; SOUND.play('tick'); const r = syncCalc(); if (r?.n === 2) { SOUND.play('sync'); } }
    if (cmd === 'sync-undo' && sync.history.length) { sync.future.push(JSON.stringify({ A: sync.A, B: sync.B })); Object.assign(sync, JSON.parse(sync.history.pop())); }
    if (cmd === 'sync-redo' && sync.future.length) { sync.history.push(JSON.stringify({ A: sync.A, B: sync.B })); Object.assign(sync, JSON.parse(sync.future.pop())); }
    if (cmd === 'sync-reset') { syncSnap(); sync.A = { voice: null, line: null }; sync.B = { voice: null, line: null }; sync.sel = null; }
    if (cmd === 'sync-auto') { toast({ text: 'Voice activity analysed (offline). Suggested offset −2.30 s with 4.1% drift. Review points A and B.', ico: 'wand', ms: 5000 }); sync.A = { voice: 968.2, line: 0 }; sync.B = { voice: 1028.3, line: 13 }; }
    renderSync();
    /* the pane was rebuilt: move focus to the next logical step */
    const next = cmd === 'sync-voice' ? '#sync-lines [data-line]' : cmd === 'sync-line' ? (k === 'A' ? '[data-cmd="sync-voice B"]' : '[data-menu="m-syncapply"]') : `[data-cmd="${cmd}"]`;
    ($(next) || $('#sp-sync button'))?.focus();
  }
  function syncDemo() { sync.A = { voice: 968.2, line: 0 }; sync.B = { voice: null, line: null }; sync.sel = 13; renderSync(); }

  /* ---------- find subtitles online (§7) ---------- */
  function renderFind(state = 'idle') {
    const f = $('#sp-find');
    if (state === 'idle') f.innerHTML = `
      <form class="field" id="find-form"><span>Search</span>
        <div style="display:flex;gap:6px"><input type="search" id="find-q" value="Tidewater S01E05" aria-label="Title or episode"><button class="btn btn-accent btn-sm" type="submit">${icon('search')}Search</button></div></form>
      <div class="chips" role="group" aria-label="Languages">${['English', 'Japanese', 'Spanish', '+ Add'].map((l, i) => `<button class="chip" aria-pressed="${i < 2}">${l}</button>`).join('')}</div>
      <div class="callout info">${icon('hash')}<span>Searches by file hash first (exact match), then by title and episode. Online: sends the hash and title to OpenSubtitles. <a href="#" data-cmd="settings subtitles">Providers &amp; API key</a></span></div>
      <ul class="results" id="find-res"></ul>`;
    if (state === 'loading') $('#find-res').innerHTML = '<li class="skeleton"></li><li class="skeleton"></li><li class="skeleton"></li>';
    if (state === 'done') $('#find-res').innerHTML = D.subResults.map((r, i) => `<li class="result"><header><b>${esc(r.name)}</b><span class="match">${r.match}</span></header>
      <div class="r-meta"><span>${r.lang}</span><span>${r.fps} fps</span><span>${icon('download').replace('class="i', 'class="i" style="width:12px;height:12px;display:inline;vertical-align:-2px')} ${r.dl}</span><span>★ ${r.rating}</span></div>
      <pre>${esc(r.lines)}</pre>${r.warn ? `<div class="callout warn">${icon('warn')}<span>${r.warn}</span></div>` : ''}
      <div class="row-actions"><button class="btn btn-sm ${i === 0 ? 'btn-accent' : ''}" data-cmd="sub-apply ${i}">Download &amp; use</button><button class="btn btn-ghost btn-sm" data-cmd="sub-apply2 ${i}">Use as secondary</button></div></li>`).join('');
    if (state === 'error') $('#find-res').innerHTML = `<li class="callout bad">${icon('wifiOff')}<span><b>Couldn’t reach OpenSubtitles.</b> You’re offline or the provider is down. Local subtitles still work. <button class="btn btn-sm" data-cmd="find-retry">Try again</button></span></li>`;
  }
  $('#sp-find').addEventListener('submit', e => { e.preventDefault(); renderFind('loading'); setTimeout(() => renderFind('done'), 1300); });

  /* ---------- subtitle tools (§7 module) ---------- */
  function renderTools() {
    $('#sp-tools').innerHTML = `
      <section><h3>Convert</h3><div class="row-actions" style="margin-top:6px"><label class="field-inline">To <select><option>SRT</option><option>ASS</option><option>VTT</option><option>SSA</option><option>Plain text</option></select></label><button class="btn btn-sm" data-cmd="tool-convert">${icon('refresh')}Convert</button></div></section>
      <section><h3>Embed into video</h3>
        <div class="seg" role="radiogroup" aria-label="Embed type" style="margin:6px 0 8px"><button role="radio" aria-checked="true" data-emb="soft">Soft · mux (lossless)</button><button role="radio" aria-checked="false" data-emb="hard">Hard · burn in</button></div>
        <div id="emb-body"></div></section>
      <section><h3>Speech to text <span class="tag-gpu" style="font-size:var(--fs-2xs);font-weight:800;color:var(--second);background:var(--second-tint);padding:0 6px;border-radius:var(--r-chip)">Module · 466 MB</span></h3>
        <div class="style-grid" style="margin-top:6px"><label class="field"><span>Model</span><select><option>small · fast on GPU</option><option>medium · better</option><option>large · best, slow</option><option>tiny</option></select></label>
        <label class="field"><span>Language</span><select><option>Auto-detect</option><option>Japanese</option><option>English</option></select></label></div>
        <label class="sw" style="margin-top:8px"><input type="checkbox" switch><span>Translate to English</span></label>
        <div class="row-actions" style="margin-top:8px"><button class="btn btn-sm" data-cmd="tool-whisper">${icon('wand')}Generate subtitles</button><span class="enh-help">Runs locally on your GPU. Results are labelled machine-generated.</span></div>
        <div id="whisper-prog"></div></section>`;
    renderEmbed('soft');
  }
  function renderEmbed(kind) {
    $$('#sp-tools [data-emb]').forEach(b => b.setAttribute('aria-checked', b.dataset.emb === kind));
    $('#emb-body').innerHTML = kind === 'soft' ? `<p class="enh-help">Adds the subtitle as a track. No re-encode, takes seconds. Writes a new file; the original is untouched.</p>
      <div class="style-grid"><label class="field"><span>Language</span><select><option>English</option></select></label><label class="field"><span>Title</span><input type="text" value="English (synced)"></label></div>
      <div class="row-actions" style="margin-top:8px"><label class="sw"><input type="checkbox" switch checked><span>Default</span></label><label class="sw"><input type="checkbox" switch><span>Forced</span></label><span class="grow"></span><button class="btn btn-sm btn-accent" data-cmd="tool-mux">Create MKV</button></div>` :
      `<p class="enh-help">Re-encodes with the subtitles drawn into the picture. Slower; use for devices that can't show subtitles.</p>
      <div class="style-grid"><label class="field"><span>Encoder</span><select><option>NVENC HEVC (GPU)</option><option>x265 (CPU, slower)</option><option>x264 (CPU)</option></select></label><label class="field"><span>Quality</span><select><option>CRF 20 · high</option><option>CRF 23 · balanced</option><option>Bitrate 6 Mbps</option></select></label></div>
      <div class="row-actions" style="margin-top:8px"><label class="field-inline">Range <input type="text" value="00:00:00 – 00:40:52" style="width:170px"></label><span class="grow"></span><button class="btn btn-sm btn-accent" data-cmd="tool-burn">Start burn-in</button></div><div id="burn-prog"></div>`;
  }
  $('#sp-tools').addEventListener('click', e => { const b = e.target.closest('[data-emb]'); if (b) renderEmbed(b.dataset.emb); });
  function progressJob(el, label, secs, done) {
    let p = 0; const start = performance.now();
    el.innerHTML = `<div class="field" style="margin-top:10px"><span>${label} <output>0%</output></span><progress max="100" value="0"></progress><span class="enh-help" data-eta>Estimating…</span><div class="row-actions"><button class="btn btn-ghost btn-sm" data-x>Cancel</button></div></div>`;
    const pr = el.querySelector('progress'), out = el.querySelector('output'), eta = el.querySelector('[data-eta]');
    const iv = setInterval(() => {
      if (!el.isConnected || !pr.isConnected) { clearInterval(iv); return; }   /* panel swapped out: stop the job timer */
      p = Math.min(100, (performance.now() - start) / (secs * 10)); pr.value = p; out.textContent = Math.round(p) + '%';
      eta.textContent = p < 100 ? `About ${Math.ceil((100 - p) * secs / 100 * 6)} s left · 212 fps · worker process` : 'Done';
      if (p >= 100) { clearInterval(iv); done(); }
    }, 200);
    el.querySelector('[data-x]').onclick = () => { clearInterval(iv); el.innerHTML = '<p class="enh-help" style="margin-top:8px">Cancelled. Nothing was written.</p>'; };
  }

  /* ======================= PICTURE PANEL (§8, §9) ======================= */
  const presets = [
    ['off', 'Off', 'Bilinear', 0], ['light', 'Light', 'FSR · Spline36', 1], ['balanced', 'Balanced', 'FSRCNNX', 2],
    ['anime', 'Anime', 'Anime4K A+A', 3], ['hq', 'High quality', 'RAVU · NNEDI3', 4], ['pixel', 'Pixel art', 'Integer', 1]
  ];
  function renderEnhance() {
    $('#up-presets').innerHTML = presets.map(([id, n, m, l]) => `<button class="preset" role="radio" aria-checked="${S.upscale === id}" data-up="${id}"><b>${n}</b><small>${m}</small><span class="load${l > 3 ? ' hi' : ''}" aria-label="GPU load ${['none', 'very low', 'low', 'medium', 'high'][l]}">${[1, 2, 3, 4].map(k => `<i class="${k <= l ? 'on' : ''}"></i>`).join('')}</span></button>`).join('');
    $('#up-note').textContent = S.upscale === 'off' ? 'Off. Picture is scaled with bilinear.' : 'Applied only when the source is below your display resolution. Turns down automatically if frames drop.';
    const tiers = [['T0', 'Blend', 'Any GPU'], ['T1', 'Flow', 'Recommended'], ['T2', 'AI', 'High GPU'], ['T3', 'CPU', 'SD only']];
    $('#fg-tiers').innerHTML = tiers.map(([id, n, t]) => `<button role="radio" aria-checked="${S.fgTier === id}" data-tier="${id}" aria-label="${id} ${n}, ${t}">${id} ${n}</button>`).join('');
    syncRanges($('#enhance'));
  }
  $('#enhance').addEventListener('click', e => {
    const u = e.target.closest('[data-up]'); if (u) { S.upscale = u.dataset.up; renderEnhance(); P.osd('sparkle', 'Upscaling: ' + u.querySelector('b').textContent); SOUND.play('tick'); }
    const t = e.target.closest('[data-tier]'); if (t) {
      S.fgTier = t.dataset.tier; renderEnhance(); SOUND.play('tick');
      if (S.fgTier === 'T2' && !localStorage.getItem('player.fgwarn')) toast({ html: '<b>About frame generation:</b> can smear fast motion and on-screen text, adds a little latency. Best with 24 fps or more.', ico: 'info', ms: 0, actions: [{ label: "Don't show again", run: () => { try { localStorage.setItem('player.fgwarn', 1); } catch (e) {} } }] });
    }
  });
  $('#enhance').addEventListener('keydown', e => {
    const g = e.target.closest('[role=radiogroup]'); if (!g || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation(); const items = $$('[role=radio]', g); const i = items.indexOf(e.target); const n = items[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]; n.click(); g.querySelector('[aria-checked=true]')?.focus();
  });
  $('#fg-on').addEventListener('change', e => { S.fg = e.target.checked; P.osd('sparkle', 'Frame generation ' + (S.fg ? 'on' : 'off')); P.renderFps(); });
  $('#fg-flow').addEventListener('input', e => $('#fg-flow-out').textContent = e.target.value + '%');

  function init() { renderPlaylist(); renderStyle(); renderSync(); renderFind(); renderTools(); renderEnhance(); }
  return { init, renderPlaylist, markCurrent, renderStyle, renderSync, renderFind, renderTools, renderEnhance, subDelay, syncCmd, syncDemo, sync, progressJob, applySubStyle };
})();
