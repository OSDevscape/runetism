import * as THREE from 'three';
import { skillIcon } from './skillicons.js?v=3';
import { drawFlair } from './flair.js';
import { buildModel } from './monster_models.js?v=1';
import { addFlair3d } from './flair3d.js';
import { NEW_METAL, NEW_ORE, NEW_TREE, NEW_GEM, NEW_ENCH_GEM, COMBO_COL, NEW_CROP, SEED_TO_CROP, NEW_ROCK, MON_ART, CLOTH_COL, HIDE_COL, HIDE_ARMOR, FISH_COL, DISH_COL, capeColour, CAPE_COL } from './content.js?v=4';

// Procedural low-poly art: everything is flat-shaded, hand-tuned and generated in code (no external assets).
export const flat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0, flatShading: true, ...o });
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); return me; };
const ball = (r, m, x = 0, y = 0, z = 0, detail = 1) => { const me = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), m); me.position.set(x, y, z); return me; };
export const dim = (n, f) => (Math.min(255, ((n >> 16) & 255) * f | 0) << 16) | (Math.min(255, ((n >> 8) & 255) * f | 0) << 8) | Math.min(255, (n & 255) * f | 0);
export const METAL = { lumberjack: 0x4f8a3a, prospector: 0x7a6a60, angler: 0x3a8ac0, blacksmith: 0xc0502a, chef: 0xf0ece0, pyro: 0xe8702a, harvester: 0x8ab03a, archer: 0x2f7a4a, tailor: 0xb04aa0, bronze: 0xb8773a, iron: 0x8f96a3, wardens: 0x9b6cf0, leather: 0x8a5a36, studded: 0x6a5a48, gold: 0xe3b341, ...NEW_METAL, ...CLOTH_COL };
export const metalOf = (id) => { if (id.includes('_hide_')) return HIDE_ARMOR[id.split('_')[0]] ?? 0x8a5a36; for (const k in METAL) if (id.startsWith(k)) return METAL[k]; return 0x9a9a9a; };
const metalMat = (id) => flat(metalOf(id), { metalness: 0.35, roughness: 0.6 });

// ---------------------------------------------------------------- terrain
const TILE_COL = { '.': 0x5f9a3c, ',': 0xb09a6c, '^': 0x7d8043, f: 0x6e665c, '~': 0x3a6f9a, '#': 0x575149, h: 0x6a6a5c, v: 0x07070a, _: 0xd9c078, s: 0xe6eef2, a: 0x4b4640, l: 0xff5a14, j: 0x2e7a3a, m: 0x6d7048, b: 0x4f6038, r: 0x8a8378, q: 0x2a2150, g: 0x9a7448, k: 0xa8322c, u: 0x2e4f8f, A: 0x9fcdee, W: 0x1f5f9f, E: 0x6a4a28, F: 0x5a1a10, N: 0x2f6b34, C: 0x2a1c58 , X: 0x8a7410, Z: 0x8a3f12 };
const TILE_H = { '.': 0, ',': 0, '^': 0.9, f: 0, '~': -0.5, '#': 0, h: 0, v: 0, _: 0, s: 0, a: 0, l: -0.25, j: 0, m: 0, b: -0.05, r: 0.8, q: 0, g: 0, k: 0, u: 0, A: 0, W: 0, E: 0, F: 0, N: 0, C: 0, X: 0, Z: 0 };

// Rune Realm decorations: one themed look per rune (pillars + crystals everywhere, plus clouds / pools / boulders / braziers / trees / stars)
function makeDecor(g, p, anim) {
  if (p.face) g.rotation.y = { e: Math.PI / 2, w: -Math.PI / 2, n: Math.PI, s: 0 }[p.face] || 0;
  const col = p.col ?? 0xc27ae0, glow = flat(col, { emissive: col, emissiveIntensity: 1.1 }), rr = rnd(hash(p.x + ',' + p.y)), stone = flat(0x6a6478);
  const bob = (o, y0, amp = 0.12, sp = 1.5) => anim.push((t) => { o.position.y = y0 + Math.sin(t * sp + p.x * 0.7 + p.y) * amp; });
  if (p.style === 'pillar') {
    g.add(box(0.8, 0.25, 0.8, stone, 0, 0.12, 0), box(0.5, 2.0, 0.5, flat(0x8a859a), 0, 1.25, 0), box(0.74, 0.2, 0.74, stone, 0, 2.35, 0));
    const r = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), glow); r.position.y = 2.85; g.add(r); anim.push((t) => { r.rotation.y = t * 1.2; r.position.y = 2.85 + Math.sin(t * 1.6 + p.x) * 0.1; });
    g.add(box(0.52, 0.08, 0.04, glow, 0, 1.5, 0.27), box(0.04, 0.5, 0.04, glow, 0, 1.3, 0.27));
  } else if (p.style === 'crystal') {
    for (let i = 0; i < 4; i++) { const h = 0.6 + rr() * 0.9, c = new THREE.Mesh(new THREE.ConeGeometry(0.16 + rr() * 0.08, h, 5), glow); c.position.set((rr() - 0.5) * 0.7, h / 2, (rr() - 0.5) * 0.7); c.rotation.set((rr() - 0.5) * 0.4, rr() * 3, (rr() - 0.5) * 0.4); g.add(c); }
  } else if (p.style === 'cloud') {
    const grp = new THREE.Group(); for (let i = 0; i < 5; i++) grp.add(ball(0.3 + rr() * 0.2, flat(0xf2f8ff, { emissive: col, emissiveIntensity: 0.25 }), (i - 2) * 0.35, rr() * 0.2, (rr() - 0.5) * 0.4, 1)); grp.position.y = 1.3; g.add(grp); bob(grp, 1.3, 0.18, 1.1);
  } else if (p.style === 'pool') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.35, 12), stone)).position.y = 0.17;
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 12), flat(col, { emissive: col, emissiveIntensity: 0.6 })); w.position.y = 0.36; g.add(w);
    const d = ball(0.14, glow, 0, 0.9, 0, 0); g.add(d); bob(d, 0.9, 0.25, 2);
  } else if (p.style === 'boulder') {
    const b = ball(0.8, flat(0x6a5436), 0, 0.55, 0, 1); b.scale.set(1, 0.8, 0.9); g.add(b); g.add(ball(0.12, glow, 0.35, 0.95, 0.2, 0), ball(0.1, glow, -0.3, 0.8, 0.4, 0));
  } else if (p.style === 'brazier') {
    g.add(box(0.1, 0.7, 0.1, stone, -0.25, 0.35, 0), box(0.1, 0.7, 0.1, stone, 0.25, 0.35, 0)); const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.3, 0.3, 8), flat(0x3a3640)); bowl.position.y = 0.8; g.add(bowl);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 6), p.col === undefined ? flat(0xff9a2a, { emissive: 0xff7a00, emissiveIntensity: 1.2 }) : glow); f.position.y = 1.35; g.add(f); anim.push((t) => { f.scale.set(1 + Math.sin(t * 9 + p.x) * 0.12, 1 + Math.sin(t * 13 + p.y) * 0.2, 1); });
  } else if (p.style === 'tree') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.3, 6), flat(0x5a3d22))).position.y = 0.65;
    for (const [x, y, z, r] of [[0, 1.7, 0, 0.7], [0.45, 1.4, 0.1, 0.45], [-0.4, 1.45, -0.1, 0.5]]) g.add(ball(r, flat(0x3fa04a, { emissive: col, emissiveIntensity: 0.3 }), x, y, z, 1));
    for (let i = 0; i < 3; i++) g.add(ball(0.06, glow, (rr() - 0.5) * 1.1, 1.2 + rr() * 0.8, (rr() - 0.5) * 1.1, 0));
  } else if (p.style === 'flame') { // chaos: three whirling little flames
    const fl = [0, 1, 2].map((k) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 5), glow); g.add(f); return f; });
    anim.push((t) => { fl.forEach((f, k) => { const a = t * 1.8 + k * 2.09; f.position.set(Math.cos(a) * 0.45, 0.9 + Math.sin(t * 3 + k) * 0.15, Math.sin(a) * 0.45); f.scale.set(1, 1 + Math.sin(t * 9 + k) * 0.25, 1); }); });
    g.add(box(0.7, 0.2, 0.7, stone, 0, 0.1, 0));
  } else if (p.style === 'spike') { // wrath: a ring of jagged spikes
    for (let k = 0; k < 6; k++) { const h = 0.9 + rr() * 0.9, c = new THREE.Mesh(new THREE.ConeGeometry(0.15, h, 4), glow); const a = k / 6 * Math.PI * 2; c.position.set(Math.cos(a) * 0.5, h / 2, Math.sin(a) * 0.5); c.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); g.add(c); }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), glow); core.position.y = 1.0; g.add(core); anim.push((t) => { core.rotation.y = t * 2; });
  } else if (p.style === 'star') {
    const s0 = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), glow); s0.position.y = 1.4; g.add(s0); const mini = [0, 1, 2].map(() => { const m = ball(0.07, glow, 0, 0, 0, 0); g.add(m); return m; });
    anim.push((t) => { s0.rotation.y = t * 1.1; s0.rotation.x = t * 0.7; mini.forEach((m, k) => { const a = t * 1.6 + k * 2.1; m.position.set(Math.cos(a) * 0.7, 1.4 + Math.sin(a * 1.3) * 0.3, Math.sin(a) * 0.7); }); });
  } else if (p.style === 'bookshelf') { // a tall shelf of books, front facing p.face
    const wd = flat(0x5a3a1e), wd2 = flat(0x7a5230); g.add(box(0.95, 1.9, 0.4, wd, 0, 0.95, 0), box(0.85, 0.06, 0.34, wd2, 0, 0.6, 0.02), box(0.85, 0.06, 0.34, wd2, 0, 1.2, 0.02), box(0.85, 0.06, 0.34, wd2, 0, 1.75, 0.02));
    const cols = [0xb03a2c, 0x3a6fb0, 0x3f8a4a, 0xd9b04a, 0x7a4aa0, 0xc27a3a]; for (const y0 of [0.1, 0.66, 1.26]) for (let i = 0; i < 7; i++) { const h = 0.34 + rr() * 0.2; g.add(box(0.1, h, 0.26, flat(cols[Math.floor(rr() * cols.length)]), -0.36 + i * 0.12, y0 + h / 2 + 0.05, 0.12)); }
  } else if (p.style === 'table') {
    g.add(box(1.0, 0.1, 0.7, flat(0x8a5a2e), 0, 0.72, 0)); for (const [a, b] of [[-0.42, -0.28], [0.42, -0.28], [-0.42, 0.28], [0.42, 0.28]]) g.add(box(0.09, 0.7, 0.09, flat(0x5a3a1e), a, 0.35, b));
    g.add(box(0.4, 0.02, 0.3, flat(0xf2eee0), -0.15, 0.78, 0.05), box(0.12, 0.2, 0.12, flat(0xd9b04a), 0.28, 0.87, -0.1)); const fl = ball(0.07, glow, 0.28, 1.02, -0.1, 0); g.add(fl); bob(fl, 1.02, 0.02, 4);
  } else if (p.style === 'stool') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.08, 8), flat(0x8a5a2e))).position.y = 0.46; for (const a of [0, 2.1, 4.2]) g.add(box(0.06, 0.45, 0.06, flat(0x5a3a1e), Math.cos(a) * 0.14, 0.22, Math.sin(a) * 0.14));
  } else if (p.style === 'rack') { // a weapon and tool rack
    g.add(box(1.2, 0.08, 0.1, flat(0x5a3a1e), 0, 0.5, 0), box(1.2, 0.08, 0.1, flat(0x5a3a1e), 0, 1.5, 0), box(0.1, 1.6, 0.1, flat(0x5a3a1e), -0.58, 0.8, 0), box(0.1, 1.6, 0.1, flat(0x5a3a1e), 0.58, 0.8, 0));
    for (let i = 0; i < 4; i++) { const tcol = [0xc9ced6, 0xb8773a, 0xc9ced6, 0x8f96a3][i], x0 = -0.42 + i * 0.28; g.add(box(0.06, 1.3, 0.05, flat(0x7a5230), x0, 1.0, 0.06), box(i % 2 ? 0.26 : 0.18, 0.2, 0.05, flat(tcol), x0 + (i % 2 ? 0.1 : 0), 1.58, 0.06)); }
  } else if (p.style === 'plant') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.4, 8), flat(0xa0522d)); pot.position.y = 0.2; g.add(pot);
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, lf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.8, 5), flat(i % 2 ? 0x3fa04a : 0x2f8a3a)); lf.position.set(Math.cos(a) * 0.2, 0.8, Math.sin(a) * 0.2); lf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(lf); }
    g.add(ball(0.1, flat(0xe86a8a), 0.1, 1.2, 0.05, 0));
  } else if (p.style === 'statue') { // a hero in stone on a plinth
    const st = flat(0xa7a39a); g.add(box(0.8, 0.5, 0.8, flat(0x6d6a63), 0, 0.25, 0), box(0.45, 0.9, 0.3, st, 0, 0.95, 0), ball(0.2, st, 0, 1.6, 0, 0), box(0.12, 0.8, 0.12, st, -0.3, 1.0, 0), box(0.1, 1.1, 0.06, flat(0xc9ced6), 0.34, 1.15, 0.05), box(0.3, 0.06, 0.1, flat(0xe3b341), 0.34, 0.8, 0.05));
  } else if (p.style === 'sack') {
    for (const [a, b, r2] of [[0, 0, 0.36], [0.4, 0.15, 0.28], [-0.35, 0.2, 0.26]]) { const sk = ball(r2, flat(0xc9b27a), a, r2 * 0.9, b, 0); sk.scale.set(1, 1.1, 1); g.add(sk); g.add(ball(0.08, flat(0x7a5230), a, r2 * 1.9, b, 0)); }
  } else if (p.style === 'logpile') {
    for (const [a, y0] of [[-0.3, 0.17], [0, 0.17], [0.3, 0.17], [-0.15, 0.45], [0.15, 0.45], [0, 0.72]]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.9, 8), flat(0x8a5a2b)); lg.rotation.z = Math.PI / 2; lg.position.set(0, y0, a * 1.1); g.add(lg); g.add(new THREE.Mesh(new THREE.CircleGeometry(0.13, 8), flat(0xd6b07a))).position.set(0.46, y0, a * 1.1); g.children[g.children.length - 1].rotation.y = Math.PI / 2; }
  } else if (p.style === 'orepile') {
    for (const [a, b, r2, c2] of [[0, 0, 0.4, 0x7b746c], [0.35, 0.2, 0.28, 0xb0583a], [-0.3, 0.2, 0.3, 0xdfe6ee], [0.05, -0.25, 0.26, 0xe3b341]]) { const o = ball(r2, flat(c2), a, r2 * 0.7, b, 0); o.scale.set(1, 0.75, 1); g.add(o); }
  } else if (p.style === 'chopblock') { // woodcutting: a chopping stump with an axe stuck in it
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.55, 10), flat(0x8a5a2b)); sp.position.y = 0.28; g.add(sp); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 10), flat(0xd9b987))).position.y = 0.56;
    const h = box(0.06, 0.8, 0.06, flat(0x7a5230), 0.1, 0.95, 0); h.rotation.z = -0.35; g.add(h); const hd = box(0.32, 0.2, 0.05, flat(0xc9ced6, { metalness: 0.5 }), 0.0, 1.28, 0); hd.rotation.z = -0.35; g.add(hd);
  } else if (p.style === 'cart') { // mining: a mine cart heaped with ore
    g.add(box(1.0, 0.45, 0.7, flat(0x5a4a3a), 0, 0.5, 0), box(1.06, 0.08, 0.76, flat(0x3a3d44), 0, 0.76, 0)); for (const [x, z] of [[-0.35, -0.38], [0.35, -0.38], [-0.35, 0.38], [0.35, 0.38]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 8), flat(0x2a2a2e)); w.rotation.x = Math.PI / 2; w.position.set(x, 0.17, z); g.add(w); }
    for (const [x, z, r, c] of [[-0.2, 0, 0.2, 0xb0583a], [0.2, 0.05, 0.22, 0xdfe6ee], [0, -0.1, 0.18, 0xe3b341], [0.05, 0.15, 0.16, 0x7b746c]]) g.add(ball(r, flat(c), x, 0.85, z, 0));
  } else if (p.style === 'net') { // fishing: a net hung between two posts, with floats
    g.add(box(0.1, 1.9, 0.1, flat(0x5a3a1e), -0.7, 0.95, 0), box(0.1, 1.9, 0.1, flat(0x5a3a1e), 0.7, 0.95, 0), box(1.5, 0.06, 0.06, flat(0x5a3a1e), 0, 1.85, 0));
    for (let i = 0; i < 5; i++) g.add(box(0.015, 1.1, 0.015, flat(0xcfe0e8), -0.55 + i * 0.275, 1.3, 0.02)); for (let j = 0; j < 4; j++) g.add(box(1.3, 0.015, 0.015, flat(0xcfe0e8), 0, 0.85 + j * 0.28, 0.02));
    for (let i = 0; i < 4; i++) g.add(ball(0.07, flat(i % 2 ? 0xe03a2a : 0xf2f2f2), -0.5 + i * 0.33, 1.78, 0.04, 0));
  } else if (p.style === 'boat') { // fishing: a little rowing boat
    g.add(box(1.5, 0.12, 0.7, flat(0x7a5230), 0, 0.25, 0), box(1.5, 0.35, 0.08, flat(0x8a5a2b), 0, 0.42, 0.35), box(1.5, 0.35, 0.08, flat(0x8a5a2b), 0, 0.42, -0.35), box(0.08, 0.35, 0.7, flat(0x8a5a2b), 0.75, 0.42, 0), box(0.08, 0.35, 0.7, flat(0x8a5a2b), -0.75, 0.42, 0), box(0.1, 0.05, 0.6, flat(0x6a4426), 0, 0.5, 0));
    const oar = box(0.05, 0.05, 1.3, flat(0xb8925a), 0.2, 0.6, 0); oar.rotation.y = 0.5; g.add(oar);
  } else if (p.style === 'cauldron') { // cooking: a big pot over a little fire, with steam
    for (const a of [0, 2.1, 4.2]) g.add(box(0.1, 0.4, 0.1, flat(0x3a3640), Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4));
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.55, 10), flat(0x2a2a30, { metalness: 0.4 })); pot.position.y = 0.72; g.add(pot); const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 10), flat(0xc27a3a)); soup.position.y = 0.97; g.add(soup);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 5), flat(0xff8a2a, { emissive: 0xff6a00, emissiveIntensity: 1.2 })); fl.position.y = 0.25; g.add(fl); anim.push((t) => { fl.scale.set(1, 1 + Math.sin(t * 11 + p.x) * 0.25, 1); });
    for (let k = 0; k < 3; k++) { const s = ball(0.1, flat(0xf2f2f2, { emissive: 0xffffff, emissiveIntensity: 0.15 }), 0, 1.1, 0, 0); g.add(s); anim.push((t) => { const u = ((t * 0.6 + k / 3) % 1); s.position.set(Math.sin(u * 6 + k) * 0.12, 1.1 + u * 0.8, 0); s.scale.setScalar(1 - u * 0.6); }); }
  } else if (p.style === 'campfire') { // firemaking: a ring of stones, logs and a lively flame
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; g.add(ball(0.13, flat(0x6a645c), Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55, 0)); }
    for (const r of [0, 1.05, 2.1]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 6), flat(0x4a3220)); lg.rotation.z = Math.PI / 2; lg.rotation.y = r; lg.position.y = 0.14; g.add(lg); }
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 6), flat(0xff7a1a, { emissive: 0xff5a00, emissiveIntensity: 1.3 })); f1.position.y = 0.6; g.add(f1); const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 6), flat(0xffd36a, { emissive: 0xffc030, emissiveIntensity: 1.3 })); f2.position.y = 0.5; g.add(f2);
    anim.push((t) => { f1.scale.set(1 + Math.sin(t * 9 + p.x) * 0.12, 1 + Math.sin(t * 13 + p.y) * 0.2, 1); f2.scale.set(1, 1 + Math.sin(t * 15 + p.x) * 0.25, 1); });
  } else if (p.style === 'trough') { // smithing: a water trough for cooling hot metal
    g.add(box(1.2, 0.4, 0.55, flat(0x6a4426), 0, 0.3, 0), box(1.05, 0.04, 0.4, flat(0x3a6f9a), 0, 0.5, 0)); const bar = box(0.7, 0.05, 0.08, flat(0xff7a3a, { emissive: 0xff4a1a, emissiveIntensity: 0.8 }), 0.1, 0.56, 0); bar.rotation.y = 0.3; g.add(bar);
  } else if (p.style === 'planter') { // farming: a raised bed with crops
    g.add(box(1.3, 0.3, 0.8, flat(0x7a5230), 0, 0.15, 0), box(1.15, 0.05, 0.65, flat(0x4a3220), 0, 0.31, 0));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 5), flat(j ? 0x4fb04a : 0x3a9a3a)); c.position.set(-0.45 + i * 0.3, 0.55, -0.2 + j * 0.4); g.add(c); if ((i + j) % 3 === 0) g.add(ball(0.07, flat(0xe0562a), -0.45 + i * 0.3, 0.38, -0.2 + j * 0.4, 0)); }
  } else if (p.style === 'scarecrow') {
    g.add(box(0.08, 1.6, 0.08, flat(0x7a5230), 0, 0.8, 0), box(1.0, 0.07, 0.07, flat(0x7a5230), 0, 1.25, 0), box(0.4, 0.5, 0.2, flat(0xb08a4a), 0, 1.1, 0), ball(0.2, flat(0xd9c078), 0, 1.6, 0, 0), box(0.5, 0.06, 0.5, flat(0x5a3a1e), 0, 1.8, 0), box(0.28, 0.2, 0.28, flat(0x5a3a1e), 0, 1.9, 0));
  } else if (p.style === 'target') { // fletching: an archery target with arrows
    g.add(box(0.1, 1.2, 0.1, flat(0x5a3a1e), -0.35, 0.6, -0.1), box(0.1, 1.2, 0.1, flat(0x5a3a1e), 0.35, 0.6, -0.1)); for (const [r, c] of [[0.6, 0xf2eee0], [0.45, 0x2a2a30], [0.32, 0x3a6fb0], [0.2, 0xd03a2a], [0.08, 0xe3b341]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 14), flat(c)); d.rotation.x = Math.PI / 2; d.position.set(0, 1.35 - (0.6 - r) * 0.0, 0 + (0.6 - r) * 0.04); g.add(d); }
    for (const [x, y] of [[0.1, 1.45], [-0.15, 1.3], [0.05, 1.28]]) { const ar = box(0.025, 0.025, 0.5, flat(0x8a5a2b), x, y, 0.28); g.add(ar); g.add(box(0.1, 0.02, 0.1, flat(0xd9c078), x, y, 0.5)); }
  } else if (p.style === 'clothrolls') { // crafting: bolts of cloth on a stand
    g.add(box(1.3, 0.08, 0.5, flat(0x5a3a1e), 0, 0.5, 0), box(0.08, 0.5, 0.5, flat(0x5a3a1e), -0.6, 0.25, 0), box(0.08, 0.5, 0.5, flat(0x5a3a1e), 0.6, 0.25, 0));
    [0xb03a8a, 0x3a6fb0, 0xe3b341, 0x3f8a4a, 0xd9d4c8].forEach((c, i) => { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.45, 8), flat(c)); r.rotation.x = Math.PI / 2; r.position.set(-0.45 + i * 0.22, 0.7 + (i % 2) * 0.1, 0); g.add(r); });
  } else if (p.style === 'mannequin') { // crafting: a tailor's dummy in a little robe
    g.add(box(0.06, 0.9, 0.06, flat(0x5a3a1e), 0, 0.45, 0), box(0.5, 0.6, 0.28, flat(0x8a5aa8), 0, 1.2, 0), ball(0.14, flat(0xd9c8a8), 0, 1.65, 0, 0), box(0.6, 0.06, 0.4, flat(0x5a3a1e), 0, 0.04, 0));
  } else if (p.style === 'trophy') { // slayers: a monster head on a plaque
    g.add(box(0.8, 0.8, 0.08, flat(0x5a3a1e), 0, 1.6, 0), ball(0.26, flat(0xe8e0cc), 0, 1.6, 0.14, 0), box(0.07, 0.07, 0.07, flat(0x1a1a1a), -0.1, 1.65, 0.36), box(0.07, 0.07, 0.07, flat(0x1a1a1a), 0.1, 1.65, 0.36));
    for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.35, 5), flat(0xd9c8a0)); h.position.set(sx * 0.25, 1.9, 0.14); h.rotation.z = -sx * 0.5; g.add(h); }
  } else if (p.style === 'capestand') { // the hall of capes: a stand with a cape on it
    g.add(box(0.06, 1.3, 0.06, flat(0x5a3a1e), 0, 0.65, 0), box(0.6, 0.06, 0.06, flat(0x5a3a1e), 0, 1.3, 0), box(0.5, 0.9, 0.04, flat(p.col ?? 0xc0392b), 0, 0.82, 0.05), box(0.5, 0.06, 0.05, flat(0xe3b341), 0, 1.28, 0.05), box(0.5, 0.45, 0.4, flat(0x5a3a1e), 0, 0.2, 0));
  } else if (p.style === 'fishrack') { // a drying rack with fish
    g.add(box(0.08, 1.4, 0.08, flat(0x5a3a1e), -0.5, 0.7, 0), box(0.08, 1.4, 0.08, flat(0x5a3a1e), 0.5, 0.7, 0), box(1.1, 0.07, 0.07, flat(0x5a3a1e), 0, 1.35, 0));
    for (let i = 0; i < 4; i++) { const fh = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 5), flat([0x8fb4c9, 0xc9a14a, 0x9fa9b4, 0xd0856a][i])); fh.position.set(-0.36 + i * 0.24, 1.05, 0.02); g.add(fh); }
  }
}

