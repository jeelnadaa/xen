// Xen & Player 14-Group Settings Engine with Search & Per-Setting Reset (SPEC §15)
class PreferencesEngine {
  constructor() {
    this.activeGroup = 'general';
    this.searchQuery = '';

    this.settings = {
      // 1. General
      'gen.startup': { group: 'general', label: 'Startup Action', type: 'select', options: ['Show Screening Room / Start Screen', 'Resume Last Played File', 'Empty Black Window'], value: 'Show Screening Room / Start Screen', default: 'Show Screening Room / Start Screen', desc: 'Behavior when opening player without a file argument.' },
      'gen.singleInstance': { group: 'general', label: 'Single Instance Mode', type: 'select', options: ['Replace current playback', 'Enqueue in playlist', 'Always spawn new window'], value: 'Enqueue in playlist', default: 'Enqueue in playlist', desc: 'Action when opening a media file from file manager while player is already running.' },
      'gen.historyEnabled': { group: 'general', label: 'Remember Watch History', type: 'switch', value: true, default: true, desc: 'Store playback positions and watched timestamps atomically via SQLite WAL.' },

      // 2. Playback
      'play.autoNext': { group: 'playback', label: 'Auto-play Next Episode in Series', type: 'switch', value: true, default: true, desc: 'Seamlessly transition to next episode detected in folder via natural sort.' },
      'play.skipIntro': { group: 'playback', label: 'Skip Opening / Ending Credits', type: 'select', options: ['Show "Skip Intro" Button (5s)', 'Auto-skip on Chapter Title', 'Audio Fingerprint Across Series', 'Off'], value: 'Show "Skip Intro" Button (5s)', default: 'Show "Skip Intro" Button (5s)', desc: 'Detects anime/TV intros by chapter markers and acoustic fingerprint.' },
      'play.resumeTolerance': { group: 'playback', label: 'Resume Threshold', type: 'select', options: ['Ignore first 10s and last 30s', 'Always prompt to resume', 'Strict exact second'], value: 'Ignore first 10s and last 30s', default: 'Ignore first 10s and last 30s', desc: 'Avoids prompting resume on opening logos or closing credits.' },

      // 3. Video
      'vid.decoder': { group: 'video', label: 'Hardware Video Decoder', type: 'select', options: ['Auto (NVDEC / D3D11VA / VAAPI / VideoToolbox)', 'D3D11VA Copy-Back (Shader compatible)', 'Force Multi-threaded Software (CPU)'], value: 'Auto (NVDEC / D3D11VA / VAAPI / VideoToolbox)', default: 'Auto (NVDEC / D3D11VA / VAAPI / VideoToolbox)', desc: 'Auto-falls back to CPU software decoding if GPU device error occurs.' },
      'vid.renderer': { group: 'video', label: 'Video Output Renderer', type: 'select', options: ['Vulkan (gpu-next)', 'Direct3D 11', 'OpenGL', 'Software-safe fallback'], value: 'Vulkan (gpu-next)', default: 'Vulkan (gpu-next)', desc: 'Primary graphics context for shaders, color management and frame presentation.' },
      'vid.toneMapping': { group: 'video', label: 'HDR to SDR Tone Mapping', type: 'select', options: ['bt.2390 (Reference ITU curve)', 'Spline (libplacebo default)', 'Mobius', 'Auto Peak Detection'], value: 'bt.2390 (Reference ITU curve)', default: 'bt.2390 (Reference ITU curve)', desc: 'Algorithm used to map high dynamic range masterings onto SDR displays.' },

      // 4. Upscaling
      'upscale.preset': { group: 'upscaling', label: 'Default Upscaling Shader', type: 'select', options: ['Off', 'Light (FSR 1.0 EASU/RCAS)', 'Balanced (FSRCNNX Neural)', 'Anime (Anime4K HQ)', 'High Quality (RAVU / NNEDI3)'], value: 'Light (FSR 1.0 EASU/RCAS)', default: 'Light (FSR 1.0 EASU/RCAS)', desc: 'Real-time GPU upscaler applied before subtitles to keep text sharp.' },
      'upscale.smartSwitch': { group: 'upscaling', label: 'Smart Resolution Threshold', type: 'switch', value: true, default: true, desc: 'Only upscale when source resolution is below native display resolution.' },

      // 5. Frame Generation
      'fg.tier': { group: 'framegen', label: 'Default Generation Tier', type: 'select', options: ['T0: Blend (Temporal)', 'T1: Optical-Flow Shader', 'T2: AI Interpolation (RIFE)', 'T3: CPU SIMD Fallback'], value: 'T1: Optical-Flow Shader', default: 'T1: Optical-Flow Shader', desc: 'Motion-compensated frame generation engine.' },
      'fg.flowScale': { group: 'framegen', label: 'Flow Estimation Scale', type: 'range', min: 30, max: 100, step: 5, value: 75, default: 75, desc: 'Flow resolution percentage. 75% offers optimal speed and artifact suppression.' },
      'fg.autoStepDown': { group: 'framegen', label: 'Automatic Safe Step-Down', type: 'switch', value: true, default: true, desc: 'Automatically downgrades tier or disables FG if frame time exceeds render budget.' },

      // 6. Audio
      'aud.device': { group: 'audio', label: 'Audio Output Device', type: 'select', options: ['System Default (WASAPI / Pulse / CoreAudio)', 'Speakers (Realtek Audio)', 'Headphones (NVIDIA High Definition Audio)', 'WASAPI Exclusive Mode'], value: 'System Default (WASAPI / Pulse / CoreAudio)', default: 'System Default (WASAPI / Pulse / CoreAudio)', desc: 'Audio sink device. Automatically switches without crashing if unplugged.' },
      'aud.normalization': { group: 'audio', label: 'Dynamic Range Compression (Night Mode)', type: 'switch', value: false, default: false, desc: 'Normalizes dialogue volume while quieting loud explosions.' },
      'aud.maxBoost': { group: 'audio', label: 'Soft Volume Amplification', type: 'select', options: ['100% (No boost)', '150% (+3.5 dB)', '200% (+6.0 dB Soft Limiter)'], value: '200% (+6.0 dB Soft Limiter)', default: '200% (+6.0 dB Soft Limiter)', desc: 'Allows boosting quiet masterings with soft peak limiting.' },

      // 7. Subtitles
      'sub.languages': { group: 'subtitles', label: 'Preferred Subtitle Language Order', type: 'text', value: 'eng, en, jpn, ja, ita', default: 'eng, en, jpn, ja, ita', desc: 'Comma-separated ISO-639 codes to prioritize when opening media.' },
      'sub.overrideAss': { group: 'subtitles', label: 'ASS Style Override Policy', type: 'select', options: ['Off (Honor full embedded styling & fonts)', 'Partial (Force high-contrast font on plain subs)', 'Force (Replace all with custom preset)'], value: 'Partial (Force high-contrast font on plain subs)', default: 'Partial (Force high-contrast font on plain subs)', desc: 'Balances author typography against personal readability preferences.' },

      // 8. Controls
      'ctrl.preset': { group: 'controls', label: 'Keybinding Preset', type: 'select', options: ['Player Default', 'mpv-compatible', 'VLC media player', 'MPC-HC standard'], value: 'Player Default', default: 'Player Default', desc: 'Pre-configured mapping for keyboard shortcuts and mouse bindings.' },
      'ctrl.palette': { group: 'controls', label: 'Command Palette Shortcut', type: 'text', value: 'Ctrl+K / Ctrl+Shift+P', default: 'Ctrl+K / Ctrl+Shift+P', desc: 'Fuzzy searchable launcher for all player commands.' },

      // 9. Interface
      'ui.theme': { group: 'interface', label: 'Theme Appearance', type: 'select', options: ['Dark Studio (Calibrated)', 'OLED Pitch Black', 'Technical Light', 'High Contrast'], value: 'Dark Studio (Calibrated)', default: 'Dark Studio (Calibrated)', desc: 'Color system theme.' },
      'ui.osdDuration': { group: 'interface', label: 'OSD Message Duration (ms)', type: 'range', min: 500, max: 4000, step: 250, value: 1500, default: 1500, desc: 'Duration seek and volume toasts remain on screen.' },

      // 10. Streaming
      'stream.ytdlp': { group: 'streaming', label: 'yt-dlp Resolver Path', type: 'text', value: 'bundled (v2026.11.12 - up to date)', default: 'bundled (v2026.11.12 - up to date)', desc: 'Executable path for resolving streaming video links.' },
      'stream.maxRes': { group: 'streaming', label: 'Maximum Streaming Resolution', type: 'select', options: ['Best Available (4K / 8K)', '1440p QHD Cap', '1080p FHD Cap', '720p (Data Saver)'], value: 'Best Available (4K / 8K)', default: 'Best Available (4K / 8K)', desc: 'Caps bandwidth consumption on metered networks.' },

      // 11. Profiles
      'prof.active': { group: 'profiles', label: 'Active Environment Profile', type: 'select', options: ['Default Cinema', 'Anime (Auto-Anime4K + Dual Subs)', 'Battery Saver (iGPU + T0 Blend)', 'Live Sports (High Frame Rate)'], value: 'Default Cinema', default: 'Default Cinema', desc: 'Named bundle of settings applied automatically based on file tags or power state.' },

      // 12. Modules & Plugins
      'mod.rife': { group: 'modules', label: 'RIFE AI Frame Generation Model (180 MB)', type: 'switch', value: true, default: true, desc: 'Neural optical flow weights. Enabled on GPU.' },
      'mod.whisper': { group: 'modules', label: 'Whisper Speech-to-Text Weights (140 MB)', type: 'switch', value: true, default: true, desc: 'Local STT engine. Verified SHA-256 signature.' },

      // 13. Hardware
      'hw.dgpu': { group: 'hardware', label: 'Primary Dedicated GPU', type: 'text', value: 'NVIDIA GeForce RTX 3070 Ti Laptop GPU (8.0 GB VRAM)', default: 'NVIDIA GeForce RTX 3070 Ti Laptop GPU (8.0 GB VRAM)', desc: 'Assigned to video render pipeline, upscaling and RIFE tensors.' },
      'hw.igpu': { group: 'hardware', label: 'Integrated Secondary GPU', type: 'text', value: 'Intel Iris Xe Graphics (128 Execution Units)', default: 'Intel Iris Xe Graphics (128 Execution Units)', desc: 'Assigned to battery decoding and background thumbnail cache generation.' },

      // 14. Advanced
      'adv.ipc': { group: 'advanced', label: 'JSON IPC Server Socket', type: 'switch', value: true, default: true, desc: 'Listens on named pipe \\\\.\\pipe\\xen-ipc for scripting and remote control.' },
      'adv.portable': { group: 'advanced', label: 'Portable Mode Status', type: 'text', value: 'Active (Settings stored in portable/config.json)', default: 'Active (Settings stored in portable/config.json)', desc: 'Zero Windows Registry or AppData writes.' }
    };

    this.groupLabels = {
      general: '1. General',
      playback: '2. Playback',
      video: '3. Video',
      upscaling: '4. Upscaling',
      framegen: '5. Frame Gen',
      audio: '6. Audio',
      subtitles: '7. Subtitles',
      controls: '8. Controls',
      interface: '9. Interface',
      streaming: '10. Streaming',
      profiles: '11. Profiles',
      modules: '12. Modules',
      hardware: '13. Hardware',
      advanced: '14. Advanced'
    };
  }

