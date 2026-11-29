import { xenSound } from './sound.js';

export function initMotionAndSurfaces() {
  const showToast = initToast();
  initThemeAndContrast(showToast);
  initSoundControls(showToast);
  initNavigationDrawer();
  initScrollHelpers();
  initTooltips();
  initSliderSync();
  initPointerEffects();
  initScrollytellingAndReveals();
  initAlertForm(showToast);
  return showToast;
}

/* Toast helper (supports native popover and .\:popover-open CSS fallback) */
function initToast() {
  const toastEl = document.getElementById('xen-toast');
  let timer = null;
  return (msg) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.removeAttribute('hidden');
    if (typeof toastEl.showPopover === 'function') {
      try {
        if (!toastEl.matches(':popover-open')) toastEl.showPopover();
      } catch {
        toastEl.classList.add(':popover-open');
      }
    } else {
      toastEl.classList.add(':popover-open');
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (typeof toastEl.hidePopover === 'function') {
        try { toastEl.hidePopover(); } catch {}
      }
      toastEl.classList.remove(':popover-open');
      toastEl.setAttribute('hidden', '');
    }, 2800);
  };
}

/* MWG dark-mode-toggle + persisted High Contrast */
function initThemeAndContrast(showToast) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const themeBtns = document.querySelectorAll('[data-theme-toggle]');
  const contrastBtns = document.querySelectorAll('[data-contrast-toggle]');
  const sysDark = window.matchMedia('(prefers-color-scheme: dark)');

  try {
    if (localStorage.getItem('xen-high-contrast') === '1') {
      document.documentElement.dataset.contrast = 'high';
    }
  } catch {}

  function currentRenderedScheme() {
    const val = meta?.getAttribute('content') || 'dark';
    if (val === 'dark' || val === 'light') return val;
    return sysDark.matches ? 'dark' : 'light';
  }

  function syncThemeUI() {
    const scheme = currentRenderedScheme();
    const isHigh = document.documentElement.dataset.contrast === 'high';
    themeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(scheme === 'light'));
      btn.setAttribute('aria-label', scheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      const lbl = btn.querySelector('.theme-lbl');
      if (lbl) lbl.textContent = scheme === 'dark' ? 'Light' : 'Dark';
    });
    contrastBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(isHigh));
    });
  }

  themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = currentRenderedScheme();
      const target = current === 'dark' ? 'light' : 'dark';
      if (meta) meta.setAttribute('content', target);
      try { localStorage.setItem('xen-color-scheme', target); } catch {}
      xenSound.playClick();
      syncThemeUI();
      showToast(`Color scheme: ${target}`);
    });
  });

  contrastBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const isHigh = document.documentElement.dataset.contrast === 'high';
      if (isHigh) {
        delete document.documentElement.dataset.contrast;
        try { localStorage.removeItem('xen-high-contrast'); } catch {}
      } else {
        document.documentElement.dataset.contrast = 'high';
        try { localStorage.setItem('xen-high-contrast', '1'); } catch {}
      }
      xenSound.playClick();
      syncThemeUI();
      showToast(!isHigh ? 'High-contrast mode enabled' : 'Standard contrast restored');
    });
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'xen-color-scheme' && meta) {
      meta.setAttribute('content', e.newValue || 'dark');
      syncThemeUI();
    }
  });
  sysDark.addEventListener('change', syncThemeUI);
  syncThemeUI();
}

/* Sound Controls (Toggle + Volume Slider) */
function initSoundControls(showToast) {
  const toggleBtns = document.querySelectorAll('[data-sound-toggle]');
  const volSliders = document.querySelectorAll('[data-sound-volume]');

  function syncUI(enabled, volume) {
    toggleBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(enabled));
      btn.setAttribute('aria-label', enabled ? 'Mute UI sound palette' : 'Enable UI sound palette');
      const lbl = btn.querySelector('.sound-lbl');
      if (lbl) lbl.textContent = enabled ? 'Sound On' : 'UI Sound';
    });
    volSliders.forEach((slider) => {
      slider.disabled = !enabled;
      const pct = Math.round(volume * 100);
      slider.value = String(pct);
      slider.style.setProperty('--control-value', String(pct));
      slider.setAttribute('aria-valuetext', `${pct} percent UI sound volume`);
    });
  }

  xenSound.onChange(syncUI);
  toggleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      xenSound.setEnabled(!xenSound.enabled);
      showToast(xenSound.enabled ? 'UI sound palette enabled' : 'UI sound muted');
    });
  });

  volSliders.forEach((slider) => {
    slider.addEventListener('input', () => {
      xenSound.setVolume(Number(slider.value) / 100);
    });
  });

  syncUI(xenSound.enabled, xenSound.volume);
}