export function buildScene(info, scene) {
  const anim = [];
  const N = info.N, rows = info.rows, safe = info.safe || { x0: 22, y0: 24, x1: 42, y1: 40 };
  const tile = (x, y) => rows[Math.max(0, Math.min(N - 1, y))][Math.max(0, Math.min(N - 1, x))];
  const V = N + 1; const heights = new Float32Array(V * V); const pos = new Float32Array(V * V * 3); const col = new Float32Array(V * V * 3);
  const c = new THREE.Color(); const r = rnd(99);
  const wob = (i, j) => (Math.sin(i * 0.62) + Math.sin(j * 0.81 + i * 0.27) + Math.sin((i + j) * 0.39) + 3) / 6; // 0..1
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const ts = [tile(i - 1, j - 1), tile(i, j - 1), tile(i - 1, j), tile(i, j)];
    let h = 0; const rgb = [0, 0, 0]; let plain = true;
    for (const t of ts) { h += TILE_H[t]; c.setHex(TILE_COL[t]); rgb[0] += c.r; rgb[1] += c.g; rgb[2] += c.b; if (!'.^_sajmbrqgAWEFNCXZ'.includes(t)) plain = false; }
    h /= 4; for (let k = 0; k < 3; k++) rgb[k] /= 4;
    const dx = Math.max(safe.x0 - 1 - i, 0, i - safe.x1 - 1), dy = Math.max(safe.y0 - 1 - j, 0, j - safe.y1 - 1);
    const fall = Math.min(1, Math.max(0, (Math.max(dx, dy) - 1) / 4));
    if (plain) h += wob(i, j) * 0.45 * fall + ((ts.includes('^') || ts.includes('r')) ? wob(i * 1.7, j * 1.3) * 0.5 : 0);
    heights[j * V + i] = h;
    pos.set([i - 0.5, h, j - 0.5], (j * V + i) * 3);
    const l = 1 + (r() - 0.5) * 0.14 + (h > 0.2 ? Math.min(0.25, h * 0.12) : 0);
    col.set([rgb[0] * l, rgb[1] * l, rgb[2] * l], (j * V + i) * 3);
  }
  const idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * V + i, b = a + 1, d = a + V, e = d + 1; idx.push(a, d, b, b, d, e); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })); scene.add(terrain);
  const terrainY = (x, z) => {
    const fx = Math.max(0, Math.min(N - 0.001, x + 0.5)), fz = Math.max(0, Math.min(N - 0.001, z + 0.5)); const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const h = (a, b) => heights[b * V + a];
    return h(i, j) * (1 - u) * (1 - v) + h(i + 1, j) * u * (1 - v) + h(i, j + 1) * (1 - u) * v + h(i + 1, j + 1) * u * v;
  };

  // water: one translucent plane with a scrolling wave texture
  const wc = document.createElement('canvas'); wc.width = wc.height = 64; const wx = wc.getContext('2d'); wx.fillStyle = '#3d7cc0'; wx.fillRect(0, 0, 64, 64);
  wx.strokeStyle = 'rgba(255,255,255,.35)'; wx.lineWidth = 2; for (let k = 0; k < 6; k++) { const y = 6 + k * 10; wx.beginPath(); wx.moveTo(0, y); for (let x = 0; x <= 64; x += 8) wx.lineTo(x, y + ((x / 8 + k) % 2 ? 3 : -3)); wx.stroke(); }
  const wtex = new THREE.CanvasTexture(wc); wtex.wrapS = wtex.wrapT = THREE.RepeatWrapping; wtex.repeat.set(N / 4, N / 4); wtex.magFilter = THREE.NearestFilter; wtex.colorSpace = THREE.SRGBColorSpace;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(N, N), new THREE.MeshStandardMaterial({ map: wtex, transparent: true, opacity: 0.78, roughness: 0.3, flatShading: true }));
  water.rotation.x = -Math.PI / 2; water.position.set(N / 2 - 0.5, -0.2, N / 2 - 0.5); scene.add(water);

  const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(N, N), new THREE.MeshBasicMaterial({ visible: false }));
  groundPlane.rotation.x = -Math.PI / 2; groundPlane.position.set(N / 2 - 0.5, 0.1, N / 2 - 0.5); scene.add(groundPlane);

  const collidables = [], pickables = [], labels = []; let questMark = null;

  // cliff / dungeon walls (map border left as black void)
  const doorTiles = new Set((info.props || []).filter((q) => q.kind === 'door' && /^g\d+_out$/.test(q.id)).map((q) => q.x + ',' + q.y)); // the way out of each guild: no wall block in front of it
  const wallTiles = []; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (rows[y][x] === '#' && !doorTiles.has(x + ',' + y) && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => { const t = rows[y + dy][x + dx]; return t !== '#' && t !== 'v'; }))) wallTiles.push([x, y]);
  for (const deepSet of [false, true]) { // tall cliff walls collide with the camera; the low maze walls don't (so you can always see inside)
    const inRealm = ([x, y]) => info.realm && x >= info.realm.x0 && y >= info.realm.y0 && x < info.realm.x0 + info.realm.size && y < info.realm.y0 + info.realm.size;
    const inGuild = ([x, y]) => (info.guilds || []).some((b) => Object.values(b.floors).some((f) => x >= f.ox && y >= f.oy && x < f.ox + f.w && y < f.oy + f.h));
    const inFloor = ([x, y]) => inGuild([x, y]) || y >= (info.underY ?? 1e9) || inRealm([x, y]) || (info.floors || []).some(([ox, oy]) => x >= ox && x < ox + (info.mazeSize || 23) && y >= oy && y < oy + (info.mazeSize || 23));
    const list = wallTiles.filter((t) => inFloor(t) === deepSet); if (!list.length) continue;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), flat(0xffffff), list.length); const d = new THREE.Object3D(); const rr = rnd(deepSet ? 7 : 5);
    list.forEach(([x, y], k) => { const h = deepSet ? 1.1 + rr() * 0.15 : 2.0 + rr() * 0.8; d.position.set(x + (rr() - 0.5) * 0.1, h / 2 - 0.2, y + (rr() - 0.5) * 0.1); d.scale.set(1.04, h, 1.04); d.rotation.set(0, (rr() - 0.5) * 0.25, 0); d.updateMatrix(); im.setMatrixAt(k, d.matrix); const g = (deepSet ? 0.24 : 0.30) + rr() * 0.12; im.setColorAt(k, c.setRGB(g * 1.08, g * 1.02, g * 0.92)); });
    scene.add(im); if (!deepSet) collidables.push(im);
  }

  // houses (stone/plaster walls, timber frame, gabled tile roof)
  const seen = new Set();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (rows[y][x] !== 'h' || seen.has(x + ',' + y)) continue;
    let x1 = x, y1 = y; while (rows[y][x1 + 1] === 'h') x1++; while (rows[y1 + 1]?.[x] === 'h') y1++;
    for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) seen.add(xx + ',' + yy);
    const gbEarly = (info.guilds || []).find((q) => q.house[0] === x && q.house[1] === y);
    const w = x1 - x + 1, dp = y1 - y + 1, cx = (x + x1) / 2, cz = (y + y1) / 2, wall = gbEarly ? 3.7 : 2.3; // guild houses are taller: room for the sign above the door
    const g = new THREE.Group(); g.position.set(cx, terrainY(cx, cz), cz);
    const plaster = flat(0xd2c4a2), timber = flat(0x4e3822);
    const body = box(w, wall, dp, plaster, 0, wall / 2, 0); g.add(body); collidables.push(body); body.updateMatrixWorld;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.14, wall, 0.14, timber, sx * (w / 2 - 0.02), wall / 2, sz * (dp / 2 - 0.02)));
    g.add(box(w + 0.05, 0.12, dp + 0.05, timber, 0, wall * 0.62, 0)); g.add(box(w + 0.05, 0.14, dp + 0.05, flat(0x6e6e66), 0, 0.07, 0));
    const gb = (info.guilds || []).find((q) => q.house[0] === x && q.house[1] === y);
    const front = cz < 32 ? 1 : -1;
    if (gb) { const e = gb.door.face === 'e', sgn = e ? 1 : -1, wx = sgn * (w / 2 + 0.04), doorZ = gb.door.y - cz; const sc = document.createElement('canvas'); sc.width = 512; sc.height = 192; const cx2 = sc.getContext('2d');
      // painted timber signboard: plank grain, carved gold-edged border, the guild name, then the three floor icons in round plates (the icons are vector-drawn at 96px, so they stay crisp)
      const pl = ['#7b5231', '#6f4a2c', '#835a37', '#6a4528']; for (let k = 0; k < 6; k++) { cx2.fillStyle = pl[k % 4]; cx2.fillRect(0, k * 32, 512, 32); cx2.fillStyle = 'rgba(0,0,0,.35)'; cx2.fillRect(0, k * 32, 512, 2); for (let n = 0; n < 9; n++) { cx2.fillStyle = 'rgba(40,20,5,.16)'; cx2.fillRect(((n * 97 + k * 61) % 480), k * 32 + 6 + (n * 7 % 18), 20 + (n * 31 % 60), 2); } }
      cx2.lineWidth = 8; cx2.strokeStyle = '#2b1a0c'; cx2.strokeRect(4, 4, 504, 184); cx2.lineWidth = 3; cx2.strokeStyle = '#e3b341'; cx2.strokeRect(13, 13, 486, 166);
      for (const [nx, ny] of [[24, 24], [488, 24], [24, 168], [488, 168]]) { cx2.beginPath(); cx2.arc(nx, ny, 4.5, 0, 7); cx2.fillStyle = '#c9ced6'; cx2.fill(); cx2.strokeStyle = '#16100a'; cx2.lineWidth = 1.5; cx2.stroke(); }
      cx2.textAlign = 'center'; cx2.textBaseline = 'middle'; cx2.font = 'bold 46px Georgia, serif'; cx2.lineJoin = 'round'; cx2.lineWidth = 9; cx2.strokeStyle = '#1c1008'; cx2.strokeText(gb.name || '', 256, 54); cx2.fillStyle = '#f6e3a8'; cx2.fillText(gb.name || '', 256, 54);
      const plate = (px, py) => { cx2.beginPath(); cx2.arc(px, py, 41, 0, 7); cx2.fillStyle = '#2a1a0c'; cx2.fill(); cx2.lineWidth = 4; cx2.strokeStyle = '#e3b341'; cx2.stroke(); };
      const tex = new THREE.CanvasTexture(sc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      (gb.icons || (gb.icons = ['up', 'ground', 'basement'].map((k) => gb.floors[k].icon))).forEach((id, k) => { const px = 116 + k * 140, py = 128; plate(px, py); tex.needsUpdate = true; const im = new Image(); im.onload = () => { cx2.imageSmoothingEnabled = true; cx2.imageSmoothingQuality = 'high'; cx2.drawImage(im, px - 32, py - 32, 64, 64); tex.needsUpdate = true; }; im.src = skillIcon(id); });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshBasicMaterial({ map: tex })); sign.position.set(wx + sgn * 0.03, 2.85, doorZ); sign.rotation.y = e ? Math.PI / 2 : -Math.PI / 2; g.add(sign);
      g.add(box(0.1, 1.0, 0.1, timber, wx, 2.85, doorZ - 1.25), box(0.1, 1.0, 0.1, timber, wx, 2.85, doorZ + 1.25));
      g.add(box(0.08, 0.1, 2.5, timber, wx, 3.35, doorZ), box(0.08, 0.1, 2.5, timber, wx, 2.35, doorZ));
      for (const sz of [-1, 1]) g.add(box(0.08, 0.45, 0.55, flat(0x2b3a4a), wx, 1.35, sz * (dp / 2 - 0.55))); }
    else { g.add(box(0.9, 1.5, 0.1, flat(0x5a3a1e), 0, 0.75, front * (dp / 2 + 0.03)));
    for (const sx of [-1, 1]) g.add(box(0.55, 0.45, 0.08, flat(0x2b3a4a), sx * (w / 2 - 0.65), 1.35, front * (dp / 2 + 0.03)), box(0.65, 0.07, 0.12, timber, sx * (w / 2 - 0.65), 1.62, front * (dp / 2 + 0.03))); }
    const sh = new THREE.Shape(); sh.moveTo(-w / 2 - 0.3, 0); sh.lineTo(w / 2 + 0.3, 0); sh.lineTo(0, 1.4); sh.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(sh, { depth: dp + 0.6, bevelEnabled: false }); roofGeo.translate(0, 0, -(dp + 0.6) / 2);
    const roof = new THREE.Mesh(roofGeo, flat(0xa5472f)); roof.position.y = wall; g.add(roof);
    g.add(box(0.5, 1.2, 0.5, flat(0x6a6a62), w * 0.25, wall + 1.0, 0)); // chimney
    scene.add(g);
  }

  // props
  const blocked = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ('~#hvl'.includes(rows[y][x])) blocked[y * N + x] = 1;
  for (const p of info.props) {
    blocked[p.y * N + p.x] = 1;
    const g = new THREE.Group(); g.position.set(p.x, terrainY(p.x, p.y), p.y);
    if (p.kind === 'furnace') {
      g.add(box(1.1, 1.0, 1.1, flat(0x7a746c), 0, 0.5, 0)); g.add(box(0.7, 0.4, 0.12, flat(0xff7a1a, { emissive: 0xff5a00, emissiveIntensity: 1.3 }), 0, 0.45, 0.56)); g.add(box(0.9, 0.12, 0.9, flat(0x4a4640), 0, 1.05, 0));
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.0, 6), flat(0x5a554e)); ch.position.y = 1.6; g.add(ch);
      g.userData.pick = { kind: 'station', station: 'furnace', name: 'Furnace' };
    } else if (p.kind === 'anvil') {
      g.add(box(0.7, 0.55, 0.7, flat(0x6a4a2a), 0, 0.28, 0)); g.add(box(1.1, 0.22, 0.5, flat(0x3a3d44, { metalness: 0.5, roughness: 0.5 }), 0, 0.66, 0)); g.add(box(0.5, 0.14, 0.4, flat(0x3a3d44), 0, 0.84, 0));
      g.userData.pick = { kind: 'station', station: 'anvil', name: 'Anvil' };
    } else if (p.kind === 'range') {
      g.add(box(1.3, 0.8, 0.9, flat(0x5a554e), 0, 0.4, 0)); g.add(box(1.0, 0.12, 0.7, flat(0x2a2622), 0, 0.84, 0)); g.add(box(0.5, 0.3, 0.1, flat(0xff7a1a, { emissive: 0xff5a00, emissiveIntensity: 1.2 }), 0, 0.4, 0.46));
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.22, 8), flat(0x3a3d44)); pot.position.set(-0.25, 1.0, 0); g.add(pot); g.add(box(0.14, 1.2, 0.14, flat(0x4a4640), 0.5, 1.2, -0.25));
      g.userData.pick = { kind: 'station', station: 'range', name: 'Cooking range' };
    } else if (p.kind === 'workbench') {
      g.add(box(1.5, 0.12, 0.8, flat(0x8a6a44), 0, 0.8, 0)); for (const sx of [-0.65, 0.65]) g.add(box(0.12, 0.8, 0.7, flat(0x5a3d22), sx, 0.4, 0));
      g.add(box(0.5, 0.06, 0.3, flat(0xb0703e), -0.35, 0.89, 0.05)); g.add(box(0.5, 0.06, 0.06, flat(0xc9ced6), 0.3, 0.88, 0.1)); g.add(ball(0.12, flat(0x3a6ad8, { emissive: 0x3a6ad8, emissiveIntensity: 0.5 }), 0.1, 0.98, -0.1, 0));
      g.add(box(0.1, 0.9, 0.1, flat(0x5a3d22), -0.65, 1.2, -0.3)); g.add(box(0.1, 0.9, 0.1, flat(0x5a3d22), 0.65, 1.2, -0.3)); g.add(box(1.4, 0.08, 0.06, flat(0x8a6a44), 0, 1.6, -0.3));
      g.userData.pick = { kind: 'station', station: 'workbench', name: 'Artisan workbench' };
    } else if (p.kind === 'altar') {
      const a = info.altars.find((q) => q.id === p.altar), col = a.col ?? 0xc27ae0;
      g.add(box(1.5, 0.3, 1.5, flat(0x6e6a64), 0, 0.15, 0)); g.add(box(1.1, 0.5, 1.1, flat(0x8a857d), 0, 0.55, 0)); g.add(box(0.9, 0.14, 0.9, flat(0xa8a39a), 0, 0.87, 0));
      for (const [sx, sz] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]]) g.add(box(0.16, 1.2 + ((sx + sz) > 0 ? 0.2 : 0), 0.16, flat(0x7a756d), sx, 0.7, sz));
      const orb = ball(0.28, flat(col, { emissive: col, emissiveIntensity: 1.0 }), 0, 1.3, 0, 0); g.add(orb); g.userData.orb = orb;
      g.userData.pick = { kind: 'altar', id: p.altar, name: a.name, reqLevel: a.reqLevel }; labels.push({ key: 'altar:' + p.altar, text: a.name, obj: g, h: 2.1 });
    } else if (p.kind === 'chest' || p.kind === 'commchest') {
      const comm = p.kind === 'commchest'; const wood = comm ? 0x7a5a34 : 0x6a4426, band = comm ? 0xc9a14a : 0x8f96a3;
      g.add(box(1.2, 0.7, 0.8, flat(wood), 0, 0.35, 0)); const lid = box(1.24, 0.3, 0.84, flat(dim(wood, 1.15)), 0, 0.85, 0); g.add(lid);
      for (const sx of [-0.45, 0.45]) g.add(box(0.12, 1.02, 0.88, flat(band, { metalness: 0.4 }), sx, 0.52, 0));
      g.add(box(0.2, 0.22, 0.1, flat(0xe3b341, { metalness: 0.5 }), 0, 0.7, 0.44));
      if (comm) { for (const sx of [-1, 1]) g.add(box(0.5, 0.5, 0.5, flat(0x8a6a40), sx * 1.0, 0.25, 0.1)); g.add(box(0.5, 0.5, 0.5, flat(0x9a7a4c), 1.0, 0.75, 0.1)); }
      g.userData.pick = { kind: 'chest', which: comm ? 'community' : 'personal', name: comm ? 'Community chest' : 'Storage chest' };
      labels.push({ key: 'chest:' + p.kind, text: comm ? 'Community Chest' : 'Storage Chest', obj: g, h: 1.7 });
    } else if (p.kind === 'npc') {
      const nd = info.npcs.find((n) => n.id === p.npcId); const m = makeNpc(nd); g.add(m);
      g.userData.pick = { kind: 'npc', id: nd.id, role: nd.role, name: nd.name, greeting: nd.greeting }; labels.push({ key: 'npc:' + nd.id, text: nd.name, obj: g, h: 2.2 * (Array.isArray(nd.look.scale) ? nd.look.scale[1] : nd.look.scale || 1) + 0.35 });
    } else if (p.kind === 'stairs' && p.style !== 'spiral') {
      const down = p.dir === 'down', stone = flat(0x7d7870), dark = flat(0x0c0b10);
      g.add(box(1.5, 0.25, 1.5, flat(0x5a554e), 0, 0.12, 0));
      if (down) { g.add(box(1.0, 0.12, 1.0, dark, 0, 0.27, 0)); for (let i = 0; i < 4; i++) g.add(box(1.0, 0.1, 0.22, stone, 0, 0.3 - i * 0.04, -0.4 + i * 0.26)); g.add(ball(0.12, flat(0xffb040, { emissive: 0xff8a00, emissiveIntensity: 1.2 }), 0.62, 0.75, -0.62, 0)); g.add(box(0.07, 0.6, 0.07, flat(0x4a2f1a), 0.62, 0.45, -0.62)); }
      else { for (let i = 0; i < 5; i++) g.add(box(1.1, 0.2 * (i + 1), 0.24, stone, 0, 0.1 * (i + 1) + 0.12, -0.5 + i * 0.25)); g.add(box(1.3, 1.4, 0.12, flat(0x3a3733), 0, 1.0, 0.75)); }
      g.userData.pick = { kind: 'stairs', id: p.id, dir: p.dir, name: down ? 'Stairs down' : p.floor === 1 ? 'Stairs up (out)' : 'Stairs up' }; labels.push({ key: 'st:' + p.id, text: down ? 'Stairs down' : 'Stairs up', obj: g, h: 1.6 });
    } else if (p.kind === 'rope') {
      g.add(box(0.14, 0.14, 0.5, flat(0x5a3d22), 0, 2.3, 0)); const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), flat(0xc9a56a)); rope.position.set(0, 1.2, 0.15); g.add(rope);
      for (const y of [0.5, 1.0, 1.5, 2.0]) g.add(ball(0.1, flat(0xb8925a), 0, y, 0.15, 0));
      g.add(box(0.5, 0.3, 0.05, flat(0xe3b341, { metalness: 0.3 }), 0, 2.45, 0.3));
      g.userData.pick = { kind: 'stairs', id: p.id, rope: true, name: 'Rope' }; labels.push({ key: 'st:' + p.id, text: 'Rope (quick exit)', obj: g, h: 2.9 });
    } else if (p.kind === 'portal') {
      const col = p.col ?? 0x9a6cf0, glow = flat(col, { emissive: col, emissiveIntensity: 1.2 });
      g.add(box(1.7, 0.2, 1.1, flat(0x4a4660), 0, 0.1, 0));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.13, 8, 28), glow); ring.position.y = 1.15; g.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.78, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); disc.position.y = 1.15; g.add(disc);
      const orbs = [0, 1, 2].map((k) => { const o = ball(0.07, glow, 0, 0, 0, 0); g.add(o); return o; });
      for (const sx of [-1, 1]) g.add(box(0.14, 0.5, 0.14, flat(0x5a5670), sx * 0.85, 0.45, 0));
      anim.push((t) => { disc.rotation.z = t * 0.9; disc.scale.setScalar(0.92 + Math.sin(t * 2.2 + p.x) * 0.08); orbs.forEach((o, k) => { const a = t * 1.4 + k * 2.1; o.position.set(Math.cos(a) * 0.85, 1.15 + Math.sin(a) * 0.85, 0); }); });
      g.userData.pick = { kind: 'stairs', id: p.id, portal: true, name: p.label }; labels.push({ key: 'portal:' + p.id, text: p.label, obj: g, h: 2.6 });
    } else if (p.kind === 'door') {
      const out = p.face === 'e' || p.face === 'w', sg = p.face === 'e' ? 1 : p.face === 'w' ? -1 : 0, wood = flat(0x6a4426), tim = flat(0x3a2814);
      const slab = new THREE.Group(); slab.add(box(0.95, 1.7, 0.1, wood, 0, 0.85, 0), box(1.15, 0.12, 0.16, tim, 0, 1.76, 0), box(0.12, 1.8, 0.16, tim, -0.54, 0.9, 0), box(0.12, 1.8, 0.16, tim, 0.54, 0.9, 0), ball(0.07, flat(0xe3b341, { metalness: 0.5 }), 0.3, 0.85, 0.08, 0));
      if (out) { slab.rotation.y = Math.PI / 2; slab.position.set(sg * 0.52, 0, 0); } else slab.position.set(0, 0, 0.55);
      g.add(slab); if (!out) g.add(box(1.5, 0.05, 1.0, flat(0x7a3a2a), 0, 0.03, -0.2));
      g.userData.pick = { kind: 'stairs', id: p.id, door: true, name: p.label }; if (!p.icons) labels.push({ key: 'door:' + p.id, text: p.label, obj: g, h: 2.4 }); // a guild door's signboard already carries the name
    } else if (p.kind === 'stairs' && p.style === 'spiral') { // ONE spiral staircase: a stone curb with the way down, and steps winding up round a post
      const hasUp = !!(p.opts && p.opts.up), hasDown = !!(p.opts && p.opts.down), stone = flat(0x9a8a74), stone2 = flat(0x6f6252), wood = flat(0x6a4426);
      for (let k = 0; k < 12; k++) { const a2 = k / 12 * Math.PI * 2, cb = box(0.5, 0.42, 0.3, k % 2 ? stone : stone2, 0, 0.21, 0); cb.position.set(Math.cos(a2) * 0.86, 0.21, Math.sin(a2) * 0.86); cb.rotation.y = -a2 + Math.PI / 2; g.add(cb); }
      const floorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.04, 16), flat(hasDown ? 0x0a090d : 0x6f6252)); floorDisc.position.y = 0.1; g.add(floorDisc);
      if (hasDown) for (let k = 0; k < 5; k++) { const a2 = 3.6 + k * 0.7, st = box(0.5, 0.07, 0.26, flat(0x4a4036 + k * 0x050505), 0, 0, 0); st.position.set(Math.cos(a2) * 0.42, 0.3 - k * 0.045, Math.sin(a2) * 0.42); st.rotation.y = -a2; g.add(st); }
      if (hasUp) {
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.3, 8), wood)).position.y = 1.65;
        for (let k = 0; k < 12; k++) { const a2 = k * 0.62, st = box(0.62, 0.1, 0.32, k % 2 ? stone : stone2, 0, 0, 0); st.position.set(Math.cos(a2) * 0.42, 0.55 + k * 0.24, Math.sin(a2) * 0.42); st.rotation.y = -a2; g.add(st); const tp = 0.55 + k * 0.24 - 0.05, pb = box(0.6, tp + 0.1, 0.3, k % 2 ? stone2 : stone, 0, 0, 0); pb.position.set(Math.cos(a2) * 0.42, (tp - 0.1) / 2, Math.sin(a2) * 0.42); pb.rotation.y = -a2; g.add(pb); /* a block under each step down to the floor */ g.add(box(0.05, 0.8, 0.05, wood, Math.cos(a2) * 0.7, 0.55 + k * 0.24 + 0.4, Math.sin(a2) * 0.7)); }
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 10), wood); top.position.y = 3.35; g.add(top);
      } else { g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8), wood)).position.y = 0.9; const lamp = ball(0.14, flat(0xffd36a, { emissive: 0xffa21a, emissiveIntensity: 1.1 }), 0, 1.6, 0, 0); g.add(lamp); }
      g.userData.pick = { kind: 'stairs', id: p.id, name: 'Spiral stairs' }; labels.push({ key: 'st:' + p.id, text: hasUp && hasDown ? 'Spiral stairs (up / down)' : hasUp ? 'Spiral stairs (up)' : 'Spiral stairs (down)', obj: g, h: hasUp ? 3.8 : 2.0 });
    } else if (p.kind === 'decor' && ['crate', 'barrel', 'board', 'banner'].includes(p.style)) {
      if (p.style === 'crate') { g.add(box(0.9, 0.8, 0.9, flat(0x8a6a44), 0, 0.4, 0), box(0.94, 0.1, 0.94, flat(0x5a3d22), 0, 0.82, 0), box(0.1, 0.84, 0.94, flat(0x5a3d22), 0.3, 0.4, 0), box(0.1, 0.84, 0.94, flat(0x5a3d22), -0.3, 0.4, 0)); }
      else if (p.style === 'barrel') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.95, 10), flat(0x7a5230)); b.position.y = 0.48; g.add(b); for (const y of [0.25, 0.7]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 10), flat(0x8f96a3)); r.position.y = y; g.add(r); } }
      else if (p.style === 'board') { g.add(box(2.0, 1.4, 0.1, flat(0x6a4426), 0, 1.3, 0), box(1.8, 1.2, 0.06, flat(0xb89a60), 0, 1.3, 0.06), box(0.1, 0.7, 0.1, flat(0x4a2f1a), -0.9, 0.35, 0), box(0.1, 0.7, 0.1, flat(0x4a2f1a), 0.9, 0.35, 0));
        for (const [nx, ny, c2] of [[-0.55, 1.55, 0xf2eee0], [0.1, 1.5, 0xf6e6a8], [0.6, 1.25, 0xf2eee0], [-0.3, 1.1, 0xe8d8b0]]) g.add(box(0.4, 0.5, 0.02, flat(c2), nx, ny, 0.1));
        g.userData.pick = { kind: 'npc', id: 'guildmaster', role: 'guild', name: 'Job board', greeting: 'Jobs for heroes.' }; labels.push({ key: 'board:' + p.x, text: 'Job board', obj: g, h: 2.4 }); }
      else { const tx = new THREE.TextureLoader().load(skillIcon(p.icon)); tx.magFilter = THREE.NearestFilter; tx.colorSpace = THREE.SRGBColorSpace;
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: tx, transparent: true })); pl.position.set(0, 2.0, -0.46); g.add(pl); g.add(box(2.0, 2.0, 0.06, flat(0x3a2814), 0, 2.0, -0.5), box(2.2, 0.1, 0.12, flat(0xe3b341), 0, 3.05, -0.5));
        labels.push({ key: 'banner:' + p.x + ',' + p.y, text: p.label, obj: g, h: 3.4 }); }
    } else if (p.kind === 'decor') {
      makeDecor(g, p, anim);
    } else if (p.kind === 'shop') {
      g.add(box(2.0, 0.9, 0.9, flat(0x8a6a40), 0, 0.45, 0.3)); g.add(box(2.4, 0.1, 1.5, flat(0xb03a2c), 0, 2.15, 0.2)); g.add(box(2.4, 0.1, 1.5, flat(0xe8e0cc), 0, 2.17, 0.2).clone());
      for (const sx of [-1.05, 1.05]) g.add(box(0.09, 2.1, 0.09, flat(0x4a2f1a), sx, 1.05, 0.85));
      for (let i = 0; i < 4; i++) g.add(box(0.28, 0.18, 0.28, flat([0xc9a14a, 0x8fb4c9, 0xb8773a, 0xa0a8b0][i]), -0.7 + i * 0.47, 1.0, 0.45));
      const npc = makeHuman({}, { skin: 0xdeb48a, shirt: 0x6a3d8a, pants: 0x3a2a4a, hair: 0xcfcfcf }); npc.position.set(0, 0, -0.35); g.add(npc);
      { const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.lineJoin = 'round'; draw(x); return new THREE.CanvasTexture(c); };
        const tex = { start: mk((x) => { x.fillStyle = '#e53935'; x.strokeStyle = '#000'; x.lineWidth = 5; x.beginPath(); x.roundRect(23, 6, 18, 36, 6); x.fill(); x.stroke(); x.beginPath(); x.arc(32, 53, 7, 0, 7); x.fill(); x.stroke(); }),
          busy: mk((x) => { x.fillStyle = '#2f80ed'; x.strokeStyle = '#000'; x.lineWidth = 4; for (const cx of [14, 32, 50]) { x.beginPath(); x.arc(cx, 32, 8, 0, 7); x.fill(); x.stroke(); } }),
          done: mk((x) => { x.fillStyle = '#2ecc40'; x.strokeStyle = '#000'; x.lineWidth = 5; x.beginPath(); x.moveTo(20, 6); x.lineTo(44, 6); x.lineTo(44, 30); x.lineTo(56, 30); x.lineTo(32, 58); x.lineTo(8, 30); x.lineTo(20, 30); x.closePath(); x.fill(); x.stroke(); }) };
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.start, transparent: true, depthTest: false })); sp.scale.set(1.3, 1.3, 1); sp.position.set(0, 4.1, -0.35); sp.renderOrder = 10; g.add(sp);
        anim.push((t) => { sp.position.y = 4.1 + Math.sin(t * 3) * 0.12; });
        questMark = { set(k) { sp.visible = !!k; if (k) { sp.material.map = tex[k]; sp.material.needsUpdate = true; } } }; questMark.set(null); }
      g.userData.pick = { kind: 'shop', name: info.shop.name }; labels.push({ key: 'npc:shop', text: info.shop.name, obj: g, h: 2.7 });
    }
    scene.add(g); pickables.push(g);
  }

  // farm plots: soil beds the client re-skins per player (crop mesh + lock planks)
  const plots = [];
  for (const f of info.farmPlots || []) {
    blocked[f.y * N + f.x] = 1;
    const g = new THREE.Group(); g.position.set(f.x, terrainY(f.x, f.y), f.y);
    g.add(box(1.5, 0.1, 1.5, flat(0x5a3d22), 0, 0.05, 0)); g.add(box(1.3, 0.14, 1.3, flat(0x4a301b), 0, 0.12, 0));
    for (const [w, d, x, z] of [[1.6, 0.1, 0, 0.78], [1.6, 0.1, 0, -0.78], [0.1, 1.6, 0.78, 0], [0.1, 1.6, -0.78, 0]]) g.add(box(w, 0.22, d, flat(0x8a6a44), x, 0.12, z));
    const cropHolder = new THREE.Group(); g.add(cropHolder);
    const lock = new THREE.Group(); lock.add(box(1.4, 0.06, 0.18, flat(0x6a6a62), 0, 0.3, 0).clone()); const l2 = box(1.4, 0.06, 0.18, flat(0x6a6a62), 0, 0.3, 0); l2.rotation.y = Math.PI / 2; lock.add(l2); lock.add(box(0.3, 0.26, 0.12, flat(0xe3b341, { metalness: 0.5 }), 0, 0.5, 0.1)); g.add(lock);
    g.userData.pick = { kind: 'plot', i: f.i, name: 'Farm plot' }; scene.add(g); pickables.push(g); plots[f.i] = { g, cropHolder, lock, state: '' };
  }

  // resource nodes
  const nodeMesh = new Map(); const nr = rnd(321);
  for (const n of info.nodes) {
    blocked[n.y * N + n.x] = 1;
    const def = info.defs.nodes[n.def]; const g = new THREE.Group(); g.position.set(n.x, terrainY(n.x, n.y), n.y); g.rotation.y = nr() * 6.28;
    const live = new THREE.Group(), dead = new THREE.Group(); g.add(live, dead); dead.visible = false; let wearFn = null;
    if (def.skill === 'woodcutting') {
      const nt = NEW_TREE[n.def.replace('_tree', '')], oak = n.def === 'grey_oak' || !!nt, s = 0.85 + nr() * 0.35;
      const trunkM = box(0.28, 1.5, 0.28, flat(nt ? nt.trunk : oak ? 0x5e4b38 : 0x6b4a2a), 0, 0.75, 0).clone(); live.add(trunkM);
      // chop marks: each hit takes another chunk out of the trunk (stage 1..3 shown by setWear)
      const notches = [[0.14, 0.95, 0], [-0.14, 0.7, 0], [0, 0.85, 0.14]].map(([x, y, z], k) => { const ng = new THREE.Group(); ng.position.set(x, y, z); ng.rotation.y = x > 0 ? 0 : x < 0 ? Math.PI : -Math.PI / 2; ng.visible = false;
        ng.add(box(0.1, 0.24, 0.3, flat(0x2e1d0f), -0.03, 0, 0), box(0.02, 0.14, 0.2, flat(0xd9b987), 0.02, 0, 0)); live.add(ng); return ng; });
      wearFn = (st) => { notches.forEach((ng, k) => { ng.visible = st > k; ng.scale.setScalar(1.4 + Math.max(0, st - k - 1) * 0.4); }); const th = 1 - st * 0.1; trunkM.scale.set(th, 1, th); const gone = [[], [4], [4, 1], [4, 1, 2, 3]][st]; leaves.forEach((lb, k) => { lb.visible = !gone.includes(k); }); };
      const greens = nt ? nt.leaf : oak ? [0x4f7d3a, 0x5a8c44, 0x436f33] : [0x2f7a34, 0x3a8a3c, 0x287030];
      const leaves = []; [[0, 1.9, 0, 0.9], [0.5, 1.55, 0.25, 0.62], [-0.45, 1.6, -0.2, 0.65], [0.05, 2.45, 0.05, 0.6], [0.1, 1.5, -0.55, 0.5]].forEach(([x, y, z, rad], k) => { const lb = ball(rad * (oak ? 1.15 : 1), flat(greens[k % 3]), x, y, z, 0); live.add(lb); leaves.push(lb); });
      live.scale.setScalar(s);
      dead.add(box(0.34, 0.35, 0.34, flat(0x8a6a44), 0, 0.17, 0)); dead.add(box(0.3, 0.04, 0.3, flat(0xc9a878), 0, 0.37, 0));
    } else if (def.skill === 'mining') {
      const base = { copper_rock: 0x7b6a60, tin_rock: 0x8d9298, iron_rock: 0x5c4a44, essence_rock: 0x8a86a0, gold_rock: 0x7a6a50, sapphire_rock: 0x6a6a72, emerald_rock: 0x6a6a72, ruby_rock: 0x6a6a72, diamond_rock: 0x6a6a72 }[n.def] ?? (NEW_ROCK[n.def] ? NEW_ROCK[n.def][0] : 0x7b6a60), fleck = { copper_rock: 0xe07a3a, tin_rock: 0xe8eef4, iron_rock: 0xb05a3a, essence_rock: 0xf4f0ff, gold_rock: 0xe3b341, sapphire_rock: 0x3a6ad8, emerald_rock: 0x2fa85a, ruby_rock: 0xd03030, diamond_rock: 0xdff0ff }[n.def] ?? (NEW_ROCK[n.def] ? NEW_ROCK[n.def][1] : 0xe07a3a);
      const rock = ball(0.62, flat(base), 0, 0.42, 0, 0); rock.scale.set(1.1, 0.8, 1); live.add(rock); live.add(ball(0.38, flat(dim(base, 0.85)), 0.5, 0.25, 0.2, 0));
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + nr(); live.add(ball(0.15, flat(fleck, { emissive: fleck, emissiveIntensity: 0.3 }), Math.cos(a) * 0.5, 0.35 + (i % 2) * 0.25, Math.sin(a) * 0.5, 0)); }
      // cracks spread over the rock with each hit (stage 1..3); when it breaks it leaves a lump of gravel
      const crackM = flat(0x1e1a18), cracks = [];
      [[0.1, 0.1, 0.5, 0.5], [-0.3, 0.2, 2.2, 0.42], [0.3, -0.25, 1.0, 0.4], [-0.2, -0.3, 2.9, 0.36], [0.05, 0.35, 1.7, 0.32], [0.42, 0.1, 2.6, 0.3]].forEach(([x, z, rot, len], k) => {
        const y = 0.42 + 0.8 * Math.sqrt(Math.max(0.02, 0.3844 - (x / 1.1) ** 2 - z * z)) + 0.012; const c = box(len, 0.05, 0.06, crackM, x, y, z); c.rotation.y = rot; c.visible = false; live.add(c); cracks.push(c); });
      wearFn = (st) => { const nVis = [0, 2, 4, 6][st] || 0; cracks.forEach((c, k) => { c.visible = k < nVis; }); rock.scale.set(1.1, 0.8, 1); };
      const gv = [0x5a544e, 0x6a645c, 0x4a4540, 0x777068];
      [[0, 0.1, 0, 0.3], [0.3, 0.08, 0.1, 0.2], [-0.28, 0.07, 0.15, 0.18], [0.1, 0.07, -0.3, 0.2], [-0.15, 0.06, -0.22, 0.15], [0.35, 0.05, -0.2, 0.13], [-0.4, 0.05, -0.1, 0.12]].forEach(([x, y, z, r], k) => { const b = ball(r, flat(gv[k % 4]), x, y, z, 0); b.scale.set(1, 0.55, 1); dead.add(b); });
    } else {
      // a fishing spot sits one tile out in the water: ring tinted by the tool you need, the fish you catch floating above it,
      // and an invisible box over the whole tile so it is easy to click
      const tint = { net: [0xcfe8ff, 0x8fc4ff], rod: [0xb6f2a8, 0x58c24a], harpoon: [0xffd08a, 0xe8902a] }[def.tool] || [0xcfe8ff, 0x8fc4ff];
      g.position.y = -0.2; // the water surface
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.07, 5, 16), flat(tint[0], { emissive: tint[1], emissiveIntensity: 0.8 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; live.add(ring);
      const fishTex = new THREE.Texture(); const im = new Image(); im.onload = () => { fishTex.image = im; fishTex.needsUpdate = true; }; im.src = iconUrl(def.yield); fishTex.magFilter = THREE.NearestFilter; fishTex.minFilter = THREE.NearestFilter; fishTex.colorSpace = THREE.SRGBColorSpace;
      const fish = new THREE.Sprite(new THREE.SpriteMaterial({ map: fishTex, transparent: true })); fish.scale.set(0.75, 0.75, 1); fish.position.y = 0.75; live.add(fish);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); hit.position.y = 0.4; g.add(hit);
      live.userData.spot = ring;
    }
    g.userData.pick = { kind: 'node', id: n.id, def, name: def.name }; scene.add(g); pickables.push(g); nodeMesh.set(n.id, { g, live, dead, def, setWear: wearFn || (() => {}), hits: 0, wasDead: false });
  }

  // Rune Realm: glowing sigils on the floor + drifting motes in every room
  if (info.realm) for (const rm of [...info.realm.rooms.map((r) => ({ x: r.x, y: r.y, col: r.col, big: 1 })), { x: info.realm.hub.x, y: info.realm.hub.y, col: 0xe3b341, big: 1.4 }]) {
    const c = rm.col, m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.6 * rm.big, 2.85 * rm.big, 48), m), ring2 = new THREE.Mesh(new THREE.RingGeometry(1.5 * rm.big, 1.62 * rm.big, 6), m), core = new THREE.Mesh(new THREE.CircleGeometry(0.9 * rm.big, 32), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, depthWrite: false }));
    for (const o of [ring, ring2, core]) { o.rotation.x = -Math.PI / 2; o.position.set(rm.x, terrainY(rm.x, rm.y) + 0.04, rm.y); scene.add(o); }
    anim.push((t) => { ring2.rotation.z = t * 0.3; ring.rotation.z = -t * 0.1; });
    const motes = []; for (let i = 0; i < 14; i++) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: c })); scene.add(o); motes.push([o, Math.random() * 6.28, 2 + Math.random() * 6, 0.4 + Math.random() * 0.5, 0.5 + Math.random() * 2.5]); }
    anim.push((t) => { for (const [o, a, r, sp, h] of motes) { const k = a + t * sp * 0.4; o.position.set(rm.x + Math.cos(k) * r, h + Math.sin(t * sp + a) * 0.3, rm.y + Math.sin(k) * r); } });
  }
  // minimap base layer
  const mm = document.createElement('canvas'); mm.width = mm.height = N * 4; const mc = mm.getContext('2d');
  const MC = { '.': '#5f9a3c', ',': '#b09a6c', '^': '#7d8043', f: '#6e665c', '~': '#3a6f9a', '#': '#2a2724', h: '#a0522d', v: '#000', _: '#d9c078', s: '#e6eef2', a: '#4b4640', l: '#ff5a14', j: '#2e7a3a', m: '#6d7048', b: '#4f6038', r: '#8a8378', q: '#E6E6E6', A: '#9CD3F5', W: '#2F6FD0', E: '#7A4B1E', F: '#C8261E', N: '#2E7D32', C: '#6A2FC0', X: '#F2C811', Z: '#E8661A' };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { mc.fillStyle = MC[rows[y][x]]; mc.fillRect(x * 4, y * 4, 4, 4); }
  for (const n of info.nodes) { mc.fillStyle = n.def.includes('rock') ? '#ffb070' : n.def.includes('spot') ? '#bfeaff' : '#1f5a1f'; mc.fillRect(n.x * 4, n.y * 4, 4, 4); }
  return { questMark, terrainY, groundPlane, collidables, pickables, labels, nodeMesh, plots, blocked, minimapBase: mm, water, wtex, anim };
}

