// 3D flair for worn armour: the same emblems, trim and silhouette extras as the icons (see flair.js), so a hero in Cinder armour
// has the flame crest and the flame on the chest. Called once from makeHuman after the plain armour is built.
import * as THREE from 'three';
import { flairInfo, emblemCanvas, capeGlyph } from './flair.js';

const TEX = {}, MATS = {};
const hexN = (s) => parseInt(s.slice(1), 16);
const accent = (c, glow = 0.35) => (MATS[c + glow] ||= new THREE.MeshStandardMaterial({ color: hexN(c), emissive: hexN(c), emissiveIntensity: glow, flatShading: true, metalness: 0.3, roughness: 0.5 }));
const emblem = (g, c, c2, w, x, y, z, ry = 0) => {
  const k = g + c + (c2 || ''); const tex = (TEX[k] ||= (() => { const t = new THREE.CanvasTexture(emblemCanvas(g, c, c2 || c)); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; })());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w), (MATS['e' + k] ||= new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.1 })));
  m.position.set(x, y, z); m.rotation.y = ry; return m;
};
const bx = (w, h, d, m, x, y, z) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); return me; };
const cone = (r, h, m, x, y, z, rz = 0, rx = 0) => { const me = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), m); me.position.set(x, y, z); me.rotation.z = rz; me.rotation.x = rx; return me; };

function helmTop(g, kind, c, c2) {
  const A = accent(c), B = accent(c2 || c), y = 1.47;
  if (kind === 'fin') g.add(bx(0.04, 0.2, 0.3, A, 0, y + 0.25, 0));
  else if (kind === 'flames') for (const [x, h, m] of [[-0.12, 0.2, A], [0, 0.3, B], [0.12, 0.2, A]]) g.add(cone(0.06, h, m, x, y + 0.2 + h / 2, 0));
  else if (kind === 'horns') for (const s of [-1, 1]) { g.add(cone(0.05, 0.34, A, s * 0.26, y + 0.22, 0, -s * 0.5)); }
  else if (kind === 'crown') for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; g.add(cone(0.045, 0.16, A, Math.cos(t) * 0.2, y + 0.22, Math.sin(t) * 0.2)); }
  else if (kind === 'spike') g.add(cone(0.06, 0.4, A, 0, y + 0.37, 0));
  else if (kind === 'starTop') { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), accent(c, 0.8)); s.position.set(0, y + 0.34, 0); g.add(s); }
  else if (kind === 'rays') for (let i = -2; i <= 2; i++) { const r = bx(0.025, 0.2, 0.025, A, i * 0.1, y + 0.28, 0); r.rotation.z = -i * 0.28; g.add(r); }
  else if (kind === 'wings') for (const s of [-1, 1]) { const w = bx(0.04, 0.26, 0.2, A, s * 0.27, y + 0.1, -0.02); w.rotation.z = -s * 0.6; g.add(w); const w2 = bx(0.04, 0.2, 0.16, B, s * 0.36, y + 0.2, -0.02); w2.rotation.z = -s * 0.9; g.add(w2); }
}
function outfitHelm(g, set, c) {
  const y = 1.47;
  if (set === 'chef') { g.add(bx(0.4, 0.06, 0.4, accent('#f8f6ee', 0.1), 0, y + 0.18, 0), (() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.28, 8), accent('#f8f6ee', 0.1)); m.position.set(0, y + 0.34, 0); return m; })()); }
  else if (set === 'lumberjack') g.add(cone(0.18, 0.3, accent('#4fa03a', 0.1), 0, y + 0.3, 0));
  else if (set === 'archer') { const f = bx(0.04, 0.3, 0.1, accent('#e8f0c8', 0.1), 0.18, y + 0.26, -0.04); f.rotation.z = -0.4; g.add(f); }
  else if (set === 'prospector') g.add((() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), accent('#ffe38a', 1)); m.position.set(0, y + 0.18, 0.2); return m; })());
  else if (set === 'pyro') g.add(cone(0.1, 0.32, accent('#ffb040', 0.8), 0, y + 0.3, 0));
  else if (set === 'harvester') { g.add(bx(0.48, 0.03, 0.48, accent('#e0c25a', 0.1), 0, y + 0.1, 0)); }
  else if (set === 'angler') { g.add(bx(0.42, 0.03, 0.2, accent('#2f70a0', 0.1), 0, y + 0.1, 0.24)); }
  else if (set === 'tailor') { g.add(bx(0.2, 0.06, 0.2, accent('#ffd0ff', 0.4), 0, y + 0.28, 0)); }
  else if (set === 'blacksmith') { g.add(bx(0.4, 0.05, 0.1, accent('#555', 0.1), 0, y + 0.12, 0.2)); }
}

