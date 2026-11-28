// Adventurers' Guild rank insignia (ranks 1-50), drawn with the canvas. Loosely based on military rank symbols:
// chevrons and rockers (Initiation, Recognition), bars and oak leaves (Mastery), stars and eagles (Ascendancy), crowns (Transcendence).
// rankIcon(n) -> data URL (64x64). The website uses this same file.
const OUT = '#16100a', SIL = '#d5dde8', SILD = '#8793a3', BRZ = '#cf8c46', BRZD = '#7d4d20', GLD = '#f6cb3c', GLDD = '#a97a10', GRN = '#7cc26a';
const TIER_RIM = ['#c9d2dd', '#6fb3ff', '#d9954a', '#b58cff', '#ffd24d'], TIER_BG = ['#2b323c', '#1f3350', '#3a2c1e', '#32224d', '#4a3a12'];
const CACHE = {};
export function rankIcon(n) {
  n = Math.max(1, Math.min(50, Math.floor(n))); if (CACHE[n]) return CACHE[n];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.lineJoin = 'round'; x.lineCap = 'round';
  const tier = Math.floor((n - 1) / 10), k = (n - 1) % 10;
  // plate
  x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fillStyle = TIER_BG[tier]; x.fill(); x.lineWidth = 3; x.strokeStyle = TIER_RIM[tier]; x.stroke(); x.lineWidth = 1; x.strokeStyle = OUT; x.beginPath(); x.arc(32, 32, 31.5, 0, 7); x.stroke();
  const fillP = (pts, col, edge = OUT) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = col; x.fill(); x.lineWidth = 1.6; x.strokeStyle = edge; x.stroke(); };
  const ln = (pts, col, w) => { for (const [ww, c] of [[w + 3, OUT], [w, col]]) { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.lineWidth = ww; x.strokeStyle = c; x.stroke(); } };
  const circ = (a, b, r, col) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 1.5; x.strokeStyle = OUT; x.stroke(); };
  const star = (cx, cy, r, col) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } fillP(p, col); };
  const chev = (y, col, w = 5, hw = 18) => ln([[32 - hw, y + 10], [32, y], [32 + hw, y + 10]], col, w);
  const chevs = (c, col, y0 = 9, step = 7) => { for (let i = 0; i < c; i++) chev(y0 + i * step, col); };
  const rocker = (y, col, hw = 18) => { x.beginPath(); x.moveTo(32 - hw, y); x.quadraticCurveTo(32, y + 12, 32 + hw, y); for (const [ww, c] of [[7, OUT], [4, col]]) { x.lineWidth = ww; x.strokeStyle = c; x.stroke(); } };
  const bar = (cx, y, w, h, col, edge) => { fillP([[cx - w / 2, y], [cx + w / 2, y], [cx + w / 2, y + h], [cx - w / 2, y + h]], col, edge || OUT); };
  const shield = (cx, cy, s, col, col2) => { fillP([[cx - 10 * s, cy - 11 * s], [cx + 10 * s, cy - 11 * s], [cx + 10 * s, cy + 2 * s], [cx, cy + 13 * s], [cx - 10 * s, cy + 2 * s]], col); if (col2) fillP([[cx - 5 * s, cy - 7 * s], [cx + 5 * s, cy - 7 * s], [cx + 5 * s, cy + 1 * s], [cx, cy + 8 * s], [cx - 5 * s, cy + 1 * s]], col2); };
  const swords = (cx, cy, s, col) => { for (const d of [-1, 1]) { ln([[cx - d * 13 * s, cy - 12 * s], [cx + d * 11 * s, cy + 11 * s]], col, 3); ln([[cx + d * 6 * s, cy + 3 * s], [cx + d * 14 * s, cy + 1 * s]], GLDD, 2.5); } };
  const wreath = (col, full = true, cy = 33, r = 19) => { const nn = full ? 9 : 6; for (const d of [-1, 1]) for (let i = 0; i < nn; i++) { const th = 0.55 + i * (full ? 0.27 : 0.2), px = 32 + d * r * Math.sin(th), py = cy - r * Math.cos(th); x.save(); x.translate(px, py); x.rotate(d * th + Math.PI / 2 * 0); x.beginPath(); x.ellipse(0, 0, 2.6, 4.8, 0, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 1; x.strokeStyle = OUT; x.stroke(); x.restore(); } };
  const wings = (cy, col) => { for (const d of [-1, 1]) fillP([[32 + d * 3, cy + 2], [32 + d * 14, cy - 8], [32 + d * 24, cy - 6], [32 + d * 19, cy - 1], [32 + d * 25, cy + 3], [32 + d * 17, cy + 5], [32 + d * 19, cy + 10], [32 + d * 8, cy + 6]], col); };
  const crescent = (cx, cy, r, col) => { x.beginPath(); x.arc(cx, cy, r, 0.5, 5.8); x.arc(cx + r * 0.45, cy - r * 0.1, r * 0.8, 5.5, 0.7, true); x.closePath(); x.fillStyle = col; x.fill(); x.lineWidth = 1.4; x.strokeStyle = OUT; x.stroke(); };
  const compass = (cx, cy, r) => { circ(cx, cy, r, SIL); fillP([[cx, cy - r + 1], [cx + 2, cy], [cx, cy + r - 1], [cx - 2, cy]], '#c0392b'); fillP([[cx - r + 1, cy], [cx, cy - 2], [cx + r - 1, cy], [cx, cy + 2]], SILD); };
  const gem = (cx, cy, r, col, hi = '#ffffff') => { fillP([[cx, cy - r], [cx + r * 0.8, cy - r * 0.2], [cx, cy + r], [cx - r * 0.8, cy - r * 0.2]], col); ln([[cx - r * 0.5, cy - r * 0.2], [cx, cy - r * 0.55]], hi, 1.4); };
  const trails = (cx, cy) => { for (const d of [-1, 1]) { x.setLineDash([3, 3]); ln([[cx - d * 12, cy - 8], [cx + d * 12, cy + 8]], SIL, 2); x.setLineDash([]); } circ(cx, cy, 2.5, SIL); };
  const oak = (cx, cy, s, col, dk) => { x.save(); x.translate(cx, cy); x.scale(s, s); const lobe = [[0, -17], [11, -14], [9, -9], [17, -5], [11, 0], [16, 7], [6, 8], [0, 14], [-6, 8], [-16, 7], [-11, 0], [-17, -5], [-9, -9], [-11, -14]]; fillP(lobe, col); ln([[0, -12], [0, 14]], dk, 1.4); ln([[0, 14], [0, 19]], dk, 2); x.restore(); };
  const eagle = (cx, cy, s, col, dk) => { x.save(); x.translate(cx, cy); x.scale(s, s); for (const d of [-1, 1]) { fillP([[d * 3, -2], [d * 14, -13], [d * 25, -10], [d * 21, -4], [d * 27, 1], [d * 19, 3], [d * 21, 9], [d * 8, 6]], col); ln([[d * 6, -1], [d * 22, -7]], dk, 1.3); } fillP([[-6, 14], [-10, 22], [-3, 20], [0, 24], [3, 20], [10, 22], [6, 14]], dk); fillP([[-5, -4], [5, -4], [7, 8], [0, 17], [-7, 8]], col); circ(0, -9, 4.4, col); fillP([[3, -9], [9, -7], [3, -6]], GLD); circ(1.8, -10, 0.9, OUT); x.restore(); };
  const crown = (cx, y, w, col, dk, gems = true) => { const h = w * 0.55; fillP([[cx - w / 2, y + h], [cx - w / 2 - 2, y], [cx - w / 4, y + h * 0.45], [cx, y - h * 0.3], [cx + w / 4, y + h * 0.45], [cx + w / 2 + 2, y], [cx + w / 2, y + h]], col); bar(cx, y + h - 1, w + 1, 5, dk); if (gems) { circ(cx, y - h * 0.3, 1.6, '#e24b4b'); circ(cx - w / 2 - 2, y, 1.4, '#5fa8ff'); circ(cx + w / 2 + 2, y, 1.4, '#5fa8ff'); } };
  const stars = (c, r, col, cy = 32) => { const pos = { 1: [[32, cy]], 2: [[22, cy], [42, cy]], 3: [[32, cy - 8], [20, cy + 8], [44, cy + 8]], 5: [[32, cy - 12], [18, cy - 2], [46, cy - 2], [23, cy + 12], [41, cy + 12]] }[c]; pos.forEach(([a, b]) => star(a, b, r, col)); };
  const runes = (cy) => { for (const [a, b] of [[16, 0], [26, 1], [38, 2], [48, 0]]) ln([[a, cy + (b ? 0 : 2)], [a + 2, cy - 6], [a + 4, cy + 2], [a + (b === 2 ? -1 : 3), cy - 2]], GLD, 1.6); };
  // ---- the 50 designs ----
  if (tier === 0) {
    if (k === 0) shield(32, 32, 1.5, SIL, SILD);
    else if (k <= 3) chevs(k, SIL, k === 1 ? 20 : k === 2 ? 17 : 12);
    else { chevs(3, SIL, 8);
      if (k === 4) bar(32, 42, 38, 6, SIL); else if (k === 5) rocker(38, SIL); else if (k === 6) trails(32, 46); else if (k === 7) compass(32, 47, 9); else if (k === 8) gem(32, 48, 9, '#cfe9ff');
      else { star(32, 36, 7, SIL); rocker(40, SIL, 17); rocker(47, SIL, 17); } }
  } else if (tier === 1) {
    if (k <= 5) { if (k === 5) { shield(32, 24, 1.1, SIL, SILD); swords(32, 28, 0.8, SIL); rocker(42, SIL); } else { chevs(2, SIL, 8, 8);
        if (k === 0) swords(32, 42, 0.9, SIL); else if (k === 1) wings(44, SIL); else if (k === 2) crescent(32, 45, 8, SIL); else if (k === 3) { star(22, 45, 6, SIL); star(42, 45, 6, SIL); } else shield(32, 45, 0.85, SIL, SILD); } }
    else if (k === 6) { chev(6, SIL, 4); chev(14, SIL, 4); star(32, 34, 13, SIL); chev(46, SIL, 4); }
    else if (k === 7) { wreath(SIL); star(32, 33, 13, SIL); }
    else if (k === 8) { wreath(SIL); swords(32, 35, 0.9, SIL); star(32, 28, 10, SIL); }
    else { wreath(SIL); shield(32, 36, 1.35, SIL, SILD); star(32, 22, 11, SIL); }
  } else if (tier === 2) {
    if (k <= 2) for (let i = 0; i <= k; i++) bar(32, 36 - (k * 11) / 2 + i * 11 - 5, 40, 8, BRZ, BRZD);
    else if (k <= 5) { const nb = k === 3 ? 1 : 2; for (let i = 0; i < nb; i++) { const yy = (nb === 1 ? 26 : 18) + i * 17; bar(32, yy, 40, 11, SILD, OUT); bar(32, yy + 3, 34, 5, SIL, SIL); } if (k === 5) { bar(32, 40, 40, 6, SIL); swords(32, 28, 0.9, SIL); } }
    else if (k === 6) oak(32, 31, 1.4, SIL, SILD);
    else if (k === 7) oak(32, 31, 1.4, GLD, GLDD);
    else if (k === 8) { oak(32, 33, 1.25, GLD, GLDD); star(32, 18, 7, GLD); }
    else { oak(32, 31, 1.3, GLD, GLDD); swords(32, 31, 0.9, SIL); star(32, 12, 5, GLD); star(16, 46, 5, GLD); star(48, 46, 5, GLD); }
  } else if (tier === 3) {
    const gold = k >= 6, c = gold ? GLD : SIL, d = gold ? GLDD : SILD;
    if (k < 3) stars(k + 1, 11, SIL, 32);
    else { if (k === 8) wreath(GLD); eagle(32, 34, k === 8 ? 0.85 : 1, c, d);
      if (k === 4 || k === 6) star(32, 52, 6, c); else if (k === 5) stars(3, 5, c, 50); else if (k === 7) { star(20, 52, 5, c); star(44, 52, 5, c); } else if (k === 8) stars(3, 5, GLD, 52); else if (k === 9) { shield(32, 46, 0.7, GLD, GLDD); stars(5, 4, GLD, 14); } }
  } else {
    if (k === 0) { crown(32, 28, 30, GLD, GLDD); star(32, 14, 7, GLD); }
    else if (k === 1) { crown(32, 28, 30, GLD, GLDD); star(20, 14, 6, GLD); star(44, 14, 6, GLD); }
    else if (k === 2) { crown(32, 24, 30, GLD, GLDD); gem(32, 46, 11, '#7de0ff'); }
    else if (k === 3) { crown(32, 22, 30, GLD, GLDD); crescent(20, 46, 8, SIL); circ(44, 46, 6, GLD); for (let a = 0; a < 8; a++) ln([[44 + Math.cos(a * 0.785) * 8, 46 + Math.sin(a * 0.785) * 8], [44 + Math.cos(a * 0.785) * 10.5, 46 + Math.sin(a * 0.785) * 10.5]], GLD, 1.4); }
    else if (k === 4) { eagle(32, 38, 1, GLD, GLDD); crown(32, 8, 20, GLD, GLDD); }
    else if (k === 5) { wreath(GRN); eagle(32, 38, 0.8, GLD, GLDD); crown(32, 10, 18, GLD, GLDD); }
    else if (k === 6) { eagle(32, 40, 0.9, GLD, GLDD); crown(32, 8, 18, GLD, GLDD); stars(5, 3.5, GLD, 50); }
    else if (k === 7) { wings(34, '#bfe4ff'); crown(32, 22, 26, GLD, GLDD); gem(32, 44, 8, '#e24b4b'); gem(16, 46, 5, '#5fa8ff'); gem(48, 46, 5, '#5fa8ff'); }
    else if (k === 8) { wreath('#9be7ff'); eagle(32, 40, 0.75, GLD, GLDD); crown(32, 8, 18, GLD, GLDD); runes(54); }
    else { wreath(GLD); eagle(32, 36, 0.75, GLD, GLDD); crown(32, 6, 24, GLD, GLDD); stars(5, 3.2, GLD, 52); gem(32, 34, 5, '#7de0ff'); }
  }
  return (CACHE[n] = cv.toDataURL());
}
export const rankName = (R, level) => R.ranks[Math.max(1, Math.min(R.ranks.length, level)) - 1];
