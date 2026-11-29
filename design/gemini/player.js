// Xen & Player Master Controller (SPEC §4, §5, §6, §9.4, §11)
class PlayerController {
  constructor() {
    this.episodes = [
      { id: 'ep1', series: 'Alpine Atlas', s: 1, e: 1, title: 'Afterlight', filename: 'Alpine.Atlas.S01E01.Afterlight.2160p.UHD.x265.mkv', duration: 2415, current: 2415, status: 'watched', thumb: 'assets/afterlight.jpg', codec: 'HEVC 10-bit', fps: 23.976, res: '3840×2160' },
      { id: 'ep2', series: 'Alpine Atlas', s: 1, e: 2, title: 'The Dolomites', filename: 'Alpine.Atlas.S01E02.The.Dolomites.2160p.HDR.x265.mkv', duration: 2536, current: 1122, status: 'partial', thumb: 'assets/dolomites.jpg', codec: 'HEVC 10-bit HDR', fps: 23.976, res: '3840×2160' },
      { id: 'ep3', series: 'Alpine Atlas', s: 1, e: 3, title: 'Cloudline Pass', filename: 'Alpine.Atlas.S01E03.Cloudline.Pass.2160p.UHD.x265.mkv', duration: 2680, current: 0, status: 'unwatched', thumb: 'assets/cloudline.jpg', codec: 'HEVC 10-bit', fps: 23.976, res: '3840×2160' },
      { id: 'ep4', series: 'Alpine Atlas', s: 1, e: 4, title: 'Stillwater Basin', filename: 'Alpine.Atlas.S01E04.Stillwater.Basin.2160p.UHD.x265.mkv', duration: 2390, current: 0, status: 'unwatched', thumb: 'assets/stillwater.jpg', codec: 'HEVC 10-bit', fps: 23.976, res: '3840×2160' }
    ];

    this.currentEpIndex = 1; // Episode 2
    this.isPlaying = false;
    this.currentTime = 1122; // 18:42
    this.volume = 75; // 0 to 100
    this.volumeBoost = 100; // up to 200%
    this.isMuted = false;
    this.speed = 1.0;
    this.fpsOverlayLevel = 0; // 0: Off, 1: Minimal, 2: Standard, 3: Detailed
    this.activeTheme = 'dark';
    this.activeDockTab = 'queue'; // 'queue' | 'chapters' | 'party'
    this.subtitlesVisible = true;
    this.currentSubText = 'By late afternoon, the westerly wind carries precipitation from the Adige valley.';
    this.currentSecSubText = '午後遅くには、西風がアディジェ渓谷からの降水をもたらします。';

    this.chapters = [
      { time: 0, title: 'Opening Sequence & Cartography' },
      { time: 124, title: 'Dawn over the Southern Towers' },
      { time: 705, title: 'The Limestone Precipice' },
      { time: 1120, title: 'Scree Descent & Weather Shift' },
      { time: 2050, title: 'Sunset over Cimon della Pala' },
      { time: 2405, title: 'Credits & Outro' }
    ];

    this.commands = [
      { id: 'cmd_play', title: 'Play / Pause', category: 'Playback', shortcut: 'Space / K' },
      { id: 'cmd_seek_fwd', title: 'Seek Forward 10s', category: 'Playback', shortcut: 'Right Arrow / L' },
      { id: 'cmd_seek_back', title: 'Seek Backward 10s', category: 'Playback', shortcut: 'Left Arrow / J' },
      { id: 'cmd_frame_step', title: 'Frame Step Forward', category: 'Playback', shortcut: '.' },
      { id: 'cmd_frame_back', title: 'Frame Step Backward', category: 'Playback', shortcut: ',' },
      { id: 'cmd_speed_up', title: 'Speed: Increase by 0.1x', category: 'Playback', shortcut: ']' },
      { id: 'cmd_speed_down', title: 'Speed: Decrease by 0.1x', category: 'Playback', shortcut: '[' },
      { id: 'cmd_speed_reset', title: 'Speed: Reset to 1.0x', category: 'Playback', shortcut: 'Backspace' },
      { id: 'cmd_fps_toggle', title: 'Cycle Performance Overlay (F)', category: 'Diagnostics', shortcut: 'F' },
      { id: 'cmd_info_toggle', title: 'Toggle File Metadata Inspector', category: 'Diagnostics', shortcut: 'I' },
      { id: 'cmd_sub_studio', title: 'Open Subtitle Studio & Drift Sync', category: 'Subtitles', shortcut: 'S' },
      { id: 'cmd_sub_toggle', title: 'Toggle Subtitle Visibility', category: 'Subtitles', shortcut: 'V' },
      { id: 'cmd_proc_lab', title: 'Open GPU Upscaling & FG Lab', category: 'Rendering', shortcut: 'P' },
      { id: 'cmd_xen_party', title: 'Open Xen Watch Party Hub', category: 'Social / P2P', shortcut: 'X' },
      { id: 'cmd_history', title: 'Open Watch History & Resume', category: 'Library', shortcut: 'H' },
      { id: 'cmd_settings', title: 'Open 14-Group Settings Modal', category: 'Configuration', shortcut: 'Ctrl+,' },
      { id: 'cmd_fullscreen', title: 'Toggle Fullscreen Mode', category: 'Interface', shortcut: 'F11 / Enter' },
      { id: 'cmd_pip', title: 'Picture-in-Picture Floating Window', category: 'Interface', shortcut: 'Ctrl+P' },
      { id: 'cmd_theme_toggle', title: 'Cycle Interface Theme', category: 'Interface', shortcut: 'T' },
      { id: 'cmd_sound_toggle', title: 'Toggle UI Tactile Sound (Opt-in)', category: 'Interface', shortcut: 'M' },
      { id: 'cmd_screenshot', title: 'Take Frame Screenshot', category: 'Tools', shortcut: 'Ctrl+S' },
      { id: 'cmd_open_file', title: 'Open Local Media File', category: 'File', shortcut: 'Ctrl+O' },
      { id: 'cmd_open_url', title: 'Open Stream URL (yt-dlp)', category: 'File', shortcut: 'Ctrl+U' }
    ];

    this.timer = null;
  }