  renderModal() {
    return `
      <div class="pref-modal-wrap">
        <div class="pref-sidebar">
          <div class="pref-search-box">
            <i data-i="search"></i>
            <input type="text" id="prefSearchInput" placeholder="Filter settings..." value="${this.searchQuery}" class="pref-search-input" aria-label="Search all 14 settings groups">
          </div>
          <nav class="pref-nav" id="prefNav">
            ${Object.keys(this.groupLabels).map(g => `
              <button type="button" class="pref-nav-btn ${this.activeGroup === g ? 'active' : ''}" data-group="${g}">
                ${this.groupLabels[g]}
              </button>
            `).join('')}
          </nav>
        </div>

        <div class="pref-content" id="prefContent">
          ${this.renderSettingsList()}
        </div>
      </div>
    `;
  }

  renderSettingsList() {
    const query = this.searchQuery.toLowerCase();
    const filteredKeys = Object.keys(this.settings).filter(k => {
      const s = this.settings[k];
      if (query) {
        return s.label.toLowerCase().includes(query) || s.desc.toLowerCase().includes(query) || k.includes(query);
      }
      return s.group === this.activeGroup;
    });

    if (filteredKeys.length === 0) {
      return `
        <div class="empty-state">
          <i data-i="info"></i>
          <h4>No settings match "${this.searchQuery}"</h4>
          <p>Try searching for "decoder", "subtitles", "Vulkan", or "hardware".</p>
        </div>
      `;
    }

    return `
      <div class="pref-items-flow">
        <header class="pref-group-head">
          <h3>${query ? `Search Results (${filteredKeys.length} items)` : this.groupLabels[this.activeGroup]}</h3>
          <span class="pref-head-note">All settings hot-reloaded automatically. Reset individual settings with the reset icon.</span>
        </header>

        ${filteredKeys.map(key => {
          const s = this.settings[key];
          return `
            <div class="pref-row" id="row-${key}">
              <div class="pref-row-info">
                <label for="input-${key}" class="pref-label">${s.label}</label>
                <div class="pref-desc">${s.desc}</div>
                <code class="pref-key-tag">${key}</code>
              </div>
              <div class="pref-row-ctrl">
                ${this.renderControl(key, s)}
                <button type="button" class="btn-reset-setting" data-reset="${key}" aria-label="Reset ${s.label} to default">
                  <i data-i="refresh"></i>
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  renderControl(key, s) {
    if (s.type === 'switch') {
      return `
        <label class="switch-match">
          <input type="checkbox" id="input-${key}" ${s.value ? 'checked' : ''} data-key="${key}">
          <span class="slider-switch"></span>
        </label>
      `;
    } else if (s.type === 'select') {
      return `
        <select id="input-${key}" class="select-match" data-key="${key}">
          ${s.options.map(opt => `<option value="${opt}" ${opt === s.value ? 'selected' : ''}>${opt}</option>`).join('')}
        </select>
      `;
    } else if (s.type === 'range') {
      return `
        <div class="range-box">
          <input type="range" id="input-${key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${s.value}" class="range-match" data-key="${key}" aria-label="${s.label}">
          <span class="val-badge" id="val-${key}">${s.value}</span>
        </div>
      `;
    } else {
      return `
        <input type="text" id="input-${key}" value="${s.value}" class="mono-input" data-key="${key}" aria-label="${s.label}">
      `;
    }
  }

  attachEvents(container, playerController) {
    // Nav group switch
    const nav = container.querySelector('#prefNav');
    if (nav) {
      nav.addEventListener('click', (e) => {
        const btn = e.target.closest('.pref-nav-btn');
        if (btn) {
          nav.querySelectorAll('.pref-nav-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.activeGroup = btn.getAttribute('data-group');
          this.searchQuery = '';
          const searchIn = container.querySelector('#prefSearchInput');
          if (searchIn) searchIn.value = '';
          this.updateContent(container, playerController);
          if (window.soundEngine) window.soundEngine.play('click', 0.1);
        }
      });
    }

    // Search input
    const searchIn = container.querySelector('#prefSearchInput');
    if (searchIn) {
      searchIn.addEventListener('input', (e) => {
        this.searchQuery = e.target.value.trim();
        this.updateContent(container, playerController);
      });
    }

    this.bindRowEvents(container, playerController);
  }

  updateContent(container, playerController) {
    const content = container.querySelector('#prefContent');
    if (content) {
      content.innerHTML = this.renderSettingsList();
      initIcons();
      this.bindRowEvents(container, playerController);
    }
  }

  bindRowEvents(container, playerController) {
    // Input changes
    container.querySelectorAll('#prefContent input, #prefContent select').forEach(input => {
      input.addEventListener('change', (e) => {
        const key = e.target.getAttribute('data-key');
        if (!key || !this.settings[key]) return;
        const s = this.settings[key];
        if (s.type === 'switch') s.value = e.target.checked;
        else if (s.type === 'range') {
          s.value = Number(e.target.value);
          const badge = container.querySelector(`#val-${key}`);
          if (badge) badge.textContent = s.value;
        } else {
          s.value = e.target.value;
        }

        if (key === 'ui.theme' && playerController) {
          playerController.setTheme(s.value);
        }

        if (window.soundEngine) window.soundEngine.play('toggle', 0.1);
        if (playerController) playerController.showToast(`Updated ${s.label}`);
      });
    });

    // Reset single setting
    container.querySelectorAll('.btn-reset-setting').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-reset');
        if (key && this.settings[key]) {
          this.settings[key].value = this.settings[key].default;
          this.updateContent(container, playerController);
          if (key === 'ui.theme' && playerController) playerController.setTheme(this.settings[key].default);
          if (window.soundEngine) window.soundEngine.play('click', 0.15);
          if (playerController) playerController.showToast(`Reset ${this.settings[key].label} to default`);
        }
      });
    });
  }
}

window.preferencesEngine = new PreferencesEngine();
