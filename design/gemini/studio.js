// Xen & Player Subtitle Studio & Two-Point Drift Sync (SPEC §7)
class SubtitleStudio {
  constructor() {
    this.primaryTrack = 'English [Full] (External ASS)';
    this.secondaryTrack = 'Japanese [Original] (Embedded ASS)';
    this.primaryDelay = 0; // ms
    this.secondaryDelay = 0; // ms
    this.stylePreset = 'Cinematic Amber Box';

    // Two-Point Sync State
    this.voiceMarkA = 124.5; // seconds
    this.subMarkA = 126.8;   // seconds
    this.voiceMarkB = 1840.2; // seconds
    this.subMarkB = 1858.4;   // seconds
    this.isSynced = false;
    this.syncScale = 1.0;
    this.syncOffset = 0;
    this.history = [];
    this.historyIdx = -1;

    // Sample Cues for Episode 2
    this.cues = [
      { id: 1, start: '00:02:04.500', end: '00:02:08.200', startSec: 124.5, endSec: 128.2, text: 'Across the southern limestone range, dawn breaks at three thousand meters.' },
      { id: 2, start: '00:02:09.100', end: '00:02:13.400', startSec: 129.1, endSec: 133.4, text: 'The vertical towers hold cold shadows long before the first warmth reaches the scree.' },
      { id: 3, start: '00:05:42.800', end: '00:05:46.300', startSec: 342.8, endSec: 346.3, text: 'Granite needles pierce the low stratus layer like cathedral spires.' },
      { id: 4, start: '00:18:40.200', end: '00:18:45.000', startSec: 1120.2, endSec: 1125.0, text: 'By late afternoon, the westerly wind carries precipitation from the Adige valley.' },
      { id: 5, start: '00:30:40.000', end: '00:30:44.200', startSec: 1840.0, endSec: 1844.2, text: 'Here the ancient seabed rises into sheer pink precipices of dolomite rock.' }
    ];
  }

  calculateTwoPointSync() {
    const sDiff = this.subMarkB - this.subMarkA;
    if (Math.abs(sDiff) < 0.001) return null;
    const vDiff = this.voiceMarkB - this.voiceMarkA;
    const a = vDiff / sDiff; // scale factor (drift)
    const b = this.voiceMarkA - a * this.subMarkA; // constant offset
    return { a, b };
  }

