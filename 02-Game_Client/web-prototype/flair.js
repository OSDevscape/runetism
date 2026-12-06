// Flair for armour, outfit and cape icons: every set gets its own emblem, trim colour and silhouette extras,
// so you can say "that is the Cinder helm, it has the flame on it" at a glance. Drawn on top of the base 24x24 icon.
const T = {
  // ---- metal melee sets: [emblem, accent, accent2, helm top, body extra]
  bronze: ['rivets', '#ffd89a', '#b8773a', 'none', 'none'],
  iron: ['cross', '#e8edf5', '#8f96a3', 'fin', 'pads'],
  steel: ['diamond', '#6fd0ff', '#d7e3ee', 'fin', 'pads'],
  cinder: ['flame', '#ff8a30', '#ffd060', 'flames', 'spikes'],
  gloom: ['moon', '#b58cff', '#3a2a58', 'horns', 'pads'],
  emberite: ['gem', '#ff3b3b', '#ffb0a0', 'crown', 'spikes'],
  voidsteel: ['swirl', '#c05cff', '#1a1030', 'spike', 'pads'],
  starsteel: ['star', '#fff2a0', '#5a7aa8', 'starTop', 'pads'],
  dawnsteel: ['sun', '#ffe08a', '#ff9a40', 'rays', 'spikes'],
  aether: ['wings', '#8ff0ff', '#ffffff', 'wings', 'wingtips'],
  // ---- ranged hide sets
  leather: ['stitch', '#d9b27a', '#5a3a1e'], studded: ['studs', '#dfe4ea', '#444'],
  steel_hide: ['claw', '#9fb0b8'], cinder_hide: ['claw', '#9fd060'], gloom_hide: ['claw', '#b58cff'], emberite_hide: ['claw', '#ff7a3a'],
  voidsteel_hide: ['claw', '#c05cff'], starsteel_hide: ['claw', '#fff2a0'], dawnsteel_hide: ['claw', '#ffe08a'], aether_hide: ['claw', '#8ff0ff'],
  // ---- magic cloth sets
  linen: ['stitch', '#fff4d6'], wool: ['curl', '#ffffff'], cotton: ['flower', '#ff9ac8'], spidersilk: ['web', '#ffffff'], wraithcloth: ['wisp', '#9ff0d0'],
  emberweave: ['flame', '#ffb040'], frostsilk: ['snow', '#e8fbff'], stormsilk: ['bolt', '#fff070'], duskweave: ['moon', '#ffd0a0'], starweave: ['star', '#7a5ad0'],
  // ---- skilling outfits
  lumberjack: ['leaf', '#c8f08a'], prospector: ['pick', '#ffd24d'], angler: ['fish', '#d8f4ff'], blacksmith: ['anvil', '#ffb060'], chef: ['spoon', '#d9402e'],
  pyro: ['flame', '#ffe060'], harvester: ['wheat', '#ffe38a'], archer: ['arrow', '#e8f0c8'], tailor: ['spool', '#ffd0ff'],
};
const CAPE = { blade: 'sword', might: 'fist', guard: 'shield', ranged: 'bow', magic: 'star', vigor: 'heart', prayer: 'halo', mining: 'pick', woodcutting: 'leaf', fishing: 'fish', smithing: 'anvil', cooking: 'flame', firemaking: 'flame', farming: 'wheat', slayer: 'skull', fletching: 'arrow', crafting: 'spool', runecrafting: 'rune' };

export function setOf(id) {
  if (id.endsWith('_cape')) return null;
  const m = id.match(/^(.*?)_hide_(coif|vambraces|boots|legs|body)$/); if (m) return { set: m[1] + '_hide', piece: m[2], kind: 'hide' };
  const k = id.match(/^(.*?)_(helm|body|legs|boots|gauntlets|hat|gloves|slippers|robe_top|robe_bottom|coif|vambraces)$/); if (!k || !T[k[1]]) return null;
  return { set: k[1], piece: k[2], kind: ['linen', 'wool', 'cotton', 'spidersilk', 'wraithcloth', 'emberweave', 'frostsilk', 'stormsilk', 'duskweave', 'starweave'].includes(k[1]) ? 'cloth' : ['leather', 'studded'].includes(k[1]) ? 'hide' : T[k[1]].length > 3 ? 'metal' : 'outfit' };
}