// ---------------------------------------------------------------- characters
export function lookFor(name) {
  const h = hash(name), pick = (arr, k) => arr[(h >>> k) % arr.length];
  return { skin: pick([0xf0c8a0, 0xdeb48a, 0xc8946a, 0x9a6a46, 0x6e4a32], 3), hair: pick([0x3a2412, 0x6b4423, 0xc9a14a, 0x1c1c1c, 0xa0522d, 0xb0b0b0], 6), shirt: pick([0x3a6ea5, 0x9a3b32, 0x4c8a3a, 0x8a5aa8, 0xc9a14a, 0x2f7a7a], 9), pants: pick([0x4a3a2a, 0x2d3a52, 0x3a3a3a, 0x5a4a32], 12) };
}

// Hair styles (index = position in appearance.json hairStyles).
function addHair(g, style, col) {
  const hm = flat(col), dome = (r, phi, y = 1.48) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6, 0, Math.PI * 2, 0, Math.PI * phi), hm); m.position.set(0, y, -0.01); g.add(m); return m; };
  const B = (w, h, d, x, y, z) => g.add(box(w, h, d, hm, x, y, z)), Ball = (r, x, y, z) => g.add(ball(r, hm, x, y, z, 0));
  switch (style) {
    case 1: dome(0.212, 0.5); break;
    case 2: dome(0.225, 0.55); B(0.42, 0.7, 0.1, 0, 1.15, -0.17); B(0.07, 0.4, 0.2, -0.2, 1.3, -0.05); B(0.07, 0.4, 0.2, 0.2, 1.3, -0.05); break;
    case 3: dome(0.225, 0.55); B(0.4, 0.2, 0.1, 0, 1.4, -0.16); B(0.1, 0.4, 0.1, 0, 1.2, -0.3); Ball(0.07, 0, 1.4, -0.26); break;
    case 4: dome(0.225, 0.5); for (const [x, z, t] of [[0, 0, 0], [0.12, 0.05, -0.35], [-0.12, 0.05, 0.35], [0.1, -0.1, -0.3], [-0.1, -0.1, 0.3]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), hm); c.position.set(x, 1.72, z); c.rotation.z = t; g.add(c); } break;
    case 5: dome(0.225, 0.55); B(0.4, 0.2, 0.1, 0, 1.4, -0.16); Ball(0.11, 0, 1.72, -0.04); break;
    case 6: B(0.07, 0.16, 0.42, 0, 1.66, -0.02); B(0.07, 0.1, 0.12, 0, 1.6, 0.18); B(0.07, 0.18, 0.1, 0, 1.5, -0.24); break;
    case 7: break; // bald
    case 8: dome(0.225, 0.5); for (const sx of [-1, 1]) { B(0.08, 0.32, 0.08, sx * 0.27, 1.3, -0.02); Ball(0.07, sx * 0.27, 1.12, -0.02); } break;
    case 9: dome(0.215, 0.45); for (const [x, y, z] of [[0, 1.68, 0], [0.15, 1.62, 0.04], [-0.15, 1.62, 0.04], [0.17, 1.5, -0.1], [-0.17, 1.5, -0.1], [0, 1.6, -0.17], [0.08, 1.67, -0.1], [-0.08, 1.67, -0.1]]) Ball(0.1, x, y, z); break;
    case 10: dome(0.225, 0.55); B(0.46, 0.34, 0.1, 0, 1.32, -0.17); B(0.08, 0.28, 0.2, -0.22, 1.34, -0.03); B(0.08, 0.28, 0.2, 0.22, 1.34, -0.03); break;
    default: dome(0.225, 0.55); B(0.4, 0.2, 0.1, 0, 1.4, -0.16);
  }
}
// Turns saved palette indices into the colours makeHuman wants.
export function resolveLook(look, ap) { const hx = (list, i) => parseInt(ap[list][i].hex.slice(1), 16); return { hairStyle: look.hs, hair: hx('hairColors', look.hc), eye: hx('eyes', look.eye), skin: hx('skin', look.skin), shirt: hx('shirt', look.shirt), pants: hx('pants', look.pants), shoes: hx('shoes', look.shoes) }; }

