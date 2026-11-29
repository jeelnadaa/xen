/* App core: command system (§11), menus, keyboard, palette, home, dialogs, themes, design tour. */
window.APP = (() => {
  const { $, $$, fmt, esc, toast, openDialog, announce, defineMenu, openMenu, closeMenus } = UI;
  const P = PLAYER, S = P.S, D = DATA, X = XEN.X;
  const app = $('#app'), root = document.documentElement;
  X.isHost = true;

  /* ======================= themes ======================= */
  const store = (k, v) => { try { v == null || v === '' ? localStorage.removeItem('player.' + k) : localStorage.setItem('player.' + k, v); } catch (e) {} };
  const meta = $('meta[name="color-scheme"]');
  function scheme() { return meta.content; }
  function setScheme(v) { meta.content = v; store('scheme', v === 'light dark' ? null : v); SCENE_HOME?.redraw(); updateThemeColor(); }
  function setTheme(id) {
    if (id === 'oled' || id === 'high') { root.dataset.contrast = id; store('contrast', id); }
    else { delete root.dataset.contrast; store('contrast', null); root.dataset.palette = id; store('palette', id === 'nightswim' ? null : id); if (id === 'nightswim') delete root.dataset.palette; }
    toast({ text: 'Theme: ' + { nightswim: 'Nightswim', cutting: 'Cutting Room', oled: 'OLED black', high: 'High contrast' }[id], ico: 'contrast', ms: 1800, key: 'theme' });
    SCENE_HOME?.redraw(); updateThemeColor();
  }
  let accent = '';
  function setAccent(v) {
    accent = v;
    if (!v) { root.style.removeProperty('--accent'); root.style.removeProperty('--accent-tint'); root.style.removeProperty('--focus'); return; }
    const [d, l] = v.split('|');
    root.style.setProperty('--accent', `light-dark(${l}, ${d})`); root.style.setProperty('--focus', `light-dark(${l}, ${d})`);
    root.style.setProperty('--accent-tint', `light-dark(color-mix(in oklab, ${l} 16%, white), color-mix(in oklab, ${d} 22%, #111619))`);
  }
  function setPref(k, v) { v ? root.dataset[k] = v : delete root.dataset[k]; store(k, v); }
  function updateThemeColor() { $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor; }
  window.addEventListener('storage', e => { if (e.key === 'player.scheme') meta.content = e.newValue ?? 'light dark'; });

  /* ======================= dock ======================= */
  let KB_NAV = false;
  addEventListener('keydown', () => KB_NAV = true, true);
  addEventListener('pointerdown', () => KB_NAV = false, true);
  function dock(name, force) {
    const d = $('#dock');
    if (!name || (app.dataset.dock === name && !force)) { app.dataset.dock = ''; d.hidden = true; $$('[data-cmd^="dock "]').forEach(b => b.removeAttribute('aria-expanded')); $('#stage').focus(); return; }
    app.dataset.dock = name; d.hidden = false;
    ['playlist', 'party', 'subs'].forEach(n => { $('#pane-' + n).hidden = n !== name; $('#tab-' + n).setAttribute('aria-selected', n === name); $('#tab-' + n).tabIndex = n === name ? 0 : -1; });
    if (name === 'party') { XEN.clearUnread(); }
    $('#btn-xen').setAttribute('aria-pressed', name === 'party');
    requestAnimationFrame(() => $('#tab-' + name).focus({ focusVisible: KB_NAV }));
  }
  $('#dock-tabs').addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault();
    const tabs = $$('[role=tab]', $('#dock-tabs')); const i = tabs.indexOf(document.activeElement);
    const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]; dock(n.id.slice(4));
  });
  function subTab(name, group = 'stab', prefix = 'st', pane = 'sp') {
    $$(`[id^="${prefix}-"]`).forEach(t => { const on = t.id === `${prefix}-${name}`; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    $$(`[id^="${pane}-"]`).forEach(p => p.hidden = p.id !== `${pane}-${name}`);
    if (name === 'sync') PANELS.renderSync();
    if (name === 'chat') XEN.clearUnread();
  }

  /* ======================= commands ======================= */
  const C = {
    'toggle-pause': () => P.setPlaying(!S.playing),
    'prev': () => toast({ text: 'Previous: S01E04 · Spring Tide (watched). Press again to play it.', ico: 'prev', ms: 2500 }),
    'next': () => P.nextEpisode(),
    'mute': () => P.toggleMute(),
    'toggle-remaining': () => { S.remaining = !S.remaining; $('#btn-time').dataset.tip = S.remaining ? 'Show elapsed time' : 'Show remaining time'; },
    'fullscreen': () => P.fullscreen(),
    'pip': () => { const p = $('#pip'); p.hidden = !p.hidden; toast({ text: p.hidden ? 'Back to the main window.' : 'Picture in picture. Stays on top of other windows.', ico: 'pip', ms: 2200, key: 'pip' }); },
    'enhance': (a, ev) => { const e = $('#enhance'); const t = $('#btn-enhance'); if (e.matches(':popover-open')) { e.hidePopover(); return; } e.showPopover(); const r = t.getBoundingClientRect(); const er = e.getBoundingClientRect(); e.style.left = Math.max(8, Math.min(innerWidth - er.width - 8, r.right - er.width)) + 'px'; e.style.top = Math.max(8, r.top - er.height - 10) + 'px'; t.setAttribute('aria-expanded', 'true'); e.addEventListener('toggle', ev2 => { if (ev2.newState === 'closed') t.setAttribute('aria-expanded', 'false'); }, { once: true }); e.querySelector('[aria-checked=true]')?.focus(); },
    'compare': () => { $('#enhance').hidePopover?.(); P.compare(); },
    'fps': () => { $('#enhance').hidePopover?.(); P.cycleFps(); },
    'dock': a => dock(a), 'dock-close': () => dock(''),
    'ptab': a => subTab(a, 'ptab', 'pt', 'pp'), 'stab': a => subTab(a),
    'xen': () => dock('party'),
    'skip-intro': () => P.skipIntro(), 'play-next-now': () => P.nextEpisode(), 'cancel-upnext': () => P.cancelUpNext(),
    'palette': () => palette(), 'settings': a => SETTINGS.open(a), 'tour': () => tour(),
    'open-file': () => openFile(), 'open-url': () => openUrl(), 'goto': () => { openDialog('dlg-goto'); $('#goto-in').value = ''; },
    'history': () => history(), 'restore-session': () => { $('#restore').hidden = true; P.load({ title: 'Tidewater', sub: 'S01E05 · The Long Reflection', t: 1002, hue: 190 }); resumeToast(); },
    'dismiss-restore': () => { $('#restore').hidden = true; announce('Dismissed'); },
    'start-party': () => XEN.startDialog(1), 'join-party': () => XEN.join(1), 'invite': () => XEN.invite(),
    'copy-code': () => XEN.copy(X.code, 'Party code copied'), 'copy-link': () => XEN.copy(XEN.inviteLink(), 'Invite link copied'),
    'regen-code': () => { X.code = 'XEN-' + Math.random().toString(36).slice(2, 6).toUpperCase() + '-TIDE-' + Math.floor(Math.random() * 90 + 10); XEN.invite(); toast({ text: 'New code made. The old one stopped working.', ico: 'refresh', ms: 2500 }); },
    'xen-end': () => XEN.confirmEnd(), 'xen-overlay': () => XEN.toggleOverlay(), 'xen-dnd': () => XEN.toggleDnd(), 'xen-attrib': () => XEN.toggleAttrib(),
    'xen-export': () => toast({ text: 'Chat saved as Friday-at-Rias-2026-11-22.txt', ico: 'download', ms: 3000 }),
    'xen-continue-without': () => { XEN.resolveWait(false); toast({ text: 'Continuing without Jun. Jun will catch up when ready.', ico: 'play', ms: 3000 }); },
    'xen-tunnel': () => toast({ html: 'Tailscale found. Friends on your tailnet can join at <b>100.84.12.7:47820</b>.', ico: 'tunnel', ms: 5000, actions: [{ label: 'Copy address' }] }),
    'xen-relay': () => toast({ text: 'Ria can relay for others (open connection, 24 ms). Asked her to confirm.', ico: 'relay', ms: 4000 }),
    'xen-promote': () => toast({ text: 'Milo is now a co-host.', ico: 'crown', ms: 2500 }), 'xen-mute': () => toast({ text: 'Milo is muted in chat for this party.', ico: 'bellOff', ms: 2500 }),
    'xen-kick': () => toast({ text: 'Jun was removed. They can rejoin with the code.', ico: 'door', ms: 3000, actions: [{ label: 'Undo' }] }), 'xen-ban': () => toast({ text: 'Banned for this party. The ban list stays on your computer.', ico: 'error', ms: 3000 }),
    'xen-quality': () => toast({ text: "Jun's stream capped at 720p · 2 Mbps.", ico: 'signal', ms: 2500 }), 'xen-slow': () => toast({ text: 'Slow mode on: 1 message every 10 s.', ico: 'clock', ms: 2500 }),
    'perm-queue': () => { subTab('people', 'ptab', 'pt', 'pp'); },
    'sub-delay': (a, ev) => PANELS.subDelay(1, +a, ev), 'sub2-delay': (a, ev) => PANELS.subDelay(2, +a, ev),
    'sub-delay-reset': () => { S.subDelay = 0; S.sub2Delay = 0; PANELS.renderStyle(); P.osd('cc', 'Subtitle delay reset'); },
    'sync-voice': a => PANELS.syncCmd('sync-voice', a), 'sync-line': a => PANELS.syncCmd('sync-line', a), 'sync-undo': () => PANELS.syncCmd('sync-undo'), 'sync-redo': () => PANELS.syncCmd('sync-redo'), 'sync-reset': () => PANELS.syncCmd('sync-reset'), 'sync-auto': () => PANELS.syncCmd('sync-auto'),
    'sync-apply': a => { S.subDelay = -2300; toast({ html: a === 'file' ? 'Saved <b>Tidewater.S01E05.WEB.en.synced.srt</b>. Original kept.' : a === 'overwrite' ? 'Overwrote the subtitle. Backup saved as <b>.srt.bak</b>.' : 'Synced timing applied for this session.', ico: 'check', ms: 4000, actions: [{ label: 'Undo' }] }); SOUND.play('sync'); },
    'sub-apply': a => { toast({ html: `Using <b>${esc(D.subResults[+a].name)}</b>`, ico: 'check', ms: 3500, key: 'track' }); }, 'sub-apply2': a => toast({ html: 'Added as secondary (top) subtitle.', ico: 'check', ms: 2500 }),
    'find-retry': () => { PANELS.renderFind(); },
    'tool-convert': () => toast({ text: 'Saved Tidewater - 05.en.ass as SRT. Styles kept where SRT allows.', ico: 'check', ms: 3000 }),
    'tool-mux': () => toast({ html: 'Created <b>Tidewater - 05 [subs].mkv</b> in 3 s. Original untouched.', ico: 'check', ms: 4000, actions: [{ label: 'Show in folder' }] }),
    'tool-burn': () => PANELS.progressJob($('#burn-prog'), 'Burning in with NVENC', 9, () => toast({ text: 'Burn-in finished: Tidewater - 05 [hardsub].mp4', ico: 'check', ms: 4000 })),
    'tool-whisper': () => PANELS.progressJob($('#whisper-prog'), 'Transcribing (small, GPU)', 7, () => toast({ html: 'Generated <b>Tidewater - 05.ja.machine.srt</b>. Labelled machine-generated.', ico: 'wand', ms: 4500 })),
    'find-missing': () => toast({ text: 'Looked in sibling folders: Episode 8 not found. Xen will skip it and show this gap.', ico: 'search', ms: 4000 }),
    'save-playlist': () => toast({ text: 'Saved Tidewater S1.m3u8', ico: 'download', ms: 2500 }),
    'copy-path': () => XEN.copy('D:\\Series\\Tidewater\\Season 1\\[Kelp] Tidewater - 05.mkv', 'File path copied'),
    'copy-time': () => XEN.copy(fmt(S.t), `Timestamp ${fmt(S.t)} copied`), 'reveal': () => toast({ text: 'Opened the folder in File Explorer.', ico: 'folder', ms: 2000 }),
    'info': () => P.info(), 'screenshot': () => P.screenshot(), 'ab-loop': () => P.abLoop(), 'clean': () => clean(),
    'audio-only': () => P.load({ film: 'audio', title: 'Field Recordings Vol. 2', sub: 'Track 3 · Low Tide Theme', t: 30 }),
    'sleep': a => toast({ text: a === 'ep' ? 'Will stop after this episode.' : `Sleep timer: stops in ${a} min.`, ico: 'moon', ms: 2500 }),
    'speed': a => P.setSpeed(+a), 'aspect': a => P.osd('crop', 'Aspect ' + a),
    'track-audio': a => { toast({ text: `Audio: ${a}. Remembered for Tidewater.`, ico: 'audio', ms: 2500, key: 'track' }); },
    'track-sub': a => { S.subOn = a !== 'off'; toast({ text: a === 'off' ? 'Subtitles off' : `Subtitles: ${a}`, ico: 'cc', ms: 2200, key: 'track' }); },
    'logs': () => logs(), 'update': () => update(), 'whatsnew': () => whatsNew(),
    'cfg-fix': () => { const t = $('#cfg'); t.value = t.value.replace('6O', '60'); $('#cfg-err').outerHTML = `<div class="callout ok" role="status">${icon('check')}<span>Config is valid. Applied.</span></div>`; },
    'kb-reset': () => toast({ text: 'All key bindings back to the Default keymap.', ico: 'reset', ms: 2500, actions: [{ label: 'Undo' }] }),
    'hw-redetect': () => toast({ text: 'Benchmark done in 2.8 s. Tier: High. Nothing changed.', ico: 'chip', ms: 3000 }),
    'mod-install': () => toast({ text: 'Whisper (466 MB) downloading in the background. Checksum verified on finish.', ico: 'download', ms: 3500 }),
    'reset-all': () => confirm('Reset every setting?', 'Your history, playlists and party chats are kept. Key bindings return to Default.', 'Reset settings', () => toast({ text: 'Settings reset. A backup was saved.', ico: 'reset', ms: 3000 })),
    'portable': () => toast({ text: 'Portable mode: settings, history and modules move next to Xen.exe. Restart to finish.', ico: 'external', ms: 4000 }),
    'decoder-fail': () => toast({ html: '<b>Hardware decoding failed</b> for this file, using CPU. Playback continues.', kind: 'warn', ico: 'chip', ms: 5000, key: 'dec', actions: [{ label: "Don't show again", run: () => UI.toastMutes.add('dec') }] }),
    'corrupt': () => { P.setPlaying(false, true); toast({ html: '<b>This file is damaged near 41:20.</b> Try skipping ahead, or play the next episode.', kind: 'bad', ico: 'error', ms: 0, actions: [{ label: 'Skip ahead 30 s', primary: true }, { label: 'Next episode', run: () => P.nextEpisode() }] }); SOUND.play('error'); },
    'fg-stepdown': () => toast({ html: '<b>Frame generation stepped down</b> to Performance mode: GPU too busy for 3 s. It goes back up when it can.', kind: 'warn', ico: 'zap', ms: 6000, key: 'fg', actions: [{ label: 'Details', run: () => { S.fps = 2; P.cycleFps(); } }] }),
    'worker-crash': () => toast({ html: '<b>Frame generation stopped unexpectedly</b> and restarted. You saw normal frames meanwhile.', kind: 'warn', ico: 'refresh', ms: 6000, actions: [{ label: 'View log', run: () => logs() }] }),
    'device-gone': () => toast({ html: 'Headphones unplugged. Switched to <b>Speakers (Realtek)</b> and paused.', ico: 'audio', ms: 4000 }),
    'stream-error': () => openUrl('error'), 'buffering': () => P.osd('refresh', 'Buffering… 64%'),
    'wait': () => XEN.waitFor('jun'), 'mismatch': () => XEN.mismatch(), 'reconnect': () => XEN.reconnect(),
    'react-demo': () => { XEN.react('😂', 'ria'); setTimeout(() => XEN.react('🔥', 'milo'), 300); setTimeout(() => XEN.react('😭', 'jun'), 600); },
    'attrib-demo': () => XEN.attribute('Ria', 'paused at ' + fmt(S.t))
  };
  function run(str, ev, src) {
    const [name, ...rest] = str.trim().split(' '); const a = rest.join(' ');
    if (C[name]) { closeMenus(); C[name](a, ev, src); return true; }
    return false;
  }
  document.addEventListener('click', e => {
    const m = e.target.closest('[data-menu]'); if (m && !m.matches('[aria-disabled="true"]')) { e.preventDefault(); const id = m.dataset.menu; if (m.dataset.person) UI._person = m.dataset.person; openMenu(id, m); return; }
    const b = e.target.closest('[data-cmd]'); if (!b || b.matches('[aria-disabled="true"]')) return;
    if (b.tagName === 'A') e.preventDefault();
    const cmd = b.dataset.cmd; if (!cmd) return;
    if (cmd === 'tour' || run(cmd, e, b)) { if (cmd === 'tour') tour(); if (b.closest('dialog') && /^(settings|start-party|history|logs)/.test(cmd) === false && b.closest('#dlg-party') && cmd === 'start-party') return; }
  });

  /* ======================= menus ======================= */
  defineMenu('m-file', () => Object.assign([{ label: 'Open file…', icon: 'file', keys: 'Ctrl O', cmd: 'open-file' }, { label: 'Open link…', icon: 'globe', keys: 'Ctrl V', cmd: 'open-url' }, { label: 'Open folder…', icon: 'folder', cmd: 'open-file' }, '-', { label: 'History', icon: 'history', keys: 'Ctrl H', cmd: 'history' }, { label: 'Save playlist…', icon: 'download', cmd: 'save-playlist' }, '-', { label: 'Show in folder', icon: 'folder', cmd: 'reveal' }, { label: 'Copy file path', icon: 'copy', cmd: 'copy-path' }], { label: 'File' }));
  defineMenu('m-playback', () => Object.assign([{ label: S.playing ? 'Pause' : 'Play', icon: S.playing ? 'pause' : 'play', keys: 'Space', cmd: 'toggle-pause' }, { label: 'Go to time…', icon: 'clock', keys: 'Ctrl G', cmd: 'goto' }, { label: 'A-B loop', icon: 'ab', keys: 'Ctrl B', cmd: 'ab-loop' }, { label: 'Next episode', icon: 'next', keys: 'Shift N', cmd: 'next' }, '-', { h: 'Sleep timer' }, { label: 'Stop after this episode', icon: 'moon', cmd: 'sleep ep' }, { label: 'In 30 minutes', icon: 'clock', cmd: 'sleep 30' }, '-', { label: 'Audio only', icon: 'music', cmd: 'audio-only' }], { label: 'Playback' }));
  defineMenu('m-subs', () => Object.assign([{ label: 'Subtitle panel', icon: 'cc', keys: 'Shift V', cmd: 'dock subs' }, { label: 'Two-point sync…', icon: 'flag', cmd: 'subs-sync' }, { label: 'Find online…', icon: 'search', cmd: 'subs-find' }, { label: 'Tools: convert, embed, generate', icon: 'wand', cmd: 'subs-tools' }], { label: 'Subtitles' }));
  defineMenu('m-video', () => Object.assign([{ label: 'Picture: upscaling & frame gen', icon: 'sparkle', keys: 'E', cmd: 'enhance' }, { label: 'Compare A/B', icon: 'split', keys: 'C', cmd: 'compare' }, { label: 'Performance overlay', icon: 'gauge', keys: 'F', cmd: 'fps' }, { label: 'Video info', icon: 'info', keys: 'I', cmd: 'info' }, '-', { label: 'Screenshot', icon: 'camera', keys: 'S', cmd: 'screenshot' }, { label: 'Hide everything', icon: 'eyeOff', keys: 'H', cmd: 'clean' }, { label: 'Picture in picture', icon: 'pip', keys: 'P', cmd: 'pip' }, { label: 'Always on top', check: false, cmd: 'pin' }], { label: 'Video' }));
  defineMenu('m-xen', () => Object.assign(X.on ? [{ label: 'Party panel', icon: 'xen', keys: 'X', cmd: 'xen' }, { label: 'Invite…', icon: 'link', keys: 'Ctrl Shift I', cmd: 'invite' }, { label: 'Leave or end party…', icon: 'door', cmd: 'xen-end', danger: true }] : [{ label: 'Start party…', icon: 'xen', cmd: 'start-party' }, { label: 'Join with a code…', icon: 'link', cmd: 'join-party' }], { label: 'Xen' }));
  defineMenu('m-help', () => Object.assign([{ label: 'Keyboard shortcuts', icon: 'keyboard', cmd: 'settings controls' }, { label: "What's new in 1.4", icon: 'sparkle', cmd: 'whatsnew' }, { label: 'Check for updates', icon: 'refresh', cmd: 'update' }, { label: 'Logs', icon: 'terminal', cmd: 'logs' }], { label: 'Help' }));
  defineMenu('m-speed', () => Object.assign([{ h: 'Speed · pitch corrected' }, ...[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3].map(v => ({ label: v + '×', radio: true, on: S.speed === v, cmd: 'speed ' + v })), '-', { label: 'Custom… (0.1× – 8×)', icon: 'sliders', cmd: 'palette' }], { label: 'Speed' }));
  defineMenu('m-subtracks', () => Object.assign([{ h: 'Primary' }, { label: 'English · ASS', radio: true, on: S.subOn, cmd: 'track-sub English' }, { label: 'English SDH · SRT', radio: true, on: false, cmd: 'track-sub English SDH' }, { label: 'Off', radio: true, on: !S.subOn, cmd: 'track-sub off' }, { h: 'Secondary' }, { label: 'Japanese · .ja.srt', radio: true, on: S.sub2On, cmd: 'track-sub Japanese (secondary)' }, '-', { label: 'Style, delay and sync…', icon: 'sliders', cmd: 'dock subs' }, { label: 'Find online…', icon: 'search', cmd: 'subs-find' }], { label: 'Subtitles' }));
  defineMenu('m-audiotracks', () => Object.assign([{ h: 'Audio track' }, { label: 'Japanese · Opus 5.1', sub: 'Default', radio: true, on: true, cmd: 'track-audio Japanese' }, { label: 'English · AAC 2.0', radio: true, on: false, cmd: 'track-audio English' }, '-', { label: 'Night mode', check: false, cmd: 'track-audio night mode' }, { label: 'Audio delay…', icon: 'clock', cmd: 'settings audio' }, { label: 'Output: Speakers (Realtek)', icon: 'audio', cmd: 'settings audio' }], { label: 'Audio' }));
  defineMenu('m-more', () => Object.assign([{ label: 'Go to time…', icon: 'clock', keys: 'Ctrl G', cmd: 'goto' }, { label: 'A-B loop', icon: 'ab', keys: 'Ctrl B', cmd: 'ab-loop' }, { label: 'Frame step', icon: 'frameFwd', keys: '.', cmd: 'frame 1' }, { label: 'Screenshot', icon: 'camera', keys: 'S', cmd: 'screenshot' }, { label: 'Video info', icon: 'info', keys: 'I', cmd: 'info' }, '-', { h: 'Aspect' }, ...['Auto', '16:9', '4:3', '2.39:1', 'Crop to fill'].map((v, i) => ({ label: v, radio: true, on: i === 0, cmd: 'aspect ' + v })), '-', { label: 'Always on top', check: false, cmd: 'pin' }, { label: 'Hide everything', icon: 'eyeOff', keys: 'H', cmd: 'clean' }], { label: 'More' }));
  defineMenu('m-plsort', () => Object.assign([{ h: 'Sort' }, ...['Natural (episode order)', 'Name', 'Date modified', 'Size', 'Duration', 'Shuffle', 'Reverse'].map((v, i) => ({ label: v, radio: true, on: i === 0, cmd: 'sort' })), '-', { label: 'Skip duplicates', check: true, cmd: 'sort' }, { label: 'Fix series detection…', icon: 'sliders', cmd: 'sort' }, { label: 'Load playlist…', icon: 'upload', cmd: 'sort' }], { label: 'Playlist options' }));
  defineMenu('m-plitem', () => Object.assign([{ label: 'Play now', icon: 'play', cmd: 'sort' }, { label: 'Play next', icon: 'next', cmd: 'sort' }, { label: 'Play last', icon: 'list', cmd: 'sort' }, { label: 'Move to top', icon: 'chevUp', cmd: 'sort' }, '-', { label: 'Mark as watched', icon: 'check', cmd: 'sort' }, { label: 'Show in folder', icon: 'folder', cmd: 'reveal' }, { label: 'Remove from playlist', icon: 'trash', cmd: 'sort', danger: true }], { label: 'Episode options' }));
  defineMenu('m-syncapply', () => Object.assign([{ label: 'For this session only', icon: 'play', cmd: 'sync-apply session' }, { label: 'Save as new file (.synced.srt)', icon: 'download', cmd: 'sync-apply file' }, { label: 'Overwrite (keeps a .bak)', icon: 'refresh', cmd: 'sync-apply overwrite' }], { label: 'Apply sync' }));
  Object.assign(C, {
    'subs-sync': () => { dock('subs'); subTab('sync'); }, 'subs-find': () => { dock('subs'); subTab('find'); }, 'subs-tools': () => { dock('subs'); subTab('tools'); },
    'frame': a => P.frameStep(+a), 'pin': () => toast({ text: 'Always on top: on', ico: 'pin', ms: 2000 }),
    'sort': () => toast({ text: 'Done.', ico: 'check', ms: 1500, key: 'sort' })
  });

  /* ======================= keyboard ======================= */
  const typing = el => el.closest('input, textarea, select, [contenteditable], dialog');
  document.addEventListener('keydown', e => {
    /* the palette is reachable from anywhere; every other shortcut stays out of text fields and open dialogs */
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); if (!$('#dlg-palette').open) { $$('dialog[open]').forEach(d => d.close()); palette(); } return; }
    if (typing(e.target) || $('dialog[open]')) return;
    if (e.ctrlKey && e.key === ',') { e.preventDefault(); return SETTINGS.open(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); return openFile(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'h') { e.preventDefault(); return history(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'g') { e.preventDefault(); return C.goto(); }
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'i' && X.on) { e.preventDefault(); return XEN.copy(XEN.inviteLink(), 'Invite link copied'); }
    if (typing(e.target) || $('dialog[open]')) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'v' && app.dataset.view === 'home') { e.preventDefault(); return openUrl('paste'); }
    if (e.key === 'Escape') { if ($('#tour').hidden === false) return tour(); if (app.dataset.clean === 'true') return clean(); if (S.compare) return P.compare(false); if (app.dataset.dock) return dock(''); return; }
    if (app.dataset.view !== 'player' || e.target.closest('.menu, .enhance')) return;
    if (e.target.closest('.pl-item, [role=tab], .lines, .preset, .seg, #chat')) return;
    const k = e.key, isBtn = e.target.closest('button, a, [role=slider], summary, [role=option]');
    if (isBtn && (k === ' ' || k === 'Enter')) return;   /* let focused controls activate normally */
    const map = {
      ' ': () => !isBtn && P.setPlaying(!S.playing), 'k': () => P.setPlaying(!S.playing),
      'ArrowRight': () => e.ctrlKey ? PANELS.subDelay(1, 100, { altKey: e.altKey, shiftKey: false }) : e.altKey ? P.seek(S.t + 3, { ico: 'cc', text: 'Next line' }) : P.seekBy(e.shiftKey ? 60 : 5),
      'ArrowLeft': () => e.ctrlKey ? PANELS.subDelay(1, -100, { altKey: e.altKey }) : e.altKey ? P.seek(S.t - 3, { ico: 'cc', text: 'Previous line' }) : P.seekBy(e.shiftKey ? -60 : -5),
      'ArrowUp': () => P.setVol(S.vol + 5), 'ArrowDown': () => P.setVol(S.vol - 5),
      'j': () => P.seekBy(-10), 'l': () => dock('playlist'), 'm': () => P.toggleMute(), 'f': () => P.cycleFps(), 'i': () => P.info(), 'h': () => clean(),
      '.': () => P.frameStep(1), ',': () => P.frameStep(-1), ']': () => P.setSpeed(S.speed + .1), '[': () => P.setSpeed(S.speed - .1), '\\': () => P.setSpeed(1),
      'e': () => C.enhance(), 'c': () => P.compare(), 'x': () => dock('party'), 'p': () => C.pip(), 's': () => P.screenshot(), 'v': () => { S.subOn = !S.subOn; P.osd('cc', S.subOn ? 'Subtitles on' : 'Subtitles off'); },
      'F11': () => P.fullscreen(), 'Enter': () => !isBtn && P.fullscreen()
    };
    if (e.ctrlKey && k.toLowerCase() === 'b') { e.preventDefault(); return P.abLoop(); }
    if (/^[0-9]$/.test(k) && !e.ctrlKey && !e.altKey) { P.seek(S.dur * +k / 10, { ico: 'fwd10', text: `${k}0% · ${fmt(S.dur * +k / 10)}` }); return; }
    const fn = map[k] || map[k.toLowerCase()];
    if (fn && !e.ctrlKey || (fn && (k === 'ArrowLeft' || k === 'ArrowRight'))) { e.preventDefault(); fn(); P.poke(); }
  });

  /* ======================= command palette (§11) ======================= */
  const palItems = () => [
    ...Object.entries({ 'Play / pause': ['toggle-pause', 'Space', 'play'], 'Go to time…': ['goto', 'Ctrl G', 'clock'], 'Open file…': ['open-file', 'Ctrl O', 'file'], 'Open link…': ['open-url', 'Ctrl V', 'globe'],
      'Next episode': ['next', 'Shift N', 'next'], 'A-B loop': ['ab-loop', 'Ctrl B', 'ab'], 'Screenshot': ['screenshot', 'S', 'camera'], 'Toggle performance overlay': ['fps', 'F', 'gauge'], 'Video info': ['info', 'I', 'info'],
      'Compare A/B (upscaling)': ['compare', 'C', 'split'], 'Picture: upscaling and frame generation': ['enhance', 'E', 'sparkle'], 'Subtitle: two-point sync': ['subs-sync', '', 'flag'], 'Subtitle: find online': ['subs-find', '', 'search'],
      'Subtitle: generate with Whisper': ['subs-tools', '', 'wand'], 'Subtitle delay +100 ms': ['sub-delay 100', 'Ctrl →', 'cc'], 'Subtitle delay −100 ms': ['sub-delay -100', 'Ctrl ←', 'cc'], 'Playlist': ['dock playlist', 'L', 'list'],
      'Xen: start party': ['start-party', '', 'xen'], 'Xen: join party': ['join-party', '', 'xen'], 'Xen: copy invite link': ['copy-link', 'Ctrl Shift I', 'link'], 'Xen: toggle chat overlay': ['xen-overlay', '', 'chat'], 'Xen: leave or end party': ['xen-end', '', 'door'],
      'Hide everything': ['clean', 'H', 'eyeOff'], 'Picture in picture': ['pip', 'P', 'pip'], 'Fullscreen': ['fullscreen', 'F11', 'full'], 'Speed 1.5×': ['speed 1.5', '', 'speed'], 'Speed 1×': ['speed 1', '\\', 'speed'],
      'Stop after this episode': ['sleep ep', '', 'moon'], 'History': ['history', 'Ctrl H', 'history'], 'Check for updates': ['update', '', 'refresh'], 'View logs': ['logs', '', 'terminal'], 'Audio only mode': ['audio-only', '', 'music'] })
      .map(([l, [c, k, i]]) => ({ g: 'Commands', label: l, cmd: c, keys: k, icon: i })),
    ...SETTINGS.G.map(g => ({ g: 'Settings', label: 'Settings: ' + g.name, cmd: 'settings ' + g.id, icon: g.icon })),
    ...SETTINGS.all.filter(r => r.label).map(r => ({ g: 'Settings', deep: true, label: r.label, sub: r.group.name, cmd: 'settings ' + r.group.id, icon: r.group.icon, kw: r.kw })),
    { g: 'Settings', label: 'Theme: Cutting Room', cmd: 'theme cutting', icon: 'contrast' }, { g: 'Settings', label: 'Theme: Nightswim', cmd: 'theme nightswim', icon: 'contrast' }, { g: 'Settings', label: 'Theme: OLED black', cmd: 'theme oled', icon: 'contrast' }, { g: 'Settings', label: 'Theme: High contrast', cmd: 'theme high', icon: 'contrast' },
    ...D.recent.map(r => ({ g: 'Recent files', label: r.name, sub: r.state, cmd: 'restore-session', icon: r.name.startsWith('http') ? 'globe' : 'file' }))
  ];
  C.theme = a => setTheme(a);
  let palSel = 0, palRes = [];
  function fuzzy(q, s) { if (!q) return [0, esc(s)]; let i = 0, score = 0, out = '', last = -2; const L = s.toLowerCase(); q = q.toLowerCase();
    for (let j = 0; j < s.length; j++) { if (i < q.length && L[j] === q[i]) { score += j === last + 1 ? 3 : 1; if (j === 0 || s[j - 1] === ' ') score += 2; out += '<mark>' + esc(s[j]) + '</mark>'; last = j; i++; } else out += esc(s[j]); }
    return i === q.length ? [score, out] : null; }
  function renderPal() {
    const q = $('#pal-input').value.trim();
    palRes = palItems().filter(it => q || !it.deep).map(it => { const f = fuzzy(q, it.label) || (it.kw && it.kw.includes(q.toLowerCase()) && [1, esc(it.label)]); return f && { ...it, score: f[0], html: f[1] }; }).filter(Boolean);
    if (q) palRes.sort((a, b) => b.score - a.score); palRes = palRes.slice(0, 40);
    palSel = Math.min(palSel, palRes.length - 1);
    let g = '', n = 0;
    $('#pal-list').innerHTML = palRes.length ? palRes.map((it, i) => { const head = !q && it.g !== g ? `<li class="pal-group" role="presentation">${(g = it.g)}</li>` : ''; return head + `<li role="option" id="pal-${i}" aria-selected="${i === palSel}" data-i="${i}" style="--n:${n++}">${icon(it.icon || 'command')}<span>${it.html}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.keys ? `<kbd>${esc(it.keys)}</kbd>` : '<span></span>'}</li>`; }).join('')
      : `<li class="pal-group" role="presentation" style="text-transform:none;letter-spacing:0;font-size:var(--fs-sm);font-weight:600;padding:24px;text-align:center">No commands match “${esc(q)}”. Try fewer letters.</li>`;
    $('#pal-input').setAttribute('aria-activedescendant', palRes.length ? 'pal-' + palSel : '');
    $('#pal-count').textContent = palRes.length + ' results';
    $('#pal-' + palSel)?.scrollIntoView({ block: 'nearest' });
  }
  function palette() { const d = $('#dlg-palette'); $('#pal-input').value = ''; palSel = 0; $('#pal-list').classList.add('fresh'); setTimeout(() => $('#pal-list').classList.remove('fresh'), 600); renderPal(); if (!d.open) d.showModal(); $('#pal-input').focus(); }
  $('#pal-input').addEventListener('input', () => { palSel = 0; renderPal(); });
  $('#pal-input').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % palRes.length; renderPal(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + palRes.length) % palRes.length; renderPal(); }
    if (e.key === 'Enter' && palRes[palSel]) { e.preventDefault(); const c = palRes[palSel].cmd; $('#dlg-palette').close(); setTimeout(() => run(c), 60); }
  });
  $('#pal-list').addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) { $('#dlg-palette').close(); setTimeout(() => run(palRes[+li.dataset.i].cmd), 60); } });

  /* ======================= home ======================= */
  let SCENE_HOME = null;
  function renderHome() {
    $('#continue-list').innerHTML = D.continueWatching.map(c => `<li class="card"><button data-open="${c.id}" aria-label="Continue ${esc(c.title)}, ${esc(c.meta)}">
      <span class="card-thumb"><canvas data-t="${c.t}" data-hue="${c.hue}" data-scene="${c.scene || ''}"></canvas>${c.party ? `<span class="card-party">${icon('xen').replace('class="i', 'class="i" style="width:12px;height:12px')}Party</span>` : ''}<span class="card-prog"><span style="--p:${c.p * 100}%"></span></span><span class="card-play"><span>${icon('play')}</span></span></span>
      <span class="card-body"><span class="card-title">${esc(c.title)}</span><span class="card-meta">${esc(c.meta)}</span></span></button></li>`).join('');
    $('#recent-list').innerHTML = D.recent.map((r, i) => `<li${r.missing ? ' class="is-missing"' : ''}><button data-recent="${i}" ${r.missing ? 'aria-describedby="miss-' + i + '"' : ''}>
      <canvas data-t="${900 + i * 300}" data-hue="${r.hue}" data-scene="${r.scene || ''}"></canvas>
      <span class="r-name"><b>${esc(r.name)}</b><span>${esc(r.path)}</span></span>
      <span class="r-state${r.missing ? ' missing' : ''}" ${r.missing ? `id="miss-${i}"` : ''}>${r.missing ? icon('warn').replace('class="i', 'class="i" style="width:14px;height:14px') : ''}${esc(r.state)}</span><span class="r-when">${esc(r.when)}</span></button></li>`).join('');
    requestAnimationFrame(() => $$('#home canvas[data-t]').forEach(c => SCENE.still(c, +c.dataset.t, { hue: +c.dataset.hue, film: c.dataset.scene || undefined })));
  }
  $('#home').addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (o) { const c = D.continueWatching.find(x => x.id === o.dataset.open); P.load({ title: c.title, sub: c.meta.split(' · ')[0] + (c.id === 'tw5' ? ' · The Long Reflection' : ''), t: c.t, hue: c.hue, film: c.scene === 'diner' ? 'diner' : c.scene === 'lanterns' ? 'lanterns' : c.scene === 'audio' ? 'audio' : 'tidewater' }); resumeToast(c.t); }
    const r = e.target.closest('[data-recent]'); if (r) { const it = D.recent[+r.dataset.recent]; if (it.missing) { toast({ html: '<b>Drive F: isn’t connected.</b> Plug it in, or locate the file somewhere else.', kind: 'warn', ico: 'warn', ms: 0, actions: [{ label: 'Locate…', primary: true }, { label: 'Remove from list' }] }); return; } C['restore-session'](); }
  });
  /* drag and drop (files, folders, links) */
  ['home', 'stage'].forEach(id => {
    const el = $('#' + id);
    el.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files') || e.dataTransfer?.types.includes('text/uri-list')) { e.preventDefault(); (app.dataset.view === 'home' ? $('#home') : $('#stage')).classList.add('dragging'); } });
    el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) { $('#home').classList.remove('dragging'); $('#stage').classList.remove('dragging'); } });
    el.addEventListener('drop', e => { e.preventDefault(); $('#home').classList.remove('dragging'); $('#stage').classList.remove('dragging'); const f = e.dataTransfer.files[0]; openFile(f?.name); });
  });
  function openFile(name) {
    P.load({ title: 'Tidewater', sub: 'S01E05 · The Long Reflection', t: 1002, hue: 190 });
    toast({ html: `<b>Found 11 episodes</b> of Tidewater Season 1 in this folder. Episode 8 is missing.`, ico: 'list', ms: 5000, actions: [{ label: 'Show playlist', run: () => dock('playlist') }], key: 'series' });
    resumeToast();
  }
  function resumeToast(t = 1002) {
    if (t < 15) return;
    toast({ html: `Resuming at <b>${fmt(t)}</b>`, ico: 'history', ms: 5000, actions: [{ label: 'Start over', run: () => P.seek(0, { ico: 'reset', text: 'From the start' }) }], key: 'resume' });
  }

  /* ======================= open link (§10) ======================= */
  function openUrl(mode) {
    const d = openDialog('dlg-url'); const msg = $('#url-msg'), res = $('#url-result'), inp = $('#url-in');
    msg.className = 'field-msg'; msg.textContent = ''; res.hidden = true; $('#url-go').textContent = 'Play';
    inp.value = mode === 'paste' ? 'https://video.example.org/watch/paper-lanterns-live' : mode === 'error' ? 'https://video.example.org/watch/members-only-premiere' : '';
    if (mode === 'error') setTimeout(() => $('#url-form').requestSubmit(), 50);
  }
  $('#url-form').addEventListener('submit', e => {
    e.preventDefault(); const inp = $('#url-in'), msg = $('#url-msg'), res = $('#url-result'), v = inp.value.trim();
    if (!res.hidden && res.dataset.ok) { $('#dlg-url').close(); P.load({ film: 'lanterns', title: 'Paper Lanterns, live set', sub: 'Stream · 1080p60 AV1', t: 600 }); toast({ html: 'Streaming · buffer <b>18 s</b> ahead', ico: 'live', ms: 2500, actions: [{ label: 'Go live' }] }); return; }
    if (!v) { msg.className = 'field-msg is-error'; msg.textContent = 'Paste a link that starts with https:// (or rtmp://, rtsp://).'; inp.focus(); return; }
    if (!/^(https?|rtmp|rtsp|smb|ftp):\/\//i.test(v)) { msg.className = 'field-msg is-error'; msg.textContent = 'That isn’t a link Xen can open. Check it starts with https://'; inp.focus(); return; }
    msg.className = 'field-msg'; msg.innerHTML = `<span style="display:inline-flex;gap:8px;align-items:center"><progress style="width:80px"></progress> Asking yt-dlp what’s at this link…</span>`;
    setTimeout(() => {
      if (/members-only/.test(v)) { msg.className = 'field-msg is-error'; msg.innerHTML = '<b>This video needs you to be signed in.</b> Add cookies from your browser below, then try again.'; $('#dlg-url details').open = true; SOUND.play('error'); return; }
      msg.className = 'field-msg is-ok'; msg.textContent = 'Found: “Paper Lanterns, live set” · 1:12:40 · chapters and 3 subtitle tracks';
      res.hidden = false; res.dataset.ok = 1;
      res.innerHTML = `<b style="font-size:var(--fs-sm)">Quality</b><div class="q-list seg" role="radiogroup" aria-label="Quality" style="display:grid;border-radius:var(--r-md)">${D.ytQualities.map(q => `<button type="button" role="radio" aria-checked="${!!q.rec}" style="border-radius:var(--r-sm);min-height:44px">${q.q}<br><small style="font-weight:500;color:var(--muted)">${q.codec} · ${q.size}</small></button>`).join('')}</div><p class="enh-help">Auto picked 1080p60 AV1 for your connection. Video and audio are merged automatically.</p>`;
      $('#url-go').textContent = 'Play 1080p60';
    }, 1100);
  });
  $('#url-result').addEventListener('click', e => { const b = e.target.closest('[role=radio]'); if (b) { $$('#url-result [role=radio]').forEach(x => x.setAttribute('aria-checked', x === b)); $('#url-go').textContent = 'Play ' + b.firstChild.textContent; } });

  /* ======================= go to time ======================= */
  $('#goto-form').addEventListener('submit', e => {
    e.preventDefault(); const v = $('#goto-in').value.trim().toLowerCase(), msg = $('#goto-msg'); let t = null;
    if (/^\d+(\.\d+)?%$/.test(v)) t = S.dur * parseFloat(v) / 100;
    else if (/^\d+m$/.test(v)) t = parseInt(v) * 60;
    else if (/^\d+s$/.test(v)) t = parseInt(v);
    else if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(v)) { const p = v.split(':').map(Number); t = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; }
    if (t == null) { msg.className = 'field-msg is-error'; msg.textContent = 'Try 1:23:45, 23:10, 83m or 45%.'; return; }
    if (t > S.dur) { msg.className = 'field-msg is-error'; msg.textContent = `This episode is ${fmt(S.dur)} long.`; return; }
    $('#dlg-goto').close(); P.seek(t);
    if (X.on) XEN.attribute('You', 'jumped to ' + fmt(t));
  });

  /* ======================= history, updates, logs ======================= */
  function history() {
    const d = $('#dlg-history');
    const items = [['Today', [['Tidewater · S01E05', 'Paused at 16:42 of 40:52', .41, 190], ['Paper Lanterns, live set', 'Stream · Xen party with 3', .63, 40, 'lanterns']]], ['Yesterday', [['Tidewater · S01E04', 'Watched', 1, 260], ['Tidewater · S01E03', 'Watched', 1, 170]]], ['Last week', [['Low Orbit Diner', '22% · 1:02:18 left', .22, 300, 'diner'], ['Field Recordings Vol. 2', 'Audio · Track 3', .3, 160, 'audio']]]];
    d.innerHTML = `<div class="dlg-body"><h2 id="hist-h">History</h2>
      <div class="hist-tools"><input type="search" placeholder="Search history" aria-label="Search history"><select aria-label="Show"><option>Everything</option><option>Series</option><option>Films</option><option>Streams</option></select><label class="sw"><input type="checkbox" switch id="incog"><span>Incognito</span></label></div>
      <ul class="hist-list">${items.map(([day, rows]) => `<li class="hist-day">${day}</li>` + rows.map(([t, m, p, h, sc]) => `<li><canvas data-hue="${h}" data-scene="${sc || ''}"></canvas><span><b style="display:block">${t}</b><span style="font-size:var(--fs-xs);color:var(--muted)">${m}</span></span><span class="bar-mini" aria-label="${Math.round(p * 100)}% watched"><span style="width:${p * 100}%"></span></span><button class="icon-btn" aria-label="Remove ${t} from history" data-tip="Remove from history">${icon('trash')}</button></li>`).join('')).join('')}</ul>
      <div class="dlg-actions"><button class="btn btn-ghost btn-sm" style="margin-inline-end:auto">${icon('download')}Export JSON</button><button class="btn btn-sm" data-cmd="clear-history" style="color:var(--bad)">Clear all…</button><button class="btn" data-close>Close</button></div></div>`;
    openDialog('dlg-history');
    $$('#dlg-history canvas').forEach(c => SCENE.still(c, 1100, { hue: +c.dataset.hue, film: c.dataset.scene || undefined }));
    $('#incog').addEventListener('change', e => { $('#incog-note').textContent = e.target.checked ? 'Incognito: nothing new is saved' : ''; toast({ text: e.target.checked ? 'Incognito on. Nothing you watch now is remembered.' : 'Incognito off.', ico: 'eyeOff', ms: 2500 }); });
  }
  C['clear-history'] = () => confirm('Clear all history?', 'Removes every resume position, watched mark and recent file. Playlists and settings stay. This can’t be undone.', 'Clear history', () => toast({ text: 'History cleared.', ico: 'trash', ms: 2500 }));
  function confirm(title, body, label, ok) {
    const d = $('#dlg-confirm');
    d.innerHTML = `<form method="dialog" class="dlg-body"><h2 id="cf-h">${esc(title)}</h2><p class="dlg-sub" style="margin-top:0">${esc(body)}</p><div class="dlg-actions"><button class="btn" value="cancel" autofocus>Cancel</button><button class="btn btn-danger" value="ok">${esc(label)}</button></div></form>`;
    d.returnValue = ''; d.onclose = () => { if (d.returnValue === 'ok') ok(); }; d.showModal();
  }
  function update() {
    const d = $('#dlg-update');
    d.innerHTML = `<div class="dlg-body"><h2 id="upd-h">Xen 1.4.0 is ready</h2><p class="dlg-sub">You have 1.3.2 · 31 MB download · verified with SHA-256 and signature</p>
      <ul style="margin:0;padding-inline-start:18px;display:grid;gap:4px;font-size:var(--fs-sm)"><li>Xen: relay through a friend when you’re behind CGNAT</li><li>Frame generation: anime-tuned model, smarter step-down</li><li>Two-point subtitle sync keeps karaoke timing</li><li>Fixes: HDR tone mapping on some AMD drivers</li></ul>
      <div class="callout info">${icon('shield')}<span>Downloads in the background and installs next time you start Xen. Never interrupts playback. You can roll back to 1.3.2 from Settings › Advanced.</span></div>
      <div class="dlg-actions"><button class="btn btn-ghost" style="margin-inline-end:auto" data-close>Skip this version</button><button class="btn" data-close>Later</button><button class="btn btn-accent" data-close data-cmd="update-now">Update now</button></div></div>`;
    openDialog('dlg-update');
  }
  C['update-now'] = () => toast({ text: 'Downloading 1.4.0 in the background (31 MB). Installs on next start.', ico: 'download', ms: 3500 });
  function whatsNew() {
    const d = $('#dlg-update');
    d.innerHTML = `<div class="dlg-body"><div class="success-burst" aria-hidden="true"><i></i><i></i><i></i><span class="core">${icon('sparkle')}</span></div><h2 id="upd-h" style="text-align:center">What’s new in 1.4</h2>
      <div class="mode-cards"><div class="mode-card" style="cursor:default">${icon('relay')}<b>Party relays</b><p>Behind CGNAT? A friend with an open connection can relay for everyone.</p></div><div class="mode-card" style="cursor:default">${icon('zap')}<b>Anime-tuned frame generation</b><p>Respects drawings held for 2 or 3 frames.</p></div></div>
      <div class="dlg-actions"><button class="btn btn-accent" data-close autofocus>Got it</button></div><p class="enh-help" style="text-align:center">Shown once after an update.</p></div>`;
    openDialog('dlg-update');
  }
  function logs() {
    const d = $('#dlg-tools');
    d.innerHTML = `<div class="dlg-body"><h2 id="tools-h">Logs</h2><div class="hist-tools"><select aria-label="Level"><option>Warnings and errors</option><option>Everything</option></select><input type="search" placeholder="Filter" aria-label="Filter logs"></div>
      <pre class="code-ed" style="min-height:300px;margin:0;white-space:pre-wrap">21:01:12.044  info   decoder    NVDEC HEVC Main10 1280x720 ok
21:01:12.190  info   render     gpu-next vulkan · RTX 3070 Ti Laptop
21:01:12.402  info   fg-worker  started pid 18832 · T1 shader flow v2 · heartbeat 250 ms
21:04:55.811  info   xen        Jun joined late → seek 14:55, offset +2140 ms → hard seek
21:05:02.003  warn   xen        Jun buffering → wait-for-everyone (timeout 30 s)
21:05:06.457  info   xen        all ready, resume at target +180 ms
21:07:31.220  warn   fg-worker  frame budget exceeded 3.0 s → step down: flow 75% → 60%
21:07:39.101  info   fg-worker  headroom recovered → flow 75%</pre>
      <div class="dlg-actions"><button class="btn btn-ghost btn-sm" style="margin-inline-end:auto">${icon('copy')}Copy</button><button class="btn btn-sm">${icon('download')}Export…</button><button class="btn" data-close>Close</button></div></div>`;
    openDialog('dlg-tools');
  }

  /* ======================= hide everything ======================= */
  function clean() { const on = app.dataset.clean !== 'true'; app.dataset.clean = on; if (on) { toast({ text: 'Hidden. Press H or Esc to bring everything back.', ico: 'eyeOff', ms: 1600, key: 'clean' }); } }

  /* ======================= design tour ======================= */
  const TOUR = [
    ['Home', [['Empty window · first run with restore banner', () => goHome(true)], ['Home · returning user', () => goHome(false)], ['Drop a file (drag state)', () => { goHome(false); $('#home').classList.add('dragging'); setTimeout(() => $('#home').classList.remove('dragging'), 2600); }], ['Missing drive in recent files', () => { goHome(false); $('[data-recent="4"]').click(); }]]],
    ['Playback', [['Playing · controls visible', () => player(1002, true)], ['Paused with resume toast', () => { player(1002, false); resumeToast(); }], ['Controls hidden while playing', () => { player(1002, true); setTimeout(() => app.dataset.idle = 'true', 50); }], ['Opening · Skip intro button', () => player(12, true)], ['Ending · Up next countdown', () => { player(2282, true); }], ['Seek bar hover with thumbnail', () => { player(1002, false); hoverSeek(); }], ['Volume boost OSD (150%)', () => { player(1002, false); P.setVol(150); }], ['A-B loop set', () => { player(1002, false); P.abLoop(); S.t = 1040; P.abLoop(); S.t = 1006; }], ['Hide everything (clean view)', () => { player(1002, true); clean(); }], ['Picture in picture', () => { player(1002, true); C.pip(); }], ['Audio-only mode', () => { C['audio-only'](); }], ['Video info panel', () => { player(1002, false); P.info(true); }]]],
    ['Picture', [['Upscaling & frame gen panel', () => { player(1002, false); setTimeout(() => C.enhance(), 60); }], ['Compare A/B split', () => { player(1002, false); P.compare(true); }], ['FPS overlay · minimal', () => fps(1)], ['FPS overlay · detailed', () => fps(3)], ['Frame gen stepped down notice', () => { player(1002, true); C['fg-stepdown'](); }]]],
    ['Playlist & subtitles', [['Series playlist with gap', () => { player(1002, false); dock('playlist'); }], ['Subtitle style + dual tracks', () => { player(1002, false); dock('subs'); subTab('style'); }], ['Two-point sync in progress', () => { player(1002, false); dock('subs'); subTab('sync'); PANELS.syncDemo(); }], ['Find subtitles online', () => { player(1002, false); dock('subs'); subTab('find'); setTimeout(() => $('#sp-find form').requestSubmit(), 50); }], ['Subtitle tools · burn-in progress', () => { player(1002, false); dock('subs'); subTab('tools'); setTimeout(() => { $('[data-emb="hard"]').click(); C['tool-burn'](); }, 80); }]]],
    ['Xen watch party', [['Party panel · empty', () => { player(1002, false); if (X.on) XEN.end(); dock('party'); }], ['Start party · set up', () => { player(1002, false); XEN.startDialog(1); }], ['Start party · streaming estimate', () => { player(1002, false); X.mode = 'stream'; XEN.startDialog(1); }], ['Connection check · reachable', () => { player(1002, false); XEN.startDialog(2); }], ['Connection check · CGNAT fallback', () => { player(1002, false); XEN.startDialog(2, { cgnat: true }); }], ['Invite dialog', () => { party(); XEN.invite(); }], ['Join · enter code', () => { XEN.join(1); }], ['Join · preview & nickname', () => { XEN.join(2); }], ['Join · waiting for host', () => { XEN.join(3); }], ['Party live · chat', () => party()], ['Party · people & permissions', () => { party(); subTab('people', 'ptab', 'pt', 'pp'); }], ['Reactions floating up', () => { party(); C['react-demo'](); }], ['Wait for everyone', () => { party(); C.wait(); }], ['File mismatch warning', () => { party(); C.mismatch(); }], ['Reconnecting', () => { party(); C.reconnect(); }], ['Attribution toast', () => { party(); C['attrib-demo'](); }], ['End or transfer host', () => { party(); XEN.confirmEnd(); }]]],
    ['Tools & settings', [['Command palette', () => palette()], ['Settings · Frame generation', () => SETTINGS.open('framegen')], ['Settings · Interface & themes', () => SETTINGS.open('interface')], ['Settings · Keybindings', () => SETTINGS.open('controls')], ['Settings · Modules', () => SETTINGS.open('modules')], ['Settings · Hardware', () => SETTINGS.open('hardware')], ['Settings · Raw config with error', () => SETTINGS.open('advanced')], ['Settings · search “sync”', () => { SETTINGS.open(); $('#set-q').value = 'sync'; $('#set-q').dispatchEvent(new Event('input', { bubbles: true })); }], ['Open link · quality picker', () => { openUrl('paste'); setTimeout(() => $('#url-form').requestSubmit(), 60); }], ['Open link · sign-in error', () => openUrl('error')], ['Go to time', () => C.goto()], ['History', () => history()], ['Update available', () => update()], ["What's new", () => whatsNew()], ['Logs', () => logs()]]],
    ['Errors & recovery', [['Hardware decode fell back to CPU', () => { player(1002, true); C['decoder-fail'](); }], ['Damaged file', () => { player(1002, true); C.corrupt(); }], ['Frame gen worker restarted', () => { player(1002, true); C['worker-crash'](); }], ['Audio device unplugged', () => { player(1002, false); C['device-gone'](); }]]]
  ];
  function reset() { $$('dialog[open]').forEach(d => d.close()); closeMenus(); $('#enhance').hidePopover?.(); $('#pip').hidden = true; app.dataset.clean = 'false'; if (S.compare) P.compare(false); $('#info-panel').hidden = true; S.fps = 0; $('#fps').hidden = true; $('#waiting').hidden = true; $$('.toast').forEach(t => t.remove()); $('#audio-only').hidden = true; }
  function goHome(first) { reset(); dock(''); app.dataset.view = 'home'; $('#restore').hidden = !first; P.setPlaying(false, true); document.title = 'Xen'; $('#tb-title').innerHTML = '<span class="tb-file">Xen</span>'; }
  function player(t, playing) { reset(); if (app.dataset.view !== 'player' || S.film !== 'tidewater') P.load({ title: 'Tidewater', sub: 'S01E05 · The Long Reflection', t, hue: 190 }); S.upnextShown = false; S.upnextCancelled = false; $('#upnext').hidden = true; P.seek(t, false); P.setPlaying(playing, true); app.dataset.idle = 'false'; }
  function fps(level) { player(1002, true); S.fps = level - 1; P.cycleFps(); }
  function party() { player(1002, true); if (!X.on) { X.mode = 'sync'; XEN.start(); } dock('party', true); subTab('chat', 'ptab', 'pt', 'pp'); }
  function hoverSeek() { const s = $('#seek'), r = s.getBoundingClientRect(); s.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * .3, clientY: r.top + 5, bubbles: true })); app.dataset.idle = 'false'; }
  function tour() {
    const t = $('#tour'), open = t.hidden; t.hidden = !open; $('#tour-btn').setAttribute('aria-expanded', open);
    if (!open) return $('#tour-btn').focus();
    const cur = root.dataset.contrast || root.dataset.palette || 'nightswim';
    $('#tour-themes').innerHTML = `<div class="seg" role="radiogroup" aria-label="Theme">${[['nightswim', 'Nightswim'], ['cutting', 'Cutting Room'], ['oled', 'OLED'], ['high', 'High contrast']].map(([id, n]) => `<button role="radio" aria-checked="${cur === id}" data-tt="${id}">${n}</button>`).join('')}</div>
      <div class="seg" role="radiogroup" aria-label="Light or dark">${[['light dark', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, n]) => `<button role="radio" aria-checked="${scheme() === v}" data-ts2="${v}">${n}</button>`).join('')}</div>`;
    $('#tour-list').innerHTML = TOUR.map(([h, items], gi) => `<h3>${h}</h3>` + items.map(([n], i) => `<button data-tour="${gi}.${i}">${n}<small>${gi + 1}.${i + 1}</small></button>`).join('')).join('');
    $('#tour-list button')?.focus();
  }
  $('#tour').addEventListener('click', e => {
    const b = e.target.closest('[data-tour]'); if (b) { const [g, i] = b.dataset.tour.split('.').map(Number); TOUR[g][1][i][1](); announce('Showing: ' + TOUR[g][1][i][0]); return; }
    const tt = e.target.closest('[data-tt]'); if (tt) { setTheme(tt.dataset.tt); tour(); tour(); }
    const ts = e.target.closest('[data-ts2]'); if (ts) { setScheme(ts.dataset.ts2); tour(); tour(); }
  });

  /* ======================= init ======================= */
  PANELS.init(); renderHome();
  SCENE_HOME = SCENE.caustics($('#caustics'));
  new MutationObserver(() => SCENE_HOME.redraw()).observe(app, { attributes: true, attributeFilter: ['data-view'] });
  updateThemeColor();
  /* deep link for review screenshots: index.html#tour=4.9 */
  const m = location.hash.match(/tour=(\d+)\.(\d+)/);
  if (m) setTimeout(() => TOUR[+m[1]][1][+m[2]][1](), 300);
  const th = location.hash.match(/theme=(\w+)/); if (th) setTheme(th[1]);
  const sc = location.hash.match(/scheme=(\w+)/); if (sc) setScheme(sc[1]);

  return { dock, scheme, setScheme, setTheme, setAccent, accent: () => accent, setPref, run, TOUR, tour };
})();
