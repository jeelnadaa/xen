/* Settings (§15): data-driven schema, searchable, Advanced folds, per-setting reset.
   Special pages: Interface (themes), Controls (keybindings §11), Modules, Hardware, Advanced (raw config). */
window.SETTINGS = (() => {
  const { $, $$, esc, toast, openDialog, announce } = UI;
  const sw = (id, label, def, help, o = {}) => ({ id, type: 'switch', label, def, help, ...o });
  const sel = (id, label, opts, help, o = {}) => ({ id, type: 'select', label, opts, def: o.def ?? opts[0], help, ...o });
  const rng = (id, label, min, max, def, unit, help, o = {}) => ({ id, type: 'range', label, min, max, def, unit, help, ...o });
  const seg = (id, label, opts, help, o = {}) => ({ id, type: 'seg', label, opts, def: o.def ?? opts[0], help, ...o });
  const txt = (id, label, def, help, o = {}) => ({ id, type: 'text', label, def, help, ...o });

  const G = [
    { id: 'general', name: 'General', icon: 'gear', desc: 'Startup, history, windows and file associations.', secs: [
      { h: 'Startup', rows: [sel('startup', 'When Xen opens', ['Show recent files', 'Resume last file', 'Restore previous session'], 'What you see with no file opened.'), sw('single', 'Single window', true, 'Opening a file uses the running window.'), sel('single-mode', 'Files opened while playing', ['Ask', 'Replace', 'Add to playlist'], null, { def: 'Add to playlist' })] },
      { h: 'History', rows: [sw('history', 'Remember what I watch', true, 'Positions, progress and series. Stored only on this computer.'), sw('incognito', 'Incognito session', false, 'Nothing is saved until you turn this off.'), txt('exclude', 'Never remember files in', 'E:\\Private\\', 'Folders separated by semicolons.')] },
      { h: 'System', rows: [sw('assoc', 'Open video files with Xen', true, 'Registers file types and the “Play with Xen” menu entry.'), sel('lang', 'Language', ['System (English)', 'English', 'Español', 'Deutsch', 'Français', '日本語', '한국어', 'Português (Brasil)', 'العربية'], 'Changes right away, no restart.'), sw('updates', 'Check for updates daily', true, 'Asks GitHub Releases. Sends no identifying data.', { adv: false }), sel('channel', 'Update channel', ['Stable', 'Beta'], null, { adv: true })] }]
    },
    { id: 'playback', name: 'Playback', icon: 'play', desc: 'Resume, auto-next, skipping and speed.', secs: [
      { h: 'Resume', rows: [sw('resume', 'Resume where I left off', true, 'Shows a Start over button for 5 seconds.'), rng('watched-at', 'Mark as watched at', 70, 99, 90, '%', 'Or when the credits chapter starts.')] },
      { h: 'Series', rows: [sw('autonext', 'Play the next episode automatically', true, 'Shows “Up next” for 5 seconds. Never jumps to a different series.'), sw('gap', 'Show missing episodes in the playlist', true), sel('eof', 'At the end of the playlist', ['Stop', 'Loop playlist', 'Close window'])] },
      { h: 'Skipping', rows: [sel('skip', 'Openings and credits', ['Show a Skip button', 'Skip automatically', 'Do nothing'], 'Uses chapter names; audio fingerprinting needs the Intro detection module.'), seg('seek-steps', 'Seek steps', ['5 / 10 / 60 s', '3 / 10 / 30 s', '10 / 30 / 120 s'])] },
      { h: 'Speed', rows: [sw('pitch', 'Keep voices natural when sped up', true), sel('speed-reset', 'Speed for each new file', ['Reset to 1×', 'Keep last speed', 'Remember per series'])] }]
    },
    { id: 'video', name: 'Video', icon: 'monitor', desc: 'Decoding, rendering, HDR and colour.', secs: [
      { h: 'Decoding', rows: [seg('hwdec', 'Hardware decoding', ['Auto', 'Always', 'Off'], 'Falls back to CPU on any error and tells you.'), sel('hwdec-codec', 'Per-codec override', ['None', 'Force CPU for AV1', 'Force CPU for VP9'], null, { adv: true }), sw('copyback', 'Copy-back mode', false, 'Compatibility for some shaders and drivers.', { adv: true })] },
      { h: 'Rendering', rows: [sel('vo', 'Renderer', ['gpu-next · Vulkan (recommended)', 'D3D11', 'OpenGL (safe)']), sw('deband', 'Deband', true, 'Removes banding in dark gradients.'), sw('resample', 'Sync to display refresh', true, 'Smoother motion, resamples audio slightly.'), sw('refresh-switch', 'Switch refresh rate to match video', false, '23.976, 24, 25, 50, 59.94 Hz where Windows allows.')] },
      { h: 'HDR', rows: [sel('hdr', 'On HDR displays', ['Pass HDR through', 'Tone map to SDR']), sel('tonemap', 'Tone mapping', ['Auto', 'bt.2390', 'spline', 'mobius']), sw('peak', 'Dynamic peak detection', true), sel('icc', 'Colour profile (ICC)', ['Use display profile', 'None', 'Choose file…'], null, { adv: true })] }]
    },
    { id: 'upscaling', name: 'Upscaling', icon: 'sparkle', desc: 'Real-time GPU upscaling, applied before subtitles so text stays sharp.', secs: [
      { h: 'Preset', rows: [sel('up-preset', 'Preset', ['Off', 'Light · FSR / Spline36', 'Balanced · FSRCNNX', 'Anime · Anime4K', 'High quality · RAVU / NNEDI3', 'Pixel art · integer', 'Custom'], 'Expected GPU load is shown on each preset in the Picture panel.', { def: 'Balanced · FSRCNNX' }), sw('up-auto', 'Only when the video is smaller than my display', true), sw('up-anime', 'Use the Anime preset for series tagged animation', true), sw('up-drop', 'Step down if frames drop', true, 'Shows a notice and switches to a lighter preset.')] },
      { h: 'Custom shader chain', rows: [{ id: 'chain', type: 'custom', label: 'Shaders', html: () => `<ol class="results" style="width:100%">${['FSRCNNX_x2_16-0-4-1.glsl · 2.8 ms', 'KrigBilateral.glsl · 0.6 ms', 'CAS-sharpen.glsl · 0.2 ms'].map((s, i) => `<li class="result" style="grid-template-columns:auto 1fr auto auto;display:grid;align-items:center;gap:8px;padding:6px 8px">${icon('grip')}<span style="font:500 var(--fs-xs) var(--font-mono)">${s}</span><label class="sw"><input type="checkbox" switch checked aria-label="Enable shader ${i + 1}"></label><button class="icon-btn" aria-label="Remove shader ${i + 1}">${icon('trash')}</button></li>`).join('')}</ol>` }, { id: 'addshader', type: 'custom', label: '', html: () => `<button class="btn btn-sm">${icon('plus')}Add .glsl or .hook</button>` }] },
      { h: 'Without a suitable GPU', note: 'Only bicubic and Lanczos are available on the software renderer. Heavier presets are greyed out with the reason.', rows: [] }]
    },
    { id: 'framegen', name: 'Frame generation', icon: 'zap', desc: 'Smoother motion by generating frames between real ones. Runs in its own process; if it fails, playback continues.', secs: [
      { h: 'Method', rows: [seg('fg-tier', 'Tier', ['Auto', 'T0 Blend', 'T1 Shader flow', 'T2 AI (RIFE)', 'T3 CPU'], 'Auto picked T1 for your GPU (High tier).', { def: 'Auto' }), sel('fg-model', 'Model', ['Shader flow v2 · Quality', 'Shader flow v2 · Performance', 'RIFE 4.x · anime-tuned', 'RIFE 4.x'], null, { gpu: 'T1–T2' }), seg('fg-mode', 'Mode', ['Adaptive', 'Fixed']), sel('fg-target', 'Target', ['Match display (59.94 Hz)', '120 fps', '144 fps', 'Custom…']), sel('fg-mult', 'Fixed multiplier', ['2×', '3×', '4×', '6×', '8×'], 'Used in Fixed mode.')] },
      { h: 'Quality', rows: [seg('fg-quality', 'Quality preset', ['Fast', 'Balanced', 'Quality', 'Ultra'], null, { def: 'Quality' }), rng('fg-flow', 'Flow scale', 30, 100, 75, '%', 'Lower is faster with fewer artifacts on fast motion, but less precise.'), sw('fg-perf', 'Performance mode', false, 'Lighter model. Turns on by itself on weaker GPUs.'), seg('fg-content', 'Content', ['Live action', 'Animation', 'Screen recording'], 'Animation respects drawings held for 2 or 3 frames.', { def: 'Animation' })] },
      { h: 'Artifacts', rows: [rng('fg-scene', 'Scene-cut sensitivity', 0, 100, 60, '', 'Skips generating across hard cuts.'), sw('fg-mask', 'Mask unreliable motion', true, 'Falls back to blending where motion is uncertain.'), rng('fg-maxmotion', 'Max motion', 10, 100, 80, '%', 'Above this, the real frame is shown.'), sw('fg-edges', 'Protect letterbox bars, logos and text', true)] },
      { h: 'Timing and resources', rows: [seg('fg-queue', 'Look-ahead', ['Minimal', 'Normal', 'Smooth'], 'More look-ahead is smoother but adds latency. Audio is delayed to match.', { def: 'Normal' }), sel('fg-gpu', 'Run on', ['Auto', 'NVIDIA RTX 3070 Ti Laptop', 'Intel Iris Xe (iGPU)', 'Split: render iGPU, generate dGPU'], 'Splitting uses PCIe bandwidth and may add latency.'), rng('fg-cap', 'GPU usage cap', 40, 100, 80, '%'), sw('fg-battery', 'Pause on battery', true), sw('fg-bg', 'Pause when minimised or in the background', true), rng('fg-maxsrc', 'Turn off for sources above', 30, 120, 60, ' fps')] }]
    },
    { id: 'audio', name: 'Audio', icon: 'audio', desc: 'Device, loudness, delay and passthrough.', secs: [
      { h: 'Output', rows: [sel('aout', 'Device', ['System default · Speakers (Realtek)', 'Headphones (USB DAC)', 'LG TV (HDMI)'], 'Switches automatically if a device is unplugged.'), sw('exclusive', 'Exclusive mode (WASAPI)', false, null, { adv: true }), sel('passthrough', 'Passthrough', ['Off', 'AC3 + EAC3', 'All (DTS, TrueHD)'], 'Sends surround sound untouched to your receiver.')] },
      { h: 'Sound', rows: [sw('night', 'Night mode', false, 'Evens out loud and quiet parts.'), sw('downmix', 'Downmix to stereo', false), rng('maxvol', 'Maximum volume', 100, 200, 200, '%', 'Above 100% boosts quiet files.'), { id: 'eq', type: 'custom', label: 'Equaliser', html: () => `<button class="btn btn-sm">${icon('sliders')}Open equaliser</button>` }] }]
    },
    { id: 'subtitles', name: 'Subtitles', icon: 'cc', desc: 'Languages, loading, style and online providers.', secs: [
      { h: 'Languages', rows: [txt('sub-langs', 'Preferred subtitle languages', 'en, ja', 'In order. Forced subtitles are always shown for audio you understand.'), txt('audio-langs', 'Preferred audio languages', 'ja, en'), sw('sdh', 'Prefer SDH (with sound descriptions)', false)] },
      { h: 'Loading', rows: [sw('autoload', 'Load matching subtitle files', true, 'Same folder, Subs/ and Subtitles/; reads .en, .ja, .forced in names.'), sel('enc', 'Text encoding', ['Detect automatically', 'UTF-8', 'Shift-JIS', 'Windows-1252', 'GBK', 'Big5', 'EUC-KR'])] },
      { h: 'Online', rows: [sel('provider', 'Provider', ['OpenSubtitles', 'Add provider…']), txt('apikey', 'API key (optional)', '', 'Stored in Windows Credential Manager.', { ph: 'Your own key' }), sw('pause-line', 'Pause at the end of each line', false, 'Handy for learning a language.')] },
      { h: 'Speech to text', rows: [sel('whisper-model', 'Whisper model', ['small (466 MB)', 'medium (1.5 GB)', 'large-v3 (3.1 GB)', 'tiny (75 MB)']), sw('whisper-gpu', 'Use GPU', true, 'CPU works too, with an ETA and a smaller model suggestion.')] }]
    },
    { id: 'controls', name: 'Controls', icon: 'keyboard', desc: 'Every key, mouse button and gamepad button can be changed.', special: 'keys' },
    { id: 'interface', name: 'Interface', icon: 'contrast', desc: 'Theme, layout, on-screen display and sounds.', special: 'interface' },
    { id: 'streaming', name: 'Streaming', icon: 'globe', desc: 'yt-dlp, cookies, cache and network.', secs: [
      { h: 'yt-dlp', rows: [{ id: 'ytdlp', type: 'custom', label: 'Version 2026.11.02', help: 'Up to date · checked today', html: () => `<button class="btn btn-sm">${icon('refresh')}Update now</button>` }, txt('ytdlp-path', 'Custom path', '', null, { adv: true, ph: 'Bundled' })] },
      { h: 'Quality', rows: [sel('q-max', 'Highest quality', ['Best that fits my bandwidth', '2160p', '1440p', '1080p', '720p']), sel('q-codec', 'Prefer codec', ['AV1', 'VP9', 'H.264'])] },
      { h: 'Network', rows: [rng('cache', 'Cache in memory', 64, 2048, 512, ' MB'), sw('reconnect', 'Reconnect automatically', true), txt('protocols', 'Allowed protocols', 'http, https, rtmp, rtsp, smb', 'Xen warns before opening anything else.')] }]
    },
    { id: 'profiles', name: 'Profiles', icon: 'layers', desc: 'Bundles of settings that switch on by themselves.', secs: [
      { h: 'Your profiles', rows: [
        { id: 'pf1', type: 'custom', label: 'Anime', help: 'When: folder contains “Series” and tagged animation', html: () => `<label class="sw"><input type="checkbox" switch checked aria-label="Anime profile on"></label>` },
        { id: 'pf2', type: 'custom', label: 'Movies', help: 'When: duration over 75 min', html: () => `<label class="sw"><input type="checkbox" switch checked aria-label="Movies profile on"></label>` },
        { id: 'pf3', type: 'custom', label: 'Low power', help: 'When: on battery', html: () => `<label class="sw"><input type="checkbox" switch checked aria-label="Low power profile on"></label>` },
        { id: 'pf4', type: 'custom', label: 'Frame gen showcase', help: 'When: chosen manually · shows the FPS overlay', html: () => `<label class="sw"><input type="checkbox" switch aria-label="Frame gen showcase profile on"></label>` },
        { id: 'pfadd', type: 'custom', label: '', html: () => `<button class="btn btn-sm">${icon('plus')}New profile</button>` }] }]
    },
    { id: 'modules', name: 'Modules & plugins', icon: 'puzzle', desc: 'Turn features on only when you need them. Changes apply without restarting.', special: 'modules' },
    { id: 'hardware', name: 'Hardware', icon: 'chip', desc: 'What Xen found on this computer and which GPU does what.', special: 'hardware' },
    { id: 'xen', name: 'Xen parties', icon: 'xen', desc: 'Defaults for parties you host and join.', secs: [
      { h: 'Hosting', rows: [seg('xen-mode', 'Default mode', ['Sync only', 'Stream']), rng('xen-max', 'Max people', 2, 20, 8, ''), sw('xen-approve', 'Ask before people join from public links', true), sw('xen-web', 'Lightweight web guest', false, 'Lets people without the app watch in a browser. Adds HTTPS setup.')] },
      { h: 'Sync', rows: [sw('xen-wait', 'Wait for everyone when someone buffers', true), rng('xen-timeout', 'Give up waiting after', 10, 120, 30, ' s'), rng('xen-soft', 'Speed-adjust below', 20, 200, 40, ' ms', 'Under this, drift is ignored. Up to 1 s, playback speeds up or slows down by at most 5%. Over 1 s, it jumps.', { adv: true })] },
      { h: 'Connection', rows: [sw('xen-stun', 'Use public STUN servers for peer-to-peer', true, 'Only to discover addresses. No video or chat passes through them.'), txt('xen-relay', 'Self-hosted relay', '', 'Optional. Address of a relay you run yourself.', { ph: 'relay.example.net:47821' }), sel('xen-tunnel', 'Tunnel helper', ['None', 'Tailscale', 'ZeroTier', 'Cloudflare Tunnel', 'Manual port forward'])] }]
    },
    { id: 'advanced', name: 'Advanced', icon: 'terminal', desc: 'Raw config, IPC, logs and portable mode.', special: 'advanced' }
  ];

  const vals = {}; const all = [];
  /* rows that live on custom pages, so search and the palette can find them */
  const goto = g => () => `<button class="btn btn-sm" data-g="${g}">Open ${icon('arrowRight')}</button>`;
  const EXTRA = [
    ['interface', 'Theme', 'Nightswim, Cutting Room, OLED black, high contrast · light, dark or system · colour scheme, dark mode', 'appearance look colour color'],
    ['interface', 'Accent colour', 'Pool, coral, lilac, sand or sky', 'color highlight'],
    ['interface', 'Large interface', 'Bigger text and 44 px targets everywhere', 'font size text size ui scale zoom accessibility'],
    ['interface', 'Reduce transparency', 'Solid panels instead of glass over the video', 'blur glass'],
    ['interface', 'Interface sounds', 'Off by default. Joins, chat, reactions, sync', 'audio sound effects mute'],
    ['interface', 'Right-to-left layout', 'Arabic and Hebrew', 'rtl direction'],
    ['controls', 'Keyboard shortcuts', 'Every key, mouse button and gamepad button', 'keybindings hotkeys bindings rebind keys'],
    ['modules', 'Modules', 'Turn features on and off, sizes, GPU needs', 'plugins extensions whisper scripts'],
    ['hardware', 'GPU and hardware tier', 'Which GPU renders, decodes and generates frames', 'graphics card benchmark'],
    ['advanced', 'Config file', 'Edit player.conf by hand', 'raw text ini'],
    ['xen', 'Party password and approval', 'Set when you start a party · ask before people join', 'password lock private approve lobby'],
    ['xen', 'Who can control playback', 'Everyone, host and co-hosts, or per action · vote to seek', 'permissions control vote moderation kick ban'],
  ];
  const SUB_EXTRA = [
    ['Subtitle delay', 'Shift subtitles earlier or later: Ctrl ← / →, Alt for 10 ms, Shift for 1 s. Saved per series.', 'offset timing late early', 'subs'],
    ['Two-point subtitle sync', 'Fix subtitles that start late and drift (frame-rate mismatch)', 'sync timing drift align', 'subs-sync'],
    ['Subtitle font and size', 'Font, size, colour, outline, background, position, presets', 'font size text style appearance', 'subs'],
  ];
  G.forEach(g => (g.secs || []).forEach(s => s.rows.forEach(r => { r.group = g; r.sec = s.h; all.push(r); vals[r.id] = r.def; })));
  EXTRA.forEach(([g, label, help, kw], i) => all.push({ id: 'x' + i, type: 'custom', label, help, kw, group: G.find(x => x.id === g), sec: 'Page', html: goto(g) }));
  SUB_EXTRA.forEach(([label, help, kw, cmd], i) => all.push({ id: 'xs' + i, type: 'custom', label, help, kw, group: G.find(x => x.id === 'subtitles'), sec: 'Subtitle panel', html: () => `<button class="btn btn-sm" data-cmd="${cmd === 'subs' ? 'dock subs' : cmd}">Open ${icon('arrowRight')}</button>` }));
  let current = 'general';

  function ctrl(r) {
    const v = vals[r.id], id = 's-' + r.id;
    if (r.type === 'switch') return `<label class="sw"><input type="checkbox" switch id="${id}" ${v ? 'checked' : ''} aria-describedby="${id}-h"><span class="sr">${esc(r.label)}</span></label>`;
    if (r.type === 'select') return `<select id="${id}" aria-label="${esc(r.label)}">${r.opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (r.type === 'range') return `<span style="display:flex;gap:10px;align-items:center;width:100%"><input type="range" class="range" id="${id}" min="${r.min}" max="${r.max}" step="${r.def % 1 ? 0.1 : 1}" value="${v}" aria-label="${esc(r.label)}" style="--attr-min:${r.min};--attr-max:${r.max};--control-value:${v}"><output for="${id}" style="min-width:56px;text-align:end;font-weight:700;font-variant-numeric:tabular-nums">${v}${r.unit || ''}</output></span>`;
    if (r.type === 'seg') return `<div class="seg" role="radiogroup" aria-label="${esc(r.label)}" id="${id}">${r.opts.map(o => `<button type="button" role="radio" aria-checked="${o === v}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    if (r.type === 'text') return `<input type="text" id="${id}" value="${esc(v)}" placeholder="${esc(r.ph || '')}" aria-label="${esc(r.label)}">`;
    if (r.type === 'custom') return r.html();
  }
  function rowHTML(r, q) {
    if (!(r.id in vals) && r.type !== 'custom') { vals[r.id] = r.def; if (!r.group) { r.group = G.find(g => g.id === current) || G[0]; r.sec = r.group.name; all.push(r); } }
    const hl = s => q ? esc(s).replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>') : esc(s);
    const changed = r.type !== 'custom' && vals[r.id] !== r.def;
    return `<div class="set-row${changed ? ' changed' : ''}${q ? ' set-hit' : ''}" data-id="${r.id}">
      <div><div class="s-label">${hl(r.label)}${r.adv ? '<span class="tag-adv">Advanced</span>' : ''}${r.gpu ? `<span class="tag-gpu">GPU ${r.gpu}</span>` : ''}</div>${r.help ? `<p class="s-help" id="s-${r.id}-h">${hl(r.help)}</p>` : ''}${q ? `<p class="s-help">${esc(r.group.name)} › ${esc(r.sec)}</p>` : ''}</div>
      <div class="s-ctrl">${ctrl(r)}</div>
      <button class="icon-btn s-reset" data-reset="${r.id}" aria-label="Reset ${esc(r.label)} to default" data-tip="Reset to default">${icon('reset')}</button></div>`;
  }
  function render(gid = current) {
    current = gid; const g = G.find(x => x.id === gid);
    $('#set-groups').innerHTML = G.map(x => `<li><button aria-current="${x.id === gid}" data-g="${x.id}">${icon(x.icon)}${x.name}</button></li>`).join('');
    let body = `<header><h3>${g.name}</h3><p>${g.desc}</p></header>`;
    if (g.special) body += special(g.special);
    else body += g.secs.map(s => {
      const basic = s.rows.filter(r => !r.adv), adv = s.rows.filter(r => r.adv);
      return `<section class="set-sec"><h4>${s.h}</h4>${s.note ? `<p class="s-help" style="padding:0 16px 12px">${s.note}</p>` : ''}${basic.map(r => rowHTML(r)).join('')}${adv.length ? `<details class="set-adv"><summary>Advanced</summary>${adv.map(r => rowHTML(r)).join('')}</details>` : ''}</section>`;
    }).join('');
    $('#set-body').innerHTML = body;
    $('#set-body').scrollTop = 0;
    if (g.special === 'keys') renderKeys();
  }
  function search(q) {
    q = q.trim(); if (!q) return render();
    const words = q.toLowerCase().split(/\s+/);
    const hits = all.filter(r => { const hay = (r.label + ' ' + (r.help || '') + ' ' + (r.kw || '') + ' ' + r.group.name + ' ' + (r.sec || '')).toLowerCase(); return words.every(w => hay.includes(w)); });
    $('#set-groups').innerHTML = G.map(x => { const n = hits.filter(h => h.group === x).length; return `<li><button data-g="${x.id}" ${n ? '' : 'style="opacity:.5"'}>${icon(x.icon)}${x.name}${n ? `<span class="n-count">${n}</span>` : ''}</button></li>`; }).join('');
    $('#set-body').innerHTML = `<header><h3>Results for “${esc(q)}”</h3><p>${hits.length} setting${hits.length === 1 ? '' : 's'}</p></header>` +
      (hits.length ? `<section class="set-sec">${hits.map(r => rowHTML(r, q)).join('')}</section>` : `<div class="set-empty"><p><b>No settings match “${esc(q)}”.</b></p><p>Try a shorter word, or search commands with <kbd>Ctrl Shift P</kbd>.</p></div>`);
    announce(`${hits.length} results`);
  }

  /* ---------- special pages ---------- */
  function special(kind) {
    if (kind === 'interface') return `
      <section class="set-sec"><h4>Theme</h4>
        <div class="theme-cards" role="radiogroup" aria-label="Theme">${themes().map(t => `<button class="theme-card" role="radio" aria-checked="${t.on}" data-theme="${t.id}"><span class="tc-prev" style="background:${t.bg}"><i style="background:${t.bg}"></i><i style="background:${t.panel};border-inline-start:1px solid ${t.line}"></i></span><span>${t.name}<br><small>${t.sub}</small></span></button>`).join('')}</div>
        <div class="set-row"><div><div class="s-label">Light or dark</div><p class="s-help">System follows Windows. Your choice is kept until you change it.</p></div><div class="s-ctrl"><div class="seg" role="radiogroup" aria-label="Colour scheme" id="scheme-seg">${['System', 'Light', 'Dark'].map(s => `<button role="radio" aria-checked="${APP.scheme() === s.toLowerCase() || (s === 'System' && APP.scheme() === 'light dark')}" data-scheme="${s === 'System' ? 'light dark' : s.toLowerCase()}">${s}</button>`).join('')}</div></div><span></span></div>
        <div class="set-row"><div><div class="s-label">Accent colour</div></div><div class="s-ctrl"><div class="swatches" role="radiogroup" aria-label="Accent colour">${[['', 'Theme default', 'var(--accent)'], ['#ED8063|#B4482D', 'Coral', '#ED8063'], ['#B9A4FF|#5B45B8', 'Lilac', '#B9A4FF'], ['#F3C969|#7A5600', 'Sand', '#F3C969'], ['#7CC4FF|#1F5F99', 'Sky', '#7CC4FF']].map(([v, n, c]) => `<button class="swatch" role="radio" aria-checked="${(APP.accent() || '') === v}" aria-label="${n}" data-accent="${v}" style="background:${c}"></button>`).join('')}</div></div><span></span></div>
      </section>
      <section class="set-sec"><h4>Layout</h4>
        ${rowHTML(sel('osc-layout', 'Control bar', ['Floating island', 'Docked bar', 'Minimal (seek bar only)']))}
        <div class="set-row"><div><div class="s-label">Large interface</div><p class="s-help">Bigger text and 44 px targets everywhere.</p></div><div class="s-ctrl"><label class="sw"><input type="checkbox" switch id="large-ui" ${document.documentElement.dataset.ui === 'large' ? 'checked' : ''}><span class="sr">Large interface</span></label></div><span></span></div>
        <div class="set-row"><div><div class="s-label">Reduce transparency</div><p class="s-help">Solid panels instead of glass over the video. Also follows Windows.</p></div><div class="s-ctrl"><label class="sw"><input type="checkbox" switch id="reduce-tr" ${document.documentElement.dataset.transparency === 'reduced' ? 'checked' : ''}><span class="sr">Reduce transparency</span></label></div><span></span></div>
        <div class="set-row"><div><div class="s-label">Right-to-left layout</div><p class="s-help">Preview for Arabic and Hebrew.</p></div><div class="s-ctrl"><label class="sw"><input type="checkbox" switch id="rtl" ${document.dir === 'rtl' ? 'checked' : ''}><span class="sr">Right-to-left layout</span></label></div><span></span></div>
        ${rowHTML(rng('hide-delay', 'Hide controls after', 1, 8, 2.6, ' s'))}
        ${rowHTML(rng('osd-dur', 'On-screen messages last', 1, 5, 1.1, ' s'))}
      </section>
      <section class="set-sec"><h4>Sounds</h4>
        <div class="set-row"><div><div class="s-label">Interface sounds</div><p class="s-help">Off by default. Soft water-like cues for party joins, chat, reactions and sync. Every sound also shows on screen.</p></div><div class="s-ctrl"><label class="sw"><input type="checkbox" switch id="snd-on" ${SOUND.state.on ? 'checked' : ''}><span class="sr">Interface sounds</span></label></div><span></span></div>
        <div class="set-row"><div><div class="s-label">Sound volume</div></div><div class="s-ctrl"><input type="range" class="range" id="snd-vol" min="0" max="100" value="${SOUND.state.vol * 100}" aria-label="Interface sound volume" style="--attr-min:0;--attr-max:100;--control-value:${SOUND.state.vol * 100}"></div><span></span></div>
        <div style="padding:4px 16px 14px;display:grid;gap:6px">${[['join', 'Someone joins or leaves', 'join'], ['chat', 'Chat message', 'chat'], ['react', 'Reaction', 'react'], ['sync', 'Everyone back in sync', 'sync'], ['error', 'Something failed', 'error'], ['ui', 'Clicks and screenshots', 'tick']].map(([g, l, s]) => `<div class="row-actions"><label class="sw"><input type="checkbox" switch data-snd="${g}" ${SOUND.state.muted[g] ? '' : 'checked'}><span>${l}</span></label><span class="grow"></span><button class="btn btn-ghost btn-sm" data-preview="${s}" aria-label="Play preview: ${l}">${icon('play')}Preview</button></div>`).join('')}</div>
      </section>
      <section class="set-sec"><h4>Notifications</h4>
        ${['Decoder fell back to CPU', 'Track switched', 'Frame generation paused or stepped down', 'Update available', 'Who did what in a party'].map((n, i) => rowHTML(sw('n' + i, n, true))).join('')}
      </section>`;
    if (kind === 'keys') return `<section class="set-sec"><h4>Keymap</h4>
        <div class="set-row"><div><div class="s-label">Preset</div><p class="s-help">Start from a familiar layout, then change anything.</p></div><div class="s-ctrl"><select aria-label="Keymap preset"><option>Default</option><option>mpv-compatible</option><option>VLC-like</option><option>MPC-HC-like</option><option>Minimal</option></select></div><span></span></div>
        <div style="padding:10px 16px;display:flex;gap:8px;flex-wrap:wrap"><label class="set-search" style="flex:1 1 200px"><svg class="i"><use href="#i-search"/></svg><input type="search" id="kb-q" placeholder="Search commands or keys" aria-label="Search key bindings"></label><button class="btn btn-sm">${icon('upload')}Import</button><button class="btn btn-sm">${icon('download')}Export</button><button class="btn btn-ghost btn-sm" data-cmd="kb-reset">${icon('reset')}Reset all</button></div>
        <div style="padding:0 6px 10px;overflow:auto"><table class="kb-table"><thead><tr><th>Command</th><th>Keyboard</th><th>Mouse</th><th>Gamepad</th></tr></thead><tbody id="kb-body"></tbody></table></div></section>
      <section class="set-sec"><h4>Mouse and touch</h4>${rowHTML(sel('click', 'Single click on video', ['Play / pause', 'Show controls', 'Nothing']))}${rowHTML(sel('wheel', 'Scroll wheel on video', ['Volume', 'Seek', 'Nothing']))}${rowHTML(sw('gestures', 'Mouse gestures', false))}${rowHTML(sw('touch', 'Touch and trackpad gestures', true, 'Pinch to zoom, two-finger swipe to seek.'))}</section>`;
    if (kind === 'modules') return `<section class="set-sec"><h4>Modules</h4><ul class="mod-list">${[
      ['sparkle', 'Upscaling presets', 'Shader presets and ML upscalers', '38 MB', 'GPU recommended', true],
      ['zap', 'Frame generation', 'T0–T3 tiers, RIFE models via Vulkan', '312 MB', 'GPU for T1–T2', true],
      ['search', 'Online subtitle search', 'OpenSubtitles and more', '0.4 MB', 'Internet', true],
      ['cc', 'Subtitle tools', 'Sync, convert, embed, burn-in', '22 MB', 'Any', true],
      ['wand', 'Speech to text (Whisper)', 'Generate subtitles locally', '466 MB', 'GPU or CPU', false],
      ['audio', 'Intro and outro detection', 'Audio fingerprints across episodes', '6 MB', 'Any', false],
      ['globe', 'Streaming resolver (yt-dlp)', 'Page links, quality selection', '18 MB', 'Internet', true],
      ['cast', 'Cast to Chromecast / DLNA', 'Plugin', '3 MB', 'Network', false, true]].map(([ic, n, d, size, req, on, unavailable]) =>
      `<li class="mod${unavailable ? ' unavailable' : ''}"><span class="m-ico">${icon(ic)}</span><div><b>${n}</b><p>${d}</p><div class="m-meta"><span>${size}</span><span>${req}</span><span>${on ? 'Verified · SHA-256' : 'Not installed'}</span></div></div>
       ${on ? `<label class="sw"><input type="checkbox" switch checked aria-label="${n} enabled"></label>` : `<button class="btn btn-sm" data-cmd="mod-install">${icon('download')}Install</button>`}</li>`).join('')}</ul></section>
      <section class="set-sec"><h4>Scripts</h4><ul class="mod-list"><li class="mod"><span class="m-ico">${icon('terminal')}</span><div><b>trakt-scrobble.lua</b><p>Marks episodes watched on Trakt.</p><div class="m-meta"><span>Permissions: network (api.trakt.tv)</span></div></div><label class="sw"><input type="checkbox" switch aria-label="trakt-scrobble enabled"></label></li></ul></section>`;
    if (kind === 'hardware') return `<div class="hw-grid">
        <div class="hw"><span>Hardware tier</span><span class="tier">High</span><span>Benchmarked Nov 21 · 4.1 ms T1 at 1440p</span><button class="btn btn-sm" style="justify-self:start;margin-top:6px" data-cmd="hw-redetect">${icon('refresh')}Re-detect</button></div>
        <div class="hw"><span>Graphics</span><b>NVIDIA RTX 3070 Ti Laptop</b><span>8 GB · Vulkan 1.3 · driver 581.42</span><span>Decode: H.264 · HEVC 10-bit · AV1 · VP9</span></div>
        <div class="hw"><span>Integrated</span><b>Intel Iris Xe</b><span>Shared memory · Vulkan 1.3</span><span>Decode: H.264 · HEVC · AV1</span></div>
        <div class="hw"><span>Display</span><b>2560 × 1600 · 165 Hz</b><span>HDR off · ICC profile loaded</span></div></div>
      <section class="set-sec"><h4>Which GPU does what</h4>${rowHTML(sel('gpu-render', 'Rendering', ['Auto (dGPU when plugged in)', 'NVIDIA RTX 3070 Ti', 'Intel Iris Xe']))}${rowHTML(sel('gpu-decode', 'Decoding', ['Auto (iGPU on battery)', 'NVIDIA', 'Intel']))}${rowHTML(sel('gpu-fg', 'Frame generation', ['Auto', 'NVIDIA', 'Intel']))}${rowHTML(rng('vram', 'Video memory cap for caches and models', 1, 8, 4, ' GB'))}</section>
      <section class="set-sec"><h4>Safe mode</h4><p class="s-help" style="padding:0 16px 14px">If the driver keeps crashing, start with everything minimal: <code>xen --safe-mode</code>. Xen also steps down by itself after repeated GPU resets, and logs why.</p></section>`;
    if (kind === 'advanced') return `<section class="set-sec"><h4>Config file</h4><p class="s-help" style="padding:0 16px 8px">%APPDATA%\\Xen\\player.conf · saved changes apply immediately.</p>
        <div style="padding:0 16px 14px;display:grid;gap:8px"><label class="sr" for="cfg">Raw config</label><textarea class="code-ed" id="cfg" spellcheck="false">[playback]\nresume = yes\nautonext = yes\nwatched-at = 90\n\n[video]\nhwdec = auto\nvo = gpu-next\ndeband = yes\ntone-mapping = bt.2390\n\n[framegen]\ntier = auto\nflow-scale = 75\ncontent = animation\nmax-source-fps = 6O\n\n[xen]\ndefault-mode = sync\nmax-people = 8</textarea>
        <div class="callout bad" id="cfg-err" role="alert">${icon('error')}<span><b>Line 15:</b> <code>max-source-fps = 6O</code> — expected a number. Did you mean <b>60</b>? Other settings were applied.</span></div>
        <div class="row-actions"><button class="btn btn-sm btn-accent" data-cmd="cfg-fix">Fix to 60</button><button class="btn btn-sm">Open in editor</button></div></div></section>
      <section class="set-sec"><h4>Scripting and IPC</h4>${rowHTML(sw('ipc', 'JSON IPC server', true, '\\\\.\\pipe\\player-ipc · mpv-compatible commands'))}${rowHTML(sw('scripts', 'Run Lua and JavaScript scripts', true, 'Sandboxed. Each script declares its permissions.'))}</section>
      <section class="set-sec"><h4>Logs and data</h4><div style="padding:6px 16px 14px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sm" data-cmd="logs">${icon('terminal')}View logs</button><button class="btn btn-sm">${icon('download')}Export history (JSON)</button><button class="btn btn-sm">${icon('folder')}Move database…</button><button class="btn btn-sm" data-cmd="portable">${icon('external')}Portable mode…</button><button class="btn btn-sm" style="color:var(--bad)" data-cmd="reset-all">${icon('trash')}Reset all settings…</button></div></section>`;
    return '';
  }
  function themes() {
    const r = document.documentElement, p = r.dataset.palette || 'nightswim', c = r.dataset.contrast || '';
    return [
      { id: 'nightswim', name: 'Nightswim', sub: 'Pool and coral · default', bg: '#0B1A1D', panel: '#10252A', line: '#1A3A41', on: p === 'nightswim' && !c },
      { id: 'cutting', name: 'Cutting Room', sub: 'Graphite and key green', bg: '#151515', panel: '#1E1E1E', line: '#353535', on: p === 'cutting' && !c },
      { id: 'oled', name: 'OLED black', sub: 'True black, saves power', bg: '#000', panel: '#07090A', line: '#20272B', on: c === 'oled' },
      { id: 'high', name: 'High contrast', sub: 'Maximum legibility', bg: '#000', panel: '#000', line: '#fff', on: c === 'high' }
    ];
  }

  /* ---------- keybindings (§11) ---------- */
  const KB = [
    ['Play / pause', 'cycle pause', 'Space', 'Left click', 'A'], ['Seek forward 5 s', 'seek 5', '→', 'Wheel down', 'D-pad →'], ['Seek back 5 s', 'seek -5', '←', 'Wheel up', 'D-pad ←'],
    ['Seek forward 60 s', 'seek 60', 'Shift →', '', 'RB'], ['Frame step', 'frame-step', '.', '', ''], ['Frame back', 'frame-back-step', ',', '', ''],
    ['Volume up', 'add volume 5', '↑', '', 'D-pad ↑'], ['Mute', 'cycle mute', 'M', 'Middle click', ''], ['Fullscreen', 'cycle fullscreen', 'F11', 'Double click', 'Y'],
    ['FPS overlay', 'cycle-overlay', 'F', '', 'Back'], ['Video info', 'show-info', 'I', '', ''], ['Hide everything', 'toggle-clean', 'H', '', ''],
    ['Subtitles on / off', 'cycle sub-visibility', 'V', '', 'X'], ['Subtitle delay +100 ms', 'add sub-delay 0.1', 'Ctrl →', '', ''], ['Next subtitle line', 'sub-seek 1', 'Alt →', '', ''],
    ['Picture panel', 'toggle-enhance', 'E', '', ''], ['Compare A/B', 'toggle-compare', 'C', '', ''], ['A-B loop', 'ab-loop', 'Ctrl B', '', ''], ['Speed up', 'multiply speed 1.1', ']', '', ''],
    ['Playlist', 'toggle-panel playlist', 'L', '', ''], ['Xen party panel', 'toggle-panel party', 'X', '', 'Start'], ['Copy invite', 'xen-copy-invite', 'Ctrl Shift I', '', ''],
    ['Screenshot', 'screenshot', 'S', '', ''], ['Go to time', 'goto-time', 'Ctrl G', '', ''], ['Command palette', 'palette', 'Ctrl Shift P', '', ''], ['Open file', 'open', 'Ctrl O', '', ''], ['Picture in picture', 'toggle-pip', 'P', '', '']
  ];
  function renderKeys(q = '') {
    const b = $('#kb-body'); if (!b) return;
    const used = {}; KB.forEach(r => { if (r[2]) (used[r[2]] ||= []).push(r[0]); });
    b.innerHTML = KB.filter(r => !q || (r.join(' ')).toLowerCase().includes(q.toLowerCase())).map((r, i) => {
      const conflict = used[r[2]]?.length > 1 ? used[r[2]].filter(n => n !== r[0]) : null;
      return `<tr><td>${esc(r[0])}<code>${esc(r[1])}</code></td><td><button class="kb-key${conflict ? ' conflict' : ''}" data-kb="${KB.indexOf(r)}" aria-label="${esc(r[0])}: ${esc(r[2] || 'not set')}. Press to change">${esc(r[2] || '—')}</button>${conflict ? `<span class="kb-conflict">Also used by ${esc(conflict.join(', '))}</span>` : ''}</td><td><button class="kb-key" aria-label="${esc(r[0])} mouse: ${esc(r[3] || 'not set')}">${esc(r[3] || '—')}</button></td><td><button class="kb-key" aria-label="${esc(r[0])} gamepad: ${esc(r[4] || 'not set')}">${esc(r[4] || '—')}</button></td></tr>`;
    }).join('');
  }
  let capturing = null;
  function capture(btn) {
    capturing = btn; btn.classList.add('capturing'); btn.textContent = 'Press keys…'; announce('Press the new key combination, or Escape to cancel');
  }
  document.addEventListener('keydown', e => {
    if (!capturing) return; e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { capturing = null; renderKeys($('#kb-q')?.value || ''); return; }
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    const k = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key.replace('Arrow', '').replace('Right', '→').replace('Left', '←').replace('Up', '↑').replace('Down', '↓')].filter(Boolean).join(' ');
    const i = +capturing.dataset.kb, old = KB[i][2]; KB[i][2] = k; capturing = null;
    const again = () => { renderKeys($('#kb-q')?.value || ''); $(`[data-kb="${i}"]`)?.focus(); };
    again();
    const other = KB.findIndex((r, j) => j !== i && r[2] === k);
    toast(other > -1
      ? { html: `<b>${esc(k)}</b> is also <b>${esc(KB[other][0])}</b>.`, kind: 'warn', ico: 'warn', ms: 0, key: 'kb',
          actions: [{ label: `Swap (give it ${old || 'nothing'})`, primary: true, run: () => { KB[other][2] = old; again(); } }, { label: 'Undo', run: () => { KB[i][2] = old; again(); } }] }
      : { html: `<b>${esc(KB[i][0])}</b> is now <b>${esc(k)}</b>.`, ico: 'check', ms: 3500, key: 'kb', actions: [{ label: 'Undo', run: () => { KB[i][2] = old; again(); } }] });
  }, true);

  /* ---------- events ---------- */
  const dlg = $('#dlg-settings');
  /* after a re-render, put focus back on the equivalent control so keyboard users never drop to <body> */
  function refocus(sel) { const el = dlg.querySelector(sel); if (el) el.focus({ focusVisible: true }); else $('#set-body').focus(); }
  dlg.addEventListener('click', e => {
    const g = e.target.closest('[data-g]'); if (g) { $('#set-q').value = ''; render(g.dataset.g); $('#set-body').focus(); return; }
    const rs = e.target.closest('[data-reset]'); if (rs) { const r = all.find(x => x.id === rs.dataset.reset); vals[r.id] = r.def; ($('#set-q').value ? search($('#set-q').value) : render()); refocus(`.set-row[data-id="${r.id}"] input, .set-row[data-id="${r.id}"] select, .set-row[data-id="${r.id}"] [role=radio]`); toast({ text: `${r.label} reset to default.`, ico: 'reset', ms: 2000, key: 'reset' }); return; }
    const sg = e.target.closest('.seg [role=radio][data-v]'); if (sg) { const id = sg.closest('.seg').id.slice(2); vals[id] = sg.dataset.v; refreshRow(id); }
    const th = e.target.closest('[data-theme]'); if (th) { APP.setTheme(th.dataset.theme); render(); refocus(`[data-theme="${th.dataset.theme}"]`); }
    const sc = e.target.closest('[data-scheme]'); if (sc) { APP.setScheme(sc.dataset.scheme); render(); refocus(`[data-scheme="${sc.dataset.scheme}"]`); }
    const ac = e.target.closest('[data-accent]'); if (ac) { APP.setAccent(ac.dataset.accent); render(); refocus(`[data-accent="${ac.dataset.accent}"]`); }
    const pv = e.target.closest('[data-preview]'); if (pv) SOUND.preview(pv.dataset.preview);
    const kb = e.target.closest('[data-kb]'); if (kb) capture(kb);
  });
  dlg.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'set-q') return search(t.value);
    if (t.id === 'kb-q') return renderKeys(t.value);
    if (t.id === 'large-ui') return APP.setPref('ui', t.checked ? 'large' : '');
    if (t.id === 'reduce-tr') return APP.setPref('transparency', t.checked ? 'reduced' : '');
    if (t.id === 'rtl') { document.dir = t.checked ? 'rtl' : 'ltr'; return; }
    if (t.id === 'snd-on') return SOUND.setOn(t.checked);
    if (t.id === 'snd-vol') return SOUND.setVol(t.value / 100);
    if (t.dataset.snd) return SOUND.setMute(t.dataset.snd, !t.checked);
    if (t.id === 'cfg') return;
    const id = t.id?.slice(2); const r = all.find(x => x.id === id); if (!r) return;
    vals[id] = r.type === 'switch' ? t.checked : r.type === 'range' ? +t.value : t.value;
    if (r.type === 'range') t.nextElementSibling.textContent = t.value + (r.unit || '');
    refreshRow(id);
  });
  function refreshRow(id) {
    const r = all.find(x => x.id === id); const row = $(`.set-row[data-id="${id}"]`); if (!row) return;
    row.classList.toggle('changed', vals[id] !== r.def);
    $$('.seg [role=radio]', row).forEach(b => b.setAttribute('aria-checked', b.dataset.v === vals[id]));
  }
  dlg.addEventListener('keydown', e => {
    const g = e.target.closest('.seg[role=radiogroup], .theme-cards, .swatches'); if (!g || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault(); const items = $$('[role=radio]', g); const i = items.indexOf(e.target); const n = items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length]; n.focus(); n.click();
  });

  function open(group) { render(group || current); if (!dlg.open) dlg.showModal(); if (!group) $('#set-q').focus(); }
  return { open, render, G, all };
})();