// ---- hand poses + hand-held tools ----
const POSE = { sword: { rx: Math.PI / 2 - 0.35, rz: 0, x: 0, y: -0.58, z: 0.05 }, staff: { rx: 0.22, rz: -0.12, x: 0.04, y: -0.58, z: 0.11 }, bow: { rx: 0.05, rz: -0.04, x: 0.02, y: -0.58, z: 0.1 }, box: { rx: 1.2, rz: 0, x: 0, y: -0.58, z: 0.16 }, can: { rx: 0.6, rz: 0, x: 0, y: -0.58, z: 0.14 }, rod: { rx: 1.0, rz: 0, x: 0, y: -0.58, z: 0.08 } };
const applyPose = (hand, p) => { hand.rotation.set(p.rx, 0, p.rz); hand.position.set(p.x, p.y, p.z); };
function makeTool(id) {
  const g = new THREE.Group(), wood = flat(0x8a5a2b), dark = flat(0x4a3220), metal = flat(metalOf(id), { metalness: 0.5, roughness: 0.45 });
  if (id.includes('pickaxe')) {
    const head = new THREE.Group(); head.rotation.y = Math.PI / 2; // heads stand upright (a vertical swing), not flat
    head.add(box(0.52, 0.07, 0.08, metal, 0, 0.7, 0)); for (const sx of [-1, 1]) { const tip = box(0.16, 0.06, 0.07, metal, sx * 0.3, 0.66, 0); tip.rotation.z = -sx * 0.5; head.add(tip); }
    g.add(box(0.05, 0.8, 0.05, wood, 0, 0.3, 0), head);
    g.userData.pose = POSE.sword;
  } else if (id.includes('hatchet')) {
    const head = new THREE.Group(); head.rotation.y = -Math.PI / 2; // blade edge faces away from the player
    head.add(box(0.22, 0.2, 0.05, metal, 0.12, 0.54, 0), box(0.04, 0.28, 0.05, flat(0xd8d8d8, { metalness: 0.6, roughness: 0.3 }), 0.25, 0.54, 0));
    g.add(box(0.05, 0.7, 0.05, wood, 0, 0.25, 0), head);
    g.userData.pose = POSE.sword;
  } else if (id.includes('net')) {
    g.add(box(0.04, 1.0, 0.04, wood, 0, 0.4, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 4, 12), wood); ring.position.y = 1.0; g.add(ring);
    const web = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), new THREE.MeshStandardMaterial({ color: 0x7fb069, transparent: true, opacity: 0.55, side: THREE.DoubleSide, flatShading: true })); web.position.y = 1.0; g.add(web);
    g.userData.pose = POSE.sword;
  } else if (id === 'harpoon') {
    g.add(box(0.04, 1.3, 0.04, wood, 0, 0.5, 0), box(0.05, 0.3, 0.05, flat(0xc9ced6, { metalness: 0.5, roughness: 0.4 }), 0, 1.25, 0), box(0.2, 0.04, 0.04, flat(0xc9ced6, { metalness: 0.5, roughness: 0.4 }), 0, 1.15, 0));
    g.userData.pose = POSE.sword;
  } else if (id.includes('rod')) {
    g.add(box(0.03, 1.25, 0.03, wood, 0, 0.5, 0), box(0.05, 0.05, 0.05, flat(0xc9913f), 0, 0.05, 0.04), box(0.04, 0.2, 0.04, flat(0x3a2a1c), 0, -0.02, 0));
    g.userData.pose = POSE.rod; g.userData.tip = [0, 1.125, 0];
  } else if (id.includes('tinderbox')) {
    g.add(box(0.22, 0.1, 0.16, dark, 0, 0.12, 0), box(0.22, 0.035, 0.16, flat(0x6a4a2a), 0, 0.19, 0), box(0.05, 0.05, 0.05, flat(0xffb347, { emissive: 0xff8a1a, emissiveIntensity: 0.9 }), 0.06, 0.24, 0));
    g.userData.pose = POSE.box;
  } else if (id === 'trowel') {
    g.add(box(0.05, 0.16, 0.05, wood, 0, 0.05, 0), box(0.08, 0.03, 0.05, flat(0x9a9a9a), 0, 0.14, 0)); const bl = box(0.09, 0.26, 0.015, flat(0xc8c8d0, { metalness: 0.5, roughness: 0.4 }), 0, 0.28, 0); g.add(bl); g.scale.setScalar(1.4); g.userData.pose = POSE.sword;
  } else if (id === 'watering_can') {
    const tin = flat(0x5b8fb5, { metalness: 0.3, roughness: 0.6 }); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.2, 8), tin)); const sp = box(0.04, 0.04, 0.26, tin, 0, 0.04, 0.2); sp.rotation.x = -0.5; g.add(sp, box(0.03, 0.2, 0.03, tin, 0, 0.12, -0.11));
    g.position.y = 0.1; g.userData.pose = POSE.can;
  } else if (id === 'hammer') {
    g.add(box(0.05, 0.45, 0.05, wood, 0, 0.18, 0), (() => { const hh = new THREE.Group(); hh.rotation.y = Math.PI / 2; hh.add(box(0.22, 0.14, 0.12, flat(0x8a8a92, { metalness: 0.5, roughness: 0.5 }), 0, 0.46, 0)); return hh; })()); g.userData.pose = POSE.sword;
  } else if (id === 'knife') {
    g.add(box(0.045, 0.14, 0.05, dark, 0, 0.05, 0), box(0.09, 0.025, 0.06, flat(0x9a9a9a), 0, 0.13, 0), box(0.05, 0.3, 0.015, flat(0xdcdcdc, { metalness: 0.6, roughness: 0.3 }), 0, 0.29, 0)); g.userData.pose = POSE.sword;
  } else if (id === 'needle') {
    g.add(box(0.012, 0.36, 0.012, flat(0xd0d0d8, { metalness: 0.6, roughness: 0.3 }), 0, 0.15, 0), box(0.03, 0.03, 0.012, flat(0xd0d0d8), 0, -0.01, 0), box(0.006, 0.3, 0.006, flat(0xe8d8a8), 0.03, -0.1, 0)); g.userData.pose = POSE.sword;
  } else if (id === 'chisel') {
    g.add(box(0.05, 0.16, 0.05, wood, 0, 0.06, 0), box(0.04, 0.24, 0.025, flat(0xb8b8c0, { metalness: 0.6, roughness: 0.35 }), 0, 0.26, 0), box(0.06, 0.03, 0.03, flat(0xd8d8e0), 0, 0.39, 0)); g.userData.pose = POSE.sword;
  } else if (id.includes('mould')) {
    g.add(box(0.2, 0.06, 0.16, flat(0x6a6a72, { metalness: 0.4, roughness: 0.6 }), 0, 0.1, 0), box(0.08, 0.03, 0.08, flat(0x2a2a30), 0, 0.14, 0)); g.userData.pose = POSE.box;
  } else { g.add(box(0.05, 0.4, 0.05, wood, 0, 0.1, 0)); g.userData.pose = POSE.sword; }
  if (id === 'knife' || id === 'needle' || id === 'chisel') g.scale.setScalar(1.5); // small tools are enlarged a little so they read in the game camera
  return g;
}
// Put a tool (item id) in the character's hand instead of the weapon, or null to go back to the weapon.
export function holdTool(model, id) {
  const P = model && model.userData.parts; if (!P || !P.weapon) return; if ((P.holding || null) === (id || null)) return; P.holding = id || null;
  if (P.toolG) { P.hand.remove(P.toolG); P.toolG = null; }
  if (!id) { P.weapon.visible = true; applyPose(P.hand, P.weaponPose); return; }
  P.weapon.visible = false; P.toolG = makeTool(id); P.hand.add(P.toolG); applyPose(P.hand, P.toolG.userData.pose);
}
export function makeHuman(equip, look) {
  const g = new THREE.Group(); const eq = equip || {}; const L = look || lookFor('x');
  const skin = flat(L.skin), shirt = flat(L.shirt), pants = flat(L.pants), boot = flat(L.shoes ?? 0x3a2a1c), leather = flat(0x4a3220);
  const bodyM = eq.body ? metalMat(eq.body) : shirt, legM = eq.legs ? metalMat(eq.legs) : pants;
  const parts = {};
  const leg = (sx, key) => { const p = new THREE.Group(); p.position.set(sx, 0.56, 0); p.add(box(0.2, 0.46, 0.23, legM, 0, -0.23, 0), box(0.22, 0.14, 0.31, boot, 0, -0.49, 0.04)); g.add(p); parts[key] = p; };
  leg(-0.12, 'legL'); leg(0.12, 'legR');
  g.add(box(0.5, 0.6, 0.3, bodyM, 0, 0.88, 0), box(0.52, 0.08, 0.32, leather, 0, 0.6, 0));
  if (eq.back) { const cc = flat(capeColour(eq.back), { roughness: 0.8 }); const cape = box(0.46, 0.82, 0.04, cc, 0, 0.9, -0.19); cape.rotation.x = 0.06; g.add(cape, box(0.5, 0.08, 0.06, cc, 0, 1.28, -0.17)); }
  if (eq.body) for (const sx of [-1, 1]) g.add(box(0.2, 0.1, 0.28, metalMat(eq.body), sx * 0.34, 1.2, 0));
  const arm = (sx, key) => { const p = new THREE.Group(); p.position.set(sx * 0.36, 1.15, 0); p.add(box(0.14, 0.5, 0.17, eq.body ? metalMat(eq.body) : shirt, 0, -0.25, 0), box(0.13, 0.13, 0.13, skin, 0, -0.56, 0)); g.add(p); parts[key] = p; return p; };
  arm(-1, 'armL'); const armR = arm(1, 'armR');
  g.add(ball(0.2, skin, 0, 1.46, 0, 1), box(0.09, 0.08, 0.1, flat(dim(L.skin, 0.88)), 0, 1.44, 0.2));
  for (const sx of [-0.075, 0.075]) { g.add(box(0.07, 0.06, 0.02, flat(0xf4f4f4), sx, 1.5, 0.19)); g.add(box(0.04, 0.05, 0.02, flat(L.eye ?? 0x1a1410), sx, 1.495, 0.2)); }
  if (eq.head) { const hm = metalMat(eq.head); const dome = new THREE.Mesh(new THREE.SphereGeometry(0.245, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hm); dome.position.y = 1.47; g.add(dome, box(0.05, 0.16, 0.05, hm, 0, 1.45, 0.23)); }
  else addHair(g, L.hairStyle | 0, L.hair);
  // blade points forward/up (away from the body), not back along the arm
  const hand = new THREE.Group(); hand.position.set(0, -0.58, 0.05); hand.rotation.x = Math.PI / 2 - 0.35; armR.add(hand); parts.hand = hand;
  // The weapon lives in its own group so a tool can temporarily take its place (see holdTool). Each grip has a "pose" for the hand:
  // sword-like things point forward/up from the fist; the staff and bow stand upright with a slight tilt, held in the middle.
  const wg = new THREE.Group(); hand.add(wg); parts.weapon = wg; parts.weaponPose = POSE.sword;
  if (eq.mainhand) {
    const id = eq.mainhand, len = id.includes('dagger') ? 0.4 : 0.8, wm = flat(metalOf(id), { metalness: 0.6, roughness: 0.35, ...(id === 'wardens_edge' ? { emissive: 0x6a3cd0, emissiveIntensity: 0.7 } : {}) });
    wg.add(box(0.07, len, 0.025, wm, 0, len / 2 + 0.06, 0), box(0.24, 0.045, 0.06, leather, 0, 0.06, 0), box(0.05, 0.14, 0.05, leather, 0, -0.02, 0));
  }
  if (eq.mainhand && /bow$/.test(eq.mainhand)) { // held by the grip at the very middle of the bow (the apex of its curve); the string runs behind, toward the body
    wg.clear(); const big = eq.mainhand.includes('long'), oak = eq.mainhand.startsWith('oak'), tkb = NEW_TREE[eq.mainhand.split('_')[0]], wd = flat(tkb ? parseInt(tkb.log.slice(1), 16) : oak ? 0xb08050 : 0x8a5a2b), h = big ? 1.25 : 0.95, r = h / 2;
    const sag = big ? 0.26 : 0.2, R = (h * h / 4 + sag * sag) / (2 * sag), ang = 2 * Math.asin(h / (2 * R)); // a shallow curve: the string sits `sag` behind the grip
    const piv = new THREE.Group(); piv.rotation.y = -Math.PI / 2; // the bulge (and the grip at its outermost point) faces forward, the string faces the archer
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.025, 4, 16, ang), wd); arc.rotation.z = -ang / 2; arc.position.x = -R; piv.add(arc, box(0.012, h, 0.012, flat(0xe8e0c8), -sag, 0, 0));
    wg.add(piv, box(0.07, 0.2, 0.07, leather, 0, 0, 0)); parts.weaponPose = POSE.bow;
  } else if (eq.mainhand && eq.mainhand.startsWith('staff_')) { // gripped in the middle like a walking staff, standing slightly tilted and in front of the arm
    wg.clear(); const col = { air: 0xcfe8f5, water: 0x3a7bd8, earth: 0x8a6a3a, fire: 0xe8601c }[eq.mainhand.slice(6)];
    wg.add(box(0.06, 1.5, 0.06, flat(0x6a4a2a), 0, 0, 0), ball(0.12, flat(col, { emissive: col, emissiveIntensity: 0.9 }), 0, 0.85, 0, 0)); parts.weaponPose = POSE.staff;
  }
  applyPose(hand, parts.weaponPose);
  if (eq.hands) for (const k of ['armL', 'armR']) { const a = parts[k]; if (a) a.add(box(0.15, 0.15, 0.15, metalMat(eq.hands), 0, -0.56, 0)); }
  if (eq.feet) for (const k of ['legL', 'legR']) { const l = parts[k]; if (l) l.add(box(0.24, 0.16, 0.33, metalMat(eq.feet), 0, -0.49, 0.04)); }
  if (eq.offhand) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 8), metalMat(eq.offhand)); sh.rotation.x = Math.PI / 2; sh.position.set(-0.46, 0.85, 0.12); g.add(sh, box(0.1, 0.1, 0.07, flat(0xe0d0a0), -0.46, 0.85, 0.16)); }
  try { addFlair3d(g, eq, parts); } catch (e) { /* plain armour is fine */ }
  g.userData.parts = parts; g.scale.setScalar(0.92); return g;
}

