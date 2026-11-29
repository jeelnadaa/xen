import { xenSound } from './sound.js';

export function initInteractiveDemos(showToast) {
  initWorkbenchTabs();
  initFrameGenScope();
  initSubtitleSyncLab(showToast);
  initWatchPartySim(showToast);
  initPlatformMatrix(showToast);
  initCommandPalette(showToast);
}

/* 1. Workbench Tabs (focusgroup progressive enhancement + roving tabindex + aria-controls) */
function initWorkbenchTabs() {
  const tablists = document.querySelectorAll('[role="tablist"], [focusgroup^="tablist"]');
  tablists.forEach((tablist) => {
    const tabs = Array.from(tablist.querySelectorAll('button[data-tab-target]'));
    const panels = tabs.map((t) => document.getElementById(t.dataset.tabTarget)).filter(Boolean);

    function activate(tab) {
      tabs.forEach((t, idx) => {
        const active = t === tab;
        t.setAttribute('aria-selected', String(active));
        t.setAttribute('tabindex', active ? '0' : '-1');
        t.toggleAttribute('focusgroupstart', active);
        const panel = panels[idx];
        if (panel) {
          if (active) {
            panel.removeAttribute('hidden');
            panel.setAttribute('tabindex', '0');
          } else {
            panel.setAttribute('hidden', 'until-found');
            panel.removeAttribute('tabindex');
          }
        }
      });
      xenSound.playClick();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', (e) => {
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (index + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;
        if (nextIdx !== -1) {
          e.preventDefault();
          tabs[nextIdx].focus();
          activate(tabs[nextIdx]);
        }
      });
    });
  });
}

/* 2. Frame-Gen & Upscaling Scope */
function initFrameGenScope() {
  const tierButtons = document.querySelectorAll('[data-fg-tier]');
  const flowSlider = document.getElementById('fg-flow-scale');
  const flowOut = document.getElementById('fg-flow-output');
  const upscalerSelect = document.getElementById('fg-upscaler-select');
  const svgBars = document.getElementById('fg-scope-bars');
  const scopeReadout = document.getElementById('fg-scope-readout');
  if (!svgBars || !scopeReadout) return;

  const tiers = {
    t0: { label: 'T0 Blend (Display Resample)', fps: '60.0 fps (2.5x)', cost: 0.4, variance: 1.4 },
    t1: { label: 'T1 Optical-Flow Shader', fps: '120.0 fps (5x)', cost: 1.4, variance: 0.9 },
    t2: { label: 'T2 RIFE AI (Vulkan/ncnn)', fps: '144.0 fps (6x)', cost: 2.3, variance: 0.45 },
    t3: { label: 'T3 CPU Low-Res Fallback', fps: '48.0 fps (2x)', cost: 4.2, variance: 2.1 }
  };

  const upscalerCost = {
    'Off (Lanczos)': 0.2,
    'Light FSR': 0.4,
    'FSRCNNX': 0.9,
    'Anime4K HQ': 1.3,
    'RAVU / NNEDI3': 2.5
  };

  let currentTier = 't2';
  let flowScale = 75;
  let upscaler = upscalerSelect ? upscalerSelect.value : 'FSRCNNX';

  function renderScope() {
    const info = tiers[currentTier];
    const scaleFactor = flowScale / 75;
    const upMs = upscalerCost[upscaler] ?? 0.9;
    const totalMs = (info.cost * scaleFactor + upMs).toFixed(2);
    scopeReadout.textContent = `${info.label} · ${info.fps} · ${upscaler} · ${totalMs} ms/frame (sim)`;

    svgBars.innerHTML = '';
    const count = 28;
    for (let i = 0; i < count; i++) {
      const jitter = Math.sin(i * 0.9 + flowScale * 0.1 + upMs) * info.variance;
      const barH = Math.max(8, Math.min(82, Number(totalMs) * 8.5 + jitter * 7));
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', String(i * 11 + 4));
      rect.setAttribute('y', String(92 - barH));
      rect.setAttribute('width', '7');
      rect.setAttribute('height', String(barH));
      rect.setAttribute('rx', '2');
      rect.setAttribute('fill', barH > 58 ? 'var(--color-second)' : 'var(--color-accent)');
      svgBars.appendChild(rect);
    }
  }

  tierButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentTier = btn.dataset.fgTier;
      tierButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      xenSound.playStep();
      renderScope();
    });
  });

  if (flowSlider) {
    flowSlider.addEventListener('input', () => {
      flowScale = Number(flowSlider.value);
      if (flowOut) flowOut.textContent = `${flowScale}%`;
      flowSlider.setAttribute('aria-valuetext', `${flowScale} percent optical flow scale`);
      renderScope();
    });
  }

  if (upscalerSelect) {
    upscalerSelect.addEventListener('change', () => {
      upscaler = upscalerSelect.value;
      xenSound.playClick();
      renderScope();
    });
  }

  renderScope();
}

