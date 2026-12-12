// Custom pixel-art icons for every skill (plus a few guild signs), drawn in code at 24x24 and shown scaled up with crisp pixels.
// Shared by the game client and the website (14-Website copies this file). skillIcon(id) -> data: URL (cached).
const O = '#16100a';
const poly = (x, pts, fill, stroke = O) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = 1.3; x.strokeStyle = stroke; x.stroke(); };
const rect = (x, a, b, w, h, fill, stroke = O) => { x.fillStyle = fill; x.fillRect(a, b, w, h); if (stroke) { x.lineWidth = 1; x.strokeStyle = stroke; x.strokeRect(a + 0.5, b + 0.5, w - 1, h - 1); } };
const circ = (x, a, b, r, fill, stroke = O) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = fill; x.fill(); if (stroke) { x.lineWidth = 1.2; x.strokeStyle = stroke; x.stroke(); } };
const line = (x, a, b, c, d, col, w = 2) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.lineWidth = w; x.strokeStyle = col; x.stroke(); };
const ell = (x, a, b, rx, ry, fill, stroke = O) => { x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, 7); x.fillStyle = fill; x.fill(); if (stroke) { x.lineWidth = 1.2; x.strokeStyle = stroke; x.stroke(); } };
const S = '#c9ced6', S2 = '#8f96a3', W = '#8a5a2a', W2 = '#b8773a', G = '#e3b341';
export const SKILL_ICONS = {
  blade: (x) => { line(x, 6, 18, 18, 6, O, 5); line(x, 6, 18, 18, 6, S, 3); poly(x, [[17, 4], [20, 4], [20, 7], [18, 7]], S); line(x, 4, 14, 10, 20, O, 4); line(x, 4, 14, 10, 20, G, 2); line(x, 3, 21, 6, 18, W, 3); },
  might: (x) => { poly(x, [[5, 9], [17, 8], [20, 11], [19, 19], [8, 20], [5, 16]], '#e0a878'); for (const k of [8, 11, 14]) line(x, k, 9, k, 14, '#a8744a', 1); rect(x, 4, 17, 16, 4, '#c0392b'); line(x, 17, 11, 21, 9, '#e0a878', 3); },
  guard: (x) => { poly(x, [[4, 4], [20, 4], [20, 12], [12, 21], [4, 12]], '#3a6ad8'); poly(x, [[12, 4], [20, 4], [20, 12], [12, 21]], '#2a52b0', null); rect(x, 11, 6, 2, 11, G, null); rect(x, 7, 9, 10, 2, G, null); poly(x, [[4, 4], [20, 4], [20, 12], [12, 21], [4, 12]], 'rgba(0,0,0,0)'); },
  ranged: (x) => { x.beginPath(); x.arc(9, 12, 9, -1.2, 1.2); x.lineWidth = 3; x.strokeStyle = W; x.stroke(); line(x, 13.3, 4.5, 13.3, 19.5, '#e8e0cc', 1); line(x, 3, 12, 21, 12, S2, 2); poly(x, [[21, 12], [17, 9], [17, 15]], S); poly(x, [[3, 12], [6, 9], [6, 12]], '#c0392b'); },
  magic: (x) => { line(x, 5, 20, 15, 8, O, 5); line(x, 5, 20, 15, 8, W2, 3); circ(x, 17, 6, 4, '#a070f0'); circ(x, 16, 5, 1.3, '#fff', null); for (const [a, b] of [[21, 2], [22, 9], [11, 3]]) { line(x, a - 1.5, b, a + 1.5, b, '#fff0b0', 1); line(x, a, b - 1.5, a, b + 1.5, '#fff0b0', 1); } },
  vigor: (x) => { poly(x, [[12, 21], [3, 11], [3, 7], [7, 4], [12, 8], [17, 4], [21, 7], [21, 11]], '#d0342c'); circ(x, 8, 8, 1.6, '#ffb0a8', null); },
  prayer: (x) => { ell(x, 12, 5, 7, 2.5, 'rgba(0,0,0,0)', G); x.lineWidth = 2; x.strokeStyle = G; x.stroke(); poly(x, [[12, 8], [14, 13], [19, 13], [15, 16], [17, 21], [12, 18], [7, 21], [9, 16], [5, 13], [10, 13]], '#fff6d0'); },
  mining: (x) => { line(x, 5, 21, 17, 9, O, 5); line(x, 5, 21, 17, 9, W2, 3); x.beginPath(); x.moveTo(5, 8); x.quadraticCurveTo(14, 1, 22, 11); x.lineWidth = 6; x.strokeStyle = O; x.stroke(); x.lineWidth = 3.5; x.strokeStyle = S; x.stroke(); },
  woodcutting: (x) => { line(x, 6, 21, 15, 7, O, 5); line(x, 6, 21, 15, 7, W2, 3); poly(x, [[13, 3], [21, 6], [20, 12], [16, 12], [12, 9]], S); line(x, 17, 4, 20, 11, '#eef2f6', 1); },
  fishing: (x) => { ell(x, 11, 12, 8, 5, '#4a90d8'); poly(x, [[18, 12], [23, 7], [23, 17]], '#2f6fd0'); ell(x, 11, 14, 6, 2, '#bfe0ff', null); circ(x, 6, 11, 1.5, '#fff'); circ(x, 6, 11, 0.6, O, null); line(x, 10, 7, 12, 4, '#2f6fd0', 2); },
  smithing: (x) => { poly(x, [[3, 9], [21, 9], [19, 13], [15, 13], [15, 17], [18, 20], [6, 20], [9, 17], [9, 13], [5, 13]], '#4a4f5a'); rect(x, 3, 8, 18, 3, '#6a7080'); for (const [a, b] of [[19, 3], [22, 6], [16, 4]]) { line(x, a - 1.5, b, a + 1.5, b, '#ff9a2a', 1.5); line(x, a, b - 1.5, a, b + 1.5, '#ffd060', 1.5); } },
  cooking: (x) => { ell(x, 11, 15, 8, 5, '#3a3d44'); rect(x, 3, 10, 16, 4, '#4a4f5a'); line(x, 19, 11, 23, 8, '#3a3d44', 3); for (const k of [7, 11, 15]) { x.beginPath(); x.moveTo(k, 8); x.quadraticCurveTo(k + 2, 5, k, 2); x.lineWidth = 1.5; x.strokeStyle = '#e8eef4'; x.stroke(); } },
  firemaking: (x) => { poly(x, [[12, 2], [17, 9], [19, 15], [15, 20], [9, 20], [5, 15], [7, 9], [10, 11]], '#f0752a'); poly(x, [[12, 9], [15, 14], [14, 18], [10, 18], [9, 14]], '#ffd060', null); line(x, 3, 21, 21, 19, W, 3); line(x, 3, 19, 21, 21, W2, 3); },
  farming: (x) => { rect(x, 3, 17, 18, 5, '#6a4426'); line(x, 12, 17, 12, 8, '#2e7d32', 2); poly(x, [[12, 10], [5, 6], [4, 11], [10, 12]], '#4caf50'); poly(x, [[12, 8], [19, 3], [21, 8], [14, 11]], '#66c060'); },
  slayer: (x) => { ell(x, 12, 10, 8, 7, '#f2eee0'); rect(x, 8, 15, 8, 6, '#f2eee0'); circ(x, 8.5, 10, 2.3, O, null); circ(x, 15.5, 10, 2.3, O, null); poly(x, [[12, 12], [10.5, 15], [13.5, 15]], O, null); for (const k of [10, 12, 14]) line(x, k, 17, k, 20, O, 1); },
  fletching: (x) => { line(x, 3, 21, 19, 5, W2, 2); poly(x, [[22, 2], [16, 4], [20, 8]], S); poly(x, [[3, 21], [3, 15], [8, 16]], '#c0392b'); poly(x, [[5, 19], [5, 13], [10, 14]], '#e8e0cc'); poly(x, [[7, 17], [7, 11], [12, 12]], '#c0392b'); },
  crafting: (x) => { circ(x, 8, 15, 5, '#d070a0'); rect(x, 4, 12, 8, 6, '#d070a0'); line(x, 4, 14, 12, 14, '#f0a0c8', 1); line(x, 4, 17, 12, 17, '#a04878', 1); line(x, 11, 12, 21, 3, O, 3); line(x, 11, 12, 21, 3, S, 1.5); x.beginPath(); x.moveTo(12, 17); x.quadraticCurveTo(18, 22, 21, 15); x.lineWidth = 1.3; x.strokeStyle = '#d070a0'; x.stroke(); },
  runecrafting: (x) => { poly(x, [[12, 2], [20, 7], [19, 18], [12, 22], [5, 18], [4, 7]], '#8f96a3'); poly(x, [[12, 2], [20, 7], [19, 18], [12, 22]], '#6a7080', null); line(x, 12, 6, 12, 18, '#7ad8ff', 2); line(x, 8, 10, 16, 10, '#7ad8ff', 2); line(x, 8, 15, 16, 13, '#7ad8ff', 1.5); },
  adventurer: (x) => { line(x, 6, 22, 6, 3, W, 2); poly(x, [[7, 4], [21, 4], [18, 9], [21, 14], [7, 14]], '#c0392b'); poly(x, [[12, 6], [13.2, 8.6], [16, 9], [14, 10.6], [14.5, 13], [12, 11.5], [9.5, 13], [10, 10.6], [8, 9], [10.8, 8.6]], '#ffd24a', null); circ(x, 6, 3, 1.6, G); },
  cape: (x) => { poly(x, [[7, 3], [17, 3], [21, 20], [3, 20]], '#b52a2a'); poly(x, [[12, 3], [17, 3], [21, 20], [12, 20]], '#8f1f1f', null); circ(x, 12, 5, 2.2, G); line(x, 12, 8, 12, 19, '#d84a4a', 1); },
  // notification icons (Discord thumbnails)
  n_death: (x) => { ell(x, 12, 10, 8, 7.5, '#ece6d4'); rect(x, 8, 15, 8, 6, '#ece6d4'); ell(x, 8.8, 10.5, 2.3, 2.6, '#16100a', null); ell(x, 15.2, 10.5, 2.3, 2.6, '#16100a', null); poly(x, [[12, 13], [10.8, 15.2], [13.2, 15.2]], '#16100a', null); for (const k of [10, 12, 14]) line(x, k, 17, k, 20.5, '#16100a', 1); },
  n_slayer: (x) => { circ(x, 12, 12, 9, '#f2f2ee'); circ(x, 12, 12, 6.2, '#c0392b', null); circ(x, 12, 12, 3.4, '#f2f2ee', null); circ(x, 12, 12, 1.4, '#c0392b', null); line(x, 3, 3, 12, 12, O, 3); line(x, 3, 3, 12, 12, S, 1.4); poly(x, [[2, 6], [6, 2], [7, 7]], S2); },
  n_quest: (x) => { rect(x, 5, 3, 14, 18, '#e8d9a8'); line(x, 8, 8, 16, 8, '#8a5a2a', 1.4); line(x, 8, 11.5, 16, 11.5, '#8a5a2a', 1.4); line(x, 8, 15, 13, 15, '#8a5a2a', 1.4); circ(x, 16.5, 17, 3, '#c0392b'); line(x, 15.2, 17, 17.8, 17, '#f2f2ee', 1); line(x, 16.5, 15.7, 16.5, 18.3, '#f2f2ee', 1); },
  n_guild: (x) => { circ(x, 12, 12, 9.5, '#1f4f7a'); circ(x, 12, 12, 7.5, '#e8d9a8', null); poly(x, [[12, 4.5], [14, 12], [12, 19.5], [10, 12]], '#c0392b', null); poly(x, [[4.5, 12], [12, 10], [19.5, 12], [12, 14]], '#2a2a2a', null); circ(x, 12, 12, 1.6, G); },
};
export const SKILL_NAMES = { adventurer: 'Adventurer', cape: 'Capes' };
const HI = 4; // drawn as vectors at 4x (96px) so the icons stay crisp when scaled up
const cache = {};
export function skillIcon(id) {
  if (cache[id] !== undefined) return cache[id]; const f = SKILL_ICONS[id]; if (!f) return (cache[id] = '');
  const cv = document.createElement('canvas'); cv.width = cv.height = 24 * HI; const x = cv.getContext('2d'); x.scale(HI, HI); x.imageSmoothingEnabled = true; x.lineJoin = 'round'; x.lineCap = 'round'; f(x);
  return (cache[id] = cv.toDataURL());
}