// Specialist NPCs, all built on the player model: leprechaun (farming), hillbilly (fishing), dwarf (mining),
// elf (woodcutting) and the hooded Slayer Master. `look.scale` is a number or [x, y, z].
export function makeNpc(def) {
  const L = def.look, race = def.race || def.role; const gold = flat(0xe3b341, { metalness: 0.5 });
  const h = makeHuman(race === 'dwarf' ? { head: 'iron_helm' } : {}, { skin: L.skin, hair: L.hair, shirt: L.shirt, pants: L.pants });
  if (race === 'slayer') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.29, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), flat(L.hat)); hood.position.set(0, 1.46, -0.02); h.add(hood);
    h.add(box(0.62, 1.0, 0.08, flat(dim(L.shirt, 0.75)), 0, 0.95, -0.2)); h.add(box(0.26, 0.2, 0.05, flat(0xe9e4d4), 0, 1.44, 0.2)); // cape + bone mask
    for (const sx of [-0.06, 0.06]) h.add(box(0.05, 0.05, 0.03, flat(0x2a0a0a), sx, 1.47, 0.23));
  } else if (race === 'leprechaun') {
    h.add(box(0.34, 0.2, 0.08, flat(L.beard), 0, 1.3, 0.19), box(0.26, 0.1, 0.07, flat(L.beard), 0, 1.22, 0.17));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.3, 8), flat(L.hat)); top.position.y = 1.8; h.add(top);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 10), flat(dim(L.hat, 0.8))); brim.position.y = 1.65; h.add(brim);
    h.add(box(0.14, 0.1, 0.03, gold, 0, 1.7, 0.215));
  } else if (race === 'dwarf') {
    const bd = flat(L.beard); h.add(box(0.44, 0.34, 0.1, bd, 0, 1.28, 0.2), box(0.34, 0.3, 0.09, bd, 0, 1.02, 0.18)); // big beard
    for (const sx of [-0.12, 0.12]) { h.add(box(0.07, 0.22, 0.07, bd, sx, 0.78, 0.18)); h.add(box(0.09, 0.05, 0.09, gold, sx, 0.66, 0.18)); } // braids with rings
    for (const sx of [-1, 1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 5), flat(0xe9e4d4)); horn.position.set(sx * 0.25, 1.68, 0); horn.rotation.z = -sx * 0.6; h.add(horn); }
  } else if (race === 'elf') {
    const hr = flat(L.hair); h.add(box(0.4, 0.7, 0.1, hr, 0, 1.2, -0.17), box(0.1, 0.5, 0.08, hr, -0.2, 1.3, -0.05), box(0.1, 0.5, 0.08, hr, 0.2, 1.3, -0.05)); // long hair
    for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 4), flat(L.skin)); ear.position.set(sx * 0.27, 1.54, 0); ear.rotation.z = -sx * 1.25; h.add(ear); }
    h.add(box(0.46, 0.04, 0.04, gold, 0, 1.62, 0.17)); h.add(ball(0.04, flat(0x7ad0ff, { emissive: 0x3aa0e0, emissiveIntensity: 0.8 }), 0, 1.62, 0.2, 0)); // circlet + gem
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 5, 14, Math.PI), flat(0x7a5230)); bow.position.set(0.1, 1.0, -0.28); bow.rotation.z = Math.PI / 2 + 0.1; h.add(bow); // bow on the back
    h.add(box(0.5, 0.12, 0.34, flat(dim(L.shirt, 0.8)), 0, 1.18, 0)); // leaf collar
  } else if (race === 'mage') {
    const robe = flat(dim(L.shirt, 1.0)), trim = flat(0xe3b341, { metalness: 0.4 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.62, 8), robe); skirt.position.y = 0.4; h.add(skirt); // long robe over the legs
    h.add(box(0.54, 0.05, 0.34, trim, 0, 0.72, 0)); h.add(box(0.5, 0.04, 0.04, trim, 0, 1.12, 0.17)); // belt + collar trim
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 10), flat(L.hat)); brim.position.y = 1.64; h.add(brim);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 8), flat(L.hat)); cone.position.set(0, 1.96, 0); cone.rotation.z = 0.12; h.add(cone); // pointy wizard hat
    h.add(box(0.4, 0.05, 0.4, trim, 0, 1.68, 0)); h.add(ball(0.05, flat(0x7ad0ff, { emissive: 0x3aa0e0, emissiveIntensity: 0.9 }), 0, 1.7, 0.22, 0));
    const bd = flat(L.beard); h.add(box(0.36, 0.3, 0.09, bd, 0, 1.28, 0.2), box(0.22, 0.26, 0.08, bd, 0, 1.02, 0.18)); // long white beard
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.9, 5), flat(0x6b4a2a)); staff.position.set(0.42, 0.95, 0.1); h.add(staff);
    h.add(ball(0.09, flat(0x9b6cf0, { emissive: 0x7a4ad0, emissiveIntensity: 0.9 }), 0.42, 1.95, 0.1, 0)); // glowing orb on the staff
  } else if (race === 'hillbilly') {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.05, 12), flat(L.hat)); hat.position.y = 1.66; h.add(hat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.2, 8), flat(L.hat)); crown.position.y = 1.76; h.add(crown); h.add(box(0.42, 0.05, 0.42, flat(0xa03030), 0, 1.7, 0).clone());
    h.add(box(0.36, 0.5, 0.05, flat(L.pants), 0, 0.86, 0.17)); for (const sx of [-0.14, 0.14]) h.add(box(0.06, 0.32, 0.05, flat(L.pants), sx, 1.12, 0.17)); // overalls + straps
    h.add(box(0.3, 0.12, 0.08, flat(L.beard), 0, 1.33, 0.19), box(0.18, 0.1, 0.06, flat(L.beard), 0, 1.25, 0.17)); // scruffy beard
    h.add(box(0.018, 0.02, 0.16, flat(0xe0c25a), 0.07, 1.4, 0.27)); // straw in the mouth
  }
  const sc = Array.isArray(L.scale) ? L.scale : [L.scale || 1, L.scale || 1, L.scale || 1]; h.scale.multiply(new THREE.Vector3(...sc)); return h;
}

export function makeShadow() { const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.06; return m; }

// ---------------------------------------------------------------- monsters
// Monsters without hand-made art get a body from their name: shape by keyword, colour and size from the id
function autoArt(id) {
  let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const has = (...w) => w.some((x) => id.includes(x));
  const kind = has('wyrm') ? 'drake' : has('moth', 'seraph') ? 'bird' : has('phantom', 'wraith', 'specter', 'revenant', 'wisp', 'reaver', 'gaunt') ? 'ghost' : has('imp', 'howler', 'mimic') ? 'imp'
    : has('troll', 'brute', 'ghoul', 'tyrant', 'bearer', 'hunter', 'stalker', 'creeper') ? (has('troll', 'tyrant', 'brute') ? 'giant' : 'humanoid') : 'beast';
  const col = new THREE.Color().setHSL((h % 360) / 360, 0.35 + (h % 7) / 25, 0.32 + (h % 5) / 40).getHex();
  return { kind, col, eye: [0xff3030, 0xffd030, 0x7affd0, 0xff7a30][h % 4], s: 0.75 + (h % 6) / 14 };
}
export function makeMonster(id) {
  const g = new THREE.Group(); const m = (geo, col, x, y, z, o = {}) => { const me = new THREE.Mesh(geo, flat(col, o)); me.position.set(x, y, z); g.add(me); return me; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  if (id === 'marsh_skitter') {
    m(new THREE.IcosahedronGeometry(0.3, 1), 0x3f6232, 0, 0.3, 0).scale.set(1.1, 0.7, 1.3); m(new THREE.IcosahedronGeometry(0.15, 0), 0x2c4522, 0, 0.32, 0.38);
    for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1; const l = m(new THREE.CylinderGeometry(0.03, 0.025, 0.5, 4), 0x26391c, s * 0.34, 0.2, ((i % 3) - 1) * 0.24); l.rotation.z = s * 1.0; }
    for (const sx of [-0.07, 0.07]) m(new THREE.IcosahedronGeometry(0.045, 0), 0xff3030, sx, 0.38, 0.5, { emissive: 0xff0000 });
  } else if (id === 'thornhide_boar') {
    m(B(0.75, 0.6, 1.2), 0x6e4c34, 0, 0.6, 0); m(B(0.55, 0.5, 0.5), 0x5c3f2a, 0, 0.58, 0.8); m(B(0.3, 0.22, 0.2), 0x8a6a52, 0, 0.5, 1.1);
    for (const [x, z] of [[-0.26, -0.42], [0.26, -0.42], [-0.26, 0.42], [0.26, 0.42]]) m(B(0.15, 0.36, 0.15), 0x3a2a1c, x, 0.18, z);
    for (const sx of [-0.14, 0.14]) { const t = m(new THREE.ConeGeometry(0.05, 0.28, 5), 0xf0e8d0, sx, 0.46, 1.12); t.rotation.x = Math.PI / 2; }
    for (let i = 0; i < 5; i++) m(new THREE.ConeGeometry(0.08, 0.28, 4), 0x2a1c12, 0, 0.98, -0.45 + i * 0.22);
  } else if (id === 'cellar_gnawer') {
    const b = m(new THREE.CapsuleGeometry(0.22, 0.6, 3, 6), 0x716d69, 0, 0.32, 0); b.rotation.x = Math.PI / 2; m(new THREE.ConeGeometry(0.17, 0.4, 5), 0x817d79, 0, 0.34, 0.6).rotation.x = Math.PI / 2;
    m(new THREE.CylinderGeometry(0.02, 0.045, 0.8, 4), 0xc99a8a, 0, 0.25, -0.7).rotation.x = Math.PI / 2.4;
    for (const sx of [-0.08, 0.08]) m(new THREE.IcosahedronGeometry(0.04, 0), 0xffcc00, sx, 0.42, 0.66, { emissive: 0xffaa00 });
    for (const sx of [-0.12, 0.12]) m(B(0.12, 0.12, 0.04), 0xb08a7a, sx, 0.55, 0.3); m(B(0.06, 0.12, 0.02), 0xf0e8d0, 0, 0.26, 0.78);
  } else if (id === 'ashbone_walker') {
    const bone = 0xd8d2c0;
    m(B(0.42, 0.62, 0.24), bone, 0, 1.1, 0); m(new THREE.IcosahedronGeometry(0.21, 1), bone, 0, 1.62, 0);
    for (const sx of [-0.1, 0.1]) { m(B(0.11, 0.82, 0.11), bone, sx, 0.41, 0); m(new THREE.IcosahedronGeometry(0.04, 0), 0xff6a1a, sx * 0.9, 1.66, 0.18, { emissive: 0xff4a00, emissiveIntensity: 1.6 }); }
    for (const sx of [-0.33, 0.33]) m(B(0.1, 0.72, 0.1), bone, sx, 1.1, 0);
    for (let i = 0; i < 3; i++) m(B(0.46, 0.045, 0.28), 0x2a2622, 0, 0.95 + i * 0.14, 0);
    m(B(0.07, 0.95, 0.03), 0x55555a, 0.44, 1.0, 0.1, { metalness: 0.5 });
  } else if (id === 'mire_leech') {
    for (let i = 0; i < 4; i++) m(new THREE.IcosahedronGeometry(0.2 - i * 0.02, 1), i % 2 ? 0x3f4a2a : 0x56602f, 0, 0.2, -0.45 + i * 0.3).scale.set(1, 0.7, 1.2);
    for (const sx of [-0.06, 0.06]) m(new THREE.IcosahedronGeometry(0.035, 0), 0xffd24a, sx, 0.28, 0.82, { emissive: 0xffa000 });
  } else if (id === 'gloom_bat') {
    m(new THREE.IcosahedronGeometry(0.22, 1), 0x35283f, 0, 1.0, 0); for (const sx of [-1, 1]) { const w = m(B(0.7, 0.04, 0.4), 0x241a2c, sx * 0.5, 1.05, 0); w.rotation.z = sx * 0.35; m(new THREE.ConeGeometry(0.06, 0.18, 4), 0x35283f, sx * 0.1, 1.25, 0.02); }
    for (const sx of [-0.07, 0.07]) m(new THREE.IcosahedronGeometry(0.035, 0), 0xff4040, sx, 1.03, 0.2, { emissive: 0xff0000 });
  } else if (id === 'crypt_spider') {
    m(new THREE.IcosahedronGeometry(0.34, 1), 0x2a2230, 0, 0.5, -0.2).scale.set(1, 0.8, 1.2); m(new THREE.IcosahedronGeometry(0.2, 1), 0x3a3040, 0, 0.5, 0.3);
    for (let i = 0; i < 8; i++) { const s = i < 4 ? -1 : 1, l = m(new THREE.CylinderGeometry(0.03, 0.02, 0.8, 4), 0x1c1622, s * 0.45, 0.4, ((i % 4) - 1.5) * 0.28); l.rotation.z = s * 0.9; }
    for (const sx of [-0.08, 0.08]) m(new THREE.IcosahedronGeometry(0.04, 0), 0xff2050, sx, 0.58, 0.46, { emissive: 0xff0030 });
  } else if (id === 'rust_golem') {
    m(B(0.9, 1.1, 0.6), 0x8a5a3a, 0, 1.2, 0, { metalness: 0.3 }); m(B(0.5, 0.45, 0.45), 0x7a4e32, 0, 2.0, 0); for (const sx of [-0.28, 0.28]) m(B(0.3, 0.7, 0.35), 0x7a4e32, sx, 0.35, 0); for (const sx of [-0.65, 0.65]) m(B(0.3, 0.9, 0.3), 0x8a5a3a, sx, 1.2, 0);
    for (const sx of [-0.12, 0.12]) m(B(0.1, 0.06, 0.04), 0xffb040, sx, 2.02, 0.24, { emissive: 0xff8000, emissiveIntensity: 1.6 }); g.scale.setScalar(1.1);
  } else if (id === 'wraith_acolyte') {
    m(new THREE.ConeGeometry(0.5, 1.9, 7), 0x2b2f52, 0, 0.95, 0); m(new THREE.IcosahedronGeometry(0.28, 1), 0x1b1d33, 0, 1.95, 0); for (const sx of [-0.1, 0.1]) m(new THREE.IcosahedronGeometry(0.05, 0), 0x70e0ff, sx, 1.97, 0.22, { emissive: 0x30c0ff, emissiveIntensity: 2 });
    m(B(0.05, 1.8, 0.05), 0x5a4a30, 0.6, 1.0, 0.15); m(new THREE.IcosahedronGeometry(0.14, 0), 0x70e0ff, 0.6, 1.95, 0.15, { emissive: 0x30c0ff, emissiveIntensity: 1.5 });
  } else if (id === 'stone_gargoyle') {
    m(B(0.8, 0.9, 0.55), 0x7a7a82, 0, 0.9, 0); m(new THREE.IcosahedronGeometry(0.32, 0), 0x8a8a92, 0, 1.6, 0.05); for (const sx of [-1, 1]) { const w = m(B(0.9, 0.7, 0.06), 0x5f5f68, sx * 0.8, 1.3, -0.2); w.rotation.z = sx * 0.4; m(new THREE.ConeGeometry(0.07, 0.3, 4), 0xdad6c8, sx * 0.22, 1.95, 0.05); }
    for (const sx of [-0.1, 0.1]) m(new THREE.IcosahedronGeometry(0.045, 0), 0xff5a30, sx, 1.62, 0.32, { emissive: 0xff3000, emissiveIntensity: 1.8 }); for (const sx of [-0.25, 0.25]) m(B(0.28, 0.5, 0.3), 0x6a6a72, sx, 0.25, 0); g.scale.setScalar(1.15);
  } else if (id === 'ember_knight') {
    m(B(0.7, 1.0, 0.45), 0x3a2a28, 0, 1.2, 0, { metalness: 0.5 }); m(new THREE.IcosahedronGeometry(0.3, 1), 0x4a3430, 0, 1.95, 0, { metalness: 0.5 }); m(B(0.5, 0.06, 0.04), 0xff7a1a, 0, 1.97, 0.28, { emissive: 0xff5a00, emissiveIntensity: 2.2 });
    for (const sx of [-0.22, 0.22]) m(B(0.26, 0.75, 0.3), 0x2e2220, sx, 0.4, 0); for (const sx of [-0.5, 0.5]) m(B(0.22, 0.85, 0.25), 0x3a2a28, sx, 1.2, 0); m(B(0.08, 1.7, 0.04), 0xff9a30, 0.7, 1.4, 0.2, { emissive: 0xff5a00, emissiveIntensity: 1.4 }); m(B(0.6, 0.7, 0.06), 0x5a2a20, -0.7, 1.2, 0.2, { metalness: 0.4 }); g.scale.setScalar(1.15);
  } else if (id === 'void_stalker') {
    m(new THREE.IcosahedronGeometry(0.5, 1), 0x120a1e, 0, 1.4, 0).scale.set(0.9, 1.5, 0.9); for (let i = 0; i < 6; i++) { const a = i * 1.047; const t = m(new THREE.ConeGeometry(0.08, 1.2, 4), 0x2a1448, Math.cos(a) * 0.45, 0.5, Math.sin(a) * 0.45); t.rotation.z = Math.cos(a) * 0.5; t.rotation.x = -Math.sin(a) * 0.5; }
    m(new THREE.IcosahedronGeometry(0.16, 1), 0xd050ff, 0, 1.7, 0.3, { emissive: 0xb020ff, emissiveIntensity: 2.4 }); for (const sx of [-0.2, 0.2]) m(new THREE.IcosahedronGeometry(0.06, 0), 0xffffff, sx, 1.9, 0.38, { emissive: 0xffffff, emissiveIntensity: 2 }); g.scale.setScalar(1.25);
  } else if (id === 'hollow_warden') {
    m(new THREE.ConeGeometry(0.85, 2.5, 8), 0x1d1b2a, 0, 1.25, 0); m(new THREE.CylinderGeometry(0.58, 0.66, 0.55, 8), 0x4d4d5c, 0, 2.25, 0, { metalness: 0.5 });
    for (const sx of [-1, 1]) m(new THREE.IcosahedronGeometry(0.3, 0), 0x5a5a6e, sx * 0.75, 2.5, 0, { metalness: 0.5 });
    m(new THREE.IcosahedronGeometry(0.44, 1), 0x58586e, 0, 2.75, 0, { metalness: 0.6 });
    for (const sx of [-0.16, 0.16]) m(new THREE.IcosahedronGeometry(0.065, 0), 0x7affd0, sx, 2.75, 0.38, { emissive: 0x30ffb0, emissiveIntensity: 2.2 });
    for (const sx of [-1, 1]) { const h = m(new THREE.ConeGeometry(0.11, 0.6, 5), 0xe8e0c8, sx * 0.42, 3.15, 0); h.rotation.z = -sx * 0.5; }
    m(B(0.11, 2.0, 0.05), 0x9b6cf0, 0.95, 1.5, 0.25, { emissive: 0x6a3cd0, emissiveIntensity: 0.9, metalness: 0.5 }); m(B(0.4, 0.07, 0.1), 0x3a2a1a, 0.95, 0.65, 0.25);
    g.scale.setScalar(1.2);
  }
  if (!g.children.length) { const bm = buildModel(id, flat); if (bm) return bm; }
  if (!g.children.length) { const a = MON_ART[id] || autoArt(id), k = a.kind, c = a.col, ey = (x, y, z) => m(new THREE.IcosahedronGeometry(0.05, 0), a.eye, x, y, z, { emissive: a.eye, emissiveIntensity: 1 });
    if (k === 'humanoid' || k === 'giant') { const w = k === 'giant' ? 1.3 : 1; m(B(0.5 * w, 0.75, 0.3 * w), c, 0, 0.95, 0); m(B(0.3 * w, 0.3, 0.3 * w), c, 0, 1.55, 0); for (const sx of [-1, 1]) { m(B(0.16 * w, 0.6, 0.16 * w), c, sx * 0.34 * w, 0.95, 0); m(B(0.18 * w, 0.6, 0.18 * w), 0x2a2420, sx * 0.14 * w, 0.3, 0); } ey(-0.08 * w, 1.58, 0.16 * w); ey(0.08 * w, 1.58, 0.16 * w); if (k === 'giant') m(B(0.14, 0.9, 0.14), 0x4a3220, 0.62, 0.9, 0.1); }
    else if (k === 'beast' || k === 'hopper') { const l = k === 'hopper' ? 0.7 : 1.1; m(B(0.5, 0.45, l), c, 0, 0.5, 0); m(B(0.34, 0.34, 0.4), c, 0, 0.6, l / 2 + 0.15); for (const [x, z] of [[-0.2, -l / 3], [0.2, -l / 3], [-0.2, l / 3], [0.2, l / 3]]) m(B(0.12, 0.34, 0.12), c, x, 0.17, z); m(B(0.08, 0.08, 0.5), c, 0, 0.62, -l / 2 - 0.2).rotation.x = -0.5; ey(-0.09, 0.66, l / 2 + 0.34); ey(0.09, 0.66, l / 2 + 0.34); }
    else if (k === 'imp') { m(new THREE.IcosahedronGeometry(0.3, 1), c, 0, 0.5, 0); m(new THREE.IcosahedronGeometry(0.2, 1), c, 0, 0.95, 0); for (const sx of [-1, 1]) { m(new THREE.ConeGeometry(0.06, 0.25, 4), 0x401810, sx * 0.14, 1.2, 0); m(B(0.4, 0.04, 0.3), 0x7a2a18, sx * 0.4, 0.75, -0.1); } ey(-0.07, 0.98, 0.17); ey(0.07, 0.98, 0.17); }
    else if (k === 'ghost') { const gm = m(new THREE.ConeGeometry(0.45, 1.5, 8), c, 0, 0.85, 0, { transparent: true, opacity: 0.82, emissive: c, emissiveIntensity: 0.3 }); gm.rotation.x = Math.PI; m(new THREE.IcosahedronGeometry(0.28, 1), c, 0, 1.65, 0, { transparent: true, opacity: 0.9, emissive: c, emissiveIntensity: 0.4 }); ey(-0.1, 1.68, 0.24); ey(0.1, 1.68, 0.24); }
    else if (k === 'drake') { for (let i = 0; i < 6; i++) m(new THREE.IcosahedronGeometry(0.34 - i * 0.04, 1), c, 0, 0.4 + (i === 0 ? 0.5 : 0), -i * 0.42 + 0.3); m(B(0.34, 0.3, 0.5), c, 0, 1.0, 0.65); ey(-0.1, 1.1, 0.9); ey(0.1, 1.1, 0.9); for (const sx of [-1, 1]) m(B(0.7, 0.04, 0.5), shade2(c), sx * 0.6, 0.95, -0.1); }
    else if (k === 'bird') { m(new THREE.IcosahedronGeometry(0.3, 1), c, 0, 0.9, 0).scale.set(1, 1.2, 1); m(new THREE.IcosahedronGeometry(0.17, 1), c, 0, 1.4, 0.15); m(new THREE.ConeGeometry(0.06, 0.25, 4), 0xe8c040, 0, 1.38, 0.38).rotation.x = Math.PI / 2; for (const sx of [-1, 1]) m(B(0.9, 0.05, 0.4), shade2(c), sx * 0.6, 1.0, 0); ey(-0.07, 1.46, 0.28); ey(0.07, 1.46, 0.28); }
    g.scale.setScalar(a.s); }
  return g;
}
export const makePet = (id, monster) => { if (monster) { const g = new THREE.Group(); g.add(makeMonster(monster)); g.scale.setScalar(0.32); return g; } return makeMonster('pet_' + id); };
const boneTint = (id) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return `hsl(${h},35%,78%)`; };
const BIG_BONES = new Set(['colossus_bones', 'serpent_bones', 'king_bones', 'drake_bones', 'ogre_bones', 'magma_bones', 'obsidian_bones', 'dread_bones']);
const shade2 = (c) => { const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255; return ((r * 0.7 | 0) << 16) | ((gg * 0.7 | 0) << 8) | (b * 0.7 | 0); };