export function addFlair3d(g, eq, parts) {
  // ---- cape: gold edge + the skill emblem on the back
  if (eq.back && eq.back.endsWith('_cape')) {
    const gold = accent('#e3b341', 0.25);
    g.add(bx(0.5, 0.04, 0.07, gold, 0, 0.5, -0.19), bx(0.04, 0.82, 0.07, gold, -0.23, 0.9, -0.19), bx(0.04, 0.82, 0.07, gold, 0.23, 0.9, -0.19));
    g.add(emblem(eq.back === 'maxed_cape' ? 'star' : capeGlyph(eq.back), eq.back === 'maxed_cape' ? '#fff2a0' : '#ffffff', '#ffd24d', 0.34, 0, 0.92, -0.225, Math.PI));
  }
  const info = (id) => (id ? flairInfo(id) : null);
  const H = info(eq.head), Bd = info(eq.body), Lg = info(eq.legs), Gl = info(eq.hands), Ft = info(eq.feet);
  // ---- head
  if (H) { const [gl, c, c2, top] = H.row; if (H.kind === 'metal' && top) helmTop(g, top, c, c2); if (H.kind === 'outfit') outfitHelm(g, H.set, c);
    if (H.kind === 'cloth') { g.add(cone(0.2, 0.42, accent(c, 0.05), 0, 1.47 + 0.4, 0), bx(0.5, 0.03, 0.5, accent(c, 0.1), 0, 1.47 + 0.16, 0)); }
    g.add(emblem(gl, c, c2, 0.15, 0, 1.55, 0.255)); }
  // ---- body: chest medallion, shoulder extras, hem trim
  if (Bd) { const [gl, c, c2] = Bd.row, ex = Bd.row[4], A = accent(c);
    if (Bd.kind === 'cloth') { g.add(bx(0.52, 0.04, 0.32, A, 0, 0.62, 0), bx(0.3, 0.04, 0.03, A, 0, 1.17, 0.16)); } else if (Bd.kind === 'hide') g.add(bx(0.52, 0.04, 0.32, A, 0, 0.63, 0));
    g.add(emblem(gl, c, c2, 0.32, 0, 0.92, 0.158));
    if (ex === 'pads') for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), A); m.position.set(s * 0.37, 1.25, 0); g.add(m); }
    else if (ex === 'spikes') for (const s of [-1, 1]) g.add(cone(0.06, 0.3, A, s * 0.38, 1.38, 0, -s * 0.35));
    else if (ex === 'wingtips') for (const s of [-1, 1]) { const w = bx(0.04, 0.34, 0.2, A, s * 0.42, 1.12, -0.05); w.rotation.z = -s * 0.4; g.add(w); }
    else if (Bd.kind === 'outfit' || Bd.kind === 'hide') for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), A); m.position.set(s * 0.38, 1.25, 0); g.add(m); } }
  // ---- legs: side stripes and a belt buckle
  if (Lg) { const [gl, c, c2] = Lg.row, A = accent(c); for (const s of [-1, 1]) g.add(bx(0.03, 0.4, 0.2, A, s * 0.225, 0.37, 0)); g.add(emblem(gl, c, c2, 0.12, 0, 0.6, 0.165)); if (Lg.kind === 'cloth') g.add(bx(0.5, 0.04, 0.3, A, 0, 0.15, 0)); }
  // ---- hands and feet
  if (Gl) { const A = accent(Gl.row[1]); for (const k of ['armL', 'armR']) if (parts[k]) { parts[k].add(bx(0.17, 0.045, 0.19, A, 0, -0.47, 0)); parts[k].add(emblem(Gl.row[0], Gl.row[1], Gl.row[2], 0.1, 0, -0.56, 0.082)); } }
  if (Ft) { const A = accent(Ft.row[1]); for (const k of ['legL', 'legR']) if (parts[k]) { parts[k].add(bx(0.25, 0.035, 0.33, A, 0, -0.43, 0.04)); parts[k].add(bx(0.22, 0.05, 0.08, A, 0, -0.51, 0.22)); } }
}
