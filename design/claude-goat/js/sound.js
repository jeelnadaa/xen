/* Nightswim UI sound palette — synthesised with Web Audio, original, no files.
   OFF by default (opt-in in Settings › Interface and in the party panel). Never autoplays: the
   AudioContext is only created after the user turns sound on (a user gesture).
   Every sound has a visual equivalent (toast, chat line, badge or ripple). */
window.SOUND = (() => {
  let ctx = null, master = null;
  const st = { on: false, vol: .5, muted: { chat: false, join: false, react: false, sync: false, error: false, ui: false }, dnd: false };
  try { const s = JSON.parse(localStorage.getItem('player.sound') || 'null'); if (s) Object.assign(st, s); } catch (e) {}
  const save = () => { try { localStorage.setItem('player.sound', JSON.stringify(st)); } catch (e) {} };
  const last = {};

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new AudioContext();
      master = ctx.createGain(); master.gain.value = st.vol * .6;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      master.connect(comp).connect(ctx.destination);
      return true;
    } catch (e) { return false; }
  }
  /* soft sine "droplet": pitch falls quickly, short decay */
  function drop(f0, f1, dur, gain = .5, delay = 0, type = 'sine') {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; lp.type = 'lowpass'; lp.frequency.value = 3200;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * .6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + dur + .05);
  }
  /* soft bell: two partials, long tail */
  function bell(f, dur = 1.1, gain = .32, delay = 0) {
    [[1, gain], [2.76, gain * .28], [5.4, gain * .08]].forEach(([m, gg]) => drop(f * m, f * m * .998, dur / (m * .7), gg, delay));
  }
  const map = {
    join:  () => { bell(784, 1.2, .26); bell(1175, 1.0, .18, .09); },          // G5 → D6, rising: someone arrives
    leave: () => { bell(988, 1.0, .18); bell(659, 1.2, .2, .1); },             // falling: someone leaves
    chat:  () => drop(1400, 880, .16, .32),                                    // water droplet
    react: () => { drop(600, 1300, .12, .22); drop(900, 1800, .1, .14, .05); },// bubble pop up
    sync:  () => { [523, 659, 784].forEach((f, i) => bell(f, 1.4, .14, i * .06)); }, // soft major chord: all in sync
    error: () => { drop(220, 150, .28, .35, 0, 'triangle'); },                 // low muted thud
    tick:  () => drop(2400, 2000, .035, .12),                                  // UI tick (toggles, steps)
    shot:  () => { drop(3000, 1800, .04, .2); drop(2200, 1200, .06, .16, .05); } // screenshot
  };
  const group = { join: 'join', leave: 'join', chat: 'chat', react: 'react', sync: 'sync', error: 'error', tick: 'ui', shot: 'ui' };

  function play(name) {
    if (!st.on || st.dnd || st.muted[group[name]] || !map[name]) return;
    const now = performance.now();
    if (last[name] && now - last[name] < (name === 'chat' ? 900 : 250)) return;   // repeat limit
    last[name] = now;
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    map[name]();
  }
  function setOn(v) { st.on = v; save(); if (v && ensure()) { ctx.resume(); play('tick'); } }
  function setVol(v) { st.vol = v; save(); if (master) master.gain.value = v * .6; }
  function setMute(g, v) { st.muted[g] = v; save(); }
  function setDnd(v) { st.dnd = v; save(); }
  function preview(name) { const o = st.on; st.on = true; const m = { ...st.muted }; Object.keys(st.muted).forEach(k => st.muted[k] = false); const d = st.dnd; st.dnd = false; delete last[name]; play(name); st.on = o; st.muted = m; st.dnd = d; }
  return { play, setOn, setVol, setMute, setDnd, preview, state: st };
})();
