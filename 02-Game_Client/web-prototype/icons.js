// Custom pixel-art tab icons (drawn in code, 24x24, shown scaled up with crisp pixels).
const O = '#16100a';
const mk = (draw) => { const cv = document.createElement('canvas'); cv.width = cv.height = 96; const x = cv.getContext('2d'); x.scale(4, 4); x.imageSmoothingEnabled = true; x.lineJoin = 'round'; x.lineCap = 'round'; draw(x); return cv.toDataURL(); };
const poly = (x, pts, fill, stroke = O) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = 1.4; x.strokeStyle = stroke; x.stroke(); };
const rect = (x, a, b, w, h, fill, stroke = O) => { x.fillStyle = fill; x.fillRect(a, b, w, h); if (stroke) { x.lineWidth = 1; x.strokeStyle = stroke; x.strokeRect(a + 0.5, b + 0.5, w - 1, h - 1); } };
const circ = (x, a, b, r, fill, stroke = O) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = fill; x.fill(); if (stroke) { x.lineWidth = 1.2; x.strokeStyle = stroke; x.stroke(); } };
const line = (x, a, b, c, d, col, w = 2) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.lineWidth = w; x.strokeStyle = col; x.stroke(); };
const dot = (x, a, b, col) => { x.fillStyle = col; x.fillRect(a, b, 1, 1); };

