/* "Player" — custom lettering drawn for the launch film (original).
   Stroke-built geometric letters on a 0..160 cap grid (x-height 60..160), round caps.
   Details: the P's counter holds a play triangle; the a's stem carries a playhead dot; the y's tail runs out as a seek track. */
window.PLAYER_WORDMARK = (() => {
  const G = [
    { w: 120, d: ['M14 160 V14 H66 a42 42 0 0 1 0 84 H14'], tri: 'M44 36 L74 56 L44 76 Z' },  // P (+ play triangle in the counter)
    { w: 46, d: ['M23 6 V160'] },                                                              // l
    { w: 112, d: ['M54 72 a40 40 0 1 0 0.1 0', 'M94 64 V160'], dot: [94, 112] },               // a (+ playhead on the stem)
    { w: 112, d: ['M14 64 V112 a40 40 0 0 0 80 0 V64', 'M94 112 V178 a32 32 0 0 1 -32 32 H-190'] }, // y (tail becomes a seek track)
    { w: 110, d: ['M14 112 H94 a40 40 0 1 0 -11 28'] },                                        // e
    { w: 82, d: ['M14 160 V66', 'M14 108 a44 44 0 0 1 44 -44 H72'] },                          // r
  ];
  const total = G.reduce((a, g) => a + g.w, 0) + 22 * (G.length - 1);
  /* returns an <svg> string; each stroke path has class "ln" and pathLength=1 for draw-on animation */
  function svg({ stroke = '#F6FAFC', width = 26, accent = '#4FD1C5', person = '#ED8063', cls = '' } = {}) {
    let x = 0, out = '';
    G.forEach((g, i) => {
      out += `<g class="glyph" data-i="${i}" transform="translate(${x} 0)">` +
        g.d.map((d, j) => `<path class="ln" pathLength="1" d="${d}" fill="none" stroke="${i === 3 && j === 1 ? accent : stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
        (g.tri ? `<path class="tri" d="${g.tri}" fill="${accent}"/>` : '') +
        (g.dot ? `<circle class="dot" cx="${g.dot[0]}" cy="${g.dot[1]}" r="${width * .95}" fill="${person}"/>` : '') + '</g>';
      x += g.w + 22;
    });
    return `<svg class="wordmark ${cls}" viewBox="-200 -20 ${total + 220} 250" aria-label="Player">${out}</svg>`;
  }
  return { svg, total, glyphs: G.length };
})();