  init() {
    initIcons();
    this.renderQueue();
    this.renderChapters();
    this.renderSessionTiles();
    this.bindEvents();
    this.startPlaybackLoop();
    this.updateTimeline();
  }

  currentEp() {
    return this.episodes[this.currentEpIndex];
  }

  startPlaybackLoop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (this.isPlaying) {
        this.currentTime += 0.5 * this.speed;
        const ep = this.currentEp();
        if (this.currentTime >= ep.duration) {
          this.currentTime = ep.duration;
          this.isPlaying = false;
          this.handleEpisodeEnded();
        }
        this.updateTimeline();
        this.updatePacingGraph();
      }
    }, 500);
  }

  handleEpisodeEnded() {
    const autoNext = document.querySelector('#autoNextToggle')?.checked ?? true;
    if (autoNext && this.currentEpIndex < this.episodes.length - 1) {
      this.showToast('Episode finished · Auto-advancing to Episode 3 in 5s');
      setTimeout(() => {
        this.loadEpisode(this.currentEpIndex + 1);
        this.isPlaying = true;
        this.updatePlayState();
      }, 5000);
    }
  }

  loadEpisode(index) {
    if (index < 0 || index >= this.episodes.length) return;
    this.currentEpIndex = index;
    const ep = this.currentEp();
    this.currentTime = ep.current || 0;

    // Update Stage
    const stageBg = document.querySelector('#stagePoster');
    if (stageBg) stageBg.src = ep.thumb;
    document.querySelector('#filmTitle').textContent = ep.title;
    document.querySelector('#filmMeta').textContent = `${ep.series.toUpperCase()} / S${String(ep.s).padStart(2,'0')} E${String(ep.e).padStart(2,'0')}`;
    document.querySelector('#footCodec').textContent = ep.codec;
    document.querySelector('#footFps').textContent = `${ep.fps} fps`;

    this.renderQueue();
    this.renderChapters();
    this.renderSessionTiles();
    this.updateTimeline();
    this.showToast(`Loaded ${ep.title} (${ep.filename})`);
    if (window.soundEngine) window.soundEngine.play('click', 0.15);
  }

  togglePlay() {
    this.isPlaying = !this.isPlaying;
    this.updatePlayState();
    if (window.soundEngine) window.soundEngine.play('toggle', 0.15);
  }

  updatePlayState() {
    const btn = document.querySelector('[data-act="play"]');
    const stageHit = document.querySelector('#stageHit');
    const stateBadge = document.querySelector('#stateBadge');
    const filmTitleCard = document.querySelector('#filmTitleCard');

    if (this.isPlaying) {
      if (btn) btn.innerHTML = renderIcon('pause');
      if (stateBadge) stateBadge.innerHTML = '▶ &nbsp; Playing';
      if (filmTitleCard) filmTitleCard.classList.add('faded');
    } else {
      if (btn) btn.innerHTML = renderIcon('play');
      if (stateBadge) stateBadge.innerHTML = 'Ⅱ &nbsp; Paused';
      if (filmTitleCard) filmTitleCard.classList.remove('faded');
    }
  }

  seekBy(delta) {
    this.seekTo(this.currentTime + delta);
  }

  seekTo(seconds) {
    const ep = this.currentEp();
    this.currentTime = Math.max(0, Math.min(ep.duration, seconds));
    this.updateTimeline();
    if (window.soundEngine) window.soundEngine.play('seekTick', 0.1);
  }

  formatTime(totalSec) {
    totalSec = Math.floor(totalSec);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  updateTimeline() {
    const ep = this.currentEp();
    const elapsedEl = document.querySelector('#elapsedTime');
    const durBtn = document.querySelector('#durationBtn');
    const scrubSlider = document.querySelector('#scrubSlider');

    if (elapsedEl) elapsedEl.textContent = this.formatTime(this.currentTime);
    if (durBtn) durBtn.textContent = this.formatTime(ep.duration);
    if (scrubSlider) {
      scrubSlider.max = ep.duration;
      scrubSlider.value = this.currentTime;
    }

    // Subtitle text updates
    const subBox = document.querySelector('#captionsOverlay');
    if (subBox) {
      if (!this.subtitlesVisible) {
        subBox.innerHTML = '';
      } else {
        subBox.innerHTML = `
          <div class="caption-prim">${this.currentSubText}</div>
          <div class="caption-sec">${this.currentSecSubText}</div>
        `;
      }
    }
  }

  cycleFpsOverlay() {
    this.fpsOverlayLevel = (this.fpsOverlayLevel + 1) % 4;
    const overlay = document.querySelector('#fpsOverlay');
    if (!overlay) return;

    if (this.fpsOverlayLevel === 0) {
      overlay.hidden = true;
      this.showToast('Performance Overlay: Off');
    } else if (this.fpsOverlayLevel === 1) {
      overlay.hidden = false;
      overlay.className = 'fps-overlay minimal';
      overlay.innerHTML = `<span>23.98 fps → <strong>59.94 fps</strong> (2.5× Adaptive FG ON)</span>`;
      this.showToast('Performance Overlay: Minimal');
    } else if (this.fpsOverlayLevel === 2) {
      overlay.hidden = false;
      overlay.className = 'fps-overlay standard';
      overlay.innerHTML = `
        <div class="fps-line"><span>Source:</span> <strong>23.976 fps</strong> <span>Output:</span> <strong class="cyan-text">59.940 fps</strong></div>
        <div class="fps-line"><span>Frame time:</span> <strong>6.8 ms</strong> <span>Drops:</span> <strong class="green-text">0</strong></div>
        <div class="fps-line"><span>Decoder:</span> <strong>D3D11VA HW</strong> <span>Upscaler:</span> <strong>FSR 1.0</strong></div>
      `;
      this.showToast('Performance Overlay: Standard');
    } else {
      overlay.hidden = false;
      overlay.className = 'fps-overlay detailed';
      overlay.innerHTML = `
        <div class="fps-head-line">
          <span class="badge-fg-on">FG ON · T1 SHADER FLOW</span>
          <span class="fps-pacing-tag">144 Hz Display Resample</span>
        </div>
        <div class="fps-grid-telem">
          <div><span>Original:</span> 23.98 VFR</div>
          <div><span>Output:</span> <strong class="cyan-text">59.94 fps (2.5×)</strong></div>
          <div><span>Frame time:</span> 6.8 ms avg (1% low: 7.4 ms)</div>
          <div><span>GPU Load:</span> 42% (RTX 3070 Ti)</div>
          <div><span>VRAM:</span> 1.2 GB / 8.0 GB</div>
          <div><span>Dropped:</span> <strong class="green-text">0 (0.0/s)</strong></div>
          <div><span>Xen Clock Δ:</span> ±14 ms (NTP synced)</div>
          <div><span>HDR Tone:</span> bt.2390 spline</div>
        </div>
        <div class="pacing-graph-wrap">
          <span class="graph-label">Frame Pacing (ms)</span>
          <canvas id="pacingCanvas" width="280" height="42"></canvas>
        </div>
      `;
      this.initPacingCanvas();
      this.showToast('Performance Overlay: Detailed (Telemetry Deck)');
    }
    if (window.soundEngine) window.soundEngine.play('click', 0.1);
  }

  initPacingCanvas() {
    const canvas = document.querySelector('#pacingCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#262F38';
    ctx.beginPath();
    ctx.moveTo(0, 21);
    ctx.lineTo(280, 21);
    ctx.stroke();

    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 21);
    for (let x = 0; x < 280; x += 10) {
      const y = 21 + (Math.sin(x * 0.1) * 3) + (Math.random() * 2 - 1);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  updatePacingGraph() {
    if (this.fpsOverlayLevel === 3) {
      this.initPacingCanvas();
    }
  }

  toggleMetadata() {
    const ep = this.currentEp();
    this.openModal('Media File Information (Key I)', `
      <div class="meta-inspector">
        <div class="meta-row"><span>Filename</span><code>${ep.filename}</code></div>
        <div class="meta-row"><span>Format Container</span><strong>Matroska (MKV) v4</strong></div>
        <div class="meta-row"><span>Video Stream</span><strong>HEVC (Main 10@L5.1@High) · 3840×2160 · 23.976 fps</strong></div>
        <div class="meta-row"><span>Color Characteristics</span><strong>BT.2020 · HDR10 (SMPTE ST 2084) · Mastered 1000 nits</strong></div>
        <div class="meta-row"><span>Audio Track 1</span><strong>FLAC 5.1 (24-bit / 48 kHz · 2840 kbps)</strong></div>
        <div class="meta-row"><span>Audio Track 2</span><strong>E-AC-3 Dolby Digital Plus with Atmos (640 kbps)</strong></div>
        <div class="meta-row"><span>Subtitle Streams</span><strong>2 embedded (ASS + SRT) · 1 external loaded (en.ass)</strong></div>
        <div class="meta-row"><span>Hardware Decode</span><strong class="green-text">Active: D3D11VA Hardware Accelerated</strong></div>
        <div class="meta-row"><span>Partial Cryptographic Hash</span><code>d8a9f4c3b2e10a887b... (Matched for Xen sync)</code></div>
      </div>
    `);
  }

  setTheme(themeName) {
    const body = document.body;
    body.classList.remove('theme-dark', 'theme-oled', 'theme-light', 'theme-high-contrast');
    if (themeName.includes('OLED')) body.classList.add('theme-oled');
    else if (themeName.includes('Light')) body.classList.add('theme-light');
    else if (themeName.includes('High Contrast')) body.classList.add('theme-high-contrast');
    else body.classList.add('theme-dark');
    this.showToast(`Appearance: ${themeName}`);
  }

  renderQueue() {
    const container = document.querySelector('#queueItems');
    if (!container) return;
    container.innerHTML = this.episodes.map((ep, idx) => `
      <div class="q-item ${idx === this.currentEpIndex ? 'active' : ''}" data-idx="${idx}" tabindex="0" role="button" aria-label="Play ${ep.title}">
        <div class="q-thumb-wrap">
          <img src="${ep.thumb}" alt="${ep.title} thumbnail" class="q-thumb" loading="lazy">
          <span class="q-status-badge ${ep.status}">${ep.status}</span>
        </div>
        <div class="q-item-info">
          <div class="q-title-row">
            <span class="q-ep-tag">S${ep.s} E${ep.e}</span>
            <strong class="q-title">${ep.title}</strong>
          </div>
          <div class="q-sub-meta">
            <span>${this.formatTime(ep.duration)}</span>
            <span>·</span>
            <span>${ep.codec}</span>
          </div>
        </div>
        <div class="q-drag-handle" aria-label="Drag to reorder"><i data-i="more"></i></div>
      </div>
    `).join('');
    initIcons();
  }

  renderChapters() {
    const container = document.querySelector('#chapterItems');
    if (!container) return;
    container.innerHTML = this.chapters.map(ch => `
      <div class="chapter-item ${Math.abs(this.currentTime - ch.time) < 180 ? 'active' : ''}" data-time="${ch.time}" tabindex="0" role="button" aria-label="Jump to chapter ${ch.title}">
        <span class="ch-time">${this.formatTime(ch.time)}</span>
        <span class="ch-title">${ch.title}</span>
      </div>
    `).join('');
  }

  renderSessionTiles() {
    const container = document.querySelector('#sessionTiles');
    if (!container) return;
    const ep = this.currentEp();

    container.innerHTML = `
      <div class="tile-card" data-tile="audio" tabindex="0" role="button" aria-label="Audio Configuration">
        <div class="tile-icon"><i data-i="audio"></i></div>
        <div class="tile-text">
          <span class="tile-label">AUDIO ROUTING</span>
          <strong class="tile-val">System Default (WASAPI)</strong>
          <span class="tile-sub">FLAC 5.1 · Delay: 0ms · 100% Volume</span>
        </div>
        <i data-i="arrow" class="tile-arrow"></i>
      </div>

      <div class="tile-card" data-tile="subtitles" tabindex="0" role="button" aria-label="Subtitle Studio">
        <div class="tile-icon"><i data-i="cc"></i></div>
        <div class="tile-text">
          <span class="tile-label">SUBTITLE STUDIO</span>
          <strong class="tile-val">Dual Track Active (ASS + JP)</strong>
          <span class="tile-sub">Two-Point Synced · Amber Box Style</span>
        </div>
        <i data-i="arrow" class="tile-arrow"></i>
      </div>

      <div class="tile-card" data-tile="processing" tabindex="0" role="button" aria-label="GPU Upscaling and Frame Gen Lab">
        <div class="tile-icon"><i data-i="chip"></i></div>
        <div class="tile-text">
          <span class="tile-label">GPU RENDER PIPELINE</span>
          <strong class="tile-val">FSR 1.0 + T1 Optical-Flow</strong>
          <span class="tile-sub">59.94 fps Adaptive · Zero Dropped</span>
        </div>
        <i data-i="arrow" class="tile-arrow"></i>
      </div>

      <div class="tile-card" data-tile="xen" tabindex="0" role="button" aria-label="Xen Watch Party">
        <div class="tile-icon"><i data-i="users"></i></div>
        <div class="tile-text">
          <span class="tile-label">XEN P2P PARTY</span>
          <strong class="tile-val">Room XEN-7892 (5 Watching)</strong>
          <span class="tile-sub">Sync-only Mode · Clock ±14ms</span>
        </div>
        <i data-i="arrow" class="tile-arrow"></i>
      </div>
    `;
    initIcons();
  }

  openModal(title, htmlContent) {
    const dialog = document.querySelector('#nativeDialog');
    if (!dialog) return;
    document.querySelector('#dialogTitle').textContent = title;
    const body = document.querySelector('#dialogBody');
    body.innerHTML = htmlContent;
    initIcons();
    dialog.showModal();
    if (window.soundEngine) window.soundEngine.play('click', 0.1);
  }

  closeModal() {
    const dialog = document.querySelector('#nativeDialog');
    if (dialog && dialog.open) {
      dialog.close();
      if (window.soundEngine) window.soundEngine.play('click', 0.1);
    }
  }

  showToast(message) {
    const toast = document.querySelector('#globalToast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.remove('visible');
    }, 2500);
  }

  openCommandPalette() {
    const dialog = document.querySelector('#nativeDialog');
    if (!dialog) return;
    this.openModal('Command Palette (Ctrl+K / Ctrl+Shift+P)', `
      <div class="cmd-palette-box">
        <div class="cmd-search-wrap">
          <i data-i="search"></i>
          <input type="text" id="cmdInput" placeholder="Type a command, shortcut or file..." class="cmd-input" autocomplete="off" aria-label="Command search">
        </div>
        <div class="cmd-list" id="cmdList" role="listbox">
          ${this.commands.map((cmd, i) => `
            <div class="cmd-item ${i === 0 ? 'selected' : ''}" data-cmd="${cmd.id}" role="option" tabindex="0">
              <span class="cmd-cat">${cmd.category}</span>
              <strong class="cmd-title">${cmd.title}</strong>
              <kbd class="cmd-kbd">${cmd.shortcut}</kbd>
            </div>
          `).join('')}
        </div>
      </div>
    `);

    const input = document.querySelector('#cmdInput');
    const list = document.querySelector('#cmdList');
    if (input && list) {
      input.focus();
      input.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        const filtered = this.commands.filter(c => c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q));
        list.innerHTML = filtered.map((cmd, i) => `
          <div class="cmd-item ${i === 0 ? 'selected' : ''}" data-cmd="${cmd.id}" role="option" tabindex="0">
            <span class="cmd-cat">${cmd.category}</span>
            <strong class="cmd-title">${cmd.title}</strong>
            <kbd class="cmd-kbd">${cmd.shortcut}</kbd>
          </div>
        `).join('');
      });

      list.addEventListener('click', (e) => {
        const item = e.target.closest('.cmd-item');
        if (item) {
          const cmdId = item.getAttribute('data-cmd');
          this.executeCommand(cmdId);
          this.closeModal();
        }
      });
    }
  }

  executeCommand(id) {
    if (id === 'cmd_play') this.togglePlay();
    else if (id === 'cmd_seek_fwd') this.seekBy(10);
    else if (id === 'cmd_seek_back') this.seekBy(-10);
    else if (id === 'cmd_fps_toggle') this.cycleFpsOverlay();
    else if (id === 'cmd_info_toggle') this.toggleMetadata();
    else if (id === 'cmd_sub_studio') this.openSubtitleStudio();
    else if (id === 'cmd_proc_lab') this.openProcessingLab();
    else if (id === 'cmd_xen_party') this.openXenHub();
    else if (id === 'cmd_settings') this.openSettings();
    else if (id === 'cmd_history') this.openHistory();
    else if (id === 'cmd_sub_toggle') {
      this.subtitlesVisible = !this.subtitlesVisible;
      this.updateTimeline();
      this.showToast(`Subtitles: ${this.subtitlesVisible ? 'Visible' : 'Hidden'}`);
    } else if (id === 'cmd_sound_toggle') {
      const state = window.soundEngine.toggle();
      this.showToast(`UI Sound: ${state ? 'Enabled (Opt-in)' : 'Muted'}`);
      const btn = document.querySelector('#soundToggleBtn');
      if (btn) btn.innerHTML = renderIcon(state ? 'soundOn' : 'soundOff');
    } else if (id === 'cmd_fullscreen') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } else {
      this.showToast(`Executed ${id}`);
    }
  }

  openSubtitleStudio() {
    this.openModal('Subtitle Studio & Two-Point Drift Sync', window.subtitleStudio.renderModal());
    window.subtitleStudio.attachEvents(document.querySelector('#dialogBody'), () => {
      this.showToast('Updated Subtitle Timing');
    });
  }

  openProcessingLab() {
    this.openModal('GPU Upscaling & Frame Generation Lab', window.processingLab.renderModal());
    window.processingLab.attachEvents(document.querySelector('#dialogBody'), () => {
      this.showToast('Updated GPU Render Pipeline');
      this.closeModal();
    });
  }

  openXenHub() {
    this.openModal('Xen Watch Party Hub', window.xenPartyEngine.renderHubModal());
    const body = document.querySelector('#dialogBody');
    body.querySelectorAll('.mode-card').forEach(c => {
      c.addEventListener('click', () => {
        body.querySelectorAll('.mode-card').forEach(b => b.classList.remove('selected'));
        c.classList.add('selected');
      });
    });
  }

  openSettings() {
    this.openModal('Player & Xen Preferences (14 Groups)', window.preferencesEngine.renderModal());
    window.preferencesEngine.attachEvents(document.querySelector('#dialogBody'), this);
  }

  openHistory() {
    this.openModal('Watch History & Session Recovery', `
      <div class="history-modal">
        <p>Recent files identified by cryptographic partial hash. Positions survive file renames and moves.</p>
        <div class="history-list">
          ${this.episodes.map(ep => `
            <div class="history-row">
              <img src="${ep.thumb}" alt="${ep.title} thumbnail" class="hist-thumb">
              <div class="hist-info">
                <strong>${ep.title} (${ep.filename})</strong>
                <div class="hist-prog-bar">
                  <div class="hist-fill" style="width: ${(ep.current / ep.duration) * 100}%;"></div>
                </div>
                <span>Progress: ${this.formatTime(ep.current)} of ${this.formatTime(ep.duration)}</span>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="playerController.loadEpisode(${this.episodes.indexOf(ep)}); playerController.closeModal();">Resume</button>
            </div>
          `).join('')}
        </div>
      </div>
    `);
  }

  bindEvents() {
    // Stage hit play/pause
    document.querySelector('#stageHit')?.addEventListener('click', () => this.togglePlay());
    document.querySelector('[data-act="play"]')?.addEventListener('click', () => this.togglePlay());
    document.querySelector('[data-act="back"]')?.addEventListener('click', () => this.seekBy(-10));
    document.querySelector('[data-act="forward"]')?.addEventListener('click', () => this.seekBy(10));
    document.querySelector('[data-act="prevEp"]')?.addEventListener('click', () => this.loadEpisode(this.currentEpIndex - 1));
    document.querySelector('[data-act="nextEp"]')?.addEventListener('click', () => this.loadEpisode(this.currentEpIndex + 1));

    // Scrub slider
    const scrub = document.querySelector('#scrubSlider');
    if (scrub) {
      scrub.addEventListener('input', (e) => {
        this.seekTo(Number(e.target.value));
      });
    }

    // Volume slider & mute
    const vol = document.querySelector('#volSlider');
    const muteBtn = document.querySelector('[data-act="mute"]');
    if (vol) {
      vol.addEventListener('input', (e) => {
        this.volume = Number(e.target.value);
        this.isMuted = this.volume === 0;
        if (muteBtn) muteBtn.innerHTML = renderIcon(this.isMuted ? 'mute' : 'volume');
      });
    }
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        this.isMuted = !this.isMuted;
        muteBtn.innerHTML = renderIcon(this.isMuted ? 'mute' : 'volume');
        if (vol) vol.value = this.isMuted ? 0 : this.volume;
        this.showToast(this.isMuted ? 'Muted' : `Volume: ${this.volume}%`);
      });
    }

    // Speed button
    const speedBtn = document.querySelector('#speedBtn');
    if (speedBtn) {
      speedBtn.addEventListener('click', () => {
        const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
        const nextIdx = (speeds.indexOf(this.speed) + 1) % speeds.length;
        this.speed = speeds[nextIdx];
        speedBtn.textContent = `${this.speed}×`;
        this.showToast(`Playback Speed: ${this.speed}× (Pitch Corrected)`);
        if (window.soundEngine) window.soundEngine.play('click', 0.1);
      });
    }

    // Top action buttons
    document.querySelector('#cmdPaletteBtn')?.addEventListener('click', () => this.openCommandPalette());
    document.querySelector('#settingsBtn')?.addEventListener('click', () => this.openSettings());
    document.querySelector('#historyBtn')?.addEventListener('click', () => this.openHistory());
    document.querySelector('#openMediaBtn')?.addEventListener('click', () => document.querySelector('#mediaFileInput')?.click());
    document.querySelector('#soundToggleBtn')?.addEventListener('click', () => {
      const state = window.soundEngine.toggle();
      this.showToast(`UI Sound: ${state ? 'Enabled (Opt-in)' : 'Muted'}`);
      document.querySelector('#soundToggleBtn').innerHTML = renderIcon(state ? 'soundOn' : 'soundOff');
    });

    // Close Dialog
    document.querySelector('#closeDialogBtn')?.addEventListener('click', () => this.closeModal());
    const dialog = document.querySelector('#nativeDialog');
    if (dialog) {
      dialog.addEventListener('click', (e) => {
        const rect = dialog.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
          dialog.close();
        }
      });
    }

    // Queue clicks
    document.querySelector('#queueItems')?.addEventListener('click', (e) => {
      const item = e.target.closest('.q-item');
      if (item) {
        const idx = Number(item.getAttribute('data-idx'));
        this.loadEpisode(idx);
      }
    });

    // Chapter clicks
    document.querySelector('#chapterItems')?.addEventListener('click', (e) => {
      const item = e.target.closest('.chapter-item');
      if (item) {
        const time = Number(item.getAttribute('data-time'));
        this.seekTo(time);
      }
    });

    // Session Tile clicks
    document.querySelector('#sessionTiles')?.addEventListener('click', (e) => {
      const tile = e.target.closest('.tile-card');
      if (tile) {
        const type = tile.getAttribute('data-tile');
        if (type === 'audio') this.openSettings();
        else if (type === 'subtitles') this.openSubtitleStudio();
        else if (type === 'processing') this.openProcessingLab();
        else if (type === 'xen') this.openXenHub();
      }
    });

    // Dock Tabs
    document.querySelectorAll('.dock-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.dock-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.getAttribute('data-dock');
        this.activeDockTab = tab;

        document.querySelector('#dockQueue').hidden = (tab !== 'queue');
        document.querySelector('#dockChapters').hidden = (tab !== 'chapters');
        document.querySelector('#dockParty').hidden = (tab !== 'party');

        if (tab === 'party') {
          const dockParty = document.querySelector('#dockParty');
          dockParty.innerHTML = window.xenPartyEngine.renderDock();
          initIcons();
          window.xenPartyEngine.attachDockEvents(dockParty, this);
        }
        if (window.soundEngine) window.soundEngine.play('click', 0.1);
      });
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        this.openCommandPalette();
      } else if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === 'ArrowRight' || e.key === 'l' || e.key === 'L') {
        this.seekBy(10);
      } else if (e.key === 'ArrowLeft' || e.key === 'j' || e.key === 'J') {
        this.seekBy(-10);
      } else if (e.key === 'f' || e.key === 'F') {
        this.cycleFpsOverlay();
      } else if (e.key === 'i' || e.key === 'I') {
        this.toggleMetadata();
      } else if (e.key === 's' || e.key === 'S') {
        this.openSubtitleStudio();
      } else if (e.key === 'p' || e.key === 'P') {
        this.openProcessingLab();
      } else if (e.key === 'x' || e.key === 'X') {
        this.openXenHub();
      } else if (e.key === 'v' || e.key === 'V') {
        this.subtitlesVisible = !this.subtitlesVisible;
        this.updateTimeline();
        this.showToast(`Subtitles: ${this.subtitlesVisible ? 'Visible' : 'Hidden'}`);
      } else if (e.key === 't' || e.key === 'T') {
        const themes = ['Dark Studio (Calibrated)', 'OLED Pitch Black', 'Technical Light', 'High Contrast'];
        const cur = document.body.className;
        let next = themes[0];
        if (cur.includes('theme-dark')) next = themes[1];
        else if (cur.includes('theme-oled')) next = themes[2];
        else if (cur.includes('theme-light')) next = themes[3];
        this.setTheme(next);
      }
    });
  }
}

window.playerController = new PlayerController();
document.addEventListener('DOMContentLoaded', () => {
  window.playerController.init();
});