// ---------------------------------------------------------------- pixel-art item icons (24x24, shown pixelated)
const ICON_CACHE = {};
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
function shade(n, f) { const r = Math.min(255, ((n >> 16) & 255) * f | 0), g = Math.min(255, ((n >> 8) & 255) * f | 0), b = Math.min(255, (n & 255) * f | 0); return `rgb(${r},${g},${b})`; }
const ICON_CV = {};
// Custom pixel icons for the chest buttons and for "noted" items (a square-ish parchment with the item drawn small on it).
const UI_ICONS = {
  // parchment note with curled corners and a folded top-right corner (no item on it)
  ui_noted: (x, P) => P(),
  // a backpack: flap, front pocket and straps
  ui_backpack: (x, P, poly, circ) => { poly([[6, 8], [18, 8], [20, 21], [4, 21]], '#b8742f'); poly([[7, 4], [17, 4], [18, 8], [6, 8]], '#d08a3c'); x.fillStyle = '#16100a'; x.fillRect(11, 5, 2, 2); poly([[8, 14], [16, 14], [16, 19], [8, 19]], '#8a5320'); x.fillStyle = '#e3b341'; x.fillRect(11, 15, 2, 2); poly([[3, 10], [5, 10], [5, 18], [3, 18]], '#6e4118'); poly([[19, 10], [21, 10], [21, 18], [19, 18]], '#6e4118'); },
  // a cuirass (chest plate) with an arrow pointing away from it
  ui_deposit_equipped: (x, P, poly) => { poly([[3, 6], [7, 4], [9, 6], [11, 6], [11, 18], [3, 18], [3, 12]], '#aab4c0'); poly([[3, 6], [7, 4], [9, 6], [9, 9], [3, 9]], '#cfd8e3'); x.fillStyle = '#16100a'; x.fillRect(6, 11, 3, 1); x.fillRect(6, 14, 3, 1); poly([[13, 10], [18, 10], [18, 7], [23, 12], [18, 17], [18, 14], [13, 14]], '#e3b341'); },
};
export function iconUrl(id) {
  if (ICON_CACHE[id]) return ICON_CACHE[id];
  const OUTL = '#16100a';
  if (id.startsWith('note_') || UI_ICONS[id]) {
    const cv0 = document.createElement('canvas'); cv0.width = cv0.height = 24; const x0 = cv0.getContext('2d'); x0.imageSmoothingEnabled = false;
    const poly0 = (pts, fill) => { x0.beginPath(); pts.forEach(([a, b], i) => (i ? x0.lineTo(a, b) : x0.moveTo(a, b))); x0.closePath(); x0.fillStyle = fill; x0.fill(); x0.lineWidth = 1; x0.strokeStyle = OUTL; x0.stroke(); };
    const parchment = () => { poly0([[3, 4], [21, 4], [21, 20], [3, 20]], '#e8d9a8'); poly0([[3, 4], [21, 4], [21, 7], [3, 7]], '#f3e8c0'); poly0([[3, 17], [21, 17], [21, 20], [3, 20]], '#cdb97c'); poly0([[16, 4], [21, 4], [21, 9]], '#b89c5a'); x0.fillStyle = '#b89c5a'; for (const yy of [10, 13]) x0.fillRect(5, yy, 9, 1); };
    if (UI_ICONS[id]) UI_ICONS[id](x0, parchment, poly0);
    else { parchment(); const base = id.slice(5); iconUrl(base); const bc = ICON_CV[base]; if (bc) { x0.imageSmoothingEnabled = false; x0.drawImage(bc, 0, 0, 24, 24, 6, 6, 12, 12); } }
    ICON_CV[id] = cv0; return (ICON_CACHE[id] = cv0.toDataURL());
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 24; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  const OUT = '#16100a';
  const poly = (pts, fill) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = 1; x.strokeStyle = OUT; x.stroke(); };
  const circ = (a, b, r, fill) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = fill; x.fill(); x.lineWidth = 1; x.strokeStyle = OUT; x.stroke(); };
  const line = (a, b, c2, d, col, w = 2) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.lineWidth = w + 2; x.strokeStyle = OUT; x.stroke(); x.lineWidth = w; x.strokeStyle = col; x.stroke(); };
  const M = metalOf(id), mcol = hex(M), mlt = shade(M, 1.35), mdk = shade(M, 0.7);
  const ORE = { copper_ore: 0xd9783a, tin_ore: 0xdfe6ee, iron_ore: 0xb0583a, gold_ore: 0xe3b341, ...NEW_ORE };
  if (id === 'gold') { for (let i = 0; i < 3; i++) circ(8 + i * 4, 16 - i * 3, 5, '#e3b341'); circ(12, 10, 5, '#f4cf5e'); x.fillStyle = '#b88a1c'; x.fillRect(11, 8, 2, 4); }
  else if (id === 'ironvow_pin') { poly([[11, 3], [13, 3], [13, 15], [12, 20], [11, 15]], '#8d97a6'); x.fillStyle = '#c9d1dc'; x.fillRect(11, 3, 1, 12); poly([[8, 3], [16, 3], [16, 6], [8, 6]], '#5a6371'); x.fillStyle = '#ffd24a'; x.fillRect(11, 4, 2, 1); }
  else if (id === 'singing_stone') { poly([[6, 17], [5, 11], [9, 6], [15, 6], [19, 11], [18, 17], [12, 20]], '#7e8794'); poly([[9, 6], [15, 6], [13, 11], [8, 11]], '#a4adba'); x.strokeStyle = '#7fd4ff'; x.lineWidth = 1; for (const r of [8, 10]) { x.beginPath(); x.arc(12, 12, r, -0.9, 0.9); x.stroke(); } }
  else if (id === 'sand') { poly([[3, 19], [8, 10], [12, 7], [16, 10], [21, 19]], '#dcc486'); poly([[8, 10], [12, 7], [16, 10], [12, 12]], '#f0dca0'); for (const [a2, b2] of [[8, 16], [13, 15], [17, 17], [11, 18]]) { x.fillStyle = '#b89c5a'; x.fillRect(a2, b2, 1, 1); } }
  else if (id === 'molten_glass') { poly([[5, 11], [19, 11], [20, 20], [4, 20]], '#4a4640'); poly([[6, 11], [18, 11], [19, 14], [5, 14]], '#ff9a30'); poly([[8, 8], [16, 8], [17, 12], [7, 12]], '#ffd060'); circ(12, 7, 2, '#fff0b0'); circ(9, 5, 1, '#ffd060'); }
  else if (id.startsWith('orb_u_')) { const t = +id.slice(-1); circ(12, 12, 8, '#cfe8f0'); circ(10, 10, 3, '#ffffff'); x.strokeStyle = '#7ab0c8'; x.lineWidth = 1; x.beginPath(); x.arc(12, 12, 5.5, 0.3, 2.2); x.stroke(); for (let k = 0; k < t; k++) { x.fillStyle = '#7ab0c8'; x.fillRect(5 + k * 3, 21, 2, 2); } }
  else if (id.startsWith('orb_')) { const m = id.match(/^orb_(air|water|earth|fire)_(\d)$/); const col = { air: '#e0f4ff', water: '#3a7bd8', earth: '#9a7a3a', fire: '#ff6a1c' }[m[1]], t = +m[2]; circ(12, 12, 8, col); circ(12, 12, 5, shade(parseInt(col.slice(1), 16), 1.35)); circ(10, 10, 2, '#ffffff'); if (m[1] === 'fire') poly([[12, 6], [15, 12], [12, 17], [9, 12]], '#ffd060'); else if (m[1] === 'water') poly([[12, 6], [16, 13], [12, 18], [8, 13]], '#bfe0ff'); else if (m[1] === 'earth') poly([[7, 16], [10, 8], [14, 8], [17, 16]], '#6a4a1a'); else { line(7, 12, 17, 12, '#ffffff', 1); line(8, 15, 15, 15, '#ffffff', 1); line(9, 9, 16, 9, '#ffffff', 1); } for (let k = 0; k < t; k++) { x.fillStyle = '#ffd24d'; x.fillRect(5 + k * 3, 21, 2, 2); } }
  else if (id.startsWith('staffpole_')) { const t = +id.slice(-1), c = ['#a07a4a', '#7a8a4a', '#8a4a30', '#5a6a88', '#c0903a'][t - 1]; line(5, 21, 18, 4, c, 3); for (let k = 0; k < t; k++) { const f = (k + 1) / (t + 1); line(5 + 13 * f - 2, 21 - 17 * f - 1, 5 + 13 * f + 2, 21 - 17 * f + 1, '#ffd24d', 1); } poly([[16, 2], [20, 2], [21, 6], [17, 6]], shade(parseInt(c.slice(1), 16), 1.3)); }
  else if (id.startsWith('bait_')) { const c = { bait_worm: '#d98a8a', bait_cricket: '#6b8e23', bait_minnow: '#9ec9e8', bait_squid: '#e8b4d8', bait_glow: '#7dffb8' }[id]; poly([[5, 14], [8, 9], [14, 8], [19, 12], [17, 18], [9, 19]], c); poly([[5, 14], [8, 9], [10, 11], [8, 15]], '#ffffffaa'); line(14, 4, 14, 9, '#ccc', 1); line(14, 4, 18, 3, '#ccc', 1); line(11, 13, 16, 14, '#00000044', 1); }
  else if (id === 'ranger_hide') { poly([[3, 7], [10, 3], [20, 6], [21, 16], [12, 21], [4, 15]], '#8a5a2b'); poly([[3, 7], [10, 3], [12, 8], [6, 11]], '#a9743d'); line(9, 12, 17, 14, '#5e3a17', 1); line(8, 16, 15, 17, '#5e3a17', 1); }
  else if (id.startsWith('quiver_')) { const t = +id.slice(-1), c = ['#b07a3c', '#4c8f5a', '#6a4bc0'][t - 1]; poly([[8, 7], [16, 3], [20, 17], [11, 21]], c); poly([[8, 7], [16, 3], [17, 6], [9, 10]], '#e8d3a6'); for (let k = 0; k < t + 1; k++) { line(10 + k * 2, 6 - k, 9 + k * 2, 1, '#eee', 1); poly([[8 + k * 2, 2], [9 + k * 2, 0], [11 + k * 2, 2]], '#bbb'); } line(10, 14, 17, 12, '#f5e6c4', 1); }
  else if (id === 'runic_cloth') { poly([[3, 6], [17, 4], [21, 17], [7, 20]], '#7b5ec9'); poly([[3, 6], [17, 4], [18, 8], [5, 10]], '#9a82e0'); line(8, 12, 16, 11, '#e9dcff', 1); line(9, 16, 17, 15, '#e9dcff', 1); poly([[19, 1], [20, 3], [22, 4], [20, 5], [19, 7], [18, 5], [16, 4], [18, 3]], '#ffd24d'); }
  else if (id.startsWith('essence_bag_')) { const t = ['small', 'medium', 'large', 'huge', 'colossal'].indexOf(id.slice(12)), col = ['#a9b3c1', '#6fb3d9', '#7bc86c', '#c986e0', '#ffb030'][t], w = 3 + t; poly([[6 - w / 4, 8], [18 + w / 4, 8], [21 + w / 3, 14], [19 + w / 4, 21], [5 - w / 4, 21], [3 - w / 3, 14]], '#5a4a86'); poly([[8, 3], [16, 3], [18, 8], [6, 8]], '#7b5ec9'); line(6, 8, 18, 8, col, 2); poly([[12, 11], [15, 15], [12, 19], [9, 15]], col); for (let i = 0; i <= t; i++) circ(4 + i * 4, 22.5, 1.2, col); }
  else if (id === 'ore_sack' || id === 'gem_sack' || id === 'log_bag' || id === 'fish_barrel') { // legendary bags: gold trim and a sparkle
    if (id === 'fish_barrel') { poly([[5, 7], [19, 7], [21, 12], [19, 21], [5, 21], [3, 12]], '#8a5a2b'); poly([[5, 7], [19, 7], [20, 10], [4, 10]], '#a8733a'); line(4, 12, 20, 12, '#e3b341', 1); line(4, 18, 20, 18, '#e3b341', 1); poly([[8, 14], [12, 12], [16, 14], [12, 16]], '#8fc4ff'); poly([[15, 14], [18, 12], [18, 16]], '#6aa0d8'); }
    else if (id === 'log_bag') { poly([[6, 8], [18, 8], [21, 14], [19, 21], [5, 21], [3, 14]], '#6a4a2a'); poly([[7, 4], [17, 4], [18, 8], [6, 8]], '#8a6a3a'); line(6, 8, 18, 8, '#e3b341', 2); circ(9, 15, 3, '#c9a070'); circ(15, 15, 3, '#c9a070'); circ(12, 18, 2, '#b08050'); }
    else { poly([[6, 8], [18, 8], [21, 14], [19, 21], [5, 21], [3, 14]], '#7a6a55'); poly([[8, 3], [16, 3], [18, 8], [6, 8]], '#9a8a70'); line(6, 8, 18, 8, '#e3b341', 2); if (id === 'ore_sack') { circ(9, 15, 2.5, '#d9783a'); circ(15, 14, 2.5, '#dfe6ee'); circ(12, 18, 2.5, '#b0583a'); } else { poly([[8, 14], [10, 12], [12, 14], [10, 17]], '#3a6ad8'); poly([[13, 13], [15, 11], [17, 13], [15, 16]], '#d03030'); poly([[11, 17], [13, 15], [15, 17], [13, 20]], '#2fa85a'); } }
    poly([[20, 1], [21, 3], [23, 4], [21, 5], [20, 7], [19, 5], [17, 4], [19, 3]], '#ffd24d');
  }
  else if (id.startsWith('badge_')) { const col = { initiation: '#cfd8e3', recognition: '#6fb3ff', mastery: '#d9954a', ascendancy: '#b58cff', transcendence: '#ffd24d' }[id.slice(6)] || '#ccc'; circ(12, 12, 9, '#2b323c'); circ(12, 12, 7, col); poly([[12, 6], [14, 11], [19, 11], [15, 14], [17, 19], [12, 16], [7, 19], [9, 14], [5, 11], [10, 11]], '#fff7d6'); }
  else if (id === 'marks') { for (let i = 0; i < 3; i++) poly([[4 + i * 3, 17 - i * 3], [8 + i * 3, 13 - i * 3], [12 + i * 3, 17 - i * 3], [8 + i * 3, 21 - i * 3]], '#3d86d8'); poly([[6, 8], [12, 3], [18, 8], [12, 13]], '#7cc4ff'); poly([[12, 3], [18, 8], [12, 13]], '#4a9be8'); circ(12, 8, 2, '#e8f6ff'); }
  else if (id === 'slayer_ration' || id === 'guild_ration') { const band = id === 'guild_ration' ? '#3d86d8' : '#c0392b'; poly([[3, 15], [5, 9], [19, 9], [21, 15], [19, 20], [5, 20]], '#c98a4b'); poly([[5, 9], [19, 9], [20, 12], [4, 12]], '#e0a763'); poly([[10, 9], [14, 9], [14, 20], [10, 20]], band); }
  else if (ORE[id]) { poly([[3, 17], [6, 8], [12, 5], [19, 9], [21, 17], [12, 20]], '#7b746c'); poly([[6, 8], [12, 5], [14, 11], [8, 12]], '#938b82'); for (const [a, b] of [[9, 15], [15, 13], [13, 17]]) { x.fillStyle = hex(ORE[id]); x.fillRect(a, b, 3, 2); } }
  else if (id.endsWith('_bar')) { poly([[3, 17], [7, 9], [20, 9], [22, 17]], mcol); poly([[7, 9], [20, 9], [19, 12], [6, 12]], mlt); poly([[3, 17], [22, 17], [21, 14], [5, 14]], mdk); }
  else if (id === 'logs' || id === 'oak_logs' || (id.endsWith('_logs') && NEW_TREE[id.slice(0, -5)])) { const w = id === 'logs' ? '#8a5a2b' : id === 'oak_logs' ? '#b08050' : NEW_TREE[id.slice(0, -5)].log; for (const [a, b] of [[4, 13], [4, 6]]) { poly([[a, b], [a + 15, b], [a + 15, b + 6], [a, b + 6]], w); circ(a + 16, b + 3, 3.3, '#d9b27a'); circ(a + 16, b + 3, 1.2, '#8a5a2b'); } poly([[7, 15], [20, 15], [20, 21], [7, 21]], w); circ(21, 18, 3, '#d9b27a'); }
  else if (id === 'raw_shrimp') { x.beginPath(); x.arc(12, 13, 7, 3.4, 6.2); x.lineWidth = 6; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 4; x.strokeStyle = '#f09a86'; x.stroke(); circ(6, 14, 2, '#f09a86'); line(18, 15, 21, 19, '#f09a86', 2); }
  else if (id === 'raw_trout') { poly([[3, 12], [9, 6], [17, 7], [21, 12], [17, 17], [9, 18]], '#9fc0d4'); poly([[19, 12], [23, 7], [23, 17]], '#7ba0b8'); poly([[3, 12], [9, 6], [17, 7], [9, 11]], '#c6dcea'); x.fillStyle = '#16100a'; x.fillRect(6, 11, 2, 2); }
  else if (id === 'bone' || id === 'ashbone' || id.endsWith('_bones')) {
    const tint = { bone: '#ece6d4', boar_bones: '#e2d2b0', gnawer_bones: '#d9c9a8', leech_bones: '#c4d6b0', bat_bones: '#cdbfe0', ashbone: '#cfc7b8', spider_bones: '#b8b0c8', golem_bones: '#c9a27a', wraith_bones: '#a9e0f0', gargoyle_bones: '#aab0b8', ember_bones: '#ffb070', warden_bones: '#f5e8a8', void_bones: '#a98be0' }[id] || boneTint(id), big = BIG_BONES.has(id) || id === 'warden_bones' || id === 'void_bones' || id === 'ember_bones' || id === 'gargoyle_bones';
    const w = big ? 4 : 3; line(5, 19, 19, 5, tint, w); circ(5, 17, w - 1, tint); circ(7, 19, w - 1, tint); circ(17, 5, w - 1, tint); circ(19, 7, w - 1, tint);
    if (big) { line(4, 6, 10, 12, tint, 2); circ(4, 5, 2, tint); circ(5, 7, 2, tint); }
    if (id === 'ashbone' || id === 'ember_bones') circ(12, 12, 1.5, '#ff6a1a'); if (id === 'wraith_bones' || id === 'void_bones') circ(12, 12, 1.5, '#ffffff');
  }
  else if (id === 'hide') { poly([[3, 8], [9, 4], [16, 5], [21, 9], [20, 17], [14, 21], [7, 19], [4, 14]], '#9a6b46'); poly([[9, 4], [16, 5], [15, 11], [9, 10]], '#b78556'); }
  else if (id.endsWith('pickaxe')) { line(5, 20, 17, 8, '#7a5230', 2); x.beginPath(); x.arc(14, 11, 9, 3.6, 5.5); x.lineWidth = 5; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 3; x.strokeStyle = mcol; x.stroke(); }
  else if (id.endsWith('hatchet')) { line(6, 21, 15, 5, '#7a5230', 2); poly([[13, 4], [21, 6], [21, 13], [14, 11]], mcol); poly([[13, 4], [21, 6], [20, 8], [14, 7]], mlt); }
  else if (id === 'small_net') { line(5, 21, 13, 12, '#7a5230', 2); circ(15, 9, 7, '#9fb67a'); x.strokeStyle = '#4a5a30'; x.lineWidth = 1; for (let i = -6; i <= 6; i += 3) { x.beginPath(); x.moveTo(15 + i, 3); x.lineTo(15 + i, 15); x.moveTo(9, 9 + i); x.lineTo(21, 9 + i); x.stroke(); } }
  else if (id === 'hammer') { line(6, 20, 16, 8, '#7a5230', 2); poly([[10, 3], [21, 3], [21, 10], [10, 10]], '#8a8f98'); poly([[10, 3], [21, 3], [21, 5], [10, 5]], '#b0b6c0'); }
  else if (id.endsWith('dagger')) { poly([[17, 3], [20, 6], [10, 15], [8, 13]], mcol); poly([[17, 3], [20, 6], [18, 6]], mlt); line(6, 12, 12, 18, '#5a3a1e', 2); line(5, 20, 8, 17, '#5a3a1e', 3); }
  else if (id.endsWith('sword') || id === 'wardens_edge') { const col = id === 'wardens_edge' ? '#9b6cf0' : mcol; poly([[19, 2], [22, 5], [9, 18], [6, 15]], col); poly([[19, 2], [22, 5], [20, 5]], '#f0f0ff'); line(4, 12, 12, 20, '#5a3a1e', 2); line(3, 21, 7, 17, '#5a3a1e', 3); if (id === 'wardens_edge') { x.fillStyle = '#d8c0ff'; x.fillRect(14, 9, 2, 2); } }
  else if (id.endsWith('helm')) { poly([[4, 18], [4, 11], [8, 5], [16, 5], [20, 11], [20, 18], [15, 18], [15, 13], [9, 13], [9, 18]], mcol); poly([[8, 5], [16, 5], [18, 8], [6, 8]], mlt); }
  else if (id.endsWith('body')) { poly([[3, 7], [8, 4], [10, 6], [14, 6], [16, 4], [21, 7], [19, 12], [17, 11], [17, 20], [7, 20], [7, 11], [5, 12]], mcol); poly([[8, 4], [10, 6], [14, 6], [16, 4], [14, 9], [10, 9]], mlt); line(12, 9, 12, 20, mdk, 1); }
  else if (id.endsWith('legs')) { poly([[6, 3], [18, 3], [19, 21], [13, 21], [12, 10], [11, 21], [5, 21]], mcol); poly([[6, 3], [18, 3], [18, 6], [6, 6]], mlt); }
  else if (id.endsWith('gauntlets')) { poly([[4, 12], [4, 6], [8, 6], [8, 12]], mcol); poly([[9, 12], [9, 4], [13, 4], [13, 12]], mcol); poly([[14, 12], [14, 5], [18, 5], [18, 12]], mcol); poly([[3, 12], [19, 12], [20, 16], [20, 21], [6, 21], [4, 16]], mcol); poly([[3, 12], [19, 12], [19, 15], [4, 15]], mlt); line(7, 18, 18, 18, mdk, 1); }
  else if (id.endsWith('boots') && !id.includes('_hide_')) { poly([[6, 3], [14, 3], [14, 14], [21, 16], [21, 21], [6, 21]], mcol); poly([[6, 3], [14, 3], [14, 7], [6, 7]], mlt); line(6, 18, 21, 18, mdk, 1); }
  else if (id.endsWith('shield')) { poly([[4, 4], [20, 4], [20, 13], [12, 21], [4, 13]], mcol); poly([[4, 4], [20, 4], [20, 7], [4, 7]], mlt); circ(12, 11, 3, mdk); }
  else if (drawMore(id, { x, poly, circ, line, hex, shade, OUT, mcol })) { /* drawn */ }
  else { circ(12, 12, 7, '#aaa'); }
  try { drawFlair(id, { x, poly, circ, line, mcol }, shade); } catch (e) { /* the plain icon is fine */ }
  ICON_CV[id] = cv; return (ICON_CACHE[id] = cv.toDataURL());
}

