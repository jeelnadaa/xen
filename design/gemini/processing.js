// Xen & Player GPU Upscaling & Frame Generation Lab (SPEC §8 & §9)
class ProcessingLab {
  constructor() {
    this.upscaler = 'FSR (1.0 EASU/RCAS)';
    this.tier = 'T1: Optical-flow (Shader)';
    this.multiplier = 'Adaptive (60 Hz)';
    this.flowScale = 75;
    this.performanceMode = false;
    this.sceneDetection = true;
    this.artifactMasking = true;
    this.splitPosition = 50; // percentage
    this.isDragging = false;
  }

  renderModal() {
    return `
      <div class="proc-lab">
        <header class="lab-header">
          <div class="lab-title-group">
            <span class="chip-badge"><i data-i="chip"></i> GPU RENDER PIPELINE</span>
            <h3>Real-time Upscaling & Frame Generation Lab</h3>
            <p>Applied zero-copy in VRAM before subtitles to guarantee razor-sharp text and zero warping.</p>
          </div>
          <div class="lab-tier-badge" id="gpuTierStatus">RTX 3070 Ti · Tier High (T2 Ready)</div>
        </header>

        <!-- Interactive Split Screen Compare -->
        <div class="split-stage" id="splitStage" role="region" aria-label="Interactive Split Screen Compare">
          <div class="split-side split-before" id="splitBefore">
            <img src="assets/dolomites.jpg" alt="Source frame 1080p SDR" class="split-img" style="filter: contrast(0.9) brightness(0.95);">
            <div class="split-tag">SOURCE: 1080p · 23.976 fps</div>
          </div>
          <div class="split-side split-after" id="splitAfter" style="clip-path: inset(0 0 0 ${this.splitPosition}%);">
            <img src="assets/dolomites.jpg" alt="Processed frame 4K 60fps" class="split-img" style="filter: contrast(1.1) brightness(1.02) saturate(1.15);">
            <div class="split-tag split-tag-proc">PROCESSED: 4K UHD · 59.94 fps (${this.tier.split(':')[0]})</div>
          </div>
          <div class="split-divider" id="splitDivider" style="left: ${this.splitPosition}%;" tabindex="0" role="slider" aria-valuenow="${this.splitPosition}" aria-valuemin="0" aria-valuemax="100" aria-label="A/B Comparison Divider">
            <div class="divider-handle">
              <i data-i="split"></i>
            </div>
            <div class="divider-line"></div>
          </div>
        </div>

        <div class="proc-grid">
          <!-- Upscaling Column -->
          <div class="proc-col">
            <div class="proc-section-header">
              <span class="sec-label">UPSCALING PRESET</span>
              <span class="sec-info">libplacebo shader pipeline</span>
            </div>
            <div class="pill-group" id="upscalePresets">
              ${[
                'Off (Native)',
                'FSR (1.0 EASU/RCAS)',
                'FSRCNNX (Neural 16x)',
                'Anime4K (HQ A+B)',
                'RAVU / NNEDI3',
                'Integer (Pixel Art)'
              ].map(opt => `
                <button type="button" class="pill-btn ${this.upscaler === opt ? 'active' : ''}" data-upscale="${opt}">
                  ${opt}
                </button>
              `).join('')}
            </div>

            <div class="control-card">
              <div class="ctrl-row">
                <label for="sharpnessSlider">RCAS Sharpening pass</label>
                <span class="val-badge" id="sharpVal">0.75</span>
              </div>
              <input type="range" id="sharpnessSlider" min="0" max="1" step="0.05" value="0.75" class="range-match" aria-label="Sharpening strength">
            </div>
          </div>

          <!-- Frame Generation Column -->
          <div class="proc-col">
            <div class="proc-section-header">
              <span class="sec-label">FRAME GENERATION TIER</span>
              <span class="sec-info">Decoded frame buffering</span>
            </div>
            <div class="tier-cards" id="fgTiers">
              ${[
                { id: 'T0: Temporal Blend', desc: 'Cheap temporal display-resample. Universal CPU/GPU fallback.' },
                { id: 'T1: Optical-flow (Shader)', desc: 'Motion-compensated compute shader. Vendor-neutral, fast & crisp.' },
                { id: 'T2: AI Interpolation (RIFE)', desc: 'RIFE v4.18 tensor network via Vulkan/ncnn. Maximum smoothness.' },
                { id: 'T3: CPU SIMD Fallback', desc: 'Low-res optical flow on CPU when GPU device is lost.' }
              ].map(t => `
                <button type="button" class="tier-card ${this.tier === t.id ? 'active' : ''}" data-tier="${t.id}">
                  <div class="tier-card-head">
                    <strong>${t.id}</strong>
                    <span class="status-indicator"></span>
                  </div>
                  <p>${t.desc}</p>
                </button>
              `).join('')}
            </div>

            <div class="control-card">
              <div class="ctrl-row">
                <label for="flowScaleSlider">Optical-flow Estimation Scale</label>
                <span class="val-badge" id="flowVal">${this.flowScale}%</span>
              </div>
              <input type="range" id="flowScaleSlider" min="30" max="100" step="5" value="${this.flowScale}" class="range-match" aria-label="Flow scale resolution percentage">
              <div class="ctrl-hint">Lower = faster, fewer artifacts on rapid pans; Higher = precise edge tracking.</div>
            </div>

            <div class="toggle-row">
              <label class="switch-match">
                <input type="checkbox" id="perfModeToggle" ${this.performanceMode ? 'checked' : ''}>
                <span class="slider-switch"></span>
                <span>Performance mode (Lightweight flow model)</span>
              </label>
            </div>

            <div class="toggle-row">
              <label class="switch-match">
                <input type="checkbox" id="sceneCutToggle" ${this.sceneDetection ? 'checked' : ''}>
                <span class="slider-switch"></span>
                <span>Scene-cut detection (Avoid warping across hard cuts)</span>
              </label>
            </div>

            <div class="toggle-row">
              <label class="switch-match">
                <input type="checkbox" id="artifactMaskToggle" ${this.artifactMasking ? 'checked' : ''}>
                <span class="slider-switch"></span>
                <span>Artifact masking & Letterbox bar protection</span>
              </label>
            </div>
          </div>
        </div>

        <!-- Live Telemetry Telecine strip -->
        <div class="lab-telemetry">
          <div class="telem-item">
            <span class="telem-k">SOURCE TIMELINE</span>
            <span class="telem-v">23.976 fps · 1080p</span>
          </div>
          <div class="telem-item">
            <span class="telem-k">TARGET OUTPUT</span>
            <span class="telem-v cyan-text">59.940 fps (2.5× Adaptive)</span>
          </div>
          <div class="telem-item">
            <span class="telem-k">GENERATION TIME</span>
            <span class="telem-v amber-text">6.8 ms / budget 16.6 ms</span>
          </div>
          <div class="telem-item">
            <span class="telem-k">A/V LATENCY DELAY</span>
            <span class="telem-v">+6.8 ms (Auto-locked)</span>
          </div>
          <div class="telem-item">
            <span class="telem-k">DROPPED FRAMES</span>
            <span class="telem-v green-text">0 total (0.0/s)</span>
          </div>
        </div>

        <div class="lab-footer">
          <button type="button" class="btn btn-secondary" id="resetProcBtn">Reset to Default</button>
          <button type="button" class="btn btn-primary" id="applyProcBtn">Apply Render Pipeline</button>
        </div>
      </div>
    `;
  }