function glyph(g, cx, cy, s, c, c2, bg, a) {
  const { poly, circ, line, x } = a, P = (pts, col) => poly(pts.map(([u, v]) => [cx + u * s, cy + v * s]), col), L = (u, v, u2, v2, col, w = 1) => line(cx + u * s, cy + v * s, cx + u2 * s, cy + v2 * s, col, w);
  switch (g) {
    case 'rivets': for (const [u, v] of [[-1, -.6], [1, -.6], [-1, .8], [1, .8]]) circ(cx + u * s, cy + v * s, Math.max(.8, s * .35), c); break;
    case 'cross': L(0, -1, 0, 1, c, 2); L(-1, -.2, 1, -.2, c, 2); break;
    case 'diamond': P([[0, -1.2], [1, 0], [0, 1.2], [-1, 0]], c); P([[0, -1.2], [1, 0], [0, 0]], c2 || '#fff'); break;
    case 'flame': P([[0, -1.3], [.9, .2], [.5, 1.1], [-.5, 1.1], [-.9, .2], [-.2, -.2]], c); P([[0, .1], [.4, 1], [-.4, 1]], c2 || '#ffd060'); break;
    case 'moon': circ(cx, cy, s, c); circ(cx + s * .55, cy - s * .15, s * .8, bg); break;
    case 'gem': P([[-1, -.4], [-.5, -1], [.5, -1], [1, -.4], [0, 1.2]], c); P([[-.5, -1], [.5, -1], [.2, -.3], [-.2, -.3]], c2 || '#fff'); break;
    case 'swirl': circ(cx, cy, s, c); circ(cx, cy, s * .6, c2 || '#000'); circ(cx, cy, s * .25, c); break;
    case 'star': P([[0, -1.3], [.35, -.4], [1.3, -.3], [.55, .3], [.8, 1.2], [0, .7], [-.8, 1.2], [-.55, .3], [-1.3, -.3], [-.35, -.4]], c); break;
    case 'sun': for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; L(Math.cos(t) * .8, Math.sin(t) * .8, Math.cos(t) * 1.4, Math.sin(t) * 1.4, c, 1); } circ(cx, cy, s * .6, c2 || c); break;
    case 'wings': P([[0, .3], [-1.6, -1], [-1.3, .2], [-.6, .5]], c); P([[0, .3], [1.6, -1], [1.3, .2], [.6, .5]], c); circ(cx, cy + s * .2, s * .35, c2 || '#fff'); break;
    case 'claw': for (const o of [-.9, 0, .9]) L(o - .3, -1, o + .3, 1, c, 1); break;
    case 'stitch': for (const o of [-1.2, -.4, .4, 1.2]) L(o, -.3, o, .3, c, 1); L(-1.4, 0, 1.4, 0, c, 1); break;
    case 'studs': for (const [u, v] of [[-1, -.5], [0, .5], [1, -.5]]) circ(cx + u * s, cy + v * s, Math.max(.7, s * .3), c); break;
    case 'curl': circ(cx - s * .5, cy, s * .55, c); circ(cx + s * .5, cy, s * .55, c); circ(cx, cy - s * .5, s * .55, c); break;
    case 'flower': for (const [u, v] of [[0, -.8], [.8, 0], [0, .8], [-.8, 0]]) circ(cx + u * s, cy + v * s, s * .5, c); circ(cx, cy, s * .4, '#ffe060'); break;
    case 'web': L(-1.2, 0, 1.2, 0, c); L(0, -1.2, 0, 1.2, c); L(-.9, -.9, .9, .9, c); L(.9, -.9, -.9, .9, c); circ(cx, cy, s * .7, 'rgba(255,255,255,0.25)'); break;
    case 'wisp': P([[0, -1.3], [.8, 0], [.5, 1.2], [0, .6], [-.5, 1.2], [-.8, 0]], c); circ(cx - s * .25, cy - s * .1, s * .15, '#0a2a2a'); circ(cx + s * .25, cy - s * .1, s * .15, '#0a2a2a'); break;
    case 'snow': L(0, -1.2, 0, 1.2, c); L(-1.1, -.6, 1.1, .6, c); L(1.1, -.6, -1.1, .6, c); break;
    case 'bolt': P([[.3, -1.3], [-.8, .2], [0, .2], [-.3, 1.3], [.9, -.3], [.1, -.3]], c); break;
    case 'leaf': P([[-1.2, 1], [-.6, -.8], [.8, -1.2], [1.1, .2], [-.2, 1.1]], c); L(-1, 1, .6, -.6, c2 || '#2a5a1a'); break;
    case 'pick': L(-.6, 1.2, .6, -.6, '#a47443', 2); P([[-1.5, -.6], [0, -1.3], [1.5, -.6], [1.2, -.2], [0, -.7], [-1.2, -.2]], c); break;
    case 'fish': P([[-1.2, 0], [-.3, -.8], [.8, -.5], [1.3, 0], [.8, .5], [-.3, .8]], c); P([[1.1, 0], [1.7, -.7], [1.7, .7]], c); circ(cx - s * .6, cy - s * .1, s * .15, '#16100a'); break;
    case 'anvil': P([[-1.4, -.6], [1.4, -.6], [.8, .1], [.8, .6], [1.1, 1.1], [-1.1, 1.1], [-.8, .6], [-.8, .1]], c); break;
    case 'spoon': circ(cx, cy - s * .5, s * .6, c); L(0, .1, 0, 1.3, c, 1); break;
    case 'wheat': L(0, 1.3, 0, -1, '#a8832a'); for (const v of [-.9, -.2, .5]) { P([[0, v], [-.8, v - .5], [-.5, v + .2]], c); P([[0, v], [.8, v - .5], [.5, v + .2]], c); } break;
    case 'arrow': L(-1.2, 1.2, 1, -1, '#c9a878', 1); P([[1.4, -1.4], [1.4, .2], [-.2, -1.4]], c); L(-1.2, 1.2, -.6, 1.4, '#e8e0c8'); break;
    case 'spool': P([[-1, -1.2], [1, -1.2], [1, -.7], [-1, -.7]], '#a47443'); P([[-1, .7], [1, .7], [1, 1.2], [-1, 1.2]], '#a47443'); P([[-.7, -.7], [.7, -.7], [.7, .7], [-.7, .7]], c); break;
    case 'sword': L(-.9, 1, 1, -1, '#dfe6ee', 2); L(-1.2, .3, .1, 1.2, '#7a5230', 1); break;
    case 'fist': P([[-1, -.8], [1, -.8], [1, .6], [.4, 1.1], [-1, 1.1]], c); for (const o of [-.6, 0, .6]) L(o, -.8, o, -.2, '#00000066'); break;
    case 'shield': P([[-1, -1], [1, -1], [1, .3], [0, 1.3], [-1, .3]], c); L(0, -.8, 0, 1, '#ffffff88'); break;
    case 'bow': a.x.beginPath(); a.x.arc(cx - s * .5, cy, s * 1.3, -1, 1); a.x.lineWidth = 2; a.x.strokeStyle = c; a.x.stroke(); L(.3, -1.1, .3, 1.1, '#e8e0c8'); break;
    case 'heart': circ(cx - s * .5, cy - s * .3, s * .6, c); circ(cx + s * .5, cy - s * .3, s * .6, c); P([[-1.1, 0], [1.1, 0], [0, 1.3]], c); break;
    case 'halo': a.x.beginPath(); a.x.arc(cx, cy, s * 1.1, 0, 7); a.x.lineWidth = 2; a.x.strokeStyle = '#ffe38a'; a.x.stroke(); circ(cx, cy, s * .35, '#fff'); break;
    case 'skull': circ(cx, cy - s * .2, s * 1, c); P([[-.5, .5], [.5, .5], [.4, 1.2], [-.4, 1.2]], c); circ(cx - s * .4, cy - s * .2, s * .25, '#16100a'); circ(cx + s * .4, cy - s * .2, s * .25, '#16100a'); break;
    case 'rune': P([[0, -1.3], [1, 0], [0, 1.3], [-1, 0]], c); L(0, -.6, 0, .6, '#6a4bc0'); L(-.4, 0, .4, 0, '#6a4bc0'); break;
  }
}