// Icons for the farming / cooking / fishing / tool content (24x24 pixel art, drawn procedurally).
const CROP_COL = { mirepotato: '#b98b52', bog_onion: '#c9a3d4', hearthwheat: '#e0c25a', sunberry: '#d9402e', marshmint: '#5fb870', ...NEW_CROP };
const GEM_COL = { sapphire: '#3a6ad8', emerald: '#2fa85a', ruby: '#d03030', diamond: '#dff0ff', ...NEW_GEM };
const RUNE_COL = { nature: '#4fcf5a', air: '#cfe8f5', water: '#3a7bd8', earth: '#8a6a3a', fire: '#e8601c', cosmic: '#c27ae0', mist: '#9fc8e8', dust: '#c8b890', mud: '#6a5a40', smoke: '#9a9a9a', steam: '#e8e8f0', lava: '#e8401c', chaos: '#f2c811', wrath: '#e8661a' };
const ENCH_GEM = { tides: 'sapphire', gales: 'emerald', embers: 'ruby', bedrock: 'diamond', ...NEW_ENCH_GEM };
// Icons for ranged / fletching / crafting / magic / runecrafting content.
function drawNew(id, { x, poly, circ, line, shade, OUT, mcol }) {
  const W = '#7a5230', hexn = (c) => parseInt(c.slice(1), 16);
  const cm = id.endsWith('_rune') && COMBO_COL[id.slice(0, -5)];
  if (cm) { poly([[5, 4], [19, 4], [20, 20], [4, 20]], '#8f8a80'); poly([[5, 4], [19, 4], [19, 7], [5, 7]], '#b0aba0'); poly([[7, 9], [17, 9], [7, 18]], cm[0]); poly([[17, 9], [17, 18], [7, 18]], cm[1]); return true; }
  if (id.endsWith('_arrowhead')) { for (const [a, b] of [[8, 8], [15, 13], [9, 16]]) poly([[a, b - 3], [a + 3, b + 2], [a - 3, b + 2]], mcol); return true; }
  if (id.endsWith('_arrow') && id !== 'arrow_shaft') { line(4, 20, 17, 7, '#c9a878', 2); poly([[17, 3], [21, 8], [15, 8]], mcol); line(4, 20, 7, 17, '#e8e0c8', 2); line(6, 22, 9, 19, '#e8e0c8', 1); return true; }
  if (id.endsWith('_cape')) { const c = hexn('#' + capeColour(id).toString(16).padStart(6, '0')), cs = '#' + c.toString(16).padStart(6, '0'), lt = shade(c, 1.3), dk = shade(c, 0.7);
    poly([[7, 3], [17, 3], [21, 20], [3, 20]], cs); poly([[7, 3], [17, 3], [16, 7], [8, 7]], lt); line(12, 8, 12, 19, dk, 1); circ(12, 5, 2, '#e3b341');
    if (id === 'maxed_cape') { x.fillStyle = '#ffffff'; x.fillRect(8, 11, 2, 2); x.fillRect(14, 13, 2, 2); x.fillRect(11, 16, 2, 2); } return true; }
  if (id.endsWith('_cloth')) { poly([[3, 7], [18, 4], [21, 9], [20, 19], [5, 20], [3, 14]], mcol); poly([[3, 7], [18, 4], [21, 9], [8, 11]], shade(parseInt(mcol.slice(1), 16), 1.2)); line(6, 15, 18, 15, shade(parseInt(mcol.slice(1), 16), 0.75), 1); return true; }
  if (HIDE_COL[id]) { const c = HIDE_COL[id]; poly([[3, 8], [9, 4], [16, 5], [21, 9], [20, 17], [14, 21], [7, 19], [4, 14]], c); poly([[9, 4], [16, 5], [15, 11], [9, 10]], shade(parseInt(c.slice(1), 16), 1.3)); return true; }
  const rb = id.match(/^[a-z]+_(hat|gloves|slippers|robe_bottom|robe_top)$/);
  if (rb && CLOTH_COL[id.split('_')[0]] !== undefined) { const lt = shade(parseInt(mcol.slice(1), 16), 1.25), dk = shade(parseInt(mcol.slice(1), 16), 0.7), k = rb[1];
    if (k === 'hat') { poly([[3, 18], [21, 18], [17, 15], [7, 15]], dk); poly([[7, 15], [17, 15], [13, 3], [11, 3]], mcol); poly([[11, 3], [13, 3], [14, 6], [10, 6]], lt); }
    else if (k === 'gloves') { poly([[5, 8], [10, 8], [10, 20], [5, 20]], mcol); poly([[14, 8], [19, 8], [19, 20], [14, 20]], mcol); poly([[5, 8], [10, 8], [10, 11], [5, 11]], lt); poly([[14, 8], [19, 8], [19, 11], [14, 11]], lt); }
    else if (k === 'slippers') { poly([[3, 12], [10, 10], [10, 19], [3, 19]], mcol); poly([[13, 12], [20, 10], [20, 19], [13, 19]], mcol); poly([[3, 12], [10, 10], [10, 13], [3, 13]], lt); poly([[13, 12], [20, 10], [20, 13], [13, 13]], lt); }
    else if (k === 'robe_bottom') { poly([[6, 3], [18, 3], [21, 21], [3, 21]], mcol); poly([[6, 3], [18, 3], [18, 6], [6, 6]], lt); line(12, 6, 12, 21, dk, 1); }
    else { poly([[2, 8], [8, 4], [10, 6], [14, 6], [16, 4], [22, 8], [19, 14], [17, 12], [18, 21], [6, 21], [7, 12], [5, 14]], mcol); poly([[8, 4], [10, 6], [14, 6], [16, 4], [14, 9], [10, 9]], lt); line(12, 9, 12, 21, dk, 1); line(7, 16, 17, 16, lt, 1); }
    return true; }
  if (id === 'harpoon') { line(5, 21, 17, 6, '#7a5230', 2); poly([[15, 2], [21, 4], [18, 9], [16, 8]], '#c9ced6'); poly([[12, 5], [16, 8], [13, 9]], '#c9ced6'); line(14, 7, 20, 3, '#c9ced6', 1); return true; }
  const hd = id.match(/^[a-z]+_hide_(coif|vambraces|boots|legs|body)$/);
  if (hd) { const hb = HIDE_ARMOR[id.split('_')[0]] ?? 0x7a5a40, col = '#' + hb.toString(16).padStart(6, '0'), lt = shade(hb, 1.3); const k = hd[1];
    if (k === 'coif') { poly([[4, 19], [4, 10], [8, 4], [16, 4], [20, 10], [20, 19], [16, 19], [15, 12], [9, 12], [8, 19]], col); poly([[8, 4], [16, 4], [18, 8], [6, 8]], lt); }
    else if (k === 'vambraces') { poly([[4, 5], [10, 5], [10, 20], [4, 20]], col); poly([[14, 5], [20, 5], [20, 20], [14, 20]], col); line(4, 9, 10, 9, lt, 1); line(14, 9, 20, 9, lt, 1); }
    else if (k === 'boots') { poly([[5, 4], [11, 4], [11, 15], [20, 17], [20, 21], [5, 21]], col); poly([[5, 4], [11, 4], [11, 7], [5, 7]], lt); }
    else if (k === 'legs') { poly([[6, 3], [18, 3], [19, 21], [13, 21], [12, 10], [11, 21], [5, 21]], col); poly([[6, 3], [18, 3], [18, 6], [6, 6]], lt); }
    else { poly([[3, 7], [8, 4], [10, 6], [14, 6], [16, 4], [21, 7], [19, 12], [17, 11], [17, 20], [7, 20], [7, 11], [5, 12]], col); poly([[8, 4], [10, 6], [14, 6], [16, 4], [14, 9], [10, 9]], lt); }
    for (const [a, b] of [[7, 12], [16, 12], [8, 17], [15, 18]]) { x.fillStyle = mcol; x.fillRect(a, b, 2, 2); }
    return true; }
  if (/^(battle|arch|storm|star)staff_/.test(id)) { const e = id.split('staff_')[1], c = RUNE_COL[e]; line(6, 22, 17, 7, W, 3); circ(18, 5, 4.6, c); circ(18, 5, 2.2, '#ffffff'); circ(16, 3, 1, '#ffffff'); return true; }
  if (id === 'rune_essence') { poly([[5, 16], [8, 7], [14, 4], [19, 9], [19, 17], [12, 20]], '#e9e6f2'); poly([[8, 7], [14, 4], [15, 10], [10, 11]], '#ffffff'); x.fillStyle = '#b8a8e8'; x.fillRect(11, 13, 3, 3); return true; }
  if (id.endsWith('_rune')) { const c = RUNE_COL[id.replace('_rune', '')]; poly([[5, 4], [19, 4], [20, 20], [4, 20]], '#8f8a80'); poly([[5, 4], [19, 4], [19, 7], [5, 7]], '#b0aba0'); const k = id.replace('_rune', '');
    if (k === 'air') { line(7, 12, 17, 12, c, 2); line(7, 16, 15, 16, c, 2); line(9, 9, 16, 9, c, 2); } else if (k === 'water') { poly([[12, 7], [17, 14], [12, 19], [7, 14]], c); } else if (k === 'earth') { poly([[7, 18], [10, 9], [14, 9], [17, 18]], c); } else if (k === 'fire') { poly([[12, 6], [17, 14], [14, 19], [10, 19], [7, 14]], c); poly([[12, 11], [14, 16], [10, 16]], '#ffd060'); } else if (k === 'chaos') { line(8, 8, 15, 11, c, 2); line(15, 11, 9, 15, c, 2); line(9, 15, 16, 19, c, 2); } else if (k === 'wrath') { poly([[12, 6], [14, 11], [19, 12], [14, 14], [15, 19], [12, 15], [9, 19], [10, 14], [5, 12], [10, 11]], c); } else { circ(12, 13, 5, c); circ(12, 13, 2, '#fff0ff'); } return true; }
  if (id === 'gold_ore') return false;
  if (id.startsWith('uncut_')) { const c = GEM_COL[id.slice(6)]; poly([[4, 16], [6, 9], [12, 5], [19, 8], [21, 16], [12, 20]], '#8f8a80'); circ(12, 12, 3.4, c); return true; }
  if (GEM_COL[id]) { const c = GEM_COL[id]; poly([[6, 8], [9, 4], [15, 4], [18, 8], [12, 20]], c); poly([[6, 8], [18, 8], [15, 4], [9, 4]], shade(hexn(c), 1.35)); line(12, 8, 12, 19, shade(hexn(c), 0.75), 1); x.fillStyle = '#ffffff'; x.fillRect(10, 5, 2, 1); return true; }
  const jew = id.match(/^(gold|sapphire|emerald|ruby|diamond|moonstone|sunstone|starstone|voidstone|dawnstone)_(ring|amulet)$/) || id.match(/^(ring|amulet)_of_(tides|gales|embers|bedrock|moon|sun|star|void|dawn)$/);
  if (jew) {
    const isRing = id.includes('ring'), ench = id.includes('_of_'), gem = ench ? ENCH_GEM[jew[2]] : jew[1], c = GEM_COL[gem];
    if (isRing) { x.beginPath(); x.arc(12, 14, 6, 0, 7); x.lineWidth = 5; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 3; x.strokeStyle = '#e3b341'; x.stroke(); if (c) { poly([[9, 6], [15, 6], [16, 10], [12, 12], [8, 10]], c); } }
    else { x.beginPath(); x.moveTo(5, 3); x.quadraticCurveTo(12, 17, 19, 3); x.lineWidth = 3; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 1; x.strokeStyle = '#e3b341'; x.stroke(); poly([[12, 12], [16, 16], [12, 21], [8, 16]], c || '#e3b341'); }
    if (ench) { x.fillStyle = '#ffffff'; x.fillRect(2, 4, 1, 3); x.fillRect(1, 5, 3, 1); x.fillRect(20, 15, 1, 3); x.fillRect(19, 16, 3, 1); }
    return true;
  }
  switch (id) {
    case 'knife': line(4, 21, 10, 15, '#5a3a1e', 4); line(8, 11, 14, 17, '#8a8f98', 2); poly([[9, 12], [13, 16], [21, 5], [20, 3]], '#d6dbe3'); poly([[20, 3], [21, 5], [19, 5]], '#ffffff'); line(11, 14, 19, 5, '#9aa0aa', 1); return true;
    case 'needle': line(5, 20, 19, 4, '#d0d4da', 1); circ(19, 4, 1.5, '#16100a'); line(6, 19, 9, 12, '#c25a58', 1); return true;
    case 'chisel': poly([[10, 3], [14, 3], [15, 14], [9, 14]], '#a8aeb8'); poly([[9, 14], [15, 14], [12, 19]], '#d0d6e0'); line(12, 3, 12, 1, W, 4); return true;
    case 'ring_mould': case 'amulet_mould': poly([[3, 7], [21, 7], [21, 19], [3, 19]], '#4a4640'); poly([[3, 7], [21, 7], [21, 10], [3, 10]], '#6a655d'); if (id === 'ring_mould') { circ(12, 14, 4, '#2a2622'); circ(12, 14, 1.5, '#4a4640'); } else { poly([[8, 12], [16, 12], [12, 18]], '#2a2622'); } return true;
    case 'arrow_shaft': for (const o of [-4, 0, 4]) line(5 + o, 20, 19 + o, 5, '#c9a878', 1); return true;
    case 'bronze_arrowhead': case 'iron_arrowhead': for (const [a, b] of [[8, 8], [15, 13], [9, 16]]) poly([[a, b - 3], [a + 3, b + 2], [a - 3, b + 2]], mcol); return true;
    case 'bowstring': x.beginPath(); x.arc(12, 12, 7, 0, 7); x.lineWidth = 3; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 1; x.strokeStyle = '#e8e0c8'; x.stroke(); x.beginPath(); x.arc(12, 12, 4, 0, 7); x.stroke(); return true;
    case 'bronze_arrow': case 'iron_arrow': line(4, 20, 17, 7, '#c9a878', 2); poly([[17, 3], [21, 8], [15, 8]], mcol); line(4, 20, 7, 17, '#e8e0c8', 2); line(6, 22, 9, 19, '#e8e0c8', 1); return true;
  }
  if (/_(short|long)bow(_u)?$/.test(id)) { const strung = !id.endsWith('_u'), oak = id.startsWith('oak'), big = id.includes('long'), tk = NEW_TREE[id.split('_')[0]], w = tk ? tk.log : oak ? '#b08050' : '#8a5a2b'; x.beginPath(); x.moveTo(big ? 18 : 17, 2); x.quadraticCurveTo(big ? 2 : 4, 12, big ? 18 : 17, 22); x.lineWidth = 5; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 3; x.strokeStyle = w; x.stroke(); if (strung) line(big ? 18 : 17, 2, big ? 18 : 17, 22, '#e8e0c8', 1); return true; }
  if (id.startsWith('staff_')) { const c = RUNE_COL[id.slice(6)]; line(6, 22, 17, 7, W, 3); circ(18, 5, 3.6, c); circ(17, 4, 1.3, '#ffffff'); return true; }
  const lea = id.match(/^(leather|studded)_(coif|vambraces|boots)$/);
  if (lea) { const col = lea[1] === 'leather' ? '#8a5a36' : '#6a5a48', lt = shade(hexn(col), 1.3);
    if (lea[2] === 'coif') { poly([[4, 19], [4, 10], [8, 4], [16, 4], [20, 10], [20, 19], [16, 19], [15, 12], [9, 12], [8, 19]], col); poly([[8, 4], [16, 4], [18, 8], [6, 8]], lt); }
    else if (lea[2] === 'vambraces') { poly([[4, 5], [10, 5], [10, 20], [4, 20]], col); poly([[14, 5], [20, 5], [20, 20], [14, 20]], col); line(4, 9, 10, 9, lt, 1); line(14, 9, 20, 9, lt, 1); }
    else { poly([[5, 4], [11, 4], [11, 15], [20, 17], [20, 21], [5, 21]], col); poly([[5, 4], [11, 4], [11, 7], [5, 7]], lt); }
    if (lea[1] === 'studded') for (const [a, b] of [[7, 12], [16, 12], [8, 17], [15, 18]]) { x.fillStyle = '#c9ced6'; x.fillRect(a, b, 2, 2); }
    return true; }
  return false;
}
function drawMore(id, { x, poly, circ, line, hex, shade, OUT, mcol }) {
  if (drawNew(id, { x, poly, circ, line, shade, OUT, mcol })) return true;
  const fish = (body, belly) => { poly([[3, 12], [9, 6], [17, 7], [21, 12], [17, 17], [9, 18]], body); poly([[19, 12], [23, 7], [23, 17]], shade(parseInt(body.slice(1), 16), 0.8)); poly([[3, 12], [9, 6], [17, 7], [9, 11]], belly); x.fillStyle = OUT; x.fillRect(6, 11, 2, 2); };
  const bowl = (col) => { poly([[3, 12], [21, 12], [18, 20], [6, 20]], '#cfc7b4'); poly([[4, 12], [20, 12], [20, 14], [4, 14]], col); poly([[3, 12], [21, 12], [21, 13], [3, 13]], '#efe8d6'); };
  const plate = () => poly([[2, 19], [22, 19], [20, 22], [4, 22]], '#d8d0bc');
  { const fm = id.match(/^(raw|cooked)_(\w+)$/); if (fm && FISH_COL[fm[2]]) { const [b, bl] = FISH_COL[fm[2]]; fm[1] === 'raw' ? fish(b, bl) : fish('#c0864a', '#e0b07a'); return true; }
    if (DISH_COL[id]) { const [k, c] = DISH_COL[id]; if (k === 'bowl') { bowl(c); circ(12, 11, 3.5, c); } else if (k === 'pie') { poly([[3, 14], [21, 14], [19, 20], [5, 20]], '#d3a55e'); poly([[3, 14], [6, 9], [18, 9], [21, 14]], c); for (const a of [8, 12, 16]) line(a, 10, a, 13, '#a47a3a', 1); } else { plate(); poly([[4, 11], [10, 7], [17, 8], [20, 13], [17, 17], [10, 18]], c); circ(18, 17, 2, '#5fb870'); } return true; } }
  switch (id) {
    case 'tinderbox': poly([[4, 9], [20, 9], [20, 20], [4, 20]], '#7a5230'); poly([[4, 9], [20, 9], [20, 12], [4, 12]], '#a47443'); circ(12, 16, 2, '#e8a020'); line(8, 6, 11, 3, '#c9c9c9', 1); return true;
    case 'fine_net': line(4, 21, 12, 12, '#7a5230', 2); circ(15, 9, 7, '#8fc0d9'); x.strokeStyle = '#2f5a70'; x.lineWidth = 1; for (let i = -6; i <= 6; i += 2) { x.beginPath(); x.moveTo(15 + i, 3); x.lineTo(15 + i, 15); x.moveTo(9, 9 + i); x.lineTo(21, 9 + i); x.stroke(); } return true;
    case 'fishing_rod': line(4, 21, 19, 4, '#7a5230', 2); x.strokeStyle = '#dcdcdc'; x.lineWidth = 1; x.beginPath(); x.moveTo(19, 4); x.quadraticCurveTo(23, 10, 20, 17); x.stroke(); circ(20, 18, 2, '#d9402e'); return true;
    case 'trowel': line(5, 21, 11, 15, '#7a5230', 3); poly([[10, 13], [20, 4], [21, 5], [18, 14], [12, 16]], '#a8aeb8'); poly([[10, 13], [20, 4], [21, 5], [12, 12]], '#d0d6e0'); return true;
    case 'watering_can': poly([[5, 9], [17, 9], [17, 20], [5, 20]], '#5f8aa8'); poly([[5, 9], [17, 9], [17, 11], [5, 11]], '#86b0cf'); poly([[17, 12], [22, 6], [23, 8], [18, 16]], '#5f8aa8'); line(6, 9, 12, 4, '#3f6682', 2); line(12, 4, 17, 9, '#3f6682', 2); return true;
    case 'raw_sardine': fish('#8aa0b4', '#c4d2de'); return true;
    case 'raw_pike': fish('#6f9a6a', '#a6c8a0'); x.fillStyle = '#16100a'; x.fillRect(4, 13, 6, 1); return true;
    case 'raw_boar_meat': poly([[4, 8], [14, 4], [21, 9], [19, 18], [9, 20], [3, 14]], '#c25a58'); poly([[4, 8], [14, 4], [15, 8], [7, 11]], '#e08a86'); circ(14, 13, 2, '#f0d6c8'); return true;
    case 'cooked_shrimp': x.beginPath(); x.arc(12, 13, 7, 3.4, 6.2); x.lineWidth = 6; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 4; x.strokeStyle = '#e0763a'; x.stroke(); circ(6, 14, 2, '#e0763a'); return true;
    case 'cooked_sardine': fish('#b5844a', '#d9ac72'); return true;
    case 'cooked_trout': fish('#c9904f', '#e8bf86'); return true;
    case 'cooked_pike': fish('#b8884e', '#dcb27a'); return true;
    case 'cooked_boar': poly([[4, 8], [14, 4], [21, 9], [19, 18], [9, 20], [3, 14]], '#8a4a2a'); poly([[4, 8], [14, 4], [15, 8], [7, 11]], '#b0703e'); circ(14, 13, 2, '#f0d6c8'); return true;
    case 'ash': poly([[4, 17], [8, 11], [13, 9], [18, 12], [20, 17], [17, 20], [7, 20]], '#8d8a86'); x.fillStyle = '#b9b6b1'; x.fillRect(8, 14, 4, 2); x.fillRect(14, 12, 3, 2); x.fillStyle = '#4a4744'; x.fillRect(11, 17, 5, 2); return true;
    case 'burnt_food': poly([[4, 10], [12, 5], [20, 10], [19, 18], [8, 20]], '#2a2622'); x.fillStyle = '#55504a'; x.fillRect(8, 9, 3, 2); x.fillRect(14, 14, 3, 2); return true;
    case 'hearth_loaf': poly([[3, 14], [5, 8], [12, 5], [19, 8], [21, 14], [19, 19], [5, 19]], '#c88a45'); poly([[5, 8], [12, 5], [19, 8], [12, 10]], '#e2ab68'); for (const a of [8, 12, 16]) line(a, 8, a + 1, 12, '#8a5a28', 1); return true;
    case 'mirepotato_mash': bowl('#e8d9a0'); circ(12, 11, 4, '#f0e4b4'); return true;
    case 'fish_soup': bowl('#d9a35a'); circ(9, 13, 1, '#8aa0b4'); circ(14, 13, 1, '#c9a3d4'); return true;
    case 'boar_sammich': poly([[3, 15], [21, 15], [20, 19], [4, 19]], '#c88a45'); poly([[3, 14], [21, 14], [21, 16], [3, 16]], '#8a4a2a'); poly([[3, 12], [21, 12], [21, 14], [3, 14]], '#5fb870'); poly([[3, 6], [12, 4], [21, 6], [21, 12], [3, 12]], '#e2ab68'); return true;
    case 'trout_plate': plate(); poly([[4, 10], [10, 6], [17, 7], [20, 12], [17, 16], [10, 17]], '#c9904f'); circ(8, 17, 2, '#c9a3d4'); circ(18, 17, 2, '#5fb870'); return true;
    case 'pike_pie': poly([[3, 14], [21, 14], [19, 20], [5, 20]], '#d3a55e'); poly([[3, 14], [6, 9], [18, 9], [21, 14]], '#e6bd78'); for (const a of [8, 12, 16]) line(a, 10, a, 13, '#a47a3a', 1); circ(12, 7, 1.5, '#5fb870'); return true;
    case 'warden_stew': bowl('#8a3a2a'); circ(8, 13, 1.5, '#d9402e'); circ(14, 13, 1.5, '#e8d9a0'); circ(11, 12, 1, '#5fb870'); line(9, 8, 10, 4, '#ddd', 1); line(14, 8, 15, 4, '#ddd', 1); return true;
  }
  if (id.startsWith('seed_')) { const c = CROP_COL[{ seed_potato: 'mirepotato', seed_onion: 'bog_onion', seed_wheat: 'hearthwheat', seed_tomato: 'sunberry', seed_mint: 'marshmint', ...SEED_TO_CROP }[id]]; poly([[5, 6], [19, 6], [19, 21], [5, 21]], '#d8c9a0'); poly([[5, 6], [19, 6], [19, 10], [5, 10]], '#b4a274'); for (const [a, b] of [[8, 14], [12, 17], [15, 13], [10, 19]]) { x.fillStyle = c; x.fillRect(a, b, 3, 2); } return true; }
  const c = CROP_COL[id]; if (!c) return false;
  if (id === 'mirepotato') { circ(9, 14, 5, c); circ(15, 11, 4.5, shade(parseInt(c.slice(1), 16), 1.1)); x.fillStyle = OUT; x.fillRect(8, 13, 1, 1); x.fillRect(14, 10, 1, 1); }
  else if (id === 'bog_onion') { circ(12, 15, 6, c); poly([[10, 9], [12, 3], [14, 9]], '#5fb870'); circ(12, 15, 2, '#e8d4ee'); }
  else if (id === 'hearthwheat') { for (const a of [7, 12, 17]) { line(a, 21, a, 6, '#a8923e', 1); for (let k = 0; k < 4; k++) { circ(a - 1, 6 + k * 2.5, 1.4, c); circ(a + 1, 7 + k * 2.5, 1.4, c); } } }
  else if (id === 'sunberry') { circ(12, 14, 6.5, c); poly([[9, 9], [12, 6], [15, 9], [12, 10]], '#3f9a48'); x.fillStyle = '#ff9a8a'; x.fillRect(9, 12, 2, 2); }
  else if (id === 'marshmint') { for (const [a, b, r] of [[8, 14, 4], [15, 12, 4], [12, 8, 4], [12, 16, 4]]) circ(a, b, r, c); line(12, 21, 12, 12, '#2f7a44', 1); }
  return true;
}