/* 3. Two-Point Subtitle Sync Lab (real cue-bound Pair A / Pair B + error guard) */
function initSubtitleSyncLab(showToast) {
  const cueButtons = document.querySelectorAll('[data-sub-cue]');
  const markABtn = document.getElementById('sync-mark-a');
  const markBBtn = document.getElementById('sync-mark-b');
  const applyBtn = document.getElementById('sync-apply-btn');
  const resetBtn = document.getElementById('sync-reset-btn');
  const mathOut = document.getElementById('sync-math-out');
  const errOut = document.getElementById('sync-error-out');
  const previewToggle = document.getElementById('sync-preview-switch');
  if (!mathOut) return;

  const baseCues = [
    { id: 0, oldT: 72.4, voiceT: 75.0 },
    { id: 1, oldT: 1420.0, voiceT: 1480.8 },
    { id: 2, oldT: 2538.9, voiceT: 2647.1 }
  ];

  let selectedCue = 0;
  let pairA = { id: 0, oldT: 72.4, voiceT: 75.0, set: true };
  let pairB = { id: 2, oldT: 2538.9, voiceT: 2647.1, set: false };
  let synced = false;

  function fmt(sec) {
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(2).padStart(5, '0');
    return `${String(m).padStart(2, '0')}:${s}`;
  }

  function clearErr() {
    if (errOut) errOut.textContent = '';
  }

  function setErr(msg) {
    if (errOut) errOut.textContent = msg;
    xenSound.playAlert();
  }

  function render() {
    let a = 1;
    let b = pairA.set ? (pairA.voiceT - pairA.oldT) : 0;
    const validTwoPoint = pairA.set && pairB.set && Math.abs(pairB.oldT - pairA.oldT) > 0.1;
    if (validTwoPoint) {
      a = (pairB.voiceT - pairA.voiceT) / (pairB.oldT - pairA.oldT);
      b = pairA.voiceT - a * pairA.oldT;
    }

    const useSync = synced || previewToggle?.checked;
    cueButtons.forEach((btn, i) => {
      const cue = baseCues[i];
      const shownTime = useSync ? a * cue.oldT + b : cue.oldT;
      btn.setAttribute('aria-pressed', String(i === selectedCue));
      const timeEl = btn.querySelector('.sub-time');
      if (timeEl) timeEl.textContent = `Sub ${fmt(shownTime)} · Audio ${fmt(cue.voiceT)}`;
    });

    const driftPct = ((a - 1) * 100).toFixed(2);
    if (validTwoPoint) {
      mathOut.textContent = `new_time = ${a.toFixed(4)} * old_time + (${b.toFixed(2)}s) · Drift: ${driftPct}%`;
    } else if (pairA.set) {
      mathOut.textContent = `Pair A locked on Cue 0${pairA.id + 1} (+${b.toFixed(2)}s offset). Select a later cue and Mark Pair B to solve drift.`;
    } else {
      mathOut.textContent = 'Select Cue 01 and click Mark Pair A to begin.';
    }
  }

  cueButtons.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      selectedCue = i;
      clearErr();
      xenSound.playClick();
      render();
    });
  });

  if (markABtn) {
    markABtn.addEventListener('click', () => {
      const c = baseCues[selectedCue];
      clearErr();
      pairA = { id: selectedCue, oldT: c.oldT, voiceT: c.voiceT, set: true };
      xenSound.playStep();
      render();
      showToast(`Pair A locked on Cue 0${selectedCue + 1}.`);
    });
  }

  if (markBBtn) {
    markBBtn.addEventListener('click', () => {
      if (pairA.set && selectedCue === pairA.id) {
        setErr('Pair B must be a different cue from Pair A to measure drift.');
        return;
      }
      clearErr();
      const c = baseCues[selectedCue];
      pairB = { id: selectedCue, oldT: c.oldT, voiceT: c.voiceT, set: true };
      xenSound.playLockChord();
      render();
      showToast(`Pair B locked on Cue 0${selectedCue + 1}: drift transform ready.`);
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      if (!pairA.set || !pairB.set || Math.abs(pairB.oldT - pairA.oldT) <= 0.1) {
        setErr('Mark two distinct cues (Pair A near start, Pair B near end) before solving drift.');
        return;
      }
      clearErr();
      synced = true;
      if (previewToggle) previewToggle.checked = true;
      xenSound.playLockChord();
      render();
      showToast('Two-point linear sync applied (backup .bak preserved).');
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      clearErr();
      pairA = { id: 0, oldT: 72.4, voiceT: 75.0, set: true };
      pairB = { id: 2, oldT: 2538.9, voiceT: 2647.1, set: false };
      synced = false;
      if (previewToggle) previewToggle.checked = false;
      xenSound.playClick();
      render();
    });
  }

  if (previewToggle) {
    previewToggle.addEventListener('change', () => {
      clearErr();
      xenSound.playClick();
      render();
    });
  }

  render();
}