// a dark medallion with a bright ring, so the emblem reads even at 24 pixels
function badge(g, cx, cy, r, c, c2, bg, a) {
  a.circ(cx, cy, r, '#1c1620'); a.x.beginPath(); a.x.arc(cx, cy, r - 0.7, 0, 7); a.x.lineWidth = 1; a.x.strokeStyle = c; a.x.stroke();
  glyph(g, cx, cy, r * 0.74, c, c2 || c, '#1c1620', a);
}
// helm tops (silhouette extras above/beside the dome)
function top(kind, c, c2, a) {
  const { poly, line } = a;
  if (kind === 'fin') poly([[12, 1], [14, 5], [10, 5]], c);
  else if (kind === 'flames') { poly([[8, 1], [10, 5], [6, 5]], c); poly([[12, 0], [14, 5], [10, 5]], c2); poly([[16, 1], [18, 5], [14, 5]], c); }
  else if (kind === 'horns') { poly([[5, 9], [2, 2], [8, 6]], c); poly([[19, 9], [22, 2], [16, 6]], c); }
  else if (kind === 'crown') { for (const o of [7, 10.5, 14]) poly([[o, 5], [o + 1.5, 1], [o + 3, 5]], c); }
  else if (kind === 'spike') poly([[11, 0], [13, 0], [14, 5], [10, 5]], c);
  else if (kind === 'starTop') glyph('star', 12, 2.6, 2, c, c2, null, a);
  else if (kind === 'rays') { for (const o of [-6, -3, 0, 3, 6]) line(12 + o, 5, 12 + o * 1.4, 1, c, 1); }
  else if (kind === 'wings') { poly([[4, 12], [0, 6], [6, 8]], c); poly([[20, 12], [24, 6], [18, 8]], c); }
}

