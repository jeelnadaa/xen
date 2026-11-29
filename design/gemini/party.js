// Xen Watch Parties: Peer-to-Peer Encrypted Synchronized Playback (SPEC §22)
class XenPartyEngine {
  constructor() {
    this.isActive = true;
    this.roomCode = 'XEN-7892';
    this.role = 'host'; // 'host' | 'guest'
    this.watchMode = 'sync'; // 'sync' | 'stream'
    this.myNickname = 'SolarQuack (Host)';
    this.authorityState = 'Host Authority (v142)';
    this.estimatedUpload = '24.8 Mbps required (4 guests @ 6.2 Mbps)';

    this.participants = [
      { id: 'p1', name: 'SolarQuack', role: 'Host', ping: 4, offset: 0, status: 'green', color: '#FFB020' },
      { id: 'p2', name: 'Elena_V', role: 'Guest', ping: 22, offset: 12, status: 'green', color: '#00F0FF' },
      { id: 'p3', name: 'Kaito_M', role: 'Guest', ping: 38, offset: -24, status: 'green', color: '#10B981' },
      { id: 'p4', name: 'Marcus_B', role: 'Guest', ping: 74, offset: 68, status: 'yellow', color: '#EAB308' },
      { id: 'p5', name: 'Ria_S', role: 'Buffering', ping: 142, offset: 310, status: 'red', color: '#EF4444' }
    ];

    this.messages = [
      { sender: 'System', time: '18:30', text: 'Room encrypted with Ed25519 key fingerprint #88a1. No cloud relay.', isSystem: true },
      { sender: 'Elena_V', time: '18:35', text: 'The 4K HDR tone mapping on the Dolomites scree is gorgeous!', isSystem: false },
      { sender: 'SolarQuack', time: '18:41', text: 'Check the rock face at 18:42 — sheer vertical limestone.', isSystem: false },
      { sender: 'Kaito_M', time: '18:42', text: 'Jumped to 18:42. Perfectly in sync (12ms delta).', isSystem: false }
    ];
  }

