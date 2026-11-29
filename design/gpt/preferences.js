/* Player preference panels. All device names, sizes, and releases are preview fixtures. */
(() => {
  'use strict';

  const groups = {
    General: [
      ['On startup', 'Restore previous session|Open an empty window|Resume last file'],
      ['Watch history', true, 'Remember where you stopped on this device.'],
      ['Open another file', 'Replace current file|Append to playlist|Ask each time'],
      ['Interface language', 'English|Deutsch|Español|日本語'],
      ['advanced', 'File associations', 'Video files|Audio and video files|None'],
      ['advanced', 'Report crashes', false],
      ['advanced', 'Check for updates', false],
      ['advanced', 'Release channel', 'Stable|Beta']
    ],
    Playback: [
      ['Resume position', true], ['Play next episode', true], ['End of playlist', 'Stop|Loop|Close player'],
      ['Skip intros', 'Show skip button|Skip automatically|Off'], ['Speed when opening a file', 'Reset to 1×|Keep current speed'],
      ['advanced', 'Mark watched at', '90%|85%|95%|Credits chapter'],
      ['advanced', 'Auto-next countdown', '5 seconds|3 seconds|10 seconds|Off'],
      ['advanced', 'Missing episodes', 'Show gap marker|Continue silently']
    ],
    Video: [
      ['Hardware decoding', 'Auto|Always on|Off'], ['Renderer', 'Auto|Vulkan|Direct3D 11|OpenGL|Software'],
      ['HDR output', 'Follow display|Passthrough|Tone map to SDR'], ['Tone mapping', 'Auto|BT.2390|Spline|Mobius'],
      ['Display sync', 'Display resample|Audio clock'], ['Match refresh rate', false],
      ['advanced', 'HEVC decoder override', 'Auto|Hardware|Software'], ['advanced', 'Copy-back mode', false],
      ['advanced', 'ICC profile', 'System profile|sRGB|Off'], ['advanced', 'Debanding', false], ['advanced', 'Dithering', true]
    ],
    Upscaling: [
      ['Upscaling preset', 'Off|Light · FSR|Balanced · FSRCNNX|Anime · Anime4K|High quality · RAVU|Pixel art · integer|Custom'],
      ['Apply below', 'Display resolution|720p|1080p|1440p|2160p'], ['Downscaler', 'Lanczos|SSIM|Bicubic'],
      ['Automatic fallback', true, 'Step down if the renderer misses its frame budget.'],
      ['advanced', 'CPU scaler', 'Bicubic|Lanczos'], ['advanced', 'Sharpening', 'Off|Low|Medium|High'],
      ['advanced', 'Shader chain', 'FSR → CAS|Anime4K → CAS|RAVU → CAS'], ['advanced', 'Processing comparison', 'Off|Split screen|Hold to compare']
    ],
    'Frame Generation': [
      ['Generation tier', 'Off|Auto|T0 · Blend|T1 · Shader flow|T2 · RIFE|T3 · CPU flow'],
      ['Target mode', 'Fixed multiplier|Adaptive refresh rate'], ['Multiplier', '2×|3×|4×|6×|8×'],
      ['Quality', 'Balanced|Fast|Quality|Ultra'], ['Flow scale', '50%|25%|75%|100%'],
      ['Content type', 'Live action|Animation|Screen recording'], ['Performance mode', false],
      ['advanced', 'Scene-change protection', true], ['advanced', 'Protect text and edges', true],
      ['advanced', 'Artifact masking', true], ['advanced', 'Look-ahead queue', '2 frames|1 frame|4 frames|8 frames'],
      ['advanced', 'GPU budget', '80%|60%|70%|90%'], ['advanced', 'Pause on battery', true], ['advanced', 'Automatic step-down', true]
    ],
    Audio: [
      ['Output device', 'System default|Headphones|HDMI display'], ['Audio delay', '0 ms|−100 ms|−50 ms|+50 ms|+100 ms'],
      ['Night mode', false], ['Channels', 'Follow source|Stereo|5.1|7.1'], ['Equalizer', 'Flat|Dialogue|Cinema|Low bass'],
      ['advanced', 'Exclusive output', false], ['advanced', 'Bitstream passthrough', 'Off|AC3 and EAC3|DTS|TrueHD|All supported']
    ],
    Subtitles: [
      ['Primary language', 'English|Japanese|Spanish|French|Off'], ['Secondary language', 'Off|English|Japanese|Spanish|French'],
      ['Style preset', 'Cinema|High contrast|Language learning'], ['Load matching files', true],
      ['ASS style override', 'Off|Partial|Force'], ['Online provider', 'OpenSubtitles|Off'],
      ['advanced', 'Prefer SDH', false], ['advanced', 'Encoding', 'Auto|UTF-8|UTF-16|Shift-JIS|GBK|Big5|EUC-KR'],
      ['advanced', 'Pause after each line', false], ['advanced', 'Whisper model', 'Tiny|Base|Small|Medium|Large']
    ],
    Controls: [
      ['Keymap preset', 'Default|mpv-compatible|VLC-like|MPC-HC-like|Minimal'],
      ['Click video', 'Toggle playback|Show controls|Do nothing'], ['Double-click video', 'Toggle fullscreen|Toggle playback|Do nothing'],
      ['Mouse wheel', 'Adjust volume|Seek|Do nothing'], ['advanced', 'Mouse gestures', false],
      ['advanced', 'Gamepad input', true], ['advanced', 'Media keys', true]
    ],
    Interface: [
      ['Theme', 'Dark|System|Light|OLED black|High contrast'], ['UI scale', '100%|110%|125%|150%'],
      ['Control bar', 'Full|Compact'], ['Control position', 'Below picture|Over picture'],
      ['Hide controls after', '3 seconds|2 seconds|5 seconds|Never'], ['advanced', 'OSD duration', '2 seconds|1 second|3 seconds|5 seconds'],
      ['advanced', 'Stats detail', 'Minimal|Standard|Detailed'], ['advanced', 'Overlay corner', 'Top left|Top right|Bottom left|Bottom right'],
      ['advanced', 'Include stats in screenshots', false]
    ],
    Streaming: [
      ['Stream quality', 'Auto|2160p|1440p|1080p|720p|480p'], ['Preferred codec', 'Auto|AV1|VP9|H.264'],
      ['Resolver', 'yt-dlp|Direct media only'], ['Read-ahead cache', '30 seconds|10 seconds|60 seconds|120 seconds'],
      ['advanced', 'RAM cache', '128 MB|64 MB|256 MB|512 MB'], ['advanced', 'Reconnect attempts', '3|1|5|10'],
      ['advanced', 'Protocol allowlist', 'HTTPS and HTTP|HTTPS only'], ['advanced', 'Cookie source', 'None|System vault|Local cookies.txt']
    ],
    Profiles: [
      ['Automatic profiles', true], ['Match condition', 'Manual only|Folder path|Filename pattern|Source resolution|Codec|HDR flag|Network stream|On battery|Display'],
      ['advanced', 'Rule priority', 'First matching profile|Last matching profile']
    ],
    'Modules and Plugins': [
      ['Verify downloads', true, 'Check the package checksum before loading a module.'],
      ['advanced', 'Module updates', 'Ask first|When idle|Manual only']
    ],
    Hardware: [
      ['Preview device', 'Dedicated GPU|Integrated GPU|CPU only', 'Switch the sample device to inspect its fallback settings.'],
      ['Rendering device', 'Auto|Dedicated GPU|Integrated GPU|CPU'], ['Decoding device', 'Auto|Dedicated GPU|Integrated GPU|CPU'],
      ['Interpolation device', 'Auto|Dedicated GPU|Integrated GPU|CPU'],
      ['advanced', 'VRAM cache limit', '2 GB|512 MB|1 GB|4 GB|8 GB'], ['advanced', 'Retry renderer after failure', true]
    ],
    Advanced: [
      ['Log level', 'Warnings|Errors only|Info|Debug'], ['Local IPC', false], ['Portable mode', false],
      ['advanced', 'Script permissions', 'Ask on install|Restrict to sandbox'], ['advanced', 'Log performance to CSV', false]
    ]
  };

  const modules = [
    ['Upscaling', 'Shader presets and integer scaling', '16 MB', true],
    ['Frame Generation', 'Blend, optical flow and RIFE', '84 MB', true],
    ['Online subtitle search', 'Match subtitles by file hash or title', '3 MB', false],
    ['Subtitle tools', 'Sync, convert, mux and burn in', '32 MB', true],
    ['Whisper', 'Generate subtitles on this device', '75 MB', false],
    ['Intro detection', 'Match opening and closing audio', '9 MB', false],
    ['Streaming resolver', 'Resolve supported page URLs', '12 MB', true]
  ];
  const descriptions = {
    General: 'Startup, file handling and privacy.', Playback: 'Resume, skip and advance through a series.',
    Video: 'Decoding, color management and display timing.', Upscaling: 'Scale the picture before rendering subtitles.',
    'Frame Generation': 'Tune motion interpolation to the source and display.', Audio: 'Listening device, timing and dynamics.',
    Subtitles: 'Choose languages, style and track preferences.', Controls: 'Keyboard, pointer and gamepad input.',
    Interface: 'Adjust the player window and on-screen controls.', Streaming: 'Playback quality, resolver and network cache.',
    Profiles: 'Recall a group of preferences together.', 'Modules and Plugins': 'Load optional tools when you need them.',
    Hardware: 'Inspect device capability and fallback behavior.', Advanced: 'Configuration, diagnostics and integrations.'
  };
  const esc = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const settings = Object.entries(groups).flatMap(([group, rows]) => rows.map(row => {
    const advanced = row[0] === 'advanced';
    const [name, choices, hint] = advanced ? row.slice(1) : row;
    const options = typeof choices === 'string' ? choices.split('|') : null;
    return {group, name, options, hint, advanced, initial:options ? options[0] : choices};
  }));
  const byName = Object.fromEntries(settings.map(s => [s.name,s]));
  const storeKey = 'player.preview.preferences.v1';
  let state = {};
  try { state = JSON.parse(localStorage.getItem(storeKey) || '{}') || {}; } catch {}
  if (typeof state !== 'object' || Array.isArray(state)) state = {};
  for (const name of ['values','profiles','modules','bindings']) {
    const section = state[name];
    if (!section || typeof section !== 'object' || Array.isArray(section)) state[name]={};
  }
  const values = state.values;
  for (const [key,value] of Object.entries(values)) {
    const field=Object.hasOwn(byName,key)&&byName[key];
    if (!field || (field.options ? !field.options.includes(value) : typeof value!=='boolean')) delete values[key];
  }
  const profiles = state.profiles ||= {};
  const installed = state.modules ||= {};
  const binds = state.bindings ||= {};
  const defaultBinds = {'Play / pause':'Space','Fullscreen':'Enter','Command palette':'Ctrl+Shift+P','Video info':'I','Next chapter':']','Previous chapter':'['};
  const current = name => Object.hasOwn(values,name) ? values[name] : byName[name]?.initial;
  const themeStyle = document.createElement('style');
  themeStyle.textContent = `
    html[data-player-theme="OLED black"]{--bg:#000;--card:#070707;--line:#454545}
    html[data-player-theme="High contrast"]{--bg:#000;--card:#080808;--text:#fff;--dim:#e7e7e7;--line:#bbb;--amber:#ffdb67}
    html[data-player-theme="Light"]{color-scheme:light;--bg:#eeeae2;--card:#faf8f3;--text:#252723;--dim:#575851;--line:#c3beb4;--amber:#874c19}
    html[data-player-theme="Light"] :is(.appbar,.transport,.btn,.command,.open,.icon:hover,.tile:hover,.item:hover){background:#e4e0d8;color:var(--text)}
    html[data-player-theme="Light"] :is(.tileicon,.item.current){background:#f8e8d3;border-color:#af9472}
    html[data-player-theme="Light"] :is(.icon,.autonext){color:#4b4e48}
    html[data-player-theme="Light"] :is(.play,.primary){background:#96521a;color:white}
    html[data-player-theme="Light"] :is(dialog,#toast){color-scheme:dark;--text:#f1efeb;--dim:#adb1b3;--line:#424647;--card:#191c1e;--amber:#f4b46e;color:var(--text)}
    html[data-player-theme="Light"] dialog .btn{background:#272a2b;color:#f1efeb}
    html[data-transport="compact"] .transport .center :is([data-act="back"],[data-act="forward"]){display:none}
  `;
  document.head.append(themeStyle);
  const systemTheme = window.matchMedia('(prefers-color-scheme:light)');
  function applyAppearance() {
    const theme = current('Theme');
    const html = document.documentElement;
    html.dataset.playerTheme = theme === 'System' ? (systemTheme.matches ? 'Light' : 'Dark') : theme;
    html.dataset.transport = current('Control bar').toLowerCase();
    html.style.zoom = current('UI scale') === '100%' ? '' : current('UI scale');
  }
  function save() {
    try { localStorage.setItem(storeKey,JSON.stringify(state)); } catch {}
    applyAppearance();
  }
  function notifySetting(name) {
    window.dispatchEvent(new CustomEvent('player-preference-change',{detail:{name,value:current(name)}}));
  }
  window.playerPreferences = {
    get:current,
    set(name,value){
      const s=Object.hasOwn(byName,name)&&byName[name];
      if(!s||(s.options?!s.options.includes(value):typeof value!=='boolean')) return false;
      values[name]=value;save();notifySetting(name);return true;
    },
    binding:name=>binds[name]||defaultBinds[name]
  };
  applyAppearance();
  systemTheme.addEventListener('change',applyAppearance);
  const hasGPU = () => current('Preview device') !== 'CPU only';
  const moduleOn = name => installed[name] ?? modules.find(m=>m[0]===name)?.[3];
  let activeGroup = 'General';
  let query = '';
  let expanded = false;

  function reason(s) {
    if (s.group === 'Upscaling' && !moduleOn('Upscaling') && s.name !== 'CPU scaler') return 'Enable the Upscaling module to use this setting.';
    if (s.group === 'Frame Generation' && !moduleOn('Frame Generation')) return 'Enable the Frame Generation module to use this setting.';
    if (!hasGPU() && ['Shader chain','Sharpening','GPU budget','Performance mode'].includes(s.name)) return 'Requires a compatible GPU.';
    return '';
  }
  function optionUnavailable(s, option) {
    if (hasGPU()) return false;
    if (s.name === 'Upscaling preset') return option !== 'Off';
    if (s.name === 'Generation tier') return /^(T1|T2)/.test(option);
    return s.group === 'Hardware' && s.name !== 'Preview device' && option.endsWith('GPU');
  }
  function field(s) {
    const id = 'pref-'+settings.indexOf(s);
    const unavailable = reason(s);
    const value = current(s.name);
    const disabled = unavailable ? ' disabled' : '';
    let control;
    if (s.options) {
      control = '<select id="'+id+'" data-name="'+esc(s.name)+'"'+disabled+'>'+s.options.map(option =>
        '<option'+(option===value?' selected':'')+(optionUnavailable(s,option)?' disabled':'')+'>'+esc(option)+'</option>').join('')+'</select>';
    } else {
      control = '<label class="pr-toggle"><input type="checkbox" id="'+id+'" data-name="'+esc(s.name)+'"'+(value?' checked':'')+disabled+'><span aria-hidden="true"></span></label>';
    }
    return '<div class="pr-field"><div><label for="'+id+'">'+esc(s.name)+'</label>'+(unavailable||s.hint?'<small>'+esc(unavailable||s.hint)+'</small>':'')+'</div><div class="pr-edit">'+control+'<button type="button" class="pr-reset" aria-label="Reset '+esc(s.name)+'" data-reset="'+esc(s.name)+'"'+(value===s.initial?' disabled':'')+'>↺</button></div></div>';
  }
  function extras(group) {
    if (group==='Hardware') return '<div class="pr-note"><strong>'+ (hasGPU()?'GPU path available':'Software fallback active')+'</strong><small>'+(hasGPU()?'Sample device · GPU decoding, shader scaling and optical flow available.':'Sample device · Software decoding, bicubic scaling, blend or low-resolution CPU flow.')+'</small></div>';
    if (group==='Upscaling'||group==='Frame Generation') {
      const cpu = !hasGPU();
      return '<div class="pr-note"><strong>'+(!moduleOn(group)?'Module disabled':cpu?'CPU fallback':'GPU processing')+'</strong><small>'+(!moduleOn(group)?'Enable this tool in Modules and Plugins.':cpu?'GPU-only methods are unavailable on the sample device.':'Sample device · Dedicated GPU. Processing runs before subtitles.')+'</small><button type="button" class="pr-link" data-group="'+(!moduleOn(group)?'Modules and Plugins':'Hardware')+'">'+(!moduleOn(group)?'Manage modules':'Inspect hardware')+' →</button></div>';
    }
    if (group==='Modules and Plugins') return '<p class="pr-caption">Sample packages</p><div class="pr-fields">'+modules.map(([name,desc,size])=>'<div class="pr-field"><div><strong>'+esc(name)+'</strong><small>'+esc(desc)+' · '+size+'</small></div><button type="button" class="pr-chip" aria-pressed="'+Boolean(moduleOn(name))+'" data-module="'+esc(name)+'">'+(moduleOn(name)?'Enabled':'Disabled')+'</button></div>').join('')+'</div>';
    if (group==='Profiles') return '<label class="pr-lab">Saved profile<select data-profile><option value="">Choose a profile</option>'+[...new Set(['Movies','Anime','Low Power','Streaming',...Object.keys(profiles)])].map(n=>'<option'+(state.profile===n?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label><form class="pr-inline" data-profile-form><label class="pr-lab">Save current preferences as<input required maxlength="48" name="profileName" placeholder="Profile name"></label><button class="btn" type="submit">Save profile</button></form>';
    if (group==='Controls') return '<details class="pr-disclosure"><summary>Keyboard bindings</summary>'+Object.entries(defaultBinds).map(([name,initial])=>'<div class="pr-field"><strong>'+name+'</strong><button type="button" data-bind="'+name+'" class="pr-chip">'+esc(binds[name]||initial)+'</button></div>').join('')+'</details>';
    if (group==='Advanced') return '<details class="pr-disclosure"><summary>Configuration editor</summary><label class="pr-lab">Preview preferences (JSON)<textarea data-config rows="9" spellcheck="false">'+esc(JSON.stringify(values,null,2))+'</textarea></label><button type="button" data-apply class="btn">Apply configuration</button></details>';
    if (group==='General') return '<details class="pr-disclosure"><summary>Software updates</summary><p>Preview the update flow for a portable installation.</p><button type="button" class="btn" data-update>Check for updates</button><div data-release></div></details>';
    return '';
  }
  const css = `
    .pr-wrap{--pr-accent:var(--accent,#eab47b);--pr-rule:color-mix(in srgb,currentColor 15%,transparent);color-scheme:dark;accent-color:var(--pr-accent);min-width:0;font:inherit}
    .pr-head{display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap}.pr-head>*{flex:1 1 160px;min-width:0}.pr-wrap :is(input:not([type=checkbox]),select,textarea){box-sizing:border-box;max-width:100%;border:1px solid var(--pr-rule);background:#1e2021;color:inherit;border-radius:6px;padding:9px 10px;font:inherit;font-size:13px;min-height:38px}
    .pr-wrap input[type=search]{width:100%}.pr-body h3{font-size:20px;font-weight:600;letter-spacing:-.03em;margin:0 0 5px}.pr-description,.pr-caption,.pr-body small,.pr-live{color:#b7b5ae;font-size:12px;line-height:1.45}.pr-description{margin:0 0 16px}.pr-body small{display:block;margin-top:3px;font-weight:400}.pr-fields{border-top:1px solid var(--pr-rule);margin-bottom:16px}.pr-field{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:8px 0;min-height:37px;border-bottom:1px solid var(--pr-rule);font-size:13px}.pr-field>div:first-child{min-width:0;flex:1}.pr-edit,.pr-inline{display:flex;align-items:center;gap:4px}.pr-edit{max-width:58%}.pr-edit select{min-width:0;flex:1}
    .pr-wrap button{cursor:pointer}.pr-reset,.pr-link,.pr-chip{color:inherit;background:transparent;border:0;font:inherit}.pr-reset{min-height:33px;min-width:28px;font-size:18px}.pr-reset:disabled{cursor:default;opacity:.27}.pr-link{color:var(--pr-accent);font-size:12px;padding:8px 0}.pr-chip{padding:8px 11px;border:1px solid var(--pr-rule);border-radius:6px;font-size:12px}.pr-chip[aria-pressed=true]{color:var(--pr-accent);border-color:var(--pr-accent)}
    .pr-wrap :focus-visible{outline:2px solid var(--pr-accent);outline-offset:2px}.pr-disclosure{margin:14px 0;border:1px solid var(--pr-rule);padding:12px;border-radius:7px;font-size:13px}.pr-disclosure summary{cursor:pointer;min-height:26px}.pr-disclosure[open] summary{margin-bottom:9px}.pr-lab{display:grid;gap:6px;font-size:12px;margin:9px 0;flex:1;min-width:0}.pr-inline{gap:10px;align-items:end;flex-wrap:wrap}.pr-inline .btn{margin-bottom:9px}.pr-note{padding:12px 14px;border-inline-start:2px solid var(--pr-accent);background:#ffffff08;border-radius:2px;margin-bottom:16px;font-size:13px}.pr-toggle{display:grid;place-items:center;min-width:42px;min-height:36px}.pr-toggle input{width:19px;height:19px;cursor:pointer;margin:0}.pr-live{min-height:18px;margin:8px 0 0}.pr-caption{text-transform:uppercase;font-size:10px;letter-spacing:.13em}.pr-wrap :disabled{cursor:default}.pr-result{padding-top:12px}.pr-wrap textarea{width:100%;resize:vertical}
    @supports not (accent-color:auto){.pr-toggle input{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.pr-toggle span{display:grid;place-content:center;border:1px solid currentColor;border-radius:3px;height:18px;width:18px}.pr-toggle input:focus-visible+span{outline:2px solid var(--pr-accent);outline-offset:3px}.pr-toggle input:checked+span{background:var(--pr-accent);color:#141414}.pr-toggle input:checked+span::before{content:'✓'}}
    @media(pointer:coarse){.pr-wrap :is(select,button,summary,.pr-toggle,input:not([type=checkbox])){min-height:44px}.pr-reset{min-width:44px}}@media(max-width:400px){.pr-field{gap:5px}.pr-edit{max-width:55%}.pr-reset{min-width:24px}.pr-head>*{flex-basis:100%}}
  `;
  function renderBody(root) {
    const area = root.querySelector('.pr-body');
    if (query.trim()) {
      const needle = query.trim().toLowerCase();
      const matching = settings.filter(s => [s.name,s.group,s.hint,...(s.options||[])].join(' ').toLowerCase().includes(needle));
      area.innerHTML = matching.length ? Object.keys(groups).map(group=>{
        const subset=matching.filter(s=>s.group===group);
        return subset.length ? '<section class="pr-result"><h3>'+group+'</h3><div class="pr-fields">'+subset.map(field).join('')+'</div></section>' : '';
      }).join('') : '<div class="pr-note"><strong>No matching settings</strong><small>Try a shorter term such as “audio” or “GPU”.</small></div>';
      return;
    }
    const subset = settings.filter(s=>s.group===activeGroup);
    area.innerHTML = '<h3>'+activeGroup+'</h3><p class="pr-description">'+descriptions[activeGroup]+'</p>'+extras(activeGroup)+'<div class="pr-fields">'+subset.filter(s=>!s.advanced).map(field).join('')+'</div><details class="pr-disclosure" data-advanced'+(expanded?' open':'')+'><summary>Advanced settings</summary>'+subset.filter(s=>s.advanced).map(field).join('')+'</details>';
  }
  function reconcile() {
    for (const s of settings) if (s.options && optionUnavailable(s,current(s.name))) values[s.name] = s.initial;
  }
  function bindRoot(root) {
    const tell = message => { root.querySelector('.pr-live').textContent=message; };
    const refresh = () => { reconcile(); save(); renderBody(root); };
    const selectGroup = name => {
      activeGroup=name; query=''; expanded=false;
      root.querySelector('[data-groups]').value=name; root.querySelector('[data-search]').value='';
      renderBody(root); tell('');
    };
    root.addEventListener('toggle',e=>{if(e.target.matches('[data-advanced]')) expanded=e.target.open;},true);
    root.addEventListener('input',e=>{
      if(e.target.matches('[data-search]')) {query=e.target.value;renderBody(root);}
    });
    root.addEventListener('change',e=>{
      const t=e.target;
      if(t.matches('[data-groups]')) return selectGroup(t.value);
      if(t.hasAttribute('data-name')) {
        values[t.dataset.name] = t.type==='checkbox' ? t.checked : t.value;
        if(t.dataset.name==='Preview device') refresh();
        else {save();t.closest('.pr-edit').querySelector('.pr-reset').disabled=current(t.dataset.name)===byName[t.dataset.name].initial;}
        notifySetting(t.dataset.name);tell(t.dataset.name+' saved for this preview.');
      }
      if(t.matches('[data-profile]') && t.value) {
        const presets={Movies:{'Night mode':false,'Quality':'Balanced'},Anime:{'Upscaling preset':'Anime · Anime4K','Content type':'Animation'},'Low Power':{'Upscaling preset':'Off','Generation tier':'Off'},Streaming:{'Read-ahead cache':'60 seconds'}};
        const snapshot=Object.hasOwn(profiles,t.value)?profiles[t.value]:presets[t.value];
        if(Object.hasOwn(profiles,t.value)) Object.keys(values).forEach(k=>delete values[k]);
        Object.assign(values,snapshot);state.profile=t.value;refresh();tell('Applied '+state.profile+'.');
      }
    });
    root.addEventListener('submit',e=>{
      if(!e.target.matches('[data-profile-form]'))return;
      e.preventDefault();const name=e.target.elements.profileName.value.trim();
      if(!name||['__proto__','constructor','prototype'].includes(name)){tell('Enter another profile name.');return;}
      profiles[name]={...values};state.profile=name;refresh();tell('Saved '+name+'.');
    });
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-group')) return selectGroup(b.dataset.group);
      if(b.hasAttribute('data-reset')) {const name=b.dataset.reset;delete values[name];refresh();notifySetting(name);tell(name+' restored to default.');root.querySelector('[data-name="'+CSS.escape(name)+'"]')?.focus();}
      if(b.hasAttribute('data-module')) {const name=b.dataset.module;installed[name]=!moduleOn(name);refresh();tell(name+(moduleOn(name)?' enabled.':' disabled.'));root.querySelector('[data-module="'+CSS.escape(name)+'"]')?.focus();}
      if(b.hasAttribute('data-bind')) {
        b.textContent='Press keys…';tell('Press a key combination. Escape cancels.');
        const capture=ev=>{
          ev.preventDefault();ev.stopPropagation();
          if(['Control','Shift','Alt','Meta'].includes(ev.key))return;
          b.removeEventListener('keydown',capture);b.onblur=null;
          const name=b.dataset.bind, key=ev.key===' '?'Space':ev.key.length===1?ev.key.toUpperCase():ev.key;
          const chord=[ev.ctrlKey?'Ctrl':'',ev.altKey?'Alt':'',ev.shiftKey?'Shift':'',ev.metaKey?'Meta':'',key].filter(Boolean).join('+');
          if(ev.key!=='Escape'){
            const conflict=Object.keys(defaultBinds).find(other=>other!==name&&(binds[other]||defaultBinds[other])===chord);
            if(conflict)tell('Already assigned to '+conflict+'. Choose another binding.');
            else{binds[name]=chord;save();tell('Binding saved.');}
          } else tell('Binding unchanged.');
          b.textContent=binds[name]||defaultBinds[name];
        };
        b.onblur=()=>{b.removeEventListener('keydown',capture);b.textContent=binds[b.dataset.bind]||defaultBinds[b.dataset.bind];};
        b.addEventListener('keydown',capture);
      }
      if(b.hasAttribute('data-apply')){
        const editor=root.querySelector('[data-config]');let config;
        try{config=JSON.parse(editor.value);if(!config||typeof config!=='object'||Array.isArray(config))throw Error('Enter a JSON object.');
          for(const [k,v] of Object.entries(config)){const s=Object.hasOwn(byName,k)&&byName[k];if(!s||(s.options?!s.options.includes(v):typeof v!=='boolean'))throw Error('Check setting “'+k+'”.');}
        }catch(err){tell('Configuration error. '+err.message);editor.focus();return;}
        Object.keys(values).forEach(k=>delete values[k]);Object.assign(values,config);refresh();tell('Configuration applied.');
      }
      if(b.hasAttribute('data-update')){
        const dest=root.querySelector('[data-release]');
        dest.innerHTML='<div class="pr-note"><strong>Sample release · 1.1</strong><small>Portable update · 24 MB. Improved subtitle timing and decoder recovery.</small><button class="pr-link" data-release-action="update">Stage update</button> · <button class="pr-link" data-release-action="later">Later</button> · <button class="pr-link" data-release-action="skip">Skip version</button></div>';
      }
      if(b.hasAttribute('data-release-action')){
        const result={update:'Preview update staged. It would install on restart.',later:'Update postponed.',skip:'Sample version skipped.'}[b.dataset.releaseAction];
        root.querySelector('[data-release]').textContent=result;tell(result);
      }
    });
  }
  window.openPreferences = function(group='General') {
    const aliases={Settings:'General',Modules:'Modules and Plugins',Plugins:'Modules and Plugins',Enhancements:'Upscaling','Frame generation':'Frame Generation',Keybindings:'Controls'};
    const requested=aliases[group]||group;
    activeGroup=Object.keys(groups).find(n=>n.toLowerCase()===String(requested).toLowerCase())||'General';
    query='';expanded=false;
    window.showPanel('Settings','<style>'+css+'</style><div class="pr-wrap"><div class="pr-head"><input type="search" aria-label="Search all settings" placeholder="Search all settings" data-search><select aria-label="Settings group" data-groups>'+Object.keys(groups).map(g=>'<option'+(g===activeGroup?' selected':'')+'>'+g+'</option>').join('')+'</select></div><div class="pr-body"></div><p class="pr-live" role="status"></p></div>');
    const root=document.querySelector('.pr-wrap');renderBody(root);bindRoot(root);
  };
})();