const SPRITE_TEX = {};
// A growing crop: p in 0..1 scales the plant; ripe (p>=1) adds the harvestable fruit/colour so it is obvious at a glance.
export function makeCrop(crop, p, ripe) {
  const g = new THREE.Group(); const s = 0.35 + 0.65 * Math.min(1, p); const leaf = flat(ripe ? 0x3f9a48 : 0x5fae4a);
  const stalks = (n, h, col) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; const m = new THREE.Mesh(new THREE.ConeGeometry(0.07, h, 4), col); m.position.set(Math.cos(a) * 0.3, h / 2 + 0.14, Math.sin(a) * 0.3); m.rotation.z = Math.cos(a) * 0.15; m.rotation.x = Math.sin(a) * 0.15; g.add(m); } };
  if (crop === 'wheat') { stalks(7, 0.9, flat(ripe ? 0xe0c25a : 0x9ac04a)); if (ripe) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; g.add(ball(0.1, flat(0xf0d878), Math.cos(a) * 0.3, 1.0, Math.sin(a) * 0.3, 0)); } }
  else if (crop === 'tomato') { g.add(ball(0.42, leaf, 0, 0.5, 0, 0)); if (ripe) for (const [x, y, z] of [[0.3, 0.45, 0.1], [-0.25, 0.6, 0.2], [0.05, 0.35, -0.35], [-0.2, 0.4, -0.2]]) g.add(ball(0.12, flat(0xd9402e, { emissive: 0x5a0a00, emissiveIntensity: 0.3 }), x, y, z, 0)); }
  else if (crop === 'mint') { for (const [x, y, z, r] of [[0, 0.3, 0, 0.3], [0.3, 0.25, 0.1, 0.22], [-0.25, 0.28, -0.15, 0.24], [0.05, 0.5, 0.05, 0.22]]) g.add(ball(r, flat(ripe ? 0x5fb870 : 0x7ac684), x, y, z, 0)); }
  else if (crop === 'onion') { stalks(6, 0.8, flat(0x5fb870)); if (ripe) g.add(ball(0.22, flat(0xc9a3d4), 0, 0.2, 0, 0)); }
  else { g.add(ball(0.4, leaf, 0, 0.4, 0, 0)); g.add(ball(0.28, leaf, 0.3, 0.3, 0.1, 0)); if (ripe) for (const [x, z] of [[0.15, 0.2], [-0.2, -0.1], [0.3, -0.2]]) g.add(ball(0.13, flat(NEW_CROP[crop] ? parseInt(NEW_CROP[crop].slice(1), 16) : 0xb98b52), x, 0.2, z, 0)); }
  g.scale.setScalar(s); g.position.y = 0.1; return g;
}
export function makeLogPile() {
  const g = new THREE.Group(); const wood = flat(0x6b4a2a);
  for (const r of [0, 1.05, 2.1]) { const l = box(0.7, 0.12, 0.12, wood, 0, 0.1, 0); l.rotation.y = r; g.add(l); }
  return g;
}
export function makeFire() {
  const g = new THREE.Group(); const wood = flat(0x6b4a2a);
  for (const r of [0, 1.05, 2.1]) { const l = box(0.7, 0.12, 0.12, wood, 0, 0.1, 0); l.rotation.y = r; g.add(l); }
  const mk = (c, h, rad, em) => { const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 5), flat(c, { emissive: c, emissiveIntensity: em, transparent: true, opacity: 0.92 })); m.position.y = 0.2 + h / 2; g.add(m); return m; };
  const f1 = mk(0xff6a10, 0.8, 0.3, 1.2), f2 = mk(0xffb030, 0.55, 0.2, 1.4), f3 = mk(0xfff0a0, 0.32, 0.1, 1.6);
  g.userData.flames = [f1, f2, f3]; return g;
}

export function makeGroundSprite(item) {
  if (!SPRITE_TEX[item]) { const im = new Image(); im.src = iconUrl(item); const t = new THREE.Texture(im); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; im.onload = () => (t.needsUpdate = true); SPRITE_TEX[item] = t; }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: SPRITE_TEX[item], transparent: true })); sp.scale.set(0.7, 0.7, 1); sp.position.y = 0.4;
  const g = new THREE.Group(); g.add(sp); g.userData.float = true; return g;
}

export function makeXMarker(color) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); x.strokeStyle = color; x.lineWidth = 5; x.lineCap = 'round';
  x.beginPath(); x.moveTo(6, 6); x.lineTo(26, 26); x.moveTo(26, 6); x.lineTo(6, 26); x.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); sp.scale.set(0.6, 0.6, 1); sp.renderOrder = 10; return sp;
}