/* 4. Xen Watch Party Simulator */
function initWatchPartySim(showToast) {
  const reactButtons = document.querySelectorAll('[data-reaction]');
  const reactionLayer = document.getElementById('party-reaction-layer');
  const natSelect = document.getElementById('party-nat-mode');
  const natStatus = document.getElementById('party-nat-status');
  const chatLog = document.getElementById('party-chat-log');
  const jumpButtons = document.querySelectorAll('[data-jump-ts]');
  const timeBadge = document.getElementById('party-timecode-badge');
  const reactionStatus = document.getElementById('party-reaction-status');

  const natMessages = {
    lan: '1. LAN mDNS Discovery · Direct socket (4 ms RTT) — zero setup.',
    upnp: '2. Automatic UPnP / IPv6 · Port mapped on host router (14 ms RTT).',
    stun: '3. NAT Hole Punch · Stateless STUN address discovery, E2E encrypted (28 ms RTT).',
    tunnel: '4. Bring Your Own Tunnel · Tailscale / Cloudflare Tunnel active (36 ms RTT).',
    relay: '5. Participant Relay · Routed via reachable peer under CGNAT (48 ms RTT).'
  };

  if (natSelect && natStatus) {
    natSelect.addEventListener('change', () => {
      natStatus.textContent = natMessages[natSelect.value] || natMessages.lan;
      xenSound.playStep();
    });
  }

  function spawnReaction(emoji) {
    if (reactionStatus) reactionStatus.textContent = `Sent reaction ${emoji} to party`;
    if (reactionLayer && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const span = document.createElement('span');
      span.className = 'bubble-float';
      span.textContent = emoji;
      span.style.insetInlineStart = `${15 + Math.random() * 70}%`;
      reactionLayer.appendChild(span);
      span.addEventListener('animationend', () => span.remove(), { once: true });
    } else {
      showToast(`Reaction sent to party: ${emoji}`);
    }
  }

  reactButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      xenSound.playStep();
      spawnReaction(btn.dataset.reaction);
    });
  });

  jumpButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const ts = btn.dataset.jumpTs;
      xenSound.playLockChord();
      if (timeBadge) timeBadge.textContent = `SYNCED · ${ts}`;
      if (chatLog) {
        const line = document.createElement('div');
        line.className = 'mono';
        line.style.fontSize = '0.75rem';
        line.style.color = 'var(--color-accent-text)';
        line.textContent = `Host synced party to ${ts} (target_ts + 45 ms)`;
        chatLog.appendChild(line);
        chatLog.scrollTop = chatLog.scrollHeight;
      }
      showToast(`Party timeline jumped to ${ts}`);
    });
  });
}