  renderModal() {
    return `
      <div class="sub-studio">
        <header class="studio-header">
          <div class="studio-title-group">
            <span class="chip-badge"><i data-i="cc"></i> SUBTITLE WORKSPACE & TWO-POINT SYNC</span>
            <h3>Dual-Track Rendering, Styling & Drift Calibration</h3>
            <p>Direct libass subtitle engine control with two-point linear synchronization (solves 23.976 vs 25 fps drift).</p>
          </div>
          <div class="studio-tabs" id="studioTabs">
            <button type="button" class="tab-btn active" data-stab="sync">Two-Point Sync</button>
            <button type="button" class="tab-btn" data-stab="dual">Dual Tracks & Styles</button>
            <button type="button" class="tab-btn" data-stab="editor">Cue Editor</button>
            <button type="button" class="tab-btn" data-stab="whisper">Whisper AI STT</button>
          </div>
        </header>

        <!-- Tab 1: Two-Point Sync Mode -->
        <div class="studio-pane" id="paneSync">
          <div class="sync-banner">
            <div class="sync-explainer">
              <strong>How Two-Point Sync works:</strong>
              Mark Voice & Subtitle early in the video (Point A), then repeat near the end (Point B). The engine solves <code>t' = a·t + b</code> to fix both offset and frame-rate drift simultaneously.
            </div>
            <div class="sync-actions">
              <button type="button" class="btn btn-secondary btn-sm" id="syncUndoBtn" ${this.historyIdx <= 0 ? 'disabled' : ''}>Undo</button>
              <button type="button" class="btn btn-secondary btn-sm" id="syncResetBtn">Reset Timing</button>
              <button type="button" class="btn btn-primary btn-sm" id="computeSyncBtn">Calculate & Apply Sync</button>
            </div>
          </div>

          <div class="sync-points-grid">
            <!-- Point A -->
            <div class="sync-card">
              <div class="sync-card-header">
                <span class="point-badge point-a">POINT A (Early Timeline)</span>
                <span class="time-label">00:02:04.500</span>
              </div>
              <div class="sync-field-row">
                <div class="field-item">
                  <span class="field-k">Voice Spoken at</span>
                  <div class="field-input-box">
                    <input type="number" step="0.1" id="voiceAInput" value="${this.voiceMarkA}" class="mono-input" aria-label="Voice Mark A timestamp in seconds">
                    <button type="button" class="btn-micro" id="markVoiceABtn">Mark Voice (A)</button>
                  </div>
                </div>
                <div class="field-item">
                  <span class="field-k">Subtitle Cue at</span>
                  <div class="field-input-box">
                    <input type="number" step="0.1" id="subAInput" value="${this.subMarkA}" class="mono-input" aria-label="Subtitle Mark A timestamp in seconds">
                    <button type="button" class="btn-micro" id="markSubABtn">Mark Sub (A)</button>
                  </div>
                </div>
              </div>
              <div class="point-delta" id="deltaA">Offset at A: ${(this.voiceMarkA - this.subMarkA).toFixed(3)}s</div>
            </div>

            <!-- Point B -->
            <div class="sync-card">
              <div class="sync-card-header">
                <span class="point-badge point-b">POINT B (Late Timeline)</span>
                <span class="time-label">00:30:40.000</span>
              </div>
              <div class="sync-field-row">
                <div class="field-item">
                  <span class="field-k">Voice Spoken at</span>
                  <div class="field-input-box">
                    <input type="number" step="0.1" id="voiceBInput" value="${this.voiceMarkB}" class="mono-input" aria-label="Voice Mark B timestamp in seconds">
                    <button type="button" class="btn-micro" id="markVoiceBBtn">Mark Voice (B)</button>
                  </div>
                </div>
                <div class="field-item">
                  <span class="field-k">Subtitle Cue at</span>
                  <div class="field-input-box">
                    <input type="number" step="0.1" id="subBInput" value="${this.subMarkB}" class="mono-input" aria-label="Subtitle Mark B timestamp in seconds">
                    <button type="button" class="btn-micro" id="markSubBBtn">Mark Sub (B)</button>
                  </div>
                </div>
              </div>
              <div class="point-delta" id="deltaB">Offset at B: ${(this.voiceMarkB - this.subMarkB).toFixed(3)}s</div>
            </div>
          </div>

          <div class="sync-result-box" id="syncResultDisplay">
            <div class="result-param">
              <span class="rk">DRIFT SCALE (a)</span>
              <span class="rv" id="scaleDisplay">${this.syncScale.toFixed(6)} (${this.syncScale === 1.0 ? 'No drift' : (this.syncScale > 1 ? '+Speed up' : '-Slow down')})</span>
            </div>
            <div class="result-param">
              <span class="rk">BASE OFFSET (b)</span>
              <span class="rv" id="offsetDisplay">${(this.syncOffset * 1000).toFixed(0)} ms</span>
            </div>
            <div class="result-param">
              <span class="rk">MATCH DIAGNOSTIC</span>
              <span class="rv green-text" id="statusDisplay">Ready for alignment</span>
            </div>
          </div>
        </div>

        <!-- Tab 2: Dual Tracks & Styling -->
        <div class="studio-pane" id="paneDual" hidden>
          <div class="dual-track-grid">
            <div class="track-setup-card">
              <h4>Primary Track (Bottom Screen)</h4>
              <label for="primTrackSelect">Active Subtitle Track</label>
              <select id="primTrackSelect" class="select-match">
                <option selected>English [Full] (External ASS · Subs/Dolomites.en.ass)</option>
                <option>English [Forced / Signs] (Embedded SRT)</option>
                <option>German [Deutsch] (External SRT)</option>
                <option>Off (Hide Primary)</option>
              </select>

              <div class="ctrl-row mt-12">
                <label for="primDelayInput">Delay Offset (ms)</label>
                <input type="number" id="primDelayInput" value="${this.primaryDelay}" step="50" class="mono-input">
              </div>

              <div class="ctrl-row mt-12">
                <label for="primStylePreset">Typography & Color Preset</label>
                <select id="primStylePreset" class="select-match">
                  <option selected>Cinematic Amber Box (High Contrast)</option>
                  <option>Clean Ghost White (2px Drop Shadow)</option>
                  <option>Yellow Telecine (Classic Broadcast)</option>
                  <option>Anime Style (Libass Styled Embedded)</option>
                </select>
              </div>
            </div>

            <div class="track-setup-card">
              <h4>Secondary Track (Top Screen - Language Learning)</h4>
              <label for="secTrackSelect">Secondary Track (Simultaneous)</label>
              <select id="secTrackSelect" class="select-match">
                <option selected>Japanese [Original Kanji + Furigana] (Embedded ASS)</option>
                <option>Italian [Original Local Cast] (External SRT)</option>
                <option>None (Single Track Mode)</option>
              </select>

              <div class="ctrl-row mt-12">
                <label for="secDelayInput">Secondary Delay Offset (ms)</label>
                <input type="number" id="secDelayInput" value="${this.secondaryDelay}" step="50" class="mono-input">
              </div>

              <div class="ctrl-row mt-12">
                <label for="secPositionSelect">Top Anchor Position</label>
                <select id="secPositionSelect" class="select-match">
                  <option selected>Top Center (Margin 48px)</option>
                  <option>Top Left (HUD Style)</option>
                  <option>Top Right</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <!-- Tab 3: Cue Editor -->
        <div class="studio-pane" id="paneEditor" hidden>
          <div class="cue-table-wrap">
            <table class="cue-table" aria-label="Subtitle Cue Table">
              <thead>
                <tr>
                  <th style="width: 60px;">#</th>
                  <th style="width: 140px;">Start</th>
                  <th style="width: 140px;">End</th>
                  <th>Dialogue / Caption Text</th>
                  <th style="width: 110px;">Actions</th>
                </tr>
              </thead>
              <tbody id="cueTableBody">
                ${this.cues.map(c => `
                  <tr>
                    <td class="mono-cell">${c.id}</td>
                    <td class="mono-cell"><input type="text" value="${c.start}" class="cue-input" aria-label="Cue ${c.id} start time"></td>
                    <td class="mono-cell"><input type="text" value="${c.end}" class="cue-input" aria-label="Cue ${c.id} end time"></td>
                    <td><input type="text" value="${c.text}" class="cue-input text-cue" aria-label="Cue ${c.id} dialogue text"></td>
                    <td>
                      <div class="cell-btns">
                        <button type="button" class="btn-micro" aria-label="Split cue line">Split</button>
                        <button type="button" class="btn-micro" aria-label="Merge next cue line">Merge</button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="editor-bar">
            <span>5 cues parsed from <code>Dolomites.en.ass</code></span>
            <button type="button" class="btn btn-secondary btn-sm" id="exportSrtBtn">Export Synced .SRT</button>
          </div>
        </div>

        <!-- Tab 4: Whisper AI STT -->
        <div class="studio-pane" id="paneWhisper" hidden>
          <div class="whisper-box">
            <div class="whisper-head">
              <span class="chip-badge"><i data-i="sparkles"></i> ON-DEVICE WHISPER AI MODULE</span>
              <h4>Generate Subtitles Locally via Speech-to-Text</h4>
              <p>Zero data leaves your machine. Powered by faster-whisper on NVIDIA RTX 3070 Ti (8.0 GB VRAM).</p>
            </div>
            <div class="whisper-controls">
              <div class="ctrl-row">
                <label for="whisperModel">Model Size</label>
                <select id="whisperModel" class="select-match">
                  <option>Tiny (39M params · Ultra-fast ~35x real-time)</option>
                  <option>Base (74M params · Fast ~20x real-time)</option>
                  <option selected>Small (244M params · Balanced English/Multilingual)</option>
                  <option>Medium (769M params · High Accuracy)</option>
                  <option>Large-v3 (1550M params · Studio Reference)</option>
                </select>
              </div>
              <div class="ctrl-row mt-12">
                <label for="whisperLang">Spoken Language</label>
                <select id="whisperLang" class="select-match">
                  <option selected>Auto-detect (Adige Valley Italian / English)</option>
                  <option>English</option>
                  <option>Japanese</option>
                  <option>German</option>
                </select>
              </div>
              <div class="whisper-progress-bar mt-16" id="whisperBar" style="display:none;">
                <div class="progress-track">
                  <div class="progress-fill" style="width: 64%;"></div>
                </div>
                <span class="progress-text">Transcribing audio track 1... 64% (ETA 12s)</span>
              </div>
              <div class="mt-16">
                <button type="button" class="btn btn-primary" id="runWhisperBtn">Start Local AI Transcription</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  attachEvents(container, onUpdate) {
    // Tabs
    const tabs = container.querySelectorAll('#studioTabs .tab-btn');
    const panes = {
      sync: container.querySelector('#paneSync'),
      dual: container.querySelector('#paneDual'),
      editor: container.querySelector('#paneEditor'),
      whisper: container.querySelector('#paneWhisper')
    };

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const target = tab.getAttribute('data-stab');
        Object.keys(panes).forEach(k => {
          if (panes[k]) panes[k].hidden = (k !== target);
        });
        if (window.soundEngine) window.soundEngine.play('click', 0.1);
      });
    });

    // Sync compute
    const computeBtn = container.querySelector('#computeSyncBtn');
    if (computeBtn) {
      computeBtn.addEventListener('click', () => {
        const vA = parseFloat(container.querySelector('#voiceAInput').value);
        const sA = parseFloat(container.querySelector('#subAInput').value);
        const vB = parseFloat(container.querySelector('#voiceBInput').value);
        const sB = parseFloat(container.querySelector('#subBInput').value);

        const sDiff = sB - sA;
        if (Math.abs(sDiff) > 0.001) {
          const a = (vB - vA) / sDiff;
          const b = vA - a * sA;
          this.syncScale = a;
          this.syncOffset = b;
          this.isSynced = true;
          this.history.push({ a, b });
          this.historyIdx = this.history.length - 1;

          container.querySelector('#scaleDisplay').textContent = `${a.toFixed(6)} (${(a * 24).toFixed(3)} fps equivalent)`;
          container.querySelector('#offsetDisplay').textContent = `${(b * 1000).toFixed(1)} ms`;
          container.querySelector('#statusDisplay').textContent = `Linear drift calibration locked (a=${a.toFixed(4)}, b=${b.toFixed(3)}s)`;

          const undoBtn = container.querySelector('#syncUndoBtn');
          if (undoBtn) undoBtn.disabled = false;

          if (window.soundEngine) window.soundEngine.play('partyChime', 0.2);
          if (onUpdate) onUpdate(this);
        }
      });
    }

    // Reset sync
    const resetBtn = container.querySelector('#syncResetBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        this.syncScale = 1.0;
        this.syncOffset = 0;
        this.isSynced = false;
        container.querySelector('#scaleDisplay').textContent = '1.000000 (No drift)';
        container.querySelector('#offsetDisplay').textContent = '0 ms';
        container.querySelector('#statusDisplay').textContent = 'Reset to original subtitle timing';
        if (window.soundEngine) window.soundEngine.play('toggle', 0.15);
        if (onUpdate) onUpdate(this);
      });
    }

    // Whisper Simulation
    const whisperBtn = container.querySelector('#runWhisperBtn');
    const whisperBar = container.querySelector('#whisperBar');
    if (whisperBtn && whisperBar) {
      whisperBtn.addEventListener('click', () => {
        whisperBar.style.display = 'block';
        whisperBtn.disabled = true;
        whisperBtn.textContent = 'Transcribing with GPU Tensor Cores...';
        if (window.soundEngine) window.soundEngine.play('click', 0.15);

        setTimeout(() => {
          whisperBar.querySelector('.progress-fill').style.width = '100%';
          whisperBar.querySelector('.progress-text').textContent = 'Completed! 482 cues generated with word timestamps.';
          whisperBtn.textContent = 'Transcription Completed & Applied';
          if (window.soundEngine) window.soundEngine.play('partyChime', 0.2);
        }, 1500);
      });
    }
  }
}

window.subtitleStudio = new SubtitleStudio();