const DRAW = {
  inventory: (x) => { // backpack
    poly(x, [[6, 8], [7, 4], [17, 4], [18, 8], [20, 20], [4, 20]], '#b8773a'); poly(x, [[6, 8], [7, 4], [17, 4], [18, 8]], '#d29a5a');
    rect(x, 8, 13, 8, 6, '#8a5a36'); line(x, 8, 15, 16, 15, '#5a3a20', 1); rect(x, 10, 11, 4, 3, '#e3b341'); line(x, 7, 9, 5, 19, '#6a4426', 1); line(x, 17, 9, 19, 19, '#6a4426', 1);
    x.strokeStyle = O; x.lineWidth = 1.4; x.beginPath(); x.arc(12, 4, 3, Math.PI, 0); x.stroke(); },
  equipment: (x) => { // shield
    poly(x, [[4, 4], [12, 2], [20, 4], [19, 14], [12, 22], [5, 14]], '#8f96a3'); poly(x, [[12, 3], [19, 4.5], [18, 14], [12, 21]], '#aab1bd');
    poly(x, [[12, 6], [14, 11], [12, 18], [10, 11]], '#e3b341', '#7a5a14'); line(x, 7, 10, 17, 10, '#e3b341', 2); circ(x, 12, 10, 1.8, '#c0392b'); },
  skills: (x) => { // bar chart
    line(x, 3, 21, 21, 21, '#c9bfa5', 2); rect(x, 4, 13, 4, 8, '#4cae4c'); rect(x, 10, 7, 4, 14, '#e3b341'); rect(x, 16, 3, 4, 18, '#d6573a');
    dot(x, 5, 14, '#bff0bf'); dot(x, 11, 8, '#fff0b0'); dot(x, 17, 4, '#ffc0a8'); },
  map: (x) => { // folded map with an X
    poly(x, [[2, 5], [8, 3], [15, 5], [22, 3], [22, 19], [15, 21], [8, 19], [2, 21]], '#e8d9a8'); line(x, 8, 3.5, 8, 19.5, '#b79d5a', 1); line(x, 15, 5.5, 15, 21, '#b79d5a', 1);
    x.setLineDash([2, 2]); line(x, 4, 16, 10, 11, '#6a4426', 1); line(x, 10, 11, 17, 14, '#6a4426', 1); x.setLineDash([]); line(x, 16, 8, 20, 12, '#c0392b', 2); line(x, 20, 8, 16, 12, '#c0392b', 2); },
  bestiary: (x) => { // horned demon face
    poly(x, [[5, 10], [2, 2], [9, 6]], '#e8e0c8'); poly(x, [[19, 10], [22, 2], [15, 6]], '#e8e0c8');
    poly(x, [[5, 8], [12, 5], [19, 8], [20, 15], [16, 21], [8, 21], [4, 15]], '#b3382a'); poly(x, [[7, 11], [11, 13], [7, 14]], '#ffd24a', O); poly(x, [[17, 11], [13, 13], [17, 14]], '#ffd24a', O);
    dot(x, 8, 12, '#16100a'); dot(x, 16, 12, '#16100a'); rect(x, 8, 17, 8, 3, '#2a0c0a', O); for (const a of [9, 11, 13, 15]) dot(x, a, 17, '#fff'); },
  combat: (x) => { // crossed swords
    line(x, 4, 20, 18, 4, O, 4); line(x, 20, 20, 6, 4, O, 4); line(x, 4, 20, 18, 4, '#d9dde4', 2); line(x, 20, 20, 6, 4, '#aab1bd', 2);
    line(x, 6, 15, 9, 18, '#e3b341', 2); line(x, 18, 15, 15, 18, '#e3b341', 2); circ(x, 3, 21, 1.6, '#8a5a36'); circ(x, 21, 21, 1.6, '#8a5a36'); dot(x, 17, 5, '#fff'); dot(x, 7, 5, '#fff'); },
  magic: (x) => { // wand + sparkles
    line(x, 5, 20, 15, 10, O, 4); line(x, 5, 20, 15, 10, '#7a4fd0', 2); line(x, 5, 20, 8, 17, '#e3b341', 2);
    poly(x, [[17, 2], [18.6, 6.4], [23, 8], [18.6, 9.6], [17, 14], [15.4, 9.6], [11, 8], [15.4, 6.4]], '#ffe27a', '#8a6a14'); dot(x, 4, 6, '#c8b0ff'); dot(x, 3, 5, '#c8b0ff'); dot(x, 5, 5, '#c8b0ff'); dot(x, 3, 7, '#c8b0ff'); dot(x, 5, 7, '#c8b0ff'); dot(x, 20, 17, '#c8b0ff'); dot(x, 20, 16, '#c8b0ff'); dot(x, 20, 18, '#c8b0ff'); },
  journal: (x) => { // scroll
    rect(x, 5, 4, 14, 16, '#eadfbf'); for (const y of [8, 11, 14]) line(x, 8, y, 16, y, '#8a7a52', 1); circ(x, 12, 17, 1.2, '#c0392b', null);
    rect(x, 3, 2, 18, 4, '#b8773a'); rect(x, 3, 18, 18, 4, '#b8773a'); line(x, 4, 3, 20, 3, '#d29a5a', 1); line(x, 4, 19, 20, 19, '#d29a5a', 1); },
  settings: (x) => { x.fillStyle = '#e3b341'; for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4; x.fillRect(Math.round(12 + Math.cos(t) * 8.5 - 2), Math.round(12 + Math.sin(t) * 8.5 - 2), 4, 4); } circ(x, 12, 12, 7, '#b8773a'); circ(x, 12, 3, 3, '#2a251c'); },
  admin: (x) => { poly(x, [[3, 18], [3, 7], [8, 12], [12, 4], [16, 12], [21, 7], [21, 18]], '#e3b341'); rect(x, 3, 18, 18, 3, '#b8773a'); rect(x, 11, 11, 3, 3, '#c0392b'); circ(x, 3, 6, 1.5, '#fff0b0', O); circ(x, 12, 3, 1.5, '#fff0b0', O); circ(x, 21, 6, 1.5, '#fff0b0', O); },
};
DRAW.mod = (x) => { poly(x, [[3, 18], [3, 7], [8, 12], [12, 4], [16, 12], [21, 7], [21, 18]], '#c9ced6'); rect(x, 3, 18, 18, 3, '#7d8591'); rect(x, 11, 11, 3, 3, '#3b82c4'); circ(x, 3, 6, 1.5, '#ffffff', O); circ(x, 12, 3, 1.5, '#ffffff', O); circ(x, 21, 6, 1.5, '#ffffff', O); };
export const TAB_NAMES = { inventory: 'Pack', equipment: 'Gear', skills: 'Skills', map: 'World map', bestiary: 'Bestiary', combat: 'Combat', magic: 'Magic', journal: 'Accomplishments', settings: 'Config', admin: 'Admin', mod: 'Mod' };
const cache = {}; export const tabIcon = (id) => (cache[id] ||= mk(DRAW[id]));
// the grid, row by row
export const GRID = ['inventory', 'equipment', 'skills', 'map', 'bestiary', 'combat', 'magic', 'journal', 'settings', 'admin'];