/* 5. Platform Delivery & Copyable CLI */
function initPlatformMatrix(showToast) {
  const copyBtn = document.getElementById('cli-copy-btn');
  const cliText = document.getElementById('cli-snippet');
  if (copyBtn && cliText) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(cliText.textContent.trim());
        copyBtn.textContent = 'Copied';
        xenSound.playLockChord();
        showToast('CLI command copied to clipboard.');
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1800);
      } catch {
        showToast('Clipboard unavailable — select and copy manually.');
      }
    });
  }
}

/* 6. Command Palette (Ctrl+Shift+P, mobile drawer button, keyboard arrow nav) */
function initCommandPalette(showToast) {
  const dialog = document.getElementById('cmd-dialog');
  const openBtns = document.querySelectorAll('[data-cmd-open]');
  const closeBtn = document.getElementById('cmd-close-btn');
  const searchInput = document.getElementById('cmd-search');
  const listEl = document.getElementById('cmd-list');
  if (!dialog || !searchInput || !listEl) return;

  const commands = [
    { id: 'fg-rife', label: 'Frame Gen: Switch Hero to RIFE T2 (144 fps)', key: 'F', run: () => document.querySelector('[data-stage-mode="rife"]')?.click() },
    { id: 'fg-vectors', label: 'Frame Gen: Inspect Optical Flow Vectors', key: 'V', run: () => document.querySelector('[data-stage-mode="vectors"]')?.click() },
    {
      id: 'lab-sync',
      label: 'Subtitles: Open Two-Point Sync Lab',
      key: 'S',
      run: () => {
        const tab = document.getElementById('tab-sync');
        tab?.click();
        tab?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        tab?.focus({ preventScroll: true });
      }
    },
    {
      id: 'lab-party',
      label: 'Xen: Open Watch Party Simulator',
      key: 'X',
      run: () => {
        const tab = document.getElementById('tab-party');
        tab?.click();
        tab?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        tab?.focus({ preventScroll: true });
      }
    },
    { id: 'theme-cycle', label: 'Theme: Toggle Light / Dark Mode', key: 'T', run: () => document.getElementById('theme-toggle-btn')?.click() },
    { id: 'contrast-toggle', label: 'Theme: Toggle High Contrast Mode', key: 'H', run: () => document.getElementById('contrast-toggle-btn')?.click() },
    { id: 'sound-toggle', label: 'Audio: Toggle UI Sound Palette', key: 'M', run: () => document.getElementById('sound-toggle-btn')?.click() },
    {
      id: 'jump-download',
      label: 'Go to Platform Delivery & CLI',
      key: 'D',
      run: () => {
        const sec = document.getElementById('download');
        sec?.scrollIntoView();
        sec?.focus({ preventScroll: true });
      }
    }
  ];

  let activeIdx = 0;

  function updateHighlight(items) {
    items.forEach((btn, i) => btn.setAttribute('aria-current', String(i === activeIdx)));
  }

  function renderList(query = '') {
    const q = query.trim().toLowerCase();
    const filtered = commands.filter((c) => !q || c.label.toLowerCase().includes(q) || c.id.includes(q));
    listEl.innerHTML = '';
    activeIdx = 0;
    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'mono';
      empty.style.padding = '1rem';
      empty.textContent = 'No matching commands.';
      listEl.appendChild(empty);
      return;
    }
    filtered.forEach((cmd, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmd-item';
      btn.setAttribute('aria-current', String(idx === 0));
      btn.innerHTML = `<span>${cmd.label}</span><kbd class="kbd">${cmd.key}</kbd>`;
      btn.addEventListener('click', () => {
        dialog.close();
        cmd.run();
        showToast(`Executed: ${cmd.id}`);
      });
      listEl.appendChild(btn);
    });
  }

  function openPalette() {
    renderList('');
    searchInput.value = '';
    dialog.showModal();
  }

  openBtns.forEach((b) => b.addEventListener('click', openPalette));
  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  searchInput.addEventListener('input', () => renderList(searchInput.value));

  dialog.addEventListener('keydown', (e) => {
    const items = Array.from(listEl.querySelectorAll('.cmd-item'));
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % items.length;
      updateHighlight(items);
      items[activeIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + items.length) % items.length;
      updateHighlight(items);
      items[activeIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && document.activeElement === searchInput) {
      e.preventDefault();
      items[activeIdx]?.click();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (dialog.open) dialog.close();
      else openPalette();
    }
  });
}