  attachEvents(container, onUpdate) {
    // Split divider drag
    const splitStage = container.querySelector('#splitStage');
    const splitDivider = container.querySelector('#splitDivider');
    const splitAfter = container.querySelector('#splitAfter');

    const updateSplit = (clientX) => {
      const rect = splitStage.getBoundingClientRect();
      let pos = ((clientX - rect.left) / rect.width) * 100;
      pos = Math.max(5, Math.min(95, pos));
      this.splitPosition = pos;
      splitDivider.style.left = `${pos}%`;
      splitDivider.setAttribute('aria-valuenow', Math.round(pos));
      splitAfter.style.clipPath = `inset(0 0 0 ${pos}%)`;
    };

    splitDivider.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isDragging) {
        updateSplit(e.clientX);
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.isDragging) {
        this.isDragging = false;
        if (window.soundEngine) window.soundEngine.play('click', 0.1);
      }
    });

    splitStage.addEventListener('click', (e) => {
      if (e.target !== splitDivider) {
        updateSplit(e.clientX);
        if (window.soundEngine) window.soundEngine.play('click', 0.1);
      }
    });

    // Upscale pills
    container.querySelectorAll('#upscalePresets .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('#upscalePresets .pill-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.upscaler = btn.getAttribute('data-upscale');
        if (window.soundEngine) window.soundEngine.play('toggle', 0.15);
      });
    });

    // FG Tiers
    container.querySelectorAll('#fgTiers .tier-card').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('#fgTiers .tier-card').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.tier = btn.getAttribute('data-tier');
        if (window.soundEngine) window.soundEngine.play('toggle', 0.15);
      });
    });

    // Flow Scale Slider
    const flowSlider = container.querySelector('#flowScaleSlider');
    const flowVal = container.querySelector('#flowVal');
    if (flowSlider && flowVal) {
      flowSlider.addEventListener('input', (e) => {
        this.flowScale = e.target.value;
        flowVal.textContent = `${this.flowScale}%`;
      });
    }

    // Sharpening Slider
    const sharpSlider = container.querySelector('#sharpnessSlider');
    const sharpVal = container.querySelector('#sharpVal');
    if (sharpSlider && sharpVal) {
      sharpSlider.addEventListener('input', (e) => {
        sharpVal.textContent = e.target.value;
      });
    }

    // Apply Button
    const applyBtn = container.querySelector('#applyProcBtn');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        if (window.soundEngine) window.soundEngine.play('click', 0.2);
        if (onUpdate) onUpdate(this);
      });
    }

    // Reset Button
    const resetBtn = container.querySelector('#resetProcBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        this.upscaler = 'FSR (1.0 EASU/RCAS)';
        this.tier = 'T1: Optical-flow (Shader)';
        this.flowScale = 75;
        this.performanceMode = false;
        if (window.soundEngine) window.soundEngine.play('toggle', 0.15);
        if (onUpdate) onUpdate(this);
      });
    }
  }
}

window.processingLab = new ProcessingLab();
