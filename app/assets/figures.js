// Line drawings for the exercises and the warm-up. Our own simple figures. Each value is the inside of an SVG with viewBox 0 0 160 100.
(function (root) {
  const FL = '<path d="M6 90H154" stroke-width="1.5" opacity=".5"/>';
  const f1 = (n) => Math.round(n * 10) / 10;
  // Circular arrow (clockwise, about 270 degrees) around (cx, cy) with a tiny arrowhead.
  function arc(cx, cy, r) {
    const d = Math.PI / 180, a0 = -50 * d, a1 = 220 * d;
    const sx = cx + r * Math.cos(a0), sy = cy + r * Math.sin(a0);
    const ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1);
    const tx = -Math.sin(a1), ty = Math.cos(a1); // direction of travel at the end
    const h = (s) => { const c = Math.cos(s * 0.6), n = Math.sin(s * 0.6), bx = -tx, by = -ty;
      return [f1(ex + 4.5 * (bx * c - by * n)), f1(ey + 4.5 * (bx * n + by * c))]; };
    const p = h(1), q = h(-1);
    return `<path d="M${f1(sx)} ${f1(sy)}A${r} ${r} 0 1 1 ${f1(ex)} ${f1(ey)}M${p[0]} ${p[1]}L${f1(ex)} ${f1(ey)}L${q[0]} ${q[1]}" stroke-width="2"/>`;
  }
  const legs = (y) => `M80 ${y}L72 90M80 ${y}L88 90`;
  const FIG = {
    std: FL + '<path d="M20 87L112 54M112 54V90"/><circle cx="125" cy="50" r="6"/>',
    uneven: FL + '<path d="M18 87L104 48M104 48V80M104 48L130 90"/><circle cx="118" cy="42" r="6"/>' +
      '<rect x="92" y="80" width="24" height="10" stroke-width="2"/><path d="M92 83.3H116M92 86.7H116" stroke-width="1.5"/>',
    squat: FL + '<path d="M60 90H78M66 88L88 64L54 62L66 36L100 38"/><circle cx="70" cy="26" r="6"/>',
    bulg: FL + '<path d="M8 62H42M10 62V30M12 62V90M40 62V90" stroke-width="2"/>' +
      '<path d="M36 61L62 76L76 50L96 70V90H108M76 50V24M76 26L92 32"/><circle cx="76" cy="14" r="6"/>',
    neck: FL + '<circle cx="80" cy="28" r="6"/><path d="M80 34V64M80 38L68 50L66 64M80 38L92 50L94 64' + legs(64) +
      'M62 12H98M67 8L62 12L67 16M93 8L98 12L93 16" />',
    arms: FL + '<circle cx="80" cy="16" r="6"/><path d="M80 22V56M36 30H124' + legs(56) + '"/>' + arc(32, 30, 6) + arc(128, 30, 6),
    wrists: FL + '<circle cx="80" cy="16" r="6"/><path d="M80 22V56M80 28L62 46L79 41M80 28L98 46L81 41' + legs(56) + '"/>' + arc(80, 41, 7),
    hips: FL + '<circle cx="80" cy="16" r="6"/><path d="M80 22V54M80 28L60 42L69 54M80 28L100 42L91 54' + legs(54) + '"/>' + arc(80, 56, 20),
    knees: FL + '<circle cx="95" cy="27" r="6"/><path d="M64 90H82M72 89L80 70L66 52L89 36M89 36L81 68"/>' + arc(80, 70, 10),
    ankles: FL + '<path d="M28 10V90" stroke-width="1.5" opacity=".5"/><circle cx="60" cy="14" r="6"/>' +
      '<path d="M60 20V52M60 26L32 32M60 26L70 42M60 52V90M54 90H66M60 52L76 68L72 82L82 86"/>' + arc(72, 82, 6),
    halfsquat: FL + '<circle cx="64" cy="12" r="6"/><path d="M58 90H78M66 88L76 68L58 50L62 22L94 28"/>',
    walk: FL + '<circle cx="84" cy="14" r="6"/><path d="M80 52L82 24M80 52L94 70L104 88H112M80 52L70 72L56 84L50 88M82 28L96 40L106 34M82 28L70 40L62 48"/>'
  };
  function svg(k, cls) { const f = FIG[k]; return f ? `<svg class="${cls || 'fig'}" viewBox="0 0 160 100" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${f}</svg>` : ''; }
  const api = { FIG, svg };
  if (typeof module !== 'undefined') module.exports = api; else root.FIGS = api;
})(this);