/* MWG navigation-drawer (null guards, dynamic resize threshold, close backstop) */
function initNavigationDrawer() {
  const drawer = document.getElementById('mobile-drawer');
  const openBtn = document.getElementById('drawer-open');
  const closeBtn = document.getElementById('drawer-close');
  if (!drawer || !openBtn || !closeBtn) return;

  const scroller = drawer.querySelector('.Drawer-scroller');
  const sheet = drawer.querySelector('.Drawer-sheet');
  if (!scroller || !sheet) return;

  async function openDrawer() {
    drawer.showModal();
    if (!CSS.supports('scroll-initial-target', 'nearest')) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    scroller.scrollTo({ left: 0, behavior: 'auto' });
  }

  function closeDrawer() {
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  }

  let observer = null;
  function attachObserver() {
    if (observer) observer.disconnect();
    const visibleThreshold = 1 / Math.max(1, window.innerWidth);
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && drawer.open) {
          drawer.close();
          openBtn.setAttribute('aria-expanded', 'false');
        } else if (entry.intersectionRatio === 1) {
          openBtn.setAttribute('aria-expanded', 'true');
        }
      },
      { root: drawer, threshold: [visibleThreshold, 1] }
    );
    observer.observe(sheet);
  }
  attachObserver();
  window.addEventListener('resize', attachObserver, { passive: true });

  if (!CSS.supports('animation-timeline: scroll()')) {
    scroller.addEventListener('scroll', () => {
      const ratio = 1 - scroller.scrollLeft / Math.max(1, sheet.offsetWidth);
      drawer.style.setProperty('--drawer-backdrop', String(ratio));
    });
  }

  openBtn.addEventListener('click', openDrawer);
  closeBtn.addEventListener('click', closeDrawer);
  drawer.addEventListener('close', () => openBtn.setAttribute('aria-expanded', 'false'));
  drawer.addEventListener('click', (e) => {
    if (!sheet.contains(e.target)) closeDrawer();
  });
  drawer.addEventListener('cancel', (e) => {
    if (e.cancelable) {
      e.preventDefault();
      closeDrawer();
    }
  });
  drawer.querySelectorAll('a, [data-cmd-open]').forEach((el) => {
    el.addEventListener('click', () => {
      if (drawer.open) drawer.close();
    });
  });
}

/* Shrinking header, scroll progress fallback, and scrollspy */
function initScrollHelpers() {
  const header = document.querySelector('.site-header');
  const progress = document.getElementById('scroll-progress');
  const supportsScrollTimeline = CSS.supports('animation-timeline', 'scroll()');

  window.addEventListener('scroll', () => {
    if (header) header.classList.toggle('is-condensed', window.scrollY > 48);
    if (progress && !supportsScrollTimeline) {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      progress.style.setProperty('--scroll-p', String(window.scrollY / max));
    }
  }, { passive: true });

  const navLinks = document.querySelectorAll('.primary-nav a');
  if (CSS.supports('scroll-target-group: auto')) {
    const syncAria = () => {
      const current = document.querySelector('.primary-nav a:target-current');
      navLinks.forEach((a) => a.setAttribute('aria-current', a === current ? 'true' : 'false'));
    };
    syncAria();
    document.addEventListener('scrollend', syncAria);
  } else {
    const sections = document.querySelectorAll('main section[id]');
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          navLinks.forEach((a) => {
            const active = a.getAttribute('href') === `#${id}`;
            a.classList.toggle('target-current', active);
            a.setAttribute('aria-current', String(active));
          });
        }
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    sections.forEach((s) => spy.observe(s));
  }
}

/* MWG interest-triggered-tooltips ARIA wiring + WCAG 1.4.13 hover-bridge & Esc fallback */
function initTooltips() {
  const triggers = document.querySelectorAll('[interestfor]');
  const owned = new Set();
  const activeFallbackHints = new Set();

  triggers.forEach((trigger) => {
    const targetId = trigger.getAttribute('interestfor');
    const hint = targetId ? document.getElementById(targetId) : null;
    if (!hint || hint.getAttribute('popover') !== 'hint') return;
    if (!hint.hasAttribute('role')) hint.setAttribute('role', 'tooltip');

    const isToggletip = trigger.getAttribute('popovertarget') === targetId;
    if (isToggletip) {
      if (!trigger.hasAttribute('aria-expanded')) {
        trigger.setAttribute('aria-expanded', String(hint.matches(':popover-open')));
        owned.add(trigger);
      }
    } else if (!trigger.hasAttribute('aria-describedby')) {
      trigger.setAttribute('aria-describedby', targetId);
    }

    if (!('interestForElement' in HTMLButtonElement.prototype)) {
      let closeTimer = null;
      const show = () => {
        clearTimeout(closeTimer);
        if (typeof hint.showPopover === 'function') {
          try { hint.showPopover(); } catch { hint.classList.add(':popover-open'); }
        } else {
          hint.classList.add(':popover-open');
        }
        activeFallbackHints.add(hint);
      };
      const scheduleHide = () => {
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
          if (typeof hint.hidePopover === 'function') {
            try { hint.hidePopover(); } catch {}
          }
          hint.classList.remove(':popover-open');
          activeFallbackHints.delete(hint);
        }, 160);
      };
      trigger.addEventListener('mouseenter', show);
      trigger.addEventListener('focus', show);
      trigger.addEventListener('mouseleave', scheduleHide);
      trigger.addEventListener('blur', scheduleHide);
      hint.addEventListener('mouseenter', () => clearTimeout(closeTimer));
      hint.addEventListener('mouseleave', scheduleHide);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeFallbackHints.size > 0) {
      for (const hint of activeFallbackHints) {
        if (typeof hint.hidePopover === 'function') {
          try { hint.hidePopover(); } catch {}
        }
        hint.classList.remove(':popover-open');
      }
      activeFallbackHints.clear();
    }
  });

  document.addEventListener('toggle', (e) => {
    const hint = e.target;
    if (!(hint instanceof HTMLElement) || !hint.id) return;
    const isOpen = e.newState === 'open';
    document.querySelectorAll(`[interestfor="${CSS.escape(hint.id)}"]`).forEach((tr) => {
      if (owned.has(tr)) tr.setAttribute('aria-expanded', String(isOpen));
    });
  }, true);
}