  renderDock() {
    return `
      <div class="party-dock-wrap">
        <div class="party-header-strip">
          <div class="room-id-box">
            <span class="room-tag">P2P ROOM</span>
            <strong class="room-code">${this.roomCode}</strong>
          </div>
          <div class="party-actions-top">
            <button type="button" class="btn-micro" id="copyInviteBtn" aria-label="Copy xen:// invite link"><i data-i="copy"></i> Invite</button>
            <button type="button" class="btn-micro" id="partySettingsBtn" aria-label="Party permissions"><i data-i="gear"></i></button>
          </div>
        </div>

        <div class="party-status-banner">
          <div class="sync-health-pill green">
            <span class="dot-pulse"></span>
            <span>CLOCK SYNC: ±18ms</span>
          </div>
          <span class="sync-authority-label">${this.authorityState}</span>
        </div>

        <!-- Participants List -->
        <div class="party-section-label">PARTICIPANTS (${this.participants.length})</div>
        <div class="participant-list" id="participantList">
          ${this.participants.map(p => `
            <div class="part-row">
              <span class="part-avatar" style="background: ${p.color};">${p.name[0]}</span>
              <div class="part-info">
                <div class="part-name-line">
                  <span class="part-name">${p.name}</span>
                  <span class="part-role-badge ${p.role.toLowerCase()}">${p.role}</span>
                </div>
                <div class="part-net-meta">
                  <span class="net-ping ${p.status}"><i data-i="network"></i> ${p.ping}ms</span>
                  <span class="net-offset">Δ ${p.offset > 0 ? '+' : ''}${p.offset}ms</span>
                </div>
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Chat Stream -->
        <div class="party-section-label mt-12">ROOM CHAT & LOG</div>
        <div class="chat-log" id="chatLog" role="log" aria-live="polite">
          ${this.messages.map(m => `
            <div class="chat-item ${m.isSystem ? 'system-msg' : ''}">
              <div class="chat-meta">
                <span class="chat-sender">${m.sender}</span>
                <span class="chat-time">${m.time}</span>
              </div>
              <div class="chat-bubble">${this.formatTimestampLinks(m.text)}</div>
            </div>
          `).join('')}
        </div>

        <!-- Floating Reactions Bar -->
        <div class="reaction-bar" aria-label="Quick reactions">
          ${['❤️', '🔥', '👏', '🏔️', '🚀', '👀'].map(emoji => `
            <button type="button" class="reaction-btn" data-emoji="${emoji}" aria-label="React with ${emoji}">${emoji}</button>
          `).join('')}
        </div>

        <!-- Chat Input -->
        <form class="chat-input-row" id="chatForm">
          <input type="text" id="chatInput" placeholder="Message or timestamp (e.g. 18:42)..." class="chat-input" autocomplete="off" aria-label="Type message in Xen watch party">
          <button type="submit" class="btn-send" aria-label="Send message"><i data-i="arrow"></i></button>
        </form>
      </div>
    `;
  }

  formatTimestampLinks(text) {
    return text.replace(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g, (match) => {
      return `<button type="button" class="timestamp-link" data-seek="${match}">${match}</button>`;
    });
  }

  renderHubModal() {
    return `
      <div class="party-hub">
        <header class="hub-header">
          <div class="hub-title-group">
            <span class="chip-badge"><i data-i="users"></i> DECENTRALIZED WATCH PARTIES</span>
            <h3>Xen Peer-to-Peer Screening Room</h3>
            <p>Direct peer connections with end-to-end encryption. No accounts, no central servers, no cloud telemetry.</p>
          </div>
        </header>

        <div class="hub-modes-grid">
          <div class="mode-card ${this.watchMode === 'sync' ? 'selected' : ''}" data-mode="sync">
            <div class="mode-card-header">
              <h4>Sync Only (Recommended)</h4>
              <span class="mode-badge">Low Bandwidth</span>
            </div>
            <p>Everyone plays their own local copy of the file. Cryptographic partial hash matches files before playback starts. Only playback commands and micro-timing are exchanged.</p>
            <div class="mode-perks">
              <span>✓ Target sync within 100ms</span>
              <span>✓ Zero host upload bandwidth required</span>
              <span>✓ Full local HDR, upscaling and audio filters preserved</span>
            </div>
          </div>

          <div class="mode-card ${this.watchMode === 'stream' ? 'selected' : ''}" data-mode="stream">
            <div class="mode-card-header">
              <h4>Host Streams Video</h4>
              <span class="mode-badge">Direct Host Serving</span>
            </div>
            <p>The host's computer serves video directly to guests. Streams are encrypted and live in temporary memory on guests' devices (never written to disk).</p>
            <div class="mode-perks">
              <span class="amber-text">⚠ Requires host upload bandwidth: ${this.estimatedUpload}</span>
              <span>✓ Guests don't need the file in advance</span>
              <span>✓ NVENC / QSV live transcoding fallback</span>
            </div>
          </div>
        </div>

        <div class="hub-config-strip">
          <div class="ctrl-row">
            <label for="hubRoomCode">Room Code</label>
            <input type="text" id="hubRoomCode" value="${this.roomCode}" class="mono-input" readonly>
          </div>
          <div class="ctrl-row">
            <label for="hubMaxGuests">Max Guests</label>
            <select id="hubMaxGuests" class="select-match">
              <option>4 Participants (Optimal Home Bandwidth)</option>
              <option selected>8 Participants (Standard Watch Party)</option>
              <option>16 Participants</option>
              <option>20 Participants (Large Screening)</option>
            </select>
          </div>
          <div class="ctrl-row">
            <label for="hubHostApproval">Guest Approval</label>
            <select id="hubHostApproval" class="select-match">
              <option selected>Lobby Approval Off (Instant Join with Code)</option>
              <option>Host Approval Required (Knock to Enter)</option>
            </select>
          </div>
        </div>

        <div class="hub-footer">
          <button type="button" class="btn btn-secondary" id="leavePartyBtn">Leave Room</button>
          <button type="button" class="btn btn-primary" id="saveHubBtn">Update Party Settings</button>
        </div>
      </div>
    `;
  }

  attachDockEvents(container, playerController) {
    // Chat submit
    const chatForm = container.querySelector('#chatForm');
    const chatInput = container.querySelector('#chatInput');
    const chatLog = container.querySelector('#chatLog');

    if (chatForm && chatInput) {
      chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = chatInput.value.trim();
        if (!text) return;
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        this.messages.push({
          sender: 'SolarQuack',
          time: timeStr,
          text: text,
          isSystem: false
        });
        chatInput.value = '';

        // Re-render chat log
        chatLog.innerHTML = this.messages.map(m => `
          <div class="chat-item ${m.isSystem ? 'system-msg' : ''}">
            <div class="chat-meta">
              <span class="chat-sender">${m.sender}</span>
              <span class="chat-time">${m.time}</span>
            </div>
            <div class="chat-bubble">${this.formatTimestampLinks(m.text)}</div>
          </div>
        `).join('');
        chatLog.scrollTop = chatLog.scrollHeight;

        if (window.soundEngine) window.soundEngine.play('click', 0.1);
      });
    }

    // Reaction emojis
    container.querySelectorAll('.reaction-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const emoji = btn.getAttribute('data-emoji');
        this.spawnFloatingReaction(emoji);
        if (window.soundEngine) window.soundEngine.play('partyChime', 0.15);
      });
    });

    // Timestamp jump links
    container.addEventListener('click', (e) => {
      const link = e.target.closest('.timestamp-link');
      if (link && playerController) {
        const timeStr = link.getAttribute('data-seek');
        const parts = timeStr.split(':').map(Number);
        let sec = 0;
        if (parts.length === 2) sec = parts[0] * 60 + parts[1];
        if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
        playerController.seekTo(sec);
        if (window.soundEngine) window.soundEngine.play('click', 0.1);
      }
    });

    // Copy Invite
    const copyBtn = container.querySelector('#copyInviteBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(`xen://party/${this.roomCode}`);
        if (playerController) playerController.showToast('Copied xen:// invite link to clipboard');
        if (window.soundEngine) window.soundEngine.play('toggle', 0.15);
      });
    }
  }

  spawnFloatingReaction(emoji) {
    const stage = document.querySelector('#stage');
    if (!stage) return;
    const bubble = document.createElement('div');
    bubble.className = 'floating-emoji';
    bubble.textContent = emoji;
    bubble.style.left = `${30 + Math.random() * 40}%`;
    stage.appendChild(bubble);

    setTimeout(() => {
      if (bubble.parentNode) bubble.parentNode.removeChild(bubble);
    }, 1800);
  }
}

window.xenPartyEngine = new XenPartyEngine();