export function drawFlair(id, a, shade, hexNum) {
  const { poly, circ, line } = a;
  // ---- capes
  if (id.endsWith('_cape')) {
    const sk = id.replace(/_cape$/, '');
    line(3.5, 19.5, 20.5, 19.5, '#e3b341', 1); line(7, 3.5, 3.5, 19.5, '#e3b341', 1); line(17, 3.5, 20.5, 19.5, '#e3b341', 1); // gold hem and edges
    if (sk === 'maxed') { glyph('star', 12, 12.5, 4, '#fff2a0', null, null, a); for (const [u, v] of [[8, 16], [16, 16], [7, 9], [17, 9]]) glyph('star', u, v, 1.3, '#ffffff', null, null, a); }
    else { badge(CAPE[sk] || 'star', 12, 12.5, 5, '#ffffff', '#ffd24d', '#555', a); }
    return true;
  }
  const s = setOf(id); if (!s) return false; const row = T[s.set], [g, c, c2] = row, p = s.piece;
  const bg = a.mcol || '#888';
  if (s.kind === 'metal' || s.kind === 'outfit') {
    const big = s.kind === 'outfit' ? 3.2 : 2.7;
    if (p === 'helm') { if (s.kind === 'metal') top(row[3], c, c2, a); else if (s.set === 'chef') { poly([[6, 5], [18, 5], [18, 2], [14, 0], [10, 0], [6, 2]], '#f8f6ee'); line(7, 4, 17, 4, '#d8d4c4', 1); } else if (s.set === 'lumberjack') { poly([[8, 5], [16, 5], [12, 0]], '#c8f08a'); } else if (s.set === 'archer') { poly([[15, 5], [19, 0], [18, 6]], '#e8f0c8'); } else if (s.set === 'prospector') { circ(12, 4, 2, '#ffd24d'); } else if (s.set === 'pyro') { poly([[9, 5], [12, 0], [15, 5]], '#ffb040'); } badge(g, 12, 10.5, 3.3, c, c2, bg, a); }
    else if (p === 'body') {
      const ex = row[4]; if (ex === 'pads') { circ(4.5, 8, 2.4, c); circ(19.5, 8, 2.4, c); } else if (ex === 'spikes') { poly([[2, 7], [0, 3], [5, 6]], c); poly([[22, 7], [24, 3], [19, 6]], c); } else if (ex === 'wingtips') { poly([[3, 8], [0, 14], [5, 12]], c); poly([[21, 8], [24, 14], [19, 12]], c); }
      if (s.kind === 'outfit') { line(8, 18, 16, 18, c, 1); circ(4.5, 8, 2, c); circ(19.5, 8, 2, c); }
      badge(g, 12, 13.5, 5.2, c, c2, bg, a); line(8, 19.5, 16, 19.5, c, 1); }
    else if (p === 'legs') { line(7, 8, 6.5, 20, c, 1); line(17, 8, 17.5, 20, c, 1); poly([[10, 3], [14, 3], [14, 6.5], [10, 6.5]], c); badge(g, 12, 4.8, 2.1, c, c2, bg, a); }
    else if (p === 'gauntlets') { line(5, 19, 19, 19, c, 2); badge(g, 11.5, 15.5, 2.7, c, c2, bg, a); for (const o of [6, 11, 16]) circ(o, 5, .9, c); }
    else if (p === 'boots') { line(6, 6.2, 14, 6.2, c, 1); poly([[15, 19], [21, 18.5], [21, 21], [15, 21]], c); badge(g, 10, 12, 2.6, c, c2, bg, a); }
    return true;
  }
  if (s.kind === 'cloth') {
    const cc = c;
    if (p === 'hat') { line(7, 15.5, 17, 15.5, cc, 2); badge(g, 12, 10.5, 3, cc, null, bg, a); circ(12, 3, 1.4, cc); }
    else if (p === 'robe_top') { line(8, 5, 16, 5, cc, 1); line(2.5, 10, 6, 13.5, cc, 1); line(21.5, 10, 18, 13.5, cc, 1); badge(g, 12, 13.5, 5, cc, null, bg, a); line(6.5, 20, 17.5, 20, cc, 1); }
    else if (p === 'robe_bottom') { line(4, 18.5, 20, 18.5, cc, 2); for (const o of [6, 12, 18]) glyph(g, o, 20, .9, cc, null, bg, a); badge(g, 12, 11, 4, cc, null, bg, a); }
    else if (p === 'gloves') { line(5, 9.5, 10, 9.5, cc, 1); line(14, 9.5, 19, 9.5, cc, 1); badge(g, 7.5, 15, 2.5, cc, null, bg, a); badge(g, 16.5, 15, 2.5, cc, null, bg, a); }
    else if (p === 'slippers') { line(3, 17.5, 10, 17.5, cc, 1); line(13, 17.5, 20, 17.5, cc, 1); badge(g, 6.5, 14.5, 2.5, cc, null, bg, a); badge(g, 16.5, 14.5, 2.5, cc, null, bg, a); }
    return true;
  }
  if (s.kind === 'hide') {
    if (p === 'coif') { line(8, 5.5, 16, 5.5, c, 1); badge(g, 12, 10, 3, c, c2, bg, a); }
    else if (p === 'body') { line(6, 19, 18, 19, c, 1); circ(4.5, 8, 1.6, c); circ(19.5, 8, 1.6, c); badge(g, 12, 13.5, 5, c, c2, bg, a); }
    else if (p === 'legs') { line(7, 8, 6.5, 20, c, 1); line(17, 8, 17.5, 20, c, 1); badge(g, 12, 6, 2.6, c, c2, bg, a); }
    else if (p === 'vambraces') { line(4, 18, 10, 18, c, 1); line(14, 18, 20, 18, c, 1); badge(g, 7, 13, 2.6, c, c2, bg, a); badge(g, 17, 13, 2.6, c, c2, bg, a); }
    else if (p === 'boots') { line(5, 7.5, 11, 7.5, c, 1); badge(g, 8, 12.5, 2.6, c, c2, bg, a); poly([[15, 19], [20, 18.5], [20, 21], [15, 21]], c); }
    return true;
  }
  return false;
}

// ---- shared with the 3D models (flair3d.js) ----
export const flairInfo = (id) => { const s = setOf(id); return s ? { ...s, row: T[s.set] } : null; };
export const capeGlyph = (id) => CAPE[id.replace(/_cape$/, '')] || 'star';
// the same medallion as the icons, drawn on a small canvas to use as a texture
export function emblemCanvas(g, c, c2, px = 64) {
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const x = cv.getContext('2d'); x.scale(px / 24, px / 24);
  const poly = (pts, fill) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = 0.8; x.strokeStyle = '#16100a'; x.stroke(); };
  const circ = (a, b, r, fill) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = fill; x.fill(); x.lineWidth = 0.8; x.strokeStyle = '#16100a'; x.stroke(); };
  const line = (a, b, c2_, d, col, w = 2) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c2_, d); x.lineWidth = w + 1.4; x.strokeStyle = '#16100a'; x.stroke(); x.lineWidth = w; x.strokeStyle = col; x.stroke(); };
  badge(g, 12, 12, 10.5, c, c2, '#1c1620', { x, poly, circ, line });
  return cv;
}