/* Slider --control-value sync */
function initSliderSync() {
  document.querySelectorAll('input[type="range"].xen-slider').forEach((slider) => {
    const sync = () => {
      slider.style.setProperty('--attr-min', slider.min || '0');
      slider.style.setProperty('--attr-max', slider.max || '100');
      slider.style.setProperty('--control-value', slider.value);
    };
    sync();
    slider.addEventListener('input', sync);
  });
}

/* Pointer-only magnetic CTAs & card spotlights */
function initPointerEffects() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  document.querySelectorAll('.spotlight-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  document.querySelectorAll('.magnetic-cta').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      const dx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 10;
      const dy = ((e.clientY - (r.top + r.height / 2)) / r.height) * 8;
      btn.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.translate = '';
    });
  });
}

/* Scrollytelling + Varied Reveals (live reduced-motion listener) */
function initScrollytellingAndReveals() {
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reveals = document.querySelectorAll('.reveal-wipe, .reveal-scale');

  function showAll() {
    reveals.forEach((el) => {
      el.classList.remove('is-hidden');
      el.classList.add('is-visible');
    });
  }

  if (!reducedQuery.matches) {
    reveals.forEach((el) => el.classList.add('is-hidden'));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('is-hidden');
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14 });
    reveals.forEach((el) => obs.observe(el));
  }
  reducedQuery.addEventListener('change', () => {
    if (reducedQuery.matches) showAll();
  });

  const steps = document.querySelectorAll('.pipeline-step');
  const stageLabel = document.getElementById('pipeline-stage-label');
  const stageMetric = document.getElementById('pipeline-stage-metric');
  const nodes = document.querySelectorAll('[data-pipe-node]');

  function setStep(idx) {
    steps.forEach((s, i) => s.classList.toggle('is-active', i === idx));
    nodes.forEach((n, i) => n.setAttribute('data-active', String(i === idx)));
    const activeStep = steps[idx];
    if (activeStep && stageLabel && stageMetric) {
      stageLabel.textContent = activeStep.dataset.stageName || '';
      stageMetric.textContent = activeStep.dataset.stageMetric || '';
    }
  }

  if (steps.length) {
    const stepObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const idx = Array.from(steps).indexOf(entry.target);
          if (idx >= 0) setStep(idx);
        }
      });
    }, { rootMargin: '-38% 0px -38% 0px' });
    steps.forEach((s) => stepObs.observe(s));
    steps.forEach((s, idx) => s.addEventListener('click', () => setStep(idx)));
  }
}

/* Validated Release Alert Form (with aria-invalid sync) */
function initAlertForm(showToast) {
  const form = document.getElementById('release-alert-form');
  if (!form) return;
  const email = document.getElementById('alert-email');
  const osSelect = document.getElementById('alert-os');
  const emailErr = document.getElementById('alert-email-error');
  const submitBtn = document.getElementById('alert-submit');
  const statusEl = document.getElementById('alert-status');

  email.addEventListener('input', () => {
    if (email.hasAttribute('aria-invalid')) {
      email.removeAttribute('aria-invalid');
      emailErr.textContent = '';
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    emailErr.textContent = '';
    statusEl.textContent = '';
    email.removeAttribute('aria-invalid');

    const val = email.value.trim();
    if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      email.setAttribute('aria-invalid', 'true');
      emailErr.textContent = 'Enter a valid email address (for example, name@domain.com).';
      xenSound.playAlert();
      email.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving locally…';
    setTimeout(() => {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Preview Alert (Local Only)';
      statusEl.textContent = `Saved locally for ${osSelect.value}. No network request was sent from this static preview.`;
      xenSound.playLockChord();
      showToast('Release notification preference saved locally.');
      form.reset();
    }, 350);
  });
}
