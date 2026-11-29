/* Shared UI primitives: tooltips, menus, toasts, dialogs, announcements. */
window.UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const supportsPopover = 'popover' in HTMLElement.prototype;
  const fmt = (s, forceH) => {
    s = Math.max(0, Math.round(s));
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h || forceH ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- live announcements (ariaNotify with live-region fallback) ---------- */
  const live = document.createElement('div');
  live.className = 'sr'; live.setAttribute('aria-live', 'polite'); document.body.append(live);
  function announce(text) {
    if (document.ariaNotify) { try { document.ariaNotify(text); return; } catch (e) {} }
    live.textContent = ''; setTimeout(() => live.textContent = text, 30);
  }

  /* ---------- tooltips (hover/focus, Esc dismiss, hoverable: WCAG 1.4.13) ---------- */
  const tip = $('#tip');
  let tipFor = null, tipTimer = 0, hideTimer = 0;
  function showTip(el) {
    const text = el.dataset.tip; if (!text) return;
    tipFor = el;
    tip.innerHTML = esc(text) + (el.dataset.keys ? ` <kbd>${esc(el.dataset.keys)}</kbd>` : '');
    tip.style.pointerEvents = 'auto';
    const r = el.getBoundingClientRect(); tip.classList.add('show');
    const tr = tip.getBoundingClientRect();
    let top = r.top - tr.height - 8; if (top < 4) top = r.bottom + 8;
    let left = r.left + r.width / 2 - tr.width / 2; left = Math.max(6, Math.min(innerWidth - tr.width - 6, left));
    tip.style.top = top + 'px'; tip.style.left = left + 'px';
  }
  function hideTip() { tip.classList.remove('show'); tip.style.pointerEvents = 'none'; tipFor = null; }
  document.addEventListener('pointerover', e => {
    const el = e.target.closest('[data-tip]');
    if (e.target.closest('#tip')) { clearTimeout(hideTimer); return; }
    clearTimeout(tipTimer); clearTimeout(hideTimer);
    if (!el) { if (tipFor) hideTimer = setTimeout(hideTip, 120); return; }
    if (el === tipFor) return;
    tipTimer = setTimeout(() => showTip(el), tipFor ? 0 : 450);
  });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el && e.target.matches(':focus-visible')) showTip(el); else hideTip(); });
  document.addEventListener('focusout', () => hideTip());
  document.addEventListener('pointerdown', () => { clearTimeout(tipTimer); hideTip(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && tipFor) { hideTip(); } }, true);
  /* keyboard shortcut metadata for assistive tech */
  $$('[data-keys]').forEach(el => el.setAttribute('aria-keyshortcuts', el.dataset.keys.split(' · ')[0].replace(/ /g, '+')));

  /* ---------- menus (popover="auto", role=menu, arrow keys) ---------- */
  const menus = {};
  const host = $('#menus');
  function defineMenu(id, build) { menus[id] = build; }
  function renderMenu(id) {
    let el = document.getElementById(id);
    if (!el) { el = document.createElement('div'); el.id = id; el.className = 'menu'; el.setAttribute('role', 'menu'); el.setAttribute('popover', 'auto'); host.append(el); }
    const items = menus[id]();
    el.setAttribute('aria-label', items.label || 'Menu');
    el.innerHTML = items.map(it => {
      if (it === '-') return '<hr>';
      if (it.h) return `<div class="menu-h" role="presentation">${esc(it.h)}</div>`;
      const role = it.radio ? 'menuitemradio' : it.check != null ? 'menuitemcheckbox' : 'menuitem';
      const checked = it.radio || it.check != null ? ` aria-checked="${!!(it.on ?? it.check)}"` : '';
      const ic = (it.radio || it.check != null) ? ((it.on ?? it.check) ? 'check' : '') : (it.icon || '');
      return `<button class="mi${it.danger ? ' danger' : ''}" role="${role}"${checked} tabindex="-1" data-cmd="${esc(it.cmd || '')}"${it.disabled ? ' aria-disabled="true"' : ''}>
        <span>${ic ? icon(ic) : ''}</span><span>${esc(it.label)}${it.sub ? `<br><small>${esc(it.sub)}</small>` : ''}</span>${it.keys ? `<kbd>${esc(it.keys)}</kbd>` : '<span></span>'}</button>`;
    }).join('');
    return el;
  }
  let lastClosed = { trigger: null, at: 0 };
  function openMenu(id, trigger) {
    /* clicking the trigger of an open menu closes it: light dismiss already closed it on pointerdown, so don't reopen */
    if (trigger && lastClosed.trigger === trigger && performance.now() - lastClosed.at < 350) { lastClosed.trigger = null; return; }
    const open = document.getElementById(id);
    if (open?.matches(':popover-open') && open._trigger === trigger) { open.hidePopover(); return; }
    const el = renderMenu(id);
    el._trigger = trigger;
    if (!supportsPopover) { el.style.display = 'grid'; }
    else if (!el.matches(':popover-open')) el.showPopover({ source: trigger });
    position(el, trigger);
    trigger?.setAttribute('aria-expanded', 'true');
    el.onToggle && el.removeEventListener('beforetoggle', el.onToggle);
    el.onToggle = ev => { if (ev.newState === 'closed') { trigger?.setAttribute('aria-expanded', 'false'); lastClosed = { trigger, at: performance.now() }; } };
    el.addEventListener('beforetoggle', el.onToggle);   /* fires synchronously on light dismiss, before the trigger's click */
    const first = el.querySelector('.mi[aria-checked="true"]') || el.querySelector('.mi:not([aria-disabled])');
    first?.focus();
  }
  function closeMenus() { $$('.menu').forEach(m => { try { m.hidePopover(); } catch (e) { m.style.display = ''; } }); }
  function position(el, trigger) {
    if (!trigger) return;
    const r = trigger.getBoundingClientRect(), mr = el.getBoundingClientRect();
    let top = r.bottom + 6; if (top + mr.height > innerHeight - 8) top = Math.max(8, r.top - mr.height - 6);
    let left = r.left; if (left + mr.width > innerWidth - 8) left = Math.max(8, r.right - mr.width);
    el.style.top = top + 'px'; el.style.left = left + 'px';
  }
  host.addEventListener('keydown', e => {
    const m = e.target.closest('.menu'); if (!m) return;
    const items = $$('.mi:not([aria-disabled])', m); const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); items.at(-1)?.focus(); }
    else if (e.key === 'Tab') { closeMenus(); }
    else if (e.key.length === 1) { const j = items.findIndex((it, k) => k > i && it.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase())); if (j > -1) items[j].focus(); }
  });

  /* ---------- toasts (MWG persistent-toast-notifications: popover=manual in a named region) ---------- */
  const region = $('#toasts');
  const toastMutes = new Set();
  function toast({ text, html, kind = '', ico = 'info', actions = [], ms = 4500, key, av }) {
    if (key && toastMutes.has(key)) return null;
    if (key) $$(`.toast[data-key="${key}"]`, region).forEach(t => t.remove());
    const t = document.createElement('div');
    t.className = 'toast ' + kind; if (key) t.dataset.key = key;
    if (supportsPopover) t.setAttribute('popover', 'manual');
    t.innerHTML = `${av ? `<span class="av av-sm" style="--c:${av.c}">${av.ini}</span>` : icon(ico)}<span class="t-text">${html || esc(text)}</span>
      ${actions.map((a, i) => `<button class="btn btn-sm ${a.primary ? 'btn-accent' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}
      <button class="icon-btn" data-x aria-label="Dismiss notification">${icon('close')}</button>`;
    region.append(t);
    if (supportsPopover) t.showPopover();
    layoutToasts();
    const plain = t.querySelector('.t-text').textContent + (actions.length ? '. Actions available' : '');
    announce(plain);
    let timer = ms ? setTimeout(close, ms) : 0;
    t.addEventListener('pointerenter', () => clearTimeout(timer));
    t.addEventListener('focusin', () => clearTimeout(timer));
    t.addEventListener('pointerleave', () => { if (ms && !t.contains(document.activeElement)) timer = setTimeout(close, 2500); });
    function close() {
      const hadFocus = t.contains(document.activeElement);
      const finish = () => { t.remove(); layoutToasts(); if (hadFocus) { const n = region.querySelector('.toast .icon-btn'); (n || $('#stage')).focus(); } };
      if (supportsPopover && !reduceMotion()) { t.hidePopover(); setTimeout(finish, 260); } else finish();
    }
    t.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-x')) return close();
      const a = actions[+b.dataset.i]; a?.run?.(); if (!a?.keep) close();
    });
    return { close, el: t };
  }

  function layoutToasts() {
    const st = document.getElementById('stage').getBoundingClientRect();
    const player = document.getElementById('app').dataset.view === 'player';
    const dk = document.getElementById('dock'), narrowDock = innerWidth < 760 && !dk.hidden;
    let y = narrowDock ? dk.getBoundingClientRect().top + 52 : st.top + (player ? 64 : 12);  /* below the title row; on phones over the panel, not the picture */
    $$('.toast', region).forEach(t => {
      const half = t.offsetWidth / 2, cx = narrowDock ? innerWidth / 2 : st.left + st.width / 2;
      t.style.setProperty('--ty', y + 'px');
      t.style.setProperty('--tx', Math.min(innerWidth - half - 8, Math.max(half + 8, cx)) + 'px');   /* never off-screen */
      y += t.offsetHeight + 8;
    });
  }
  addEventListener('resize', () => layoutToasts());

  /* ---------- dialogs (native <dialog>, closedby + MWG fallback) ---------- */
  const hasClosedBy = 'closedBy' in HTMLDialogElement.prototype;
  $$('dialog[closedby="any"]').forEach(d => {
    if (!hasClosedBy) d.addEventListener('click', ev => {
      if (ev.target !== d) return;
      const r = d.getBoundingClientRect();
      const inside = r.top <= ev.clientY && ev.clientY <= r.bottom && r.left <= ev.clientX && ev.clientX <= r.right;
      if (!inside) d.close();
    });
  });
  document.addEventListener('click', e => { const c = e.target.closest('[data-close]'); if (c) c.closest('dialog')?.close(); });
  function openDialog(id) { const d = document.getElementById(id); if (!d.open) d.showModal(); return d; }

  return { $, $$, fmt, esc, announce, defineMenu, openMenu, closeMenus, toast, toastMutes, openDialog, reduceMotion, position };
})();
