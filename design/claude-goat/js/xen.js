/* Xen watch parties (§22): start, invite, join, party panel, chat, sync states, reactions. Simulated peers. */
window.XEN = (() => {
  const { $, $$, fmt, esc, toast, announce, openDialog } = UI;
  const P = PLAYER, S = P.S, D = DATA;
  const app = $('#app');
  const X = { on: false, mode: 'sync', name: 'Friday movie night', people: D.people.map(p => ({ ...p })), chat: D.chat.map(m => ({ ...m })), unread: 0, replyTo: null, dnd: false, overlay: false, code: 'XEN-7QF4-MOON-82', reach: 'ok' };
  const person = id => X.people.find(p => p.id === id);

  /* ---------- party lifecycle ---------- */
  function startDialog(step = 1, opts = {}) {
    const d = $('#dlg-party');
    if (step === 1) d.innerHTML = `<form class="dlg-body" id="party-form">
      <div class="steps" aria-label="Steps"><span data-n="1" aria-current="step">Set up</span><span data-n="2">Check connection</span><span data-n="3">Invite</span></div>
      <h2 id="party-h">Start a Xen party</h2>
      <p class="dlg-sub">Everything runs on this computer. No account, no server, nothing uploaded to anyone else.</p>
      <div class="style-grid"><label class="field"><span>Party name</span><input type="text" id="p-name" value="${esc(X.name)}" maxlength="40" required autocomplete="off"></label>
      <label class="field"><span>Your name</span><input type="text" value="You" maxlength="24" autocomplete="nickname"></label></div>
      <fieldset class="mode-cards" style="border:0;padding:0;margin:0"><legend class="sr">Watch mode</legend>
        <label class="mode-card"><input type="radio" name="mode" value="sync" ${X.mode === 'sync' ? 'checked' : ''}><span class="rec">Recommended</span><b>Sync only</b><p>Everyone plays their own copy of the same file. Xen checks the files match. Uses almost no bandwidth.</p></label>
        <label class="mode-card"><input type="radio" name="mode" value="stream" ${X.mode === 'stream' ? 'checked' : ''}><span class="rec" style="color:var(--muted)">Needs good upload</span><b>Stream from this computer</b><p>Friends only need the app. Your computer sends the video to each guest, encrypted.</p></label>
      </fieldset>
      <div id="upload-est"></div>
      <div class="style-grid">
        <label class="field"><span>Max people <output id="p-max-o">8</output></span><input type="range" class="range" id="p-max" min="2" max="20" value="8"></label>
        <label class="field"><span>Password (optional)</span><input type="password" autocomplete="new-password" placeholder="No password"></label>
      </div>
      <div style="display:grid;gap:10px"><label class="sw"><input type="checkbox" switch><span>Ask me before people join</span></label><label class="sw"><input type="checkbox" switch checked><span>Everyone can control playback</span></label></div>
      <div class="callout info">${icon('shield')}<span>Guests who connect directly can see your IP address. Guests can't see each other's. You're responsible for what you stream; Xen is for watching with friends.</span></div>
      <div class="dlg-actions"><button class="btn" type="button" data-close>Cancel</button><button class="btn btn-accent" type="submit">Continue ${icon('arrowRight')}</button></div></form>`;
    if (step === 2) d.innerHTML = `<div class="dlg-body">
      <div class="steps"><span data-n="1">Set up</span><span data-n="2" aria-current="step">Check connection</span><span data-n="3">Invite</span></div>
      <h2 id="party-h">Can friends reach you?</h2>
      <ul class="reach" id="reach" aria-live="polite">${reachRows(opts.cgnat)}</ul>
      <div id="reach-msg"></div>
      <div class="dlg-actions"><button class="btn" type="button" data-cmd="start-party">Back</button><button class="btn btn-accent" id="reach-go" disabled>Start party</button></div></div>`;
    if (!d.open) openDialog('dlg-party');
    if (step === 1) {
      const est = () => { const m = $('#party-form [name=mode]:checked').value; X.mode = m; $('#upload-est').innerHTML = m === 'stream' ? uploadEst(+$('#p-max').value) : ''; };
      $('#party-form').addEventListener('change', est); $('#p-max').addEventListener('input', e => { $('#p-max-o').textContent = e.target.value; est(); });
      $$('.range', d).forEach(r => { r.style.setProperty('--attr-min', r.min); r.style.setProperty('--attr-max', r.max); r.style.setProperty('--control-value', r.value); });
      est();
      $('#party-form').addEventListener('submit', e => { e.preventDefault(); X.name = $('#p-name').value.trim() || X.name; startDialog(2); });
    }
    if (step === 2) runReach(opts.cgnat);
  }
  function uploadEst(n) {
    const guests = n - 1, need = 3.8 * guests, have = 20;
    const over = need > have * .8;
    return `<div class="upload-est" role="group" aria-label="Upload estimate"><b style="font-size:var(--fs-sm)">Estimated upload: ${need.toFixed(1)} Mbps for ${guests} guests</b>
      <div class="ue-bar"><span class="ue-need" style="width:${Math.min(100, need / 30 * 100)}%;background:${over ? 'var(--bad)' : 'var(--ok)'}"></span><span class="ue-have" style="left:${have / 30 * 100}%" title=""></span></div>
      <div class="ue-legend"><span>0</span><span>Your measured upload: ${have} Mbps ▲</span><span>30 Mbps</span></div>
      <p class="enh-help">3.8 Mbps file × ${guests} guests. ${over ? 'That is close to your limit: turn on live transcoding (NVENC) or lower the quality cap.' : 'Fits with room to spare.'} Your computer must stay on and awake.</p>
      <label class="sw"><input type="checkbox" switch ${over ? 'checked' : ''}><span>Transcode with NVENC to cap at 1080p · 4 Mbps</span></label></div>`;
  }
  function reachRows(cgnat) {
    const rows = [['lan', 'Same network', 'Friends on your Wi-Fi find you automatically'], ['zap', 'Open a port automatically', 'UPnP / NAT-PMP / PCP on your router'], ['relay', 'Direct peer-to-peer', 'Hole punching via public STUN (address discovery only)'], ['globe', 'Reachable from the internet', '']];
    return rows.map(([ic, t, s], i) => `<li data-r="${i}">${icon(ic)}<span>${t}<small>${s}</small></span><span class="st wait">Checking…</span></li>`).join('');
  }
  function runReach(cgnat) {
    const res = cgnat ? ['ok', 'bad', 'bad', 'bad'] : ['ok', 'ok', 'ok', 'ok'];
    const txt = { ok: 'Yes', bad: 'No' };
    res.forEach((r, i) => setTimeout(() => {
      const li = $(`#reach [data-r="${i}"] .st`); if (!li) return;
      li.className = 'st ' + r; li.innerHTML = (r === 'ok' ? icon('check') : icon('close')) + (i === 3 ? (r === 'ok' ? 'Yes · port 47820' : 'No') : txt[r]);
      if (i === 3) {
        $('#reach-go').disabled = false;
        $('#reach-msg').innerHTML = r === 'ok' ? `<div class="callout ok">${icon('check')}<span>You're reachable from the internet and on your network. Connections are end-to-end encrypted.</span></div>` :
          `<div class="callout warn" role="alert">${icon('warn')}<span><b>Your internet provider shares one address between many homes (CGNAT)</b>, so friends outside your network can't connect directly. Friends on your Wi-Fi still can. Pick a fallback:</span></div>
          <div class="mode-cards"><button class="mode-card" type="button" data-cmd="xen-tunnel" style="text-align:start">${icon('tunnel')}<b>Use a tunnel you control</b><p>Tailscale, ZeroTier or Cloudflare Tunnel. One-click helpers and a copyable address.</p></button>
          <button class="mode-card" type="button" data-cmd="xen-relay" style="text-align:start">${icon('relay')}<b>Relay through a friend</b><p>A guest with an open connection forwards for others. Or run the tiny self-hosted relay on a server you own.</p></button></div>`;
        $('#reach-go').onclick = () => { $('#dlg-party').close(); start(); };
      }
    }, 350 + i * 420));
  }
  /* the guest's view of a party: Ria hosts, you are Sam */
  function joinAsGuest() {
    X.guest = true; X.isHost = false; X.name = "Friday at Ria's";
    X.people = D.people.map(p => ({ ...p }));
    const me = X.people.find(p => p.me), ria = X.people.find(p => p.id === 'ria');
    Object.assign(me, { name: 'Sam', ini: 'S', role: 'Guest', c: 'var(--person-5)' }); ria.role = 'Host';
    start(true);
  }
  function start(asGuest) {
    if (!asGuest) { if (X.guest) X.name = 'Friday movie night'; X.guest = false; X.isHost = true; X.people = D.people.map(p => ({ ...p })); }
    X.on = true; app.dataset.party = 'on';
    $('#party-empty').hidden = true; $('#party').hidden = false; $('#party-badge').hidden = false;
    $('#party-name').textContent = X.name;
    $('#party-mode-label').textContent = X.guest ? "Guest · Ria's computer · encrypted · everyone can control" : X.mode === 'sync' ? 'Sync only · reachable · encrypted' : 'Streaming from this computer · encrypted';
    $('#seek-faces').innerHTML = '';
    renderPeople(); renderChat(); renderQueue(); renderBadge();
    if (app.dataset.view !== 'player') P.load({ title: 'Tidewater', sub: 'S01E05 · The Long Reflection', t: 1002, hue: 190 });
    APP.dock('party', true);
    if (X.guest) toast({ html: `You joined <b>${esc(X.name)}</b> as Sam. Your subtitles, volume and picture stay yours.`, ico: 'xen', ms: 5000, key: 'live' }); else successMoment();
    SOUND.play('sync');
    simulate();
  }
  function successMoment() {
    toast({ html: `<b>${esc(X.name)}</b> is live. Code <b>${X.code}</b>`, ico: 'xen', ms: 6000, actions: [{ label: 'Copy invite', primary: true, run: () => copy(inviteLink(), 'Invite link copied') }], key: 'live' });
  }
  function end(transfer) {
    X.on = false; app.dataset.party = 'off';
    $('#party-empty').hidden = false; $('#party').hidden = true; $('#party-badge').hidden = true; $('#seek-faces').innerHTML = ''; $('#waiting').hidden = true; $('#chat-overlay').hidden = true;
    clearInterval(simTimer);
    $$('.toast[data-key="net"], .toast[data-key="mismatch"], .toast[data-key="live"], .toast[data-key="attr"]').forEach(t => t.remove());
    toast({ text: transfer ? 'You handed the party to Ria and left. It keeps going on her computer.' : 'Party ended. Chat history kept on this computer for 30 days.', ico: 'door', actions: transfer ? [] : [{ label: 'Export chat' }], ms: 5000 });
    SOUND.play('leave');
  }
  function confirmEnd() {
    const d = $('#dlg-confirm');
    d.innerHTML = `<form method="dialog" class="dlg-body"><h2 id="cf-h">End the party for everyone?</h2>
      <p class="dlg-sub" style="margin-top:0">3 people will be disconnected. In sync-only mode you can hand the party to someone else instead.</p>
      <label class="field"><span>Hand over to</span><select id="cf-host"><option>Ria (co-host, best connection)</option><option>Milo</option></select></label>
      <div class="dlg-actions"><button class="btn" value="cancel" autofocus>Keep watching</button><button class="btn" value="transfer">Transfer &amp; leave</button><button class="btn btn-danger" value="end">End party</button></div></form>`;
    d.returnValue = ''; d.onclose = () => { if (d.returnValue === 'end') end(); if (d.returnValue === 'transfer') end(true); };
    d.showModal();
  }

  /* ---------- invite ---------- */
  const inviteLink = () => `xen://join/${X.code.toLowerCase()}#fp=5c1e:9a77:03d2`;
  function invite() {
    const d = $('#dlg-invite');
    d.innerHTML = `<div class="dlg-body"><h2 id="inv-h">Invite friends</h2><p class="dlg-sub">Send the code or the link. It stops working when the party ends.</p>
      <div class="code-box"><output aria-label="Party code">${X.code}</output><button class="btn btn-sm" data-cmd="copy-code">${icon('copy')}Copy code</button></div>
      <div class="field"><span>Invite link</span><div class="link-box"><input type="text" readonly value="${inviteLink()}" aria-label="Invite link"><button class="btn btn-sm btn-accent" data-cmd="copy-link">${icon('link')}Copy</button></div></div>
      <p class="enh-help">The code carries your address, port and key fingerprint (5c1e·9a77·03d2) so friends can check they reached you. Friends without Xen get a prompt to install it.</p>
      <div class="dlg-actions"><button class="btn btn-ghost btn-sm" data-cmd="regen-code" style="margin-inline-end:auto">${icon('refresh')}New code</button><button class="btn" data-close>Done</button></div></div>`;
    openDialog('dlg-invite');
  }
  function copy(text, msg) { navigator.clipboard?.writeText(text).catch(() => {}); toast({ text: msg, ico: 'check', ms: 2200, key: 'copy' }); }

  /* ---------- join ---------- */
  function join(step = 1) {
    const d = $('#dlg-join');
    if (step === 1) d.innerHTML = `<form class="dlg-body" id="join-form" novalidate><h2 id="join-h">Join a party</h2>
      <label class="field"><span>Party code or invite link</span><input id="join-code" type="text" placeholder="XEN-XXXX-XXXX-00" autocomplete="off" spellcheck="false" autofocus required aria-describedby="join-msg"></label>
      <p class="field-msg" id="join-msg" role="status" aria-live="polite">Paste the code your friend sent. Try <button type="button" class="ts-link" data-fill="XEN-7QF4-MOON-82">XEN-7QF4-MOON-82</button></p>
      <div class="dlg-actions"><button class="btn" type="button" data-close>Cancel</button><button class="btn btn-accent" type="submit">Find party</button></div></form>`;
    if (step === 2) d.innerHTML = `<form class="dlg-body" id="join-form2"><h2 id="join-h">Join “Friday at Ria's”?</h2>
      <div class="join-preview"><span class="jp-mark">${icon('xen')}</span><div><b>Friday at Ria's</b><dl><div><dt>Host </dt><dd>Ria</dd></div><div><dt>Watching </dt><dd>3 people</dd></div><div><dt>Mode </dt><dd>Sync only</dd></div></dl></div></div>
      <div class="callout ok">${icon('check')}<span>You have the same file: <b>Tidewater - 05.mkv</b> matches the host's fingerprint.</span></div>
      <div class="style-grid"><label class="field"><span>Your nickname</span><input type="text" value="Sam" maxlength="24" autocomplete="nickname"></label>
      <div class="field"><span>Colour</span><div class="color-pick" role="radiogroup" aria-label="Your colour">${[1, 2, 3, 4, 5, 6].map(i => `<label><input type="radio" name="jc" ${i === 5 ? 'checked' : ''} aria-label="Colour ${i}"><span style="--c:var(--person-${i})"></span></label>`).join('')}</div></div></div>
      <p class="enh-help">Remembered for next time. Your volume, subtitles and picture settings stay your own.</p>
      <div class="dlg-actions"><button class="btn" type="button" data-close>Cancel</button><button class="btn btn-accent" type="submit">Join</button></div></form>`;
    if (step === 3) d.innerHTML = `<div class="dlg-body lobby" role="status"><div class="ring" aria-hidden="true"></div><h2 id="join-h">Waiting for Ria to let you in</h2><p class="dlg-sub" style="margin:0">The host approves people joining from public links.</p><button class="btn" data-close>Leave lobby</button></div>`;
    if (step === 4) d.innerHTML = `<div class="dlg-body" style="text-align:center"><div class="success-burst" aria-hidden="true"><i></i><i></i><i></i><span class="core">${icon('check')}</span></div><h2 id="join-h">You're in</h2><p class="dlg-sub" style="margin:0">Jumping to 16:42 so you're in step with everyone.</p><div class="dlg-actions" style="justify-content:center"><button class="btn btn-accent" data-close autofocus>Start watching</button></div></div>`;
    if (!d.open) openDialog('dlg-join');
    /* contents were swapped: put focus on the step's main control so Enter keeps working */
    requestAnimationFrame(() => (d.querySelector('[autofocus]') || d.querySelector('input:not([type=radio])') || d.querySelector('.btn-accent, .btn'))?.focus());
    if (step === 1) {
      d.querySelector('[data-fill]').onclick = e => { $('#join-code').value = e.target.dataset.fill; };
      $('#join-form').addEventListener('submit', e => {
        e.preventDefault(); const v = $('#join-code').value.trim().toUpperCase();
        const msg = $('#join-msg'), inp = $('#join-code');
        const fail = text => { msg.className = 'field-msg is-error'; msg.textContent = text; inp.setAttribute('aria-invalid', 'true'); inp.focus(); SOUND.play('error'); };
        inp.removeAttribute('aria-invalid');
        if (!v) return fail('Enter the code your friend sent, like XEN-7QF4-MOON-82.');
        if (!/^XEN-[A-Z0-9]{4}-[A-Z0-9]{4}-\d{2}$/.test(v) && !v.startsWith('XEN://')) return fail("That doesn't look like a party code. Codes look like XEN-7QF4-MOON-82.");
        if (v !== X.code && !v.startsWith('XEN://')) return fail('No party found with that code. It may have ended, or the host made a new code.');
        join(2);
      });
    }
    if (step === 2) $('#join-form2').addEventListener('submit', e => { e.preventDefault(); join(3); setTimeout(() => { if (d.open) { join(4); SOUND.play('join'); } }, 1800); });
    if (step === 4) d.onclose = () => { d.onclose = null; X.mode = 'sync'; joinAsGuest(); };
  }

  /* ---------- party panel ---------- */
  function syncState(p) { const o = Math.abs(p.off); return o < 40 ? ['ok', 'In sync'] : o < 1000 ? ['warn', 'Adjusting'] : ['bad', 'Out of sync']; }
  function renderPeople() {
    $('#people').innerHTML = X.people.map(p => { const [c, l] = syncState(p); return `<li class="person"><span class="av" style="--c:${p.c}">${p.ini}</span>
      <span><span class="p-name">${esc(p.name)}${p.role === 'Host' ? icon('crown') : ''}${p.me ? ' <small style="color:var(--muted);font-weight:600">(you)</small>' : ''}</span><span class="p-role">${p.role}</span></span>
      <span class="p-sync"><span class="dot ${c}"></span><span>${l}${p.me ? '' : ` · ${p.off > 0 ? '+' : ''}${p.off} ms`}</span></span>
      ${p.me ? '<span style="width:var(--hit)"></span>' : `<button class="icon-btn" data-menu="m-person" data-person="${p.id}" aria-haspopup="menu" aria-label="Options for ${esc(p.name)}">${icon('more')}</button>`}</li>`; }).join('');
    $('#people-count').textContent = X.people.length;
  }
  function renderBadge() {
    $('#pb-faces').innerHTML = X.people.slice(0, 4).map(p => `<span class="av av-sm" style="--c:${p.c}">${p.ini}</span>`).join('');
    $('#pb-count').textContent = X.people.length;
    const worst = X.people.map(syncState).find(s => s[0] !== 'ok');
    $('#pb-health').innerHTML = `<span class="dot ${worst ? worst[0] : 'ok'}"></span>${worst ? worst[1] : 'In sync'}`;
    $('#party-badge').setAttribute('aria-label', `Party: ${X.people.length} watching, ${worst ? worst[1] : 'everyone in sync'}. Open party panel`);
    $('#party-badge-tip').innerHTML = `<table aria-label="Ping per person">${X.people.filter(p => !p.me).map(p => `<tr><td>${esc(p.name)}</td><td>${p.ping} ms ping · ${p.off > 0 ? '+' : ''}${p.off} ms</td></tr>`).join('')}</table>`;
  }
  const badge = $('#party-badge'), btip = $('#party-badge-tip');
  ['pointerenter', 'focus'].forEach(ev => badge.addEventListener(ev, () => { if (!btip.matches(':popover-open')) { btip.showPopover?.(); const r = badge.getBoundingClientRect(); btip.style.top = r.bottom + 8 + 'px'; btip.style.left = Math.max(8, r.right - btip.offsetWidth) + 'px'; } }));
  ['pointerleave', 'blur'].forEach(ev => badge.addEventListener(ev, () => btip.hidePopover?.()));
  function updateSeekFaces(t, dur) {
    const el = $('#seek-faces');
    if (!el.children.length) el.innerHTML = X.people.filter(p => !p.me).map(p => `<span class="av" data-p="${p.id}" style="--c:${p.c}" aria-hidden="true">${p.ini}</span>`).join('');
    X.people.filter(p => !p.me).forEach(p => { const f = el.querySelector(`[data-p="${p.id}"]`); if (!f) return; const pos = (t + p.off / 1000 - (p.waiting ? 6 : 0)) / dur * 100; f.style.insetInlineStart = pos + '%'; f.classList.toggle('lag', !!p.waiting || Math.abs(p.off) > 1000); });
  }

  function linkify(text) {
    return esc(text).replace(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g, (m) => `<button class="ts-link" data-ts="${m}" aria-label="Jump to ${m}">${m}</button>`);
  }
  function renderChat() {
    $('#chat').innerHTML = X.chat.map((m, i) => m.sys ? `<li class="sys">${m.html}</li>` : msgHTML(m, i)).join('');
    const c = $('#chat'); c.scrollTop = c.scrollHeight;
  }
  function msgHTML(m, i) {
    const p = person(m.who) || { name: m.who, c: 'var(--person-8)', ini: '?' };
    return `<li class="msg" data-i="${i}"><span class="av" style="--c:${p.c}" aria-hidden="true">${p.ini}</span><div>
      <div class="msg-head"><b style="color:inherit">${esc(p.name)}</b><time>${m.time}</time><span class="msg-acts"><button data-reply="${i}">Reply</button><button data-react-msg="${i}">React</button>${X.isHost ? `<button data-del="${i}">Delete</button>` : ''}</span></div>
      ${m.reply ? `<div class="msg-quote">${esc(m.reply.who)}: ${esc(m.reply.text)}</div>` : ''}
      <div class="msg-text">${linkify(m.text)}</div>${m.reacts ? `<div class="msg-reacts">${m.reacts.map(r => `<span>${r}</span>`).join('')}</div>` : ''}</div></li>`;
  }
  function addMsg(m) {
    X.chat.push(m);
    const c = $('#chat');
    c.insertAdjacentHTML('beforeend', m.sys ? `<li class="sys">${m.html}</li>` : msgHTML(m, X.chat.length - 1));
    c.scrollTop = c.scrollHeight;
    const visible = app.dataset.dock === 'party' && !$('#pp-chat').hidden;
    if (!visible && !m.mine && !m.sys) { X.unread++; $('#chat-unread').hidden = false; $('#chat-unread').textContent = X.unread; $('#tab-party-badge').hidden = app.dataset.dock === 'party'; $('#tab-party-badge').textContent = X.unread; $('#tab-party').setAttribute('aria-label', `Party, ${X.unread} unread`); }
    if (!m.sys && !m.mine) { SOUND.play('chat'); if (X.overlay || app.dataset.dock !== 'party') overlayMsg(m); }
  }
  function overlayMsg(m) {
    if (!X.overlay || document.fullscreenElement) return;
    const o = $('#chat-overlay'); o.hidden = false; const p = person(m.who);
    o.insertAdjacentHTML('beforeend', `<div class="co-msg" style="--c:${p.c}"><b>${esc(p.name)}</b>${esc(m.text)}</div>`);
    while (o.children.length > 3) o.firstElementChild.remove();
  }
  function clearUnread() { $('#tab-party').removeAttribute('aria-label'); X.unread = 0; $('#chat-unread').hidden = true; $('#tab-party-badge').hidden = true; }
  function renderQueue() {
    $('#queue').innerHTML = D.queue.map(q => `<li><canvas data-hue="${q.hue}" data-scene="${q.scene || ''}"></canvas><span><span class="q-now">${q.now ? 'Now playing' : ''}</span><b style="display:block;font-size:var(--fs-sm)">${esc(q.title)}</b><span class="q-by">${esc(q.by)}</span></span><button class="icon-btn" aria-label="More for ${esc(q.title)}">${icon('more')}</button></li>`).join('');
    $$('#queue canvas').forEach(c => SCENE.still(c, 1000, { hue: +c.dataset.hue, film: c.dataset.scene || undefined }));
  }

  /* chat composer: IME-safe Enter submit (MWG ime-safe-enter-submit), explicit submit button */
  const input = $('#chat-input');
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $('#composer').requestSubmit(); }
  });
  input.addEventListener('input', () => { if (!('fieldSizing' in input.style)) { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; } });
  $('#composer').addEventListener('submit', e => {
    e.preventDefault(); const text = input.value.trim(); if (!text) return;
    addMsg({ who: 'me', text, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), mine: true, reply: X.replyTo });
    input.value = ''; X.replyTo = null; $('#reply-to').hidden = true;
  });
  $('#chat').addEventListener('click', e => {
    const ts = e.target.closest('[data-ts]');
    if (ts) { const [a, b, c] = ts.dataset.ts.split(':').map(Number); const t = c != null ? a * 3600 + b * 60 + c : a * 60 + b; P.seek(t); attribute('You', 'jumped to ' + ts.dataset.ts); return; }
    const r = e.target.closest('[data-reply]');
    if (r) { const m = X.chat[+r.dataset.reply]; X.replyTo = { who: person(m.who)?.name, text: m.text }; $('#reply-to').hidden = false; $('#reply-to').innerHTML = `${icon('reply')}Replying to <b>${esc(X.replyTo.who)}</b><button class="icon-btn" type="button" aria-label="Cancel reply" style="width:24px;height:24px">${icon('close')}</button>`; input.focus(); }
    const rm = e.target.closest('[data-react-msg]'); if (rm) react('😂', 'me');
  });
  $('#reply-to').addEventListener('click', e => { if (e.target.closest('button')) { X.replyTo = null; $('#reply-to').hidden = true; } });
  $('.react-bar').addEventListener('click', e => { const b = e.target.closest('[data-react]'); if (b) react(b.dataset.react, 'me'); });

  /* ---------- reactions float up over the video (signature) ---------- */
  function react(emoji, who) {
    const p = person(who) || X.people[0];
    const el = document.createElement('div'); el.className = 'bubble-react';
    el.style.left = (55 + Math.random() * 35) + '%'; el.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px'); el.style.setProperty('--c', p.c);
    el.innerHTML = `<span aria-hidden="true">${emoji}</span><small>${esc(p.name)}</small>`;
    $('#reactions').append(el); setTimeout(() => el.remove(), 3400);
    announce(`${p.name} reacted ${emoji}`);
    SOUND.play('react');
  }

  /* ---------- attribution (§22.2) ---------- */
  let attrib = true;
  function attribute(who, what) {
    if (!X.on || !attrib) return;
    const p = X.people.find(x => x.name === who) || X.people[0];
    toast({ html: `<b>${esc(who === 'You' ? 'You' : who)}</b> ${esc(what)}`, av: p, ms: 2600, key: 'attr' });
    addMsg({ sys: true, html: `<b>${esc(who)}</b> ${esc(what)}${/jumped to|skipped/.test(what) ? '' : ' · ' + fmt(S.t)}` });
  }

  /* ---------- sync states ---------- */
  let waitTimer = 0;
  function waitFor(id = 'jun') {
    const p = person(id); p.waiting = true;
    $('#wait-who').textContent = p.name; $('[data-cmd="xen-continue-without"]').textContent = `Continue without ${p.name}`;
    $('#wait-faces').innerHTML = X.people.map(x => `<span class="av ${x.waiting ? 'pending' : 'ready'}" style="--c:${x.c}" aria-label="${esc(x.name)} ${x.waiting ? 'loading' : 'ready'}">${x.ini}</span>`).join('');
    $('#waiting').hidden = false;
    requestAnimationFrame(() => $('#waiting .btn').focus());
    let s = 28; clearInterval(waitTimer);
    waitTimer = setInterval(() => { s--; $('#wait-timer').textContent = `Gives up in 0:${String(Math.max(0, s)).padStart(2, '0')}`; if (s <= 22) resolveWait(true); }, 1000);
  }
  function resolveWait(ok) {
    clearInterval(waitTimer); X.people.forEach(p => p.waiting = false); const hadFocus = $('#waiting').contains(document.activeElement); $('#waiting').hidden = true; if (hadFocus) $('#stage').focus();
    if (ok) { SOUND.play('sync'); toast({ html: '<b>Jun</b> caught up. Everyone resumed together.', av: person('jun'), ms: 3000, key: 'sync' }); }
    renderBadge();
  }
  function mismatch() {
    toast({ html: "<b>Milo's file is different</b> (25 fps, 2 min longer). Sync may drift. Ask Milo to use the same release, or switch to streaming.", kind: 'warn', ico: 'warn', ms: 0, actions: [{ label: 'Switch to streaming' }], key: 'mismatch' });
    person('milo').off = 1460; renderPeople(); renderBadge();
  }
  function reconnect() {
    toast({ html: X.guest ? '<b>Connection to Ria dropped.</b> Reconnecting… (attempt 2 of 10)' : "<b>Jun's connection dropped.</b> Waiting for Jun to reconnect (attempt 2 of 10)", kind: 'warn', ico: 'wifiOff', ms: 2600, key: 'net' });
    setTimeout(() => { if (!X.on) return; toast({ html: X.guest ? 'Reconnected and resynced to 16:44.' : '<b>Jun</b> is back and resynced.', ico: 'check', ms: 2500, key: 'net' }); SOUND.play('sync'); }, 2700);
  }

  /* ---------- simulated peers ---------- */
  let simTimer = 0, simStep = 0;
  function simulate() {
    clearInterval(simTimer); simStep = 0;
    const steps = [
      () => { $('#typing').textContent = 'Ria is typing…'; },
      () => { $('#typing').textContent = ''; addMsg({ who: 'ria', text: 'wait wait, 16:30 — the light is ON in the old station', time: '21:09' }); },
      () => react('😮', 'milo'),
      () => react('🔥', 'ria'),
      () => { X.people.forEach(p => { if (!p.me) p.off = Math.round(p.off * .5); }); renderPeople(); renderBadge(); },
      () => addMsg({ who: 'jun', text: 'my subs were 2s late, fixed it with the sync thing', time: '21:10' })
    ];
    simTimer = setInterval(() => { if (simStep < steps.length) steps[simStep++](); else clearInterval(simTimer); }, 2600);
  }

  /* menus */
  UI.defineMenu('m-partymore', () => Object.assign([
    { label: 'Party settings…', icon: 'gear', cmd: 'settings xen' },
    { label: 'Show chat over video', check: X.overlay, cmd: 'xen-overlay' },
    { label: 'Do not disturb', check: X.dnd, cmd: 'xen-dnd', sub: 'No sounds or chat popups' },
    { label: 'Show who did what', check: attrib, cmd: 'xen-attrib' },
    { label: 'Slow mode (1 message / 10 s)', check: false, cmd: 'xen-slow' },
    { label: 'Export chat as text', icon: 'download', cmd: 'xen-export' }, '-',
    { label: 'Leave or end party…', icon: 'door', cmd: 'xen-end', danger: true }], { label: 'Party options' }));
  UI.defineMenu('m-person', () => Object.assign([
    { label: 'Make co-host', icon: 'crown', cmd: 'xen-promote' }, { label: 'Mute in chat', icon: 'bellOff', cmd: 'xen-mute' },
    { label: 'Lower stream quality for them', icon: 'signal', cmd: 'xen-quality' }, '-',
    { label: 'Remove from party', icon: 'door', cmd: 'xen-kick', danger: true }, { label: 'Ban', icon: 'error', cmd: 'xen-ban', danger: true }], { label: 'Person options' }));

  return {
    X, startDialog, start, end, confirmEnd, invite, join, copy, inviteLink, renderPeople, renderChat, renderBadge, updateSeekFaces,
    addMsg, react, attribute, waitFor, resolveWait, mismatch, reconnect, clearUnread,
    toggleOverlay() { X.overlay = !X.overlay; $('#chat-overlay').hidden = !X.overlay; toast({ text: X.overlay ? 'Chat shows over the video for a few seconds.' : 'Chat overlay off.', ico: 'chat', ms: 2200 }); },
    toggleDnd() { X.dnd = !X.dnd; SOUND.setDnd(X.dnd); toast({ text: X.dnd ? 'Do not disturb: no sounds or popups. Messages still arrive.' : 'Do not disturb off.', ico: X.dnd ? 'bellOff' : 'bell', ms: 2500 }); },
    toggleAttrib() { attrib = !attrib; }
  };
})();
