/* "Xen" — custom lettering for the launch film (original).
   Grid: cap 0..160, x-height 50..160, stroke 26, round caps (matches the app's squircle corners).
   X  = two seek tracks crossing; each track's played part is pool, the rest white; one shared coral playhead at the crossing.
   e  = closed bowl; the crossbar is a short seek track with a playhead. The upper counter is dive door #2.
   n  = one arch; the space under the arch is dive door #3.
   Doors are ellipses in wordmark units: { cx, cy, rx, ry }. */
window.XEN_WORDMARK = (() => {
  const SW = 26, POOL = '#4FD1C5', CORAL = '#ED8063', INK = '#F6FAFC';
  const G = [
    { id: 'X', x: 0, w: 130, paths: [
        { d: 'M8 8 L65 80', c: POOL }, { d: 'M65 80 L122 152', c: INK },
        { d: 'M122 8 L65 80', c: POOL }, { d: 'M65 80 L8 152', c: INK }],
      dot: [65, 80, 21], door: { cx: 65, cy: 36, rx: 22, ry: 18 } },
    { id: 'e', x: 162, w: 120, paths: [
        { d: 'M14 106 H106', c: INK },
        { d: 'M106 106 A46 46 0 1 0 92 141', c: INK }],
      dot: [64, 106, 13], door: { cx: 60, cy: 83, rx: 26, ry: 14 } },
    { id: 'n', x: 314, w: 104, paths: [
        { d: 'M13 160 V58', c: INK },
        { d: 'M13 102 A39 39 0 0 1 91 102 V160', c: INK }],
      door: { cx: 52, cy: 132, rx: 22, ry: 26 } },
  ];
  const W = 418, H = 160, PAD = 24;
  const viewBox = `${-PAD} ${-PAD} ${W + 2 * PAD} ${H + 2 * PAD}`;
  function glyphSVG(g, { width = SW, mono } = {}) {
    return `<g class="glyph g-${g.id}" transform="translate(${g.x} 0)">` +
      g.paths.map(p => `<path class="ln" pathLength="1" d="${p.d}" fill="none" stroke="${mono || p.c}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
      (g.dot ? `<circle class="dot" cx="${g.dot[0]}" cy="${g.dot[1]}" r="${g.dot[2]}" fill="${mono || CORAL}"/>` : '') + '</g>';
  }
  /* full wordmark; opts.mono paints every part one colour (used for the four colour copies) */
  function svg(opts = {}) {
    return `<svg class="xen-wm" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" aria-label="Xen">${G.map(g => glyphSVG(g, opts)).join('')}</svg>`;
  }
  /* door centre and radii in fractions of the wordmark box (for camera targeting) */
  function door(id) {
    const g = G.find(x => x.id === id), d = g.door, bw = W + 2 * PAD, bh = H + 2 * PAD;
    return { fx: (g.x + d.cx + PAD) / bw, fy: (d.cy + PAD) / bh, frx: d.rx / bw, fry: d.ry / bh };
  }
  return { svg, glyphSVG, door, glyphs: G, W, H, PAD, aspect: (W + 2 * PAD) / (H + 2 * PAD) };
})();
