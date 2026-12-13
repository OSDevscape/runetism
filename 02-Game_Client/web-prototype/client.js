import * as THREE from 'three';
import { resolveLook, buildScene, makeHuman, makeMonster, makeGroundSprite, makeShadow, makeXMarker, lookFor, iconUrl, metalOf, makeCrop, makeFire, makeLogPile, holdTool, makePet } from './gltf_art.js?v=2';
import { Plugins } from './plugins.js?v=11';
import { tabIcon, TAB_NAMES, GRID } from './icons.js?v=1';
import { skillIcon } from './skillicons.js?v=3';
import { rankIcon } from './rankicons.js?v=1';
import { openBestiary, closeBestiary, bestiaryOpen, petPic } from './bestiary.js?v=7';
import './plugins_builtin.js?v=19';
import './plugin_discord.js?v=7';
import './plugin_infobox.js?v=8';
import './plugin_snapboxes.js?v=3';
import './plugin_quests.js?v=5';
import './plugin_competition.js?v=2';
import './plugin_tcg.js?v=3';
import { ADM, fillTemplate } from './admin_actions.js?v=1';

// ================= settings (persisted) =================
const DEFAULT_SETTINGS = { sens: 1.0, invertY: false, smooth: true, grid: true, zoomSpeed: 1.0, maxDist: 30, keys: { up: 'w', down: 's', left: 'a', right: 'd' } };
let settings = structuredClone(DEFAULT_SETTINGS);
try { Object.assign(settings, JSON.parse(localStorage.getItem('osd.settings') || '{}')); settings.keys = { ...DEFAULT_SETTINGS.keys, ...settings.keys }; } catch {}
const saveSettings = () => { try { localStorage.setItem('osd.settings', JSON.stringify(settings)); } catch {} };

// ================= state =================
const S = { ws: null, myId: null, info: null, me: { inv: [], equip: {}, skills: {}, hp: 10, maxHp: 10, energy: 100, run: true, stance: 'accurate' }, tab: 'inventory', players: new Map(), monsters: new Map(), nodeMesh: new Map(), ground: new Map(), tickAt: 0, tickMs: 600, shopOpen: false, zone: '', blocked: null, chatBubbles: new Map(), fires: new Map(), plots: [], chest: null, chestQty: 0, plotOpen: null, fresh: {} };
window.__osd = S; // handy for debugging / automated tests
S.fireEvent = (ev) => onEvent(ev); // lets tests replay server events
S.unlocksFor = (s) => unlocksFor(s);
const $ = (id) => document.getElementById(id);
const BUILD = '0.93.0'; document.title = 'Runetism';
$('ver').textContent = 'Runetism build ' + BUILD;
document.querySelector('#login .sub').textContent = 'OSDevscape Games · build ' + BUILD;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const send = (o) => { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); };

// ================= three.js scene =================
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x000000, 30, 56);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 150);
scene.add(new THREE.HemisphereLight(0xfff4e0, 0x55603f, 1.15));
const sun = new THREE.DirectionalLight(0xfff0d0, 0.95); sun.position.set(30, 50, 20); scene.add(sun);
const collidables = []; const pickables = [];
let groundPlane;

{ const tick = () => { const e = document.getElementById('chatclock'); if (e) e.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }); }; tick(); setInterval(tick, 1000); } // local time, next to the chat box
const VW = () => $('view').clientWidth || innerWidth; // the game view is narrower while plugin panels are open
function onResize() { renderer.setSize(VW(), innerHeight, false); camera.aspect = VW() / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', onResize); onResize();

const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
let terrainY = () => 0, W = null;
function buildWorld(info) {
  W = buildScene(info, scene);
  terrainY = W.terrainY; groundPlane = W.groundPlane;
  W.collidables.forEach((o) => collidables.push(o)); W.pickables.forEach((o) => pickables.push(o));
  S.questMark = W.questMark; if (S.me.quests) setQuestMark(); S.nodeMesh = W.nodeMesh; S.plots = W.plots; S.blocked = W.blocked; S.minimapBase = W.minimapBase;
  for (const l of W.labels) addLabel(l.key, esc(l.text), l.obj, l.h, 'sys');
}

// ================= DOM labels =================
const labels = new Map(); const labelRoot = $('labels');
function addLabel(key, html, obj, height, cls = '') {
  let l = labels.get(key);
  if (!l) { const el = document.createElement('div'); el.className = 'lbl ' + cls; labelRoot.appendChild(el); l = { el, obj, height, html: '' }; labels.set(key, l); }
  l.obj = obj; l.height = height; if (l.html !== html) { l.el.innerHTML = html; l.html = html; }
  l.seen = true; return l;
}
function dropLabel(key) { const l = labels.get(key); if (l) { l.el.remove(); labels.delete(key); } }
const _v = new THREE.Vector3();
function screenOf(obj, h) { _v.copy(obj.position); _v.y += h; _v.project(camera); if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) return null; return { x: (_v.x * 0.5 + 0.5) * VW(), y: (-_v.y * 0.5 + 0.5) * innerHeight }; }
function floatText(cls, text, obj, h) {
  const p = screenOf(obj, h); if (!p) return;
  const e = document.createElement('div'); e.className = cls; e.textContent = text; e.style.left = p.x + (Math.random() * 16 - 8) + 'px'; e.style.top = p.y + 'px'; labelRoot.appendChild(e); setTimeout(() => e.remove(), 1700);
}

// ================= entity sync =================
const now = () => performance.now();
// The guild room (if any) holding this spot: { id, x0, z0, x1, z1 }. Inside a guild only that one floor is drawn.
function guildRoomAt(x, z) {
  const G = S.info && S.info.guilds; if (!G) return null;
  for (let b = 0; b < G.length; b++) { let k = 0; for (const f of Object.values(G[b].floors)) { k++; if (x >= f.ox - 0.5 && x < f.ox + f.w - 0.5 && z >= f.oy - 0.5 && z < f.oy + f.h - 0.5) return { id: 100 + b * 4 + k, x0: f.ox - 0.5, z0: f.oy - 0.5, x1: f.ox + f.w - 0.5, z1: f.oy + f.h - 0.5 }; } }
  return null;
}
const clipPl = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)];
function clipToFloor(room) { // slice the world down to the current guild floor so the other floors and houses are hidden
  if (!room) { if (renderer.clippingPlanes.length) renderer.clippingPlanes = []; return; }
  clipPl[0].constant = -room.x0; clipPl[1].constant = room.x1; clipPl[2].constant = -room.z0; clipPl[3].constant = room.z1; renderer.clippingPlanes = clipPl;
}
function floorOf(x, z) { const gr = guildRoomAt(x, z); if (gr) return gr.id; const F = S.info && S.info.floors; if (!F) return 0; const M = S.info.mazeSize; for (let i = 0; i < F.length; i++) if (x >= F[i][0] - 0.5 && x < F[i][0] + M - 0.5 && z >= F[i][1] - 0.5 && z < F[i][1] + M - 0.5) return i + 1; return 0; }
// ---- WASD prediction (see patch/move_edits.py) ----
function kwStep(e, x, z, t) {
  const w = S.kw, dt = Math.min(0.1, Math.max(0, (t - (w.t || t)) / 1000)); w.t = t;
  const px = e.mesh.position.x, pz = e.mesh.position.z;
  if (w.hold) { // key released: stand on the tile we asked the server for until it gets there
    const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz), s = Math.min(d, 8 * dt);
    if ((d < 0.02 && Math.round(e.tx) === w.x && Math.round(e.tz) === w.z) || t - w.hold > 1500) { e.fx = px; e.fz = pz; S.kw = null; return { x: px, z: pz }; } // hand back from where we stand, no jump
    e.moving = d > 0.02; if (e.moving) e.face = Math.atan2(dx, dz);
    return { x: d ? px + dx / d * s : px, z: d ? pz + dz / d * s : pz };
  }
  if (Math.hypot(w.x - e.tx, w.z - e.tz) > 4.5 || Math.hypot(px - e.tx, pz - e.tz) > 4) { e.fx = px; e.fz = pz; S.kw = null; return { x: px, z: pz }; } // the server disagrees: glide to its position
  const run = S.me.run && S.me.energy >= 1, sp = (run ? 2 : 1) * 1000 / S.tickMs; // tiles per second, the server's pace
  const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz), s = Math.min(d, sp * dt);
  let nx = d ? px + dx / d * s : px, nz = d ? pz + dz / d * s : pz;
  if (Math.hypot(w.x - x, w.z - z) < Math.hypot(w.x - nx, w.z - nz)) { nx = x; nz = z; } // never behind the normal interpolation
  e.moving = d > 0.02 || e.moving; if (d > 0.02) e.face = Math.atan2(dx, dz);
  return { x: nx, z: nz };
}
function lerpEnt(e, t) {
  const k = Math.min(1, (t - S.tickAt) / S.tickMs);
  let x = e.fx + (e.tx - e.fx) * k, z = e.fz + (e.tz - e.fz) * k;
  const dx = e.tx - e.fx, dz = e.tz - e.fz;
  e.moving = k < 1 && (Math.abs(dx) + Math.abs(dz) > 0.01);
  if (e.moving) e.face = Math.atan2(dx, dz);
  else if (e.view && e.view.face) { const fx = e.view.face.x - x, fz = e.view.face.y - z; if (Math.abs(fx) + Math.abs(fz) > 0.01) e.face = Math.atan2(fx, fz); }
  if (e.id === S.myId && S.kw && S.kw.on) { const o = kwStep(e, x, z, t); x = o.x; z = o.z; } // predicted walking
  e.mesh.position.x = x; e.mesh.position.z = z; const y = terrainY(x, z); e.mesh.position.y = y;
  if (e.petMesh) { const f = e.face || 0, tx = x - Math.sin(f) * 0.9 + Math.cos(f) * 0.55, tz = z - Math.cos(f) * 0.9 - Math.sin(f) * 0.55, pm = e.petMesh; pm.position.x += (tx - pm.position.x) * 0.1; pm.position.z += (tz - pm.position.z) * 0.1; const hop = Math.abs(Math.sin(t / 220)) * (e.moving ? 0.12 : 0.02); pm.position.y = terrainY(pm.position.x, pm.position.z) + hop; pm.rotation.y = Math.atan2(tx - pm.position.x, tz - pm.position.z) || pm.rotation.y; }
  return { x, y, z };
}
function setTarget(e, x, z) { e.fx = e.mesh.position.x; e.fz = e.mesh.position.z; e.tx = x; e.tz = z; }

function appearanceKey(p) { return JSON.stringify([p.equip || {}, p.look || null]); }
const lookOf = (p) => (p.look ? resolveLook(p.look, S.info.appearance) : lookFor(p.name));

function onTick(m) {
  S.tickAt = now();
  if (!S.plug && S.info) { S.plug = true; Object.assign(S.me, m.me); Plugins.start(pluginHost, S.name); }
  Object.assign(S.me, m.me); if (m.me.acct) S.acctAt = Date.now(); if (m.me.inv) { renderInv(); renderEquip(); renderSkills(); renderJournal(); if (bestiaryOpen()) openBestiary(S); refreshModals(); }
  // players
  const seen = new Set();
  for (const p of m.players) {
    seen.add(p.id);
    let e = S.players.get(p.id);
    if (!e) {
      const mesh = new THREE.Group(); mesh.position.set(p.x, 0, p.y); mesh.add(makeShadow()); scene.add(mesh);
      e = { id: p.id, mesh, fx: p.x, fz: p.y, tx: p.x, tz: p.y, face: 0, view: p, key: '', model: null, swing: 0 };
      mesh.userData.pick = { kind: 'player', id: p.id, name: p.name }; pickables.push(mesh);
      S.players.set(p.id, e);
    }
    e.view = p;
    if (p.log) { if (!e.logMesh) { e.logMesh = makeLogPile(); scene.add(e.logMesh); } e.logMesh.position.set(p.log.x, terrainY(p.log.x, p.log.y), p.log.y); }
    else if (e.logMesh) { scene.remove(e.logMesh); e.logMesh = null; }
    const key = appearanceKey(p);
    if (key !== e.key) { if (e.model) e.mesh.remove(e.model); e.model = makeHuman(p.equip, lookOf(p)); e.mesh.add(e.model); e.key = key; e.hold = undefined; }
    if (e.hold !== (p.hold || null)) { e.hold = p.hold || null; holdTool(e.model, e.hold); } // pickaxe / hatchet / net / rod / tinderbox in hand while used
    const jump = Math.abs(p.x - e.tx) + Math.abs(p.y - e.tz) > 6; // teleport (death / login)
    setTarget(e, p.x, p.y); if (jump) { e.fx = p.x; e.fz = p.y; e.mesh.position.set(p.x, 0, p.y); }
    if ((p.pet || null) !== (e.pet || null)) { if (e.petMesh) { scene.remove(e.petMesh); e.petMesh = null; } e.pet = p.pet || null; if (e.pet) { e.petMesh = new THREE.Group(); e.petMesh.add(makePet(e.pet, (monPetDef(e.pet) || {}).monster), makeShadow()); e.petMesh.position.set(p.x + 0.8, 0, p.y + 0.6); scene.add(e.petMesh); } }
    if (p.id === S.myId) S.zone = p.zone;
  }
  for (const [id, e] of S.players) if (!seen.has(id)) { if (e.logMesh) scene.remove(e.logMesh); if (e.petMesh) scene.remove(e.petMesh); scene.remove(e.mesh); pickables.splice(pickables.indexOf(e.mesh), 1); S.players.delete(id); dropLabel('p:' + id); }
  // monsters
  const ms = new Set();
  for (const mo of m.monsters) {
    ms.add(mo.id); let e = S.monsters.get(mo.id);
    if (!e) {
      const mesh = new THREE.Group(); mesh.position.set(mo.x, 0, mo.y); const model = makeMonster(mo.def); mesh.add(model); mesh.add(makeShadow()); scene.add(mesh);
      const def = S.info.defs.monsters[mo.def];
      mesh.userData.pick = { kind: 'monster', id: mo.id, def, name: def.name }; pickables.push(mesh);
      e = { id: mo.id, mesh, model, fx: mo.x, fz: mo.y, tx: mo.x, tz: mo.y, face: 0, def, view: mo, swing: 0, hurt: 0 };
      S.monsters.set(mo.id, e);
    }
    const jump = Math.abs(mo.x - e.tx) + Math.abs(mo.y - e.tz) > 6;
    setTarget(e, mo.x, mo.y); if (jump) { e.fx = mo.x; e.fz = mo.y; e.mesh.position.set(mo.x, 0, mo.y); }
    e.view = mo;
  }
  for (const [id, e] of S.monsters) if (!ms.has(id)) { scene.remove(e.mesh); pickables.splice(pickables.indexOf(e.mesh), 1); S.monsters.delete(id); dropLabel('m:' + id); }
  // nodes
  const dep = new Set(m.depleted);
  for (const [id, n] of S.nodeMesh) { const d = dep.has(id); n.live.visible = !d; n.dead.visible = d && n.def.respawnTicks > 0; if (d) n.wasDead = true; else if (n.wasDead) { n.wasDead = false; n.hits = 0; n.setWear(0); } }
  // fires
  const fs_ = new Set();
  for (const f of m.fires || []) {
    fs_.add(f.id); if (S.fires.has(f.id)) continue;
    const mesh = makeFire(); mesh.position.set(f.x, terrainY(f.x, f.y), f.y); scene.add(mesh);
    mesh.userData.pick = { kind: 'fire', id: f.id, name: 'Fire' }; pickables.push(mesh); S.fires.set(f.id, mesh);
  }
  for (const [id, mesh] of S.fires) if (!fs_.has(id)) { scene.remove(mesh); pickables.splice(pickables.indexOf(mesh), 1); S.fires.delete(id); }
  if (m.me.quests) { setQuestMark(); if ($('questModal') && $('questModal').style.display === 'block') renderQuest(); }
  if (m.me.farm) { S.farmOff = m.me.farm.now - Date.now(); S.farmSig = null; }
  updateFarm();
  // ground
  const gs = new Set();
  for (const g of m.ground) {
    gs.add(g.id); if (S.ground.has(g.id)) continue;
    const mesh = makeGroundSprite(g.item); mesh.position.set(g.x, terrainY(g.x, g.y), g.y); scene.add(mesh);
    const def = S.info.defs.items[g.item];
    mesh.userData.pick = { kind: 'ground', id: g.id, name: def.name + (g.qty > 1 ? ` (${g.qty})` : '') }; pickables.push(mesh); S.ground.set(g.id, mesh);
  }
  for (const [id, mesh] of S.ground) if (!gs.has(id)) { scene.remove(mesh); pickables.splice(pickables.indexOf(mesh), 1); S.ground.delete(id); }
  // events
  for (const ev of m.events) onEvent(ev);
  updateHud(); refreshWho();
}

// ---- farm: per-player plot state drawn onto the shared plot meshes ----
const farmNow = () => Date.now() + (S.farmOff || 0);
function plotInfo(i) {
  const f = S.me.farm; if (!f) return { state: 'locked' };
  if (i >= f.unlocked) return { state: 'locked' };
  const pl = f.plots[i]; if (!pl) return { state: 'empty' };
  const n = farmNow(), prog = Math.max(0, Math.min(1, (n - pl.at) / Math.max(1, pl.ready - pl.at)));
  return { state: n >= pl.ready ? 'ripe' : 'growing', crop: pl.crop, pl, prog, left: Math.max(0, pl.ready - n) };
}
function updateFarm() {
  if (!S.plots.length || !S.me.farm) return;
  S.plots.forEach((pm, i) => {
    const pi = plotInfo(i); const sig = pi.state + (pi.crop || '') + (pi.prog !== undefined ? Math.round(pi.prog * 8) : '');
    if (pm.state === sig) return; pm.state = sig;
    pm.lock.visible = pi.state === 'locked';
    while (pm.cropHolder.children.length) pm.cropHolder.remove(pm.cropHolder.children[0]);
    if (pi.crop) pm.cropHolder.add(makeCrop(pi.crop, pi.prog, pi.state === 'ripe'));
  });
  if (S.plotOpen !== null) renderPlot();
}
const fmtTime = (ms) => { const s = Math.ceil(ms / 1000); return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };
setInterval(() => { if (S.myId && S.plotOpen !== null) renderPlot(); }, 1000);

// ================= fireworks =================
const fx = [];
const FW_COL = [0xff4d4d, 0xffd84d, 0x4dffb0, 0x4db8ff, 0xc04dff, 0xff8a4d, 0xffffff];
function fxBurst(x, y, z, color, n, speed, life) {
  const pos = new Float32Array(n * 3), vel = []; for (let i = 0; i < n; i++) { pos.set([x, y, z], i * 3); const a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1), sp = speed * (0.4 + Math.random() * 0.6); vel.push([Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.34, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(pts);
  const t0 = now(); fx.push({ upd: (t, dt) => { const k = (t - t0) / (life * 1000); if (k >= 1) { scene.remove(pts); g.dispose(); return false; } const a = g.attributes.position.array; for (let i = 0; i < n; i++) { vel[i][1] -= 6 * dt; a[i * 3] += vel[i][0] * dt; a[i * 3 + 1] += vel[i][1] * dt; a[i * 3 + 2] += vel[i][2] * dt; } g.attributes.position.needsUpdate = true; pts.material.opacity = 1 - k * k; return true; } });
}
function fxRocket(x, z, topY, color, big) {
  const y0 = terrainY(x, z) + 0.3, m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffe8a0 })); m.position.set(x, y0, z); scene.add(m); const t0 = now();
  fx.push({ upd: (t) => { const k = (t - t0) / 450; if (k >= 1) { scene.remove(m); fxBurst(x, topY, z, color, big ? 70 : 42, big ? 6.5 : 4.5, big ? 1.8 : 1.3); if (big) fxBurst(x, topY, z, 0xffffff, 24, 3, 1.2); return false; } m.position.y = y0 + (topY - y0) * (1 - (1 - k) * (1 - k)); return true; } });
}
function startFireworks(ent, big, skillName, level) {
  const count = big ? 18 : 5, span = big ? 4200 : 1300;
  for (let i = 0; i < count; i++) {
    const delay = (i / count) * span + Math.random() * 120;
    fx.push({ at: now() + delay, upd: (t) => { const m = ent.mesh.position, a = Math.random() * 6.283, r = (big ? 1.2 : 0.8) + Math.random() * (big ? 3.2 : 2); fxRocket(m.x + Math.cos(a) * r, m.z + Math.sin(a) * r, terrainY(m.x, m.z) + (big ? 3.5 : 2.6) + Math.random() * (big ? 2.5 : 1.6), FW_COL[(Math.random() * FW_COL.length) | 0], big); return false; } });
  }
  if (big) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 400; const c = cv.getContext('2d'); c.textAlign = 'center'; c.lineJoin = 'round';
    c.font = 'bold 250px Georgia, serif'; c.lineWidth = 22; c.strokeStyle = '#2a1600'; c.strokeText(String(level), 256, 230); const gr = c.createLinearGradient(0, 70, 0, 240); gr.addColorStop(0, '#fff2a0'); gr.addColorStop(1, '#e8a010'); c.fillStyle = gr; c.fillText(String(level), 256, 230);
    c.font = 'bold 74px Georgia, serif'; c.lineWidth = 12; c.strokeText(skillName, 256, 340); c.fillStyle = '#ffffff'; c.fillText(skillName, 256, 340);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); sp.renderOrder = 999; sp.position.set(0, 3.9, 0); ent.mesh.add(sp); const t0 = now();
    fx.push({ upd: (t) => { const k = (t - t0) / 6500; if (k >= 1) { ent.mesh.remove(sp); tex.dispose(); return false; } const pop = k < 0.07 ? 0.2 + (k / 0.07) * 1.0 : 1 + Math.sin(k * 20) * 0.03; sp.scale.set(5.2 * pop, 4.06 * pop, 1); sp.material.opacity = k > 0.8 ? (1 - k) / 0.2 : 1; return true; } });
  }
}
function updateFx(t, dt) { for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; if (f.at && t < f.at) continue; if (f.upd(t, dt) === false) fx.splice(i, 1); } }

// ================= what's new at each level =================
const STATION_NAME = { furnace: 'Furnace', anvil: 'Anvil', range: 'Range or fire', workbench: 'Workbench' };
// Spell damage: the spell's own power plus staff bonus, scaled by your Prayer level (the server does the same sum).
function magicMax(sp) { const pm = S.info.prayerMagic || { base: 1, per: 0 }; let matk = 0; for (const id of Object.values((S.me && S.me.equip) || {})) matk += (S.info.defs.items[id] && S.info.defs.items[id].matk) || 0; return Math.max(1, Math.floor((sp.max + Math.floor(matk / 10)) * (pm.base + pm.per * lvl('prayer')))); }
function unlocksFor(skill) {
  const D = S.info.defs, out = [], add = (lvl, icon, name, tag) => out.push({ lvl, icon, name, tag });
  for (const r of Object.values(D.recipes)) { if (r.skill === skill) add(r.reqLevel, r.output, r.name, `Make · ${STATION_NAME[r.station] || r.station}`); else if (r.xp2 && r.xp2[skill]) add(r.req2 && r.req2.skill === skill ? r.req2.level : r.reqLevel, r.output, r.name, `Attach orb · ${STATION_NAME[r.station] || r.station}`); }
  for (const i of Object.values(D.items)) { if (i.reqSkill === skill && i.reqLevel > 0 && (i.slot || i.ammo)) add(i.reqLevel, i.id, i.name, i.ammo ? 'Use as arrows' : 'Wear or hold'); if (skill === 'firemaking' && i.burn) add(i.burn.level, i.id, i.name, 'Burn'); }
  for (const n of Object.values(D.nodes)) if (n.skill === skill) add(n.reqLevel, n.yield, n.name, { mine: 'Mine', chop: 'Chop', net: 'Catch with a net', rod: 'Catch with a rod', harpoon: 'Catch with a harpoon' }[n.verb] || 'Gather');
  if (skill === 'magic') for (const sp of Object.values(D.spells || {})) add(sp.level, sp.type === 'enchant' ? sp.gem : sp.type === 'charge' ? 'orb_' + sp.element + '_1' : Object.keys(sp.runes)[0] + '_rune', sp.name, sp.type === 'enchant' ? 'Spell · enchant jewellery' : sp.type === 'charge' ? 'Spell · power an orb' : sp.type === 'alch' ? 'Spell · alchemy' : 'Spell · attack');
  if (skill === 'prayer') for (const i of Object.values(D.items)) if (i.bury) add(1, i.id, i.name, `Bury · ${i.bury} xp`);
  if (skill === 'farming') for (const c of Object.values(D.crops)) add(c.reqLevel, c.seed, c.name, 'Grow');
  if (skill === 'runecrafting') for (const a of S.info.altars || []) add(a.reqLevel, a.rune, a.name, 'Altar');
  return out.sort((a, b) => a.lvl - b.lvl || a.name.localeCompare(b.name));
}
const freshKey = () => 'osd.fresh.' + S.name;
function saveFresh() { try { localStorage.setItem(freshKey(), JSON.stringify(S.fresh)); } catch {} }
function loadFresh() { try { const o = JSON.parse(localStorage.getItem(freshKey()) || '{}'); for (const [k, v] of Object.entries(o)) if (S.info.defs.skills[k] && Number.isInteger(v.from) && Number.isInteger(v.to)) S.fresh[k] = v; } catch {} }
function noteFresh(ev) {
  const ents = unlocksFor(ev.skill).filter((u) => u.lvl > ev.from && u.lvl <= ev.level); if (!ents.length) return;
  const old = S.fresh[ev.skill]; S.fresh[ev.skill] = { from: old ? Math.min(old.from, ev.from) : ev.from, to: ev.level }; saveFresh(); buildTabs(); if (S.tab === 'skills') renderSkills();
  toast(`New things to try in ${S.info.defs.skills[ev.skill].name}! Look for the flashing skill.`);
}
function openUnlocks(skill, showAll) {
  const sk = S.info.defs.skills[skill], L = lvl(skill), f = S.fresh[skill], m = $('unlockModal'); m.style.display = 'block'; S.unlockOpen = skill;
  const card = (u, locked) => `<div class="ucard ${locked ? 'locked' : ''}"><span class="gico" style="background-image:url(${iconUrl(u.icon)})"></span><div><b>${esc(u.name)}</b><small>${esc(u.tag)}${locked || u.lvl > 1 ? ` · Level ${u.lvl}` : ''}</small></div></div>`;
  let h;
  if (f && !showAll) {
    const ents = unlocksFor(skill).filter((u) => u.lvl > f.from && u.lvl <= f.to);
    h = `<h3>${esc(sk.name)} level ${f.to}! 🎉</h3><div class="gtxt" style="font-size:20px;min-height:0">You can now:</div><div class="ulist">${ents.map((u) => card(u)).join('')}</div><div class="gnav"><button class="btn" id="uAll">Show everything for ${esc(sk.name)}</button><button class="btn primary" id="uOk">Got it! ✔</button></div>`;
  } else {
    const all = unlocksFor(skill), now_ = all.filter((u) => u.lvl <= L), next = all.filter((u) => u.lvl > L);
    h = `<h3>${esc(sk.name)} · level ${L}</h3><div class="mutep">You can do now</div><div class="ulist">${now_.length ? now_.map((u) => card(u)).join('') : '<div class="mutep">Nothing yet. Keep going!</div>'}</div>${next.length ? `<div class="mutep" style="margin-top:8px">Coming up</div><div class="ulist">${next.map((u) => card(u, true)).join('')}</div>` : ''}<div class="gnav"><button class="btn primary" id="uOk">Close</button></div>`;
  }
  $('unlockBody').innerHTML = h; if ($('uAll')) $('uAll').onclick = () => openUnlocks(skill, true); $('uOk').onclick = closeUnlocks;
}
function closeUnlocks() { const sk = S.unlockOpen; S.unlockOpen = null; $('unlockModal').style.display = 'none'; if (sk && S.fresh[sk]) { delete S.fresh[sk]; saveFresh(); buildTabs(); if (S.tab === 'skills') renderSkills(); } }
$('unlockModal').querySelector('.x').addEventListener('click', closeUnlocks);
const shots = [];
const SHOT_COL = { chaos: 0xb050f0, wrath: 0xe8661a, alch: 0xffd24a, air: 0xcfe8f5, water: 0x3a7bd8, earth: 0x8a6a3a, fire: 0xe8601c, enchant: 0xc27ae0, altar: 0xc27ae0 };
const SPELL_COL = { wind: 0xcfe8f5, water: 0x3a7bd8, earth: 0x8a6a3a, fire: 0xe8601c, mist: 0xa8d8e8, dust: 0xc8b48a, mud: 0x6a4a2a, smoke: 0x808080, steam: 0xe6eef4, lava: 0xff4a10, chaos: 0xb050f0, wrath: 0xe8661a };
const SPELL_SIZE = { strike: 0.2, bolt: 0.28, burst: 0.32, blast: 0.38, wave: 0.46, barrage: 0.5, surge: 0.56, storm: 0.62 };
const puffs = [];
function puff(pos, col, r, life, grow = 1.8) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, depthWrite: false })); m.position.copy(pos); scene.add(m); puffs.push({ m, t: now(), life, grow }); }
function spawnShot(ev) {
  const a = new THREE.Vector3(ev.from.x, terrainY(ev.from.x, ev.from.y) + 1.1, ev.from.y), b = new THREE.Vector3(ev.to.x, terrainY(ev.to.x, ev.to.y) + 0.9, ev.to.y);
  let mesh, dur = Math.max(160, a.distanceTo(b) * 45), col = 0xffffff, size = 0.22, arc = 0;
  if (ev.kind === 'arrow') { // the arrowhead and feathers take the colour of the arrow's metal (bronze, iron, steel...)
    const mc = metalOf(ev.arrow || 'bronze_arrow'); arc = a.distanceTo(b) * 0.07; col = mc;
    const part = (geo, color, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); m.position.set(x, y, z); m.rotation.x = rx; return m; };
    mesh = new THREE.Group(); mesh.add(part(new THREE.BoxGeometry(0.05, 0.05, 0.6), 0xc9a878, 0, 0, 0), part(new THREE.ConeGeometry(0.09, 0.22, 4), mc, 0, 0, 0.4, Math.PI / 2),
      part(new THREE.BoxGeometry(0.2, 0.02, 0.16), 0xf0f0e8, 0, 0, -0.27), part(new THREE.BoxGeometry(0.02, 0.2, 0.16), 0xf0f0e8, 0, 0, -0.27)); }
  else {
    const sp = ev.spell ? ev.spell.split('_') : []; col = SPELL_COL[sp[0]] || SHOT_COL[ev.kind] || 0xffffff; size = SPELL_SIZE[sp[1]] || (ev.kind === 'altar' || ev.kind === 'enchant' || ev.kind === 'alch' ? 0.5 : 0.22);
    mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92 }));
    if (sp[1] && SPELL_SIZE[sp[1]] >= 0.38) mesh.add(new THREE.Mesh(new THREE.SphereGeometry(size * 1.6, 8, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false })));
    if (ev.kind === 'altar' || ev.kind === 'enchant') { dur = 450; b.copy(a); b.y += 0.6; } }
  mesh.position.copy(a); scene.add(mesh); shots.push({ mesh, a, b, t: now(), dur, arc, col, size, arrow: ev.kind === 'arrow', grow: ev.kind === 'altar' || ev.kind === 'enchant' || ev.kind === 'alch', lastPuff: 0 });
}
const _sp = new THREE.Vector3();
function updateShots() {
  const t = now();
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i], k = (t - s.t) / s.dur;
    if (k >= 1) { if (!s.arrow && !s.grow) { puff(s.b, s.col, s.size * 1.2, 280, 3.2); puff(s.b, 0xffffff, s.size * 0.6, 160, 2.4); } scene.remove(s.mesh); shots.splice(i, 1); continue; }
    s.mesh.position.lerpVectors(s.a, s.b, k); s.mesh.position.y += Math.sin(k * Math.PI) * s.arc;
    if (s.arrow) { _sp.lerpVectors(s.a, s.b, Math.min(1, k + 0.04)); _sp.y += Math.sin(Math.min(1, k + 0.04) * Math.PI) * s.arc; s.mesh.lookAt(_sp); }
    else if (s.grow) { s.mesh.scale.setScalar(1 + k * 1.5); s.mesh.material.opacity = 0.9 * (1 - k); }
    else if (t - s.lastPuff > 40) { s.lastPuff = t; puff(s.mesh.position, s.col, s.size * 0.6, 320, 0.2); } // a fading trail behind the spell
  }
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i], k = (t - p.t) / p.life; if (k >= 1) { scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); puffs.splice(i, 1); continue; } p.m.scale.setScalar(1 + (p.grow - 1) * k); p.m.material.opacity = 0.7 * (1 - k); }
}
function entOf(id) { return S.players.get(id) || S.monsters.get(id); }
// XP from several skills in the same tick shows as ONE line above the head instead of drops printed over each other
let xpBuf = {}, xpBufT = 0;
function flushXp() { xpBufT = 0; const b = xpBuf; xpBuf = {}; const me = S.players.get(S.myId); if (!me || !S.info) return; const parts = Object.entries(b).map(([k, v]) => `+${Math.round(v * 10) / 10} ${S.info.defs.skills[k].name}`); if (parts.length) floatText('xpdrop', parts.join('   '), me.mesh, 2.4); }
function onEvent(ev) {
  Plugins.event(ev);
  switch (ev.type) {
    case 'hit': {
      const t = entOf(ev.targetId); if (t) floatText('hitsplat' + (ev.dmg === 0 ? ' zero' : ''), ev.dmg, t.mesh, 1.4);
      const a = entOf(ev.by); if (a) a.swing = now();
      if (t) t.hurt = now();
      break;
    }
    case 'xp': { xpBuf[ev.skill] = (xpBuf[ev.skill] || 0) + ev.amount; if (!xpBufT) xpBufT = setTimeout(flushXp, 0); break; }
    case 'achievement': toast('Achievement: ' + ev.name); chatLine(`<span class="lvl">Achievement unlocked: ${esc(ev.name)}</span>`); break;
    case 'fireworks': { const e = S.players.get(ev.id); if (e) startFireworks(e, ev.big, S.info.defs.skills[ev.skill].name, ev.level); break; }
    case 'arrowSaved': if (ev.to === S.myId) toast('Your quiver saved an arrow!'); break;
    case 'baitDouble': if (ev.to === S.myId) toast('Your bait caught a bonus fish!'); break;
    case 'baitNext': if (ev.to === S.myId) toast('Wow! Your bait lured a bigger fish!'); break;
    case 'qfound': if (ev.to === S.myId) { toast('You found a quest item!'); S.qfoundAt = now(); } break;
    case 'hideFound': if (ev.to === S.myId) toast('You found ranger hide!'); break;
    case 'petFound': if (ev.id === S.myId) toast('You found a pet!'); break;
    case 'levelup': noteFresh(ev); toast(`${S.info.defs.skills[ev.skill].name} level ${ev.level}!`); chatLine(`<span class="lvl">Level up: ${esc(S.info.defs.skills[ev.skill].name)} is now ${ev.level}.</span>`); break;
    case 'msg': chatLine(`<span class="sys">${esc(ev.text)}</span>`); break;
    case 'announce': toast('📢 ' + ev.text); chatLine(`<span class="adm">[Announcement] ${esc(ev.text)}</span>`); break;
    case 'chat': chatLine(`<span class="cname">${ev.role === 'admin' ? '<span class="badge a">[Admin]</span> ' : ev.role === 'mod' ? '<span class="badge m">[Mod]</span> ' : ''}${esc(ev.from)}:</span> <span class="ct">${esc(ev.text)}</span>`); S.chatBubbles.set(ev.id, { text: ev.text, until: now() + 4500 }); break;
    case 'gatherStart': { const e = entOf(ev.id); if (e) e.swing = now(); break; }
    case 'craft': { const e = entOf(ev.id); if (e) e.swing = now(); break; }
    case 'clothFound': { if (ev.to === S.myId) { toast('Rare find: Runic cloth!'); chatLine('<span class="lvl">Rare drop: Runic cloth!</span>'); } break; }
    case 'bagFound': { if (ev.to === S.myId) { toast('LEGENDARY! You found a ' + ev.name + '!'); chatLine(`<span class="lvl">Legendary drop: ${esc(ev.name)}!</span>`); } break; }
    case 'nodeHit': {
      const e = entOf(ev.id); if (e) e.swing = now();
      const n = S.nodeMesh.get(ev.node); if (n) { n.hits++; n.setWear(Math.min(3, Math.floor(n.hits * Math.min(1, n.def.depleteChance || 1)))); spawnChips(n, n.def.skill === 'mining'); }
      break;
    }
    case 'gathered': { const e = entOf(ev.to); if (e) e.dunk = now(); break; }
    case 'shot': spawnShot(ev); break;
    case 'death': if (ev.id === S.myId) { $('dead').style.display = 'flex'; setTimeout(() => ($('dead').style.display = 'none'), 2200); } break;
    case 'openStation': openCraft(ev.station); break;
    case 'openShop': openShop(); break;
  }
}

// ================= camera =================
const cam = { yaw: Math.PI * 0.25, pitch: 1.0, dist: 24, sYaw: 0, sPitch: 1.0, sDist: 24, target: new THREE.Vector3() };
cam.sYaw = cam.yaw; S.cam = cam;
const ray = new THREE.Raycaster();
function updateCamera(dt, focus) {
  if (focus) cam.target.lerp(new THREE.Vector3(focus.x, focus.y + 1.2, focus.z), settings.smooth ? Math.min(1, dt * 12) : 1);
  cam.pitch = Math.max(0.3, Math.min(1.45, cam.pitch)); cam.dist = Math.max(3, Math.min(settings.maxDist, cam.dist));
  const k = settings.smooth ? Math.min(1, dt * 10) : 1;
  cam.sYaw += (cam.yaw - cam.sYaw) * k; cam.sPitch += (cam.pitch - cam.sPitch) * k; cam.sDist += (cam.dist - cam.sDist) * k;
  { const cs = document.getElementById('compassSvg'); if (cs) cs.style.transform = `rotate(${cam.sYaw}rad)`; }
  const cp = Math.cos(cam.sPitch);
  const dir = new THREE.Vector3(Math.sin(cam.sYaw) * cp, Math.sin(cam.sPitch), Math.cos(cam.sYaw) * cp);
  let d = cam.sDist;
  if (collidables.length) { // camera collision: pull in when walls/buildings are in the way
    ray.set(cam.target, dir); ray.far = d + 0.5; const hit = ray.intersectObjects(collidables, false)[0];
    if (hit && hit.distance < d + 0.4) d = Math.max(1.5, hit.distance - 0.4);
  }
  camera.position.copy(cam.target).addScaledVector(dir, d); camera.position.y = Math.max(camera.position.y, 0.6);
  camera.lookAt(cam.target);
}

// ================= input =================
const mouse = { x: 0, y: 0, drag: null };
const ndc = new THREE.Vector2();
function pickAt(cx, cy) {
  ndc.set((cx / VW()) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); ray.far = 200;
  const hits = ray.intersectObjects(pickables, true);
  for (const h of hits) { let o = h.object; while (o && !o.userData.pick) o = o.parent; if (o && o.userData.pick && !(o.userData.pick.kind === 'player' && o.userData.pick.id === S.myId)) return { ...o.userData.pick, wx: o.position.x, wz: o.position.z }; }
  const g = ray.intersectObject(groundPlane, false)[0];
  if (g) return { kind: 'tile', x: Math.round(g.point.x), y: Math.round(g.point.z) };
  return null;
}
const nodeVerb = (def) => ({ mine: 'Mine', chop: 'Chop down', net: 'Net', rod: 'Fish', harpoon: 'Harpoon' }[def.verb] || 'Use');
const myCombat = () => Math.floor((lvl('guard') + lvl('vigor') + Math.max(lvl('blade') + lvl('might'), lvl('ranged') + lvl('might'), lvl('magic') + lvl('prayer'))) / 4);
function levelHtml(l) { const d = l - myCombat(); const c = d >= 5 ? '#ff3000' : d >= 2 ? '#ff981f' : d <= -5 ? '#40ff00' : d <= -2 ? '#a0ff20' : '#ffff00'; return `<span style="color:${c}">(level-${l})</span>`; }
function primaryOf(p) {
  if (!p) return null; const nm = (n) => `<span class="an">${esc(n)}</span>`;
  switch (p.kind) {
    case 'monster': return { text: `Attack ${p.name}`, html: `Attack ${nm(p.name)} ${levelHtml(p.def.level)}`, run: () => send({ type: 'attack', id: p.id }) };
    case 'node': return { text: `${nodeVerb(p.def)} ${p.name}`, html: `${nodeVerb(p.def)} <span class="ao">${esc(p.name)}</span>`, run: () => send({ type: 'gather', id: p.id }) };
    case 'station': return { text: `Use ${p.name}`, html: `Use <span class="ao">${esc(p.name)}</span>`, run: () => send({ type: 'station', station: p.station }) };
    case 'altar': return { text: `Bind essence at ${p.name}`, html: `Bind essence at <span class="ao">${esc(p.name)}</span>`, run: () => send({ type: 'altar', id: p.id }) };
    case 'chest': return { text: `Open ${p.name}`, html: `Open <span class="ao">${esc(p.name)}</span>`, run: () => send({ type: 'chest', kind: p.which }) };
    case 'plot': { const pi = plotInfo(p.i); const verb = { locked: 'Unlock', empty: 'Plant in', growing: 'Tend', ripe: 'Harvest' }[pi.state]; return { text: `${verb} ${p.name}`, html: `${verb} <span class="ao">${esc(p.name)}</span>`, run: () => send({ type: 'plot', i: p.i }) }; }
    case 'stairs': { const v = p.portal ? 'Enter' : p.rope ? 'Climb' : p.name === 'Spiral stairs' ? 'Use' : p.dir === 'down' ? 'Go down' : 'Go up'; return { text: `${v} ${p.name}`, html: `${v} <span class="ao">${esc(p.name)}</span>`, run: () => send({ type: 'stairs', id: p.id }) }; }
    case 'npc': return { text: `Talk-to ${p.name}`, html: `Talk-to ${nm(p.name)}`, run: () => send({ type: 'npc', id: p.id }) };
    case 'fire': return { text: 'Cook at Fire', html: 'Cook at <span class="ao">Fire</span>', run: () => send({ type: 'useFire', id: p.id }) };
    case 'shop': return { text: `Trade-with ${p.name}`, html: `Trade-with ${nm(p.name)}`, run: () => send({ type: 'talk' }) };
    case 'ground': return { text: `Take ${p.name}`, html: `Take <span class="ai">${esc(p.name)}</span>`, run: () => send({ type: 'pickup', id: p.id }) };
    case 'player': return { text: `Examine ${p.name}`, html: `Examine <span class="ap">${esc(p.name)}</span>`, run: () => chatLine(`<span class="sys">${esc(p.name)} is another adventurer.</span>`) };
    case 'tile': return { text: 'Walk here', html: 'Walk here', run: () => walkTo(p.x, p.y) };
  }
}
// ================= tile grid + hover highlight =================
const grid = { lines: null, cx: -999, cz: -999, hover: null, R: 13 };
function buildGrid(cx, cz) {
  const N = S.info.N, R = grid.R, v = []; const H = (x, z) => terrainY(x, z) + 0.04;
  const ok = (x, z) => x >= 0 && z >= 0 && x < N && z < N && !S.blocked[z * N + x];
  for (let z = Math.max(0, cz - R); z <= Math.min(N - 1, cz + R); z++) for (let x = Math.max(0, cx - R); x <= Math.min(N - 1, cx + R); x++) {
    if (!ok(x, z)) continue; const x0 = x - 0.5, x1 = x + 0.5, z0 = z - 0.5, z1 = z + 0.5;
    v.push(x0, H(x0, z0), z0, x1, H(x1, z0), z0);
    v.push(x0, H(x0, z0), z0, x0, H(x0, z1), z1);
    if (!ok(x + 1, z)) v.push(x1, H(x1, z0), z0, x1, H(x1, z1), z1);
    if (!ok(x, z + 1)) v.push(x0, H(x0, z1), z1, x1, H(x1, z1), z1);
  }
  if (!grid.lines) { grid.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false })); grid.lines.frustumCulled = false; grid.lines.renderOrder = 2; scene.add(grid.lines); }
  grid.lines.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); grid.lines.geometry = g;
}
function updateGrid(focus) {
  if (!S.info || !S.blocked) return; const on = settings.grid !== false;
  if (!on) { if (grid.lines) grid.lines.visible = false; if (grid.hover) grid.hover.visible = false; return; }
  const cx = Math.round(focus.x), cz = Math.round(focus.z);
  if (!grid.lines || Math.abs(cx - grid.cx) >= 3 || Math.abs(cz - grid.cz) >= 3) { buildGrid(cx, cz); grid.cx = cx; grid.cz = cz; }
  grid.lines.visible = true;
  if (!grid.hover) { const h = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: 0xffe23a, depthTest: false, transparent: true, opacity: 0.95 })); h.rotation.x = -Math.PI / 2; h.renderOrder = 5; scene.add(h); grid.hover = h; }
  const t = S.hoverTile, N = S.info.N;
  if (t && t.x >= 0 && t.y >= 0 && t.x < N && t.y < N && !S.blocked[t.y * N + t.x] && !mouse.drag) { grid.hover.visible = true; grid.hover.position.set(t.x, terrainY(t.x, t.y) + 0.07, t.y); } else grid.hover.visible = false;
}
const markers = [];
function marker(p) { const red = p.kind !== 'tile'; const x = red ? p.wx : p.x, z = red ? p.wz : p.y; const sp = makeXMarker(red ? '#ff2a1a' : '#ffe23a'); sp.position.set(x, terrainY(x, z) + 0.3, z); scene.add(sp); markers.push({ sp, t: now() }); }
function walkTo(x, y) {
  const N = S.info.N;
  if (x < 0 || y < 0 || x >= N || y >= N || S.blocked[y * N + x]) { chatLine('<span class="sys">You can\'t walk there.</span>'); return; }
  send({ type: 'move', x, y });
}
function examine(p) {
  let t = '';
  if (p.kind === 'monster') t = `${p.name}: a level ${p.def.level} creature of the Hollowmere Basin.`;
  else if (p.kind === 'node') t = `${p.name}.`; else if (p.kind === 'station') t = p.name + '.'; else if (p.kind === 'shop') t = 'Marla runs the general store in Hollowmere.';
  else if (p.kind === 'ground') t = p.name + '.'; else if (p.kind === 'npc') t = p.greeting || p.name; else if (p.kind === 'chest') t = p.which === 'community' ? 'A big chest anyone may use. Take what you need, leave what you can spare.' : 'Your own private storage. It is locked with a 4-digit PIN that only you know.'; else if (p.kind === 'stairs') t = p.rope ? 'A rope hanging down. Climb it to go all the way out, fast.' : p.dir === 'down' ? 'Stairs going down. The monsters get tougher below.' : 'Stairs going up.'; else if (p.kind === 'altar') t = `${p.name}: bring Rune essence here and bind it into runes (Runecrafting ${p.reqLevel}).`; else if (p.kind === 'plot') t = 'A farm plot. Plant seeds with a trowel; crops keep growing while you are away.'; else if (p.kind === 'fire') t = 'A crackling fire. You can cook on it until it burns out.'; else t = p.name || '';
  chatLine(`<span class="sys">${esc(t)}</span>`);
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// The browser's own right-click menu never opens over the game (text boxes keep it so copy/paste still works).
document.addEventListener('contextmenu', (e) => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }, true);
canvas.addEventListener('mousedown', (e) => { hideCtx(); mouse.drag = { b: e.button, x: e.clientX, y: e.clientY, moved: 0 }; });
addEventListener('mousemove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  const d = mouse.drag;
  if (d && (d.b === 2 || d.b === 1)) {
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY;
    cam.yaw -= dx * 0.006 * settings.sens; cam.pitch += dy * 0.006 * settings.sens * (settings.invertY ? -1 : 1);
  } else if (d) d.moved += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y);
});
const POPUPS = ['itemModal', 'bagModal', 'mapModal', 'shopModal', 'craftModal', 'chestModal', 'npcModal', 'stairsModal', 'guildModal', 'slayerModal', 'plotModal'];
function closePopups() { for (const id of POPUPS) { const m = $(id); if (m && m.style.display === 'block') { const x = m.querySelector('.x'); if (x) x.click(); else m.style.display = 'none'; } } if (bestiaryOpen()) closeBestiary(); }
addEventListener('mouseup', (e) => {
  const d = mouse.drag; mouse.drag = null; if (!d || e.target !== canvas) return;
  if (d.moved > 5) return;
  closePopups(); // a click out in the world closes the pop-up windows
  const p = pickAt(e.clientX, e.clientY); if (!p) return;
  if (d.b === 0) { const a = primaryOf(p); if (a) { a.run(); marker(p); } }
  else if (d.b === 2) {
    const entries = ctxEntries(p, pickGround(e.clientX, e.clientY));
    entries.push({ label: 'Cancel', fn: () => {} }); showCtx(e.clientX, e.clientY, entries);
  }
});
// Loot a monster (or anyone) is standing on cannot be clicked, so it is listed in their right-click menu too.
function lootUnder(p) {
  if (!p || p.kind === 'tile' || p.kind === 'ground' || p.wx === undefined) return [];
  const out = []; for (const m of S.ground.values()) if (Math.abs(m.position.x - p.wx) < 0.6 && Math.abs(m.position.z - p.wz) < 0.6) out.push(m.userData.pick); return out;
}
function ctxEntries(p, t) {
  const entries = []; const a = primaryOf(p); if (a && p.kind !== 'tile') entries.push({ label: a.text, fn: a.run });
  if (p.kind === 'altar') for (const c of (S.info.combos || []).filter((c) => c.altars.includes(p.id))) { const other = c.altars.find((x) => x !== p.id); entries.push({ label: `Make ${c.name} runes (needs ${other} runes, level ${c.reqLevel})`, fn: () => send({ type: 'altar', id: p.id, combo: c.id }) }); }
  for (const g of lootUnder(p)) entries.push({ label: `Take ${g.name}`, fn: () => send({ type: 'pickup', id: g.id }) });
  if (p.kind !== 'tile') entries.push({ label: 'Examine', fn: () => examine(p) });
  if (t) entries.push({ label: 'Walk here', fn: () => walkTo(t.x, t.y) });
  return entries;
}
S.ctxEntries = ctxEntries;
function pickGround(cx, cy) { ndc.set((cx / VW()) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); const g = ray.intersectObject(groundPlane, false)[0]; return g ? { x: Math.round(g.point.x), y: Math.round(g.point.z) } : null; }
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist *= 1 + Math.sign(e.deltaY) * 0.1 * settings.zoomSpeed; }, { passive: false });

let hoverT = 0;
addEventListener('mousemove', (e) => {
  const act = $('act'); if (!act) return;
  if (e.target !== canvas || mouse.drag) { act.innerHTML = ''; S.hoverTile = null; return; }
  if (now() - hoverT < 60) return; hoverT = now(); S.hoverTile = pickGround(e.clientX, e.clientY);
  const a = primaryOf(pickAt(e.clientX, e.clientY)); act.innerHTML = a ? a.html : '';
});

const held = new Set();
addEventListener('keydown', (e) => {
  const typing = document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
  if (rebinding) { e.preventDefault(); if (e.key !== 'Escape') { settings.keys[rebinding] = e.key.toLowerCase(); saveSettings(); } rebinding = null; renderSettings(); return; }
  if (e.key === 'Enter' && S.myId) { if (document.activeElement === $('chatin')) { const t = $('chatin').value.trim(); if (t) { if (t[0] === '/' && S.role !== 'player') send({ type: 'admin', line: t.slice(1) }); else send({ type: 'chat', text: t }); } $('chatin').value = ''; $('chatin').blur(); } else if (!typing) { e.preventDefault(); $('chatin').focus(); } return; }
  if (typing) return;
  if (e.key === 'm' || e.key === 'M') { toggleWorldMap(); return; }
  if (e.key === 'Escape') { $('mapModal').style.display = $('itemModal').style.display = 'none'; S.itemPanel = null; closeBestiary(); hideCtx(); $('guildModal').style.display = $('shopModal').style.display = $('craftModal').style.display = $('plotModal').style.display = $('npcModal').style.display = $('slayerModal').style.display = 'none'; closeGuide(); if ($('unlockModal').style.display !== 'none') closeUnlocks(); if (S.creator && !S.creator.forced) closeCreator(); S.shopOpen = false; S.plotOpen = null; S.npcOpen = null; closeChestUi(true); send({ type: 'stop' }); return; }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); held.add(e.key); return; }
  held.add(e.key.toLowerCase());
});
$('minimap').addEventListener('click', toggleWorldMap);
// compass: yaw 0 = looking North (up on the map); E = -PI/2, W = +PI/2, S = PI. Takes the shortest turn.
function snapCam(y) { let d = (y - cam.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; cam.yaw += d; }
$('compass').addEventListener('click', () => snapCam(0));
$('compass').addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); showCtx(e.clientX, e.clientY, [['North', 0], ['East', -Math.PI / 2], ['South', Math.PI], ['West', Math.PI / 2]].map(([label, y]) => ({ label: 'Face ' + label, fn: () => snapCam(y) })).concat([{ label: 'Cancel', fn: () => {} }])); });
$('worldmap').addEventListener('mousemove', (e) => { const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) * 512 / r.width, y = (e.clientY - r.top) * 512 / r.height; const d = (S.mapDots || []).find((q) => Math.hypot(q.x - x, q.y - y) < 8); e.target.title = d ? d.name : ''; });
addEventListener('keyup', (e) => { held.delete(e.key); held.delete(e.key.toLowerCase()); });
addEventListener('blur', () => held.clear());

let lastWasd = 0, lastWasdKey = '';
// ---- WASD prediction: aim on key-down, stop on key-up (see patch/move_edits.py) ----
function kwAim(me, tx, tz) {
  const px = Math.round(me.tx), pz = Math.round(me.tz), n = Math.max(Math.abs(tx - px), Math.abs(tz - pz)), N = S.info.N;
  for (let i = 1; i <= n; i++) { const cx = Math.round(px + (tx - px) * i / n), cz = Math.round(pz + (tz - pz) * i / n); if (S.blocked[cz * N + cx]) { S.kw = null; return; } } // the server may route round it: wait for its answer
  S.kw = { on: true, hold: 0, x: tx, z: tz, t: S.kw ? S.kw.t : 0 };
}
function kwRelease() {
  const w = S.kw; if (!w || !w.on || w.hold) return;
  const e = S.players.get(S.myId); if (!e) { S.kw = null; return; }
  const N = S.info.N, stx = Math.round(e.tx), stz = Math.round(e.tz), l = Math.hypot(w.x - stx, w.z - stz) || 1, ux = (w.x - stx) / l, uz = (w.z - stz) / l;
  let sx = Math.round(e.mesh.position.x + ux * 0.25), sz = Math.round(e.mesh.position.z + uz * 0.25); // nearest tile, leaning forward
  if (sx < 0 || sz < 0 || sx >= N || sz >= N || S.blocked[sz * N + sx] || (sx - stx) * ux + (sz - stz) * uz < 0) { sx = stx; sz = stz; } // the server is already past it: ask for its own tile, never make it walk back
  w.x = sx; w.z = sz; w.hold = now(); send({ type: 'move', x: sx, y: sz }); lastWasdKey = ''; lastWasd = 0;
}
function handleHeldKeys(dt) {
  if (held.has('ArrowLeft')) cam.yaw += 1.8 * dt * settings.sens; if (held.has('ArrowRight')) cam.yaw -= 1.8 * dt * settings.sens;
  if (held.has('ArrowUp')) cam.pitch += 1.0 * dt * (settings.invertY ? -1 : 1); if (held.has('ArrowDown')) cam.pitch -= 1.0 * dt * (settings.invertY ? -1 : 1);
  const k = settings.keys; let fx = 0, fz = 0;
  if (held.has(k.up)) fz -= 1; if (held.has(k.down)) fz += 1; if (held.has(k.left)) fx -= 1; if (held.has(k.right)) fx += 1;
  if (!fx && !fz) { kwRelease(); return; }
  const me = S.players.get(S.myId); if (!me || now() - lastWasd < 280) return;
  // camera forward on the ground plane
  const fwdX = -Math.sin(cam.yaw), fwdZ = -Math.cos(cam.yaw), rX = -fwdZ, rZ = fwdX;
  let dx = fwdX * -fz + rX * fx, dz = fwdZ * -fz + rZ * fx; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const px = Math.round(me.tx), pz = Math.round(me.tz); const N = S.info.N;
  for (const dist of [3, 2, 1]) {
    const tx = Math.round(px + dx * dist), tz = Math.round(pz + dz * dist);
    if (tx >= 0 && tz >= 0 && tx < N && tz < N && !S.blocked[tz * N + tx]) { const key = tx + ',' + tz; if (key !== lastWasdKey || now() - lastWasd > 600) { send({ type: 'move', x: tx, y: tz }); lastWasdKey = key; kwAim(me, tx, tz); } lastWasd = now(); return; }
  }
}

// ================= HUD =================
const ACTION_TABS = { map: () => toggleWorldMap(), bestiary: () => (bestiaryOpen() ? closeBestiary() : openBestiary(S)) }; // these open a pop-up instead of a panel
S.role = 'player'; S.adminLog = [];
S.collapsed = (() => { try { return localStorage.getItem('osd.collapsed') === '1'; } catch { return false; } })();
function applyCollapsed() { $('panel').style.display = S.collapsed ? 'none' : ''; $('side').classList.toggle('collapsed', S.collapsed); }
function setCollapsed(v) { S.collapsed = v; try { localStorage.setItem('osd.collapsed', v ? '1' : '0'); } catch {} buildTabs(); if (!v) renderPanel(); }
const monPetDef = (id) => ((S.info && S.info.monsterPets) || []).find((d) => d.id === id);
function buildTabs() {
  const staff = S.role !== 'player';
  $('tabs').innerHTML = `<div id="tgrid">` + GRID.map((id0) => { const id = id0 === 'admin' && S.role === 'mod' ? 'mod' : id0; const hide = id === 'admin' && !staff; const on = id === S.tab && !S.collapsed && !ACTION_TABS[id];
    return `<button class="ti ${on ? 'on' : ''} ${hide ? 'blank' : ''} ${id === 'skills' && Object.keys(S.fresh).length ? 'flash' : ''}" data-t="${id}" ${id === 'settings' ? 'id="icoCfg"' : id === 'admin' ? 'id="icoAdmin"' : id === 'mod' ? 'id="icoMod"' : ''} title="${TAB_NAMES[id]}" style="background-image:url(${tabIcon(id)})"></button>`; }).join('') + `</div>` +
    `<button id="tabx" title="${S.collapsed ? 'Expand' : 'Collapse'}">${S.collapsed ? '＋' : '✕'}</button>`;
  $('tabs').querySelectorAll('button[data-t]').forEach((b) => b.onclick = () => { const id = b.dataset.t; if (ACTION_TABS[id]) { ACTION_TABS[id](); return; }
    if (S.tab === id && !S.collapsed && (id === 'settings' || id === 'admin' || id === 'mod')) S.tab = 'inventory'; else S.tab = id; if (S.collapsed) { setCollapsed(false); return; } buildTabs(); renderPanel(); });
  $('tabx').onclick = () => setCollapsed(!S.collapsed);
  applyCollapsed();
}
// ---- Admin / Mod panel: every button just sends a slash-command line; the server decides if it is allowed ----
function runAdmin(tpl) {
  const val = (id) => ($(id) ? $(id).value.trim() : '');
  const line = fillTemplate(tpl, val('aT'), val);
  S.adminLog.push('> /' + line); send({ type: 'admin', line });
}
const playerNames = () => [...S.players.values()].map((e) => e.view && e.view.name).filter(Boolean).sort((a, b) => a.localeCompare(b));
function refreshWho() { // keep the target list current as players come and go, without re-rendering the panel
  if (S.tab !== 'admin' || S.collapsed) return; const dl = $('aWho'); if (!dl) return; const names = playerNames(), sig = names.join('|');
  if (dl.dataset.sig !== sig) { dl.dataset.sig = sig; dl.innerHTML = names.map((n) => `<option value="${esc(n)}">`).join(''); }
}
const ITEM_CATS = ['Weapons', 'Armour', 'Jewellery', 'Capes', 'Tools', 'Bags', 'Ammo', 'Magic', 'Skilling materials', 'Food', 'Farming', 'Monster drops', 'Misc'];
function itemCat(d) {
  const id = d.id, SL = { head: 'Head', neck: 'Amulets', body: 'Body', legs: 'Legs', hands: 'Hands', feet: 'Feet', offhand: 'Shields', ring: 'Rings' };
  if (d.cape || d.capeAll || d.slot === 'back') return ['Capes', d.capeAll ? 'Max cape' : 'Skill capes'];
  if (d.tool) return ['Tools', ['pickaxe', 'hatchet'].includes(d.tool) ? 'Gathering' : ['net', 'rod', 'harpoon'].includes(d.tool) ? 'Fishing' : ['trowel', 'wcan'].includes(d.tool) ? 'Farming' : ['knife', 'needle', 'chisel', 'ring_mould', 'amulet_mould', 'hammer'].includes(d.tool) ? 'Artisan' : d.tool === 'tinderbox' ? 'Firemaking' : 'Other'];
  if (d.bag || d.ebag) return ['Bags', 'Skill bags'];
  if (d.slot === 'ammo' || d.quiver) return ['Ammo', 'Quivers']; if (d.bait || id.startsWith('bait_')) return ['Ammo', 'Bait'];
  if (d.poweredOrb || d.orbTier || d.staffTier || id === 'runic_cloth') return ['Magic', 'Staff parts'];
  if (/(^|_)hide$|_cloth$/.test(id)) return ['Skilling materials', 'Hides & cloth']; if (id === 'sand' || id === 'molten_glass') return ['Skilling materials', 'Glass']; if (id === 'ash') return ['Skilling materials', 'Ash']; if (id.startsWith('badge_') || id === 'marks') return ['Misc', 'Guild'];
  if (d.slot === 'mainhand') return d.ranged ? ['Weapons', 'Ranged (bows)'] : d.infinite ? ['Weapons', 'Magic (staves)'] : ['Weapons', 'Melee'];
  if (d.slot === 'ring' || d.slot === 'neck') return ['Jewellery', d.slot === 'ring' ? 'Rings (enchanted)' : 'Amulets (enchanted)'];
  if (d.slot) return ['Armour', `${/^(leather|studded)/.test(id) ? 'Leather' : 'Metal'} · ${SL[d.slot]}`];
  if (d.gem) return ['Jewellery', d.enchantsTo && id.endsWith('ring') ? 'Rings (unenchanted)' : 'Amulets (unenchanted)'];
  if (id === 'gold_ring') return ['Jewellery', 'Rings (unenchanted)']; if (id === 'gold_amulet') return ['Jewellery', 'Amulets (unenchanted)'];
  if (d.tool) return ['Tools', ['pickaxe', 'hatchet'].includes(d.tool) ? 'Gathering' : ['net', 'rod'].includes(d.tool) ? 'Fishing' : ['trowel', 'wcan'].includes(d.tool) ? 'Farming' : ['knife', 'needle', 'chisel', 'ring_mould', 'amulet_mould', 'hammer'].includes(d.tool) ? 'Artisan' : d.tool === 'tinderbox' ? 'Firemaking' : 'Other'];
  if (d.ammo) return ['Ammo', 'Arrows']; if (id.endsWith('_arrowhead') || id === 'arrow_shaft' || id === 'bowstring' || id.endsWith('_u')) return ['Ammo', 'Fletching parts'];
  if (d.rune) return ['Magic', 'Runes']; if (id === 'rune_essence') return ['Magic', 'Essence'];
  if (/^uncut_/.test(id)) return ['Skilling materials', 'Gems (uncut)']; if (['sapphire', 'emerald', 'ruby', 'diamond', 'moonstone', 'sunstone', 'starstone', 'voidstone', 'dawnstone'].includes(id)) return ['Skilling materials', 'Gems (cut)'];
  if (id.endsWith('_ore')) return ['Skilling materials', 'Ores']; if (id.endsWith('_bar')) return ['Skilling materials', 'Bars']; if (id.endsWith('logs')) return ['Skilling materials', 'Logs'];
  if (id.startsWith('raw_') && id !== 'raw_boar_meat') return ['Food', 'Raw fish']; if (id === 'raw_boar_meat') return ['Food', 'Raw meat'];
  if (d.heal) return ['Food', id.startsWith('cooked_') ? 'Cooked' : 'Dishes']; if (id === 'burnt_food') return ['Food', 'Cooked'];
  if (id.startsWith('seed_')) return ['Farming', 'Seeds']; if (['mirepotato', 'bog_onion', 'hearthwheat', 'sunberry', 'marshmint', 'marshcabbage', 'gloompumpkin', 'emberbeet', 'moonsquash', 'firepepper', 'starberry', 'sunmelon', 'voidlotus', 'dawnbloom'].includes(id)) return ['Farming', 'Crops'];
  if (['bone'].includes(id) || (S.info.defs.items[id] && S.info.defs.items[id].bury)) return ['Monster drops', 'Drops']; if (id === 'gold') return ['Misc', 'Currency'];
  return ['Misc', 'Other'];
}
function renderAdmin() {
  const keep = {}; document.querySelectorAll('#panel .admin input, #panel .admin select').forEach((e) => { keep[e.id] = e.value; }); // survive re-renders
  const defs = S.info.defs, who = playerNames();
  const opts = (o) => Object.entries(o).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join('');
  const itemOpts = () => { const g = {}; for (const d of Object.values(defs.items)) { const [c, sc] = itemCat(d); ((g[c] = g[c] || {})[sc] = g[c][sc] || []).push(d); }
    return ITEM_CATS.filter((c) => g[c]).map((c) => Object.keys(g[c]).sort().map((sc) => `<optgroup label="${esc(c)} › ${esc(sc)}">${g[c][sc].sort((a, b) => a.name.localeCompare(b.name)).map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</optgroup>`).join('')).join(''); };
  $('panel').innerHTML = `<div class="admin"><div class="arole">${S.role === 'admin' ? 'Administrator' : 'Moderator'} tools</div>
    <input id="aT" list="aWho" placeholder="Target player" autocomplete="off" value="${esc(S.adminTarget || '')}"><datalist id="aWho" data-sig="${esc(who.join('|'))}">${who.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="arow"><input id="aR" placeholder="Reason" maxlength="60"><input id="aM" placeholder="Min" size="4" value="10"></div>
    ${S.role === 'admin' ? `<div class="arow"><select id="aS">${opts(defs.skills)}</select><input id="aV" placeholder="XP/Lvl" size="7" value="99"></div>
    <div class="arow"><select id="aI">${itemOpts()}</select><input id="aQ" placeholder="Qty" size="4" value="1"></div>
    <div class="arow"><select id="aMon">${opts(defs.monsters)}</select><input id="aN" size="2" value="1"><input id="aX" size="2" placeholder="x"><input id="aY" size="2" placeholder="y"></div>
    <div class="arow"><select id="aTP">${((S.info.tcg && S.info.tcg.packs) || []).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><input id="aTN" size="3" title="How many packs" value="1"><input id="aC" size="6" title="Card coins" placeholder="Coins" value="500"></div>
    <input id="aA" placeholder="Announcement text" maxlength="140">` : ''}
    ${ADM.filter(([, min]) => min === 'mod' || S.role === 'admin').map(([t, , bs]) => `<div class="asec">${t}</div><div class="abtns">${bs.filter((b) => !b[2] || S.role === 'admin').map(([n, tpl]) => `<button data-c="${esc(tpl)}">${n}</button>`).join('')}</div>`).join('')}
    <div id="aOut">${S.adminLog.slice(-40).map(esc).join('<br>')}</div></div>`;
  for (const [id, v] of Object.entries(keep)) if ($(id) && v !== '') $(id).value = v;
  $('aT').oninput = () => { S.adminTarget = $('aT').value; };
  $('panel').querySelectorAll('button[data-c]').forEach((b) => (b.onclick = () => runAdmin(b.dataset.c)));
  const o = $('aOut'); o.scrollTop = o.scrollHeight;
}
function moveItem(from, to) { // optimistic local swap; the server's authoritative inventory overwrites it on the next sync
  const inv = S.me.inv; [inv[from], inv[to]] = [inv[to], inv[from]]; renderInv(); send({ type: 'invMove', from, to });
}
function renderJournal() {
  if (S.tab !== 'journal') return; const jt = S.jtab || 'ach'; let body;
  if (jt === 'ach') {
    const AL = S.info.achievements || [], got = S.me.ach || {}, nDone = AL.filter((x) => got[x.id]).length;
    const af = S.afilter || 'all'; const list = AL.filter((x) => af === 'all' || (af === 'done' ? got[x.id] : !got[x.id]));
    body = `<div class="mutep">Achievements (${nDone}/${AL.length})</div><div class="jf">${[['all', 'All'], ['done', 'Done'], ['todo', 'To do']].map(([k, n]) => `<button data-af="${k}" class="${af === k ? 'on' : ''}">${n}</button>`).join('')}</div>` + [...list].sort((x, y) => (got[y.id] ? 1 : 0) - (got[x.id] ? 1 : 0)).map((x) => `<div class="eqrow ach" style="opacity:${got[x.id] ? 1 : 0.45}" title="${esc(x.desc)}"><span>${got[x.id] ? '✔ ' : ''}${esc(x.name)}</span><span class="mutep">${esc(x.desc)}</span></div>`).join('');
  } else if (jt === 'quests') {
    const QV = S.me.quests || [], QD = S.info.quests || {}, defs = Object.values(QD), qp = (QV[0] && QV[0].qp) || 0, nDone = QV.filter((v) => v.state === 2).length;
    body = `<div class="mutep">Quests (${nDone}/${defs.length}) · ${qp} Quest point${qp === 1 ? '' : 's'}</div>` + (defs.length ? defs.map((d) => { const v = QV.find((x) => x.id === d.id) || { state: 0 }, st = v.state === 2 ? '✔ Complete' : v.locked ? '🔒 Locked' : v.state === 1 ? 'In progress' : 'Not started'; return `<div class="eqrow ach" data-q="${esc(d.id)}" style="cursor:pointer;opacity:${v.locked ? 0.5 : 1}"><span>${esc(d.name)}</span><span class="mutep">${st}</span></div>`; }).join('') : '<div class="mutep">No quests yet.</div>');
  } else {
    const a = S.me.acct || {}, mons = S.me.mons || {}, kills = Object.values(mons).reduce((n, m) => n + (m.kc || 0), 0), kinds = Object.values(mons).filter((m) => m.kc > 0).length, ms = (a.playMs || 0) + (Date.now() - (S.acctAt || Date.now())), hrs = Math.floor(ms / 36e5), mins = Math.floor(ms / 6e4) % 60;
    let total = 0, txp = 0; for (const sk of Object.values(S.info.defs.skills)) { total += lvl(sk.id); txp += S.me.skills[sk.id] || 0; }
    const r = (k, v) => `<div class="prow"><span>${k}</span><b>${v}</b></div>`, AL = S.info.achievements || [], got = S.me.ach || {};
    body = `<div class="mutep">Account</div>` + r('Name', esc(S.name)) + r('Created', a.created ? new Date(a.created).toLocaleDateString() : '—') + r('Time played', `${hrs} h ${mins} min`) + r('Sessions', a.sessions || 1) +
      r('Total level', total) + r('Total XP', Math.floor(txp).toLocaleString()) + r('Monsters defeated', kills.toLocaleString()) + r('Monsters discovered', `${kinds} / ${Object.keys(S.info.defs.monsters).length}`) +
      r('Achievements', `${AL.filter((x) => got[x.id]).length} / ${AL.length}`) + r('Pets found', `${(S.me.pets || []).length} / ${(S.info.pets || []).length + (S.info.monsterPets || []).length}`) + `<div class="mutep" style="margin-top:8px">Adventurers' Guild</div>` + `<div class="prow"><span>Rank</span>${rankHtml(S.me.fame || 1, 34)}</div>` + r('Fame', (S.me.fxp || 0).toLocaleString()) + guildStatsHtml(S.me.gst) + '';
  }
  $('panel').innerHTML = `<div class="jt"><button data-j="ach" class="${jt === 'ach' ? 'on' : ''}">Achievements</button><button data-j="quests" class="${jt === 'quests' ? 'on' : ''}">Quests</button><button data-j="acct" class="${jt === 'acct' ? 'on' : ''}">Account</button></div>` + body;
  $('panel').querySelectorAll('[data-af]').forEach((b) => (b.onclick = () => { S.afilter = b.dataset.af; renderJournal(); }));
  $('panel').querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => openQuest(b.dataset.q)));
  $('panel').querySelectorAll('[data-j]').forEach((b) => (b.onclick = () => { S.jtab = b.dataset.j; renderJournal(); }));
}
function renderPanel() { ({ inventory: renderInv, equipment: renderEquip, skills: renderSkills, combat: renderCombat, magic: renderMagic, journal: renderJournal, settings: renderSettings, admin: renderAdmin, mod: renderAdmin })[S.tab](); }
const itemName = (id) => S.info.defs.items[id].name;
const lvl = (skill) => { const xp = S.me.skills[skill] || 0; const t = S.info.xpTable; let lo = 1, hi = t.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= xp) lo = m; else hi = m - 1; } return lo; };

function slotHtml(id, qty, extra = '') {
  const def = S.info.defs.items[id];
  return `<div class="ico" style="background-image:url(${iconUrl(id)})"></div>${qty > 1 ? `<span class="q">${qty}</span>` : ''}${extra}`;
}
function itemTip(id) {
  const d = S.info.defs.items[id]; let s = `<b>${esc(d.name)}</b><br>${esc(d.examine)}`;
  if (d.tool) s += `<br>Tool · equip it to hold it in your hand${d.tier ? ' · Tier ' + d.tier : ''}`;
  else if (d.slot) { const st = [['Atk', d.atk], ['Str', d.str], ['Def', d.def], ['Ranged atk', d.ratk], ['Ranged str', d.rstr], ['Magic atk', d.matk]].filter(([, v]) => v).map(([k, v]) => `${k} ${v}`); s += `<br>${st.join(' · ') || 'No bonuses'}${d.speed ? ' · Speed ' + d.speed : ''}${d.range ? ' · Range ' + d.range : ''}${d.infinite ? ' · Free ' + d.infinite + ' runes' : ''}${d.outfit ? `<br>+${d.outfitPct}% ${S.info.defs.skills[d.outfit].name} XP` : ''}${d.reqSkill ? `<br>Requires ${S.info.defs.skills[d.reqSkill].name} ${d.reqLevel}` : ''}`; }
    if (d.bait) s += `<br>Bait · Ammo slot · +${d.bait.double}% double catch · ${d.bait.next}% chance of a better fish · Fishing ${d.reqLevel}`; if (d.quiver) s += `<br>Ammo slot · saves ${d.quiver}% of your shot arrows`; if (d.ammo === 'arrow') s += `<br>Ammo · Strength ${d.rstr} · Requires Ranged ${d.reqLevel}`; if (d.enchantsTo) s += `<br>Enchant with Magic (${d.gem})`;
  if (d.heal) s += `<br>Heals ${d.id === 'slayer_ration' && S.me.slayer ? S.me.slayer.ration.heal + ' (+' + S.me.slayer.ration.tier + ')' : d.heal}`; if (d.burn) s += `<br>Burns ${Math.round((d.burn.ticks * S.tickMs) / 1000)}s · Firemaking ${d.burn.level}`; if (d.tier) s += `<br>Tool tier ${d.tier}`; s += `<br>Value ${d.value}`; return s;
}
function bindTip(el, html) {
  const tip = $('tip');
  el.onmouseenter = () => { tip.innerHTML = html; tip.style.display = 'block'; }; el.onmousemove = (e) => { tip.style.left = Math.min(e.clientX + 14, VW() - 250) + 'px'; tip.style.top = e.clientY + 14 + 'px'; }; el.onmouseleave = () => { tip.style.display = 'none'; };
}

function renderInv() {
  if (S.tab !== 'inventory') return;
  $('tip').style.display = 'none'; // a re-render replaces the hovered slot, so its mouseleave never fires
  const p = $('panel'); p.innerHTML = `<div class="phead"><span>Pack</span><em>${S.me.inv.filter(Boolean).length} / ${S.info.inventorySlots}</em></div><div class="grid" id="ig"></div>`;
  const grid = $('ig');
  for (let i = 0; i < S.info.inventorySlots; i++) {
    const s = S.me.inv[i]; const d = document.createElement('div'); d.className = 'slot' + (isLocked(i) ? ' locked' : ''); d.dataset.slot = i; if (S.me.inv[i]) d.dataset.id = S.me.inv[i].id; grid.appendChild(d);
    d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over');
    d.ondrop = (e) => { e.preventDefault(); d.classList.remove('over'); const from = parseInt(e.dataTransfer.getData('text/plain'), 10); if (Number.isInteger(from) && from !== i) moveItem(from, i); };
    if (s) { d.draggable = true; d.ondragstart = (e) => { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; $('tip').style.display = 'none'; }; }
    if (!s) continue; d.innerHTML = slotHtml(s.id, s.qty); bindTip(d, itemTip(s.id));
    const def = S.info.defs.items[s.id];
    d.onclick = () => { if (S.castArmed) { send({ type: 'cast', spell: S.castArmed, slot: i }); S.castArmed = null; return; } if (S.chest && S.chest.mode === 'open') send({ type: 'chestMove', dir: 'in', slot: i, qty: S.chestQty || undefined }); else if (def.bag) send({ type: 'sbagOpen', id: s.id }); else if (def.ebag) send({ type: 'ebagOpen' }); else if (def.slot || def.ammo) send({ type: 'equip', slot: i }); else if (def.heal) send({ type: 'eat', slot: i }); else if (def.burn) send({ type: 'light', slot: i }); else if (def.bury) send({ type: 'bury', slot: i }); else examine({ kind: 'ground', name: def.examine }); };
    d.oncontextmenu = (e) => { e.preventDefault(); const en = []; if (def.bag) en.push({ label: 'Open', fn: () => send({ type: 'sbagOpen', id: s.id }) }); if (def.ebag) en.push({ label: 'Open', fn: () => send({ type: 'ebagOpen' }) }); if (def.slot || def.ammo) en.push({ label: 'Equip', fn: () => send({ type: 'equip', slot: i }) }); if (def.heal) en.push({ label: 'Eat', fn: () => send({ type: 'eat', slot: i }) }); if (def.burn) en.push({ label: 'Light', fn: () => send({ type: 'light', slot: i }) }); if (def.bury) en.push({ label: 'Bury', fn: () => send({ type: 'bury', slot: i }) });
      if (S.chest && S.chest.mode === 'open' && !isLocked(i)) en.unshift({ label: 'Deposit', fn: () => send({ type: 'chestMove', dir: 'in', slot: i, qty: S.chestQty || undefined }) });
      if (S.chest && S.chest.mode === 'open') en.push({ label: isLocked(i) ? 'Unlock slot' : 'Lock to slot', fn: () => send({ type: 'lockSlot', slot: i }) }); // only while a chest is open
      if (S.shopOpen && s.id !== 'gold' && s.id !== 'marks') en.push({ label: `Sell (${sellPrice(def) * s.qty})`, fn: () => send({ type: 'shopSell', slot: i }) });
      en.push({ label: 'Examine', fn: () => chatLine(`<span class="sys">${esc(def.examine)}</span>`) }, { label: 'Drop', fn: () => send({ type: 'drop', slot: i }) }); showCtx(e.clientX, e.clientY, en); };
  }
}
const EQ_ROWS = [['head', 'Head'], ['neck', 'Amulet'], ['back', 'Cape'], ['body', 'Body'], ['legs', 'Legs'], ['hands', 'Hands'], ['feet', 'Feet'], ['mainhand', 'Weapon'], ['offhand', 'Shield'], ['ring', 'Ring'], ['ammo', 'Ammo']];
function renderEquip() {
  if (S.tab !== 'equipment') return;
  const tot = { atk: 0, str: 0, def: 0, ratk: 0, rstr: 0, matk: 0 };
  let h = EQ_ROWS.map(([r, label]) => { const id = S.me.equip[r]; if (id && r !== 'ammo') { const def = S.info.defs.items[id]; for (const k in tot) tot[k] += def[k] || 0; }
    const aq = r === 'ammo' && id ? (S.info.defs.items[id].quiver ? ` · saves ${S.info.defs.items[id].quiver}%` : ` ×${(S.me.inv || []).reduce((a, x) => a + (x && x.id === id ? x.qty : 0), 0)}`) : '';
    return `<div class="eqrow" data-r="${r}"><span class="k">${label}</span>${id ? `<span class="ico" style="width:26px;height:26px;background-image:url(${iconUrl(id)})"></span><span>${esc(itemName(id))}${aq}</span>` : '<span class="mutep">empty</span>'}</div>`; }).join('');
  h += `<div class="mutep">Melee — Attack ${tot.atk} · Strength ${tot.str}<br>Ranged — Attack ${tot.ratk} · Strength ${tot.rstr}<br>Magic — Attack ${tot.matk}<br>Defence ${tot.def}<br>Click an item to unequip it.</div>`;
  $('panel').innerHTML = h;
  $('panel').querySelectorAll('.eqrow').forEach((el) => el.onclick = () => send({ type: 'unequip', slot: el.dataset.r }));
}
const SKCOL = { blade: '#e74c3c', guard: '#3498db', might: '#a0551a', vigor: '#e04a2a', ranged: '#2ecc71', prayer: '#f39c12', magic: '#9b59b6', cooking: '#e67e22', woodcutting: '#2ecc71', fletching: '#1abc9c', fishing: '#2e86c1', firemaking: '#e74c3c', crafting: '#9b59b6', smithing: '#95a5a6', mining: '#7f8c8d', farming: '#27ae60', slayer: '#e74c3c', runecrafting: '#f1a31c' };
function renderSkills() {
  if (S.tab !== 'skills') return; let total = 0, txp = 0;
  const h = Object.values(S.info.defs.skills).map((sk) => {
    const xp = S.me.skills[sk.id] || 0, L = lvl(sk.id), t = S.info.xpTable; total += L; txp += xp;
    const pct = L >= 99 ? 100 : ((xp - t[L]) / (t[L + 1] - t[L])) * 100;
    const short = xp >= 1e6 ? (xp / 1e6).toFixed(1) + 'M' : xp >= 1e4 ? Math.floor(xp / 1e3) + 'k' : Math.floor(xp).toLocaleString();
    return `<div class="skt skill ${S.fresh[sk.id] ? 'flash' : ''}" data-s="${sk.id}" style="--c:${SKCOL[sk.id] || '#c9a04a'}" title="${Math.floor(xp)} xp · next level at ${L < 99 ? t[L + 1] : '—'}. Click to see what you can do."><span class="sico" style="background-image:url(${skillIcon(sk.id)})"></span><small>${esc(sk.name)}</small><b>${L}</b><em>${short} xp</em><i style="width:${pct}%"></i></div>`;
  }).join('');
  const pets = S.info.pets || [], own = S.me.pets || [];
  const pt = S.ptab || 'skilling';
  const mpets = S.info.monsterPets || [], allN = pets.length + mpets.length, nameOf = (id) => (S.info.defs.monsters[id] || {}).name || id;
  const petList = pets.map((d) => { const has = own.includes(d.id), act = S.me.pet === d.id; return `<div class="eqrow" style="opacity:${has ? 1 : 0.45}" ${has ? `data-pet="${d.id}"` : ''}><span class="k">${esc(d.name)}</span><span class="mutep">${has ? (act ? 'following · click to send away' : 'click to call') : S.info.defs.skills[d.skill].name}</span></div>`; }).join('');
  const monList = mpets.map((d) => { const has = own.includes(d.id), act = S.me.pet === d.id; return `<div class="eqrow" style="opacity:${has ? 1 : 0.45}" ${has ? `data-pet="${d.id}"` : ''}><span class="k">${has ? esc(d.name) : '???'}</span><span class="mutep">${has ? (act ? 'following · click to send away' : 'click to call') : 'Defeat ' + esc(nameOf(d.monster))}</span></div>`; }).join('');
  const ownS = pets.filter((d) => own.includes(d.id)).length, ownM = mpets.filter((d) => own.includes(d.id)).length;
  const petH = allN ? `<button class="petbtn ${S.petsOpen ? 'on' : ''}" id="petToggle">Pets (${own.length}/${allN}) ${S.petsOpen ? '▾' : '▸'}</button>` + (S.petsOpen ? `<div class="sjt"><button data-pt="skilling" class="${pt === 'skilling' ? 'on' : ''}">Skilling</button><button data-pt="monsters" class="${pt === 'monsters' ? 'on' : ''}">Monsters</button></div>` + (pt === 'skilling' ? `<div class="mutep">Skilling pets (${ownS}/${pets.length}) — found by training a skill</div>` + petList : `<div class="mutep">Monster pets (${ownM}/${mpets.length}) — found by defeating them. Not every monster has one.</div>` + monList) : '') : '';
  const cmb = Math.floor((lvl('guard') + lvl('vigor') + Math.max(lvl('blade') + lvl('might'), lvl('ranged') + lvl('might'), lvl('magic') + lvl('prayer'))) / 4);
  $('panel').innerHTML = `<div class="phead skhead"><span>Skills</span><em>Total level ${total} · Combat ${cmb}</em></div><div id="skg">${h}</div>` + `<div class="mutep">Total XP ${Math.floor(txp).toLocaleString()}</div>` + petH;
  if ($('petToggle')) $('petToggle').onclick = () => { S.petsOpen = !S.petsOpen; renderSkills(); };
  $('panel').querySelectorAll('[data-pt]').forEach((b) => (b.onclick = () => { S.ptab = b.dataset.pt; renderSkills(); }));
  $('panel').querySelectorAll('[data-pet]').forEach((el) => (el.onclick = () => send({ type: 'pet', id: S.me.pet === el.dataset.pet ? null : el.dataset.pet })));
  $('panel').querySelectorAll('.skill[data-s]').forEach((el) => (el.onclick = () => openUnlocks(el.dataset.s)));
}
const STANCE_INFO = { accurate: ['Accurate', 'Trains Blade. +3 accuracy.'], aggressive: ['Aggressive', 'Trains Might. +3 strength.'], defensive: ['Defensive', 'Trains Guard. +3 defence.'], controlled: ['Controlled', 'Shares XP between all three. +1 each.'] };
function attackStyleName() {
  const sp = S.me.spell && S.info.defs.spells[S.me.spell]; if (sp) return `Magic (${sp.name})`;
  const w = S.me.equip.mainhand && S.info.defs.items[S.me.equip.mainhand]; return w && w.ranged ? 'Ranged' : 'Melee';
}
function renderMagic() {
  if (S.tab !== 'magic') return; const sp = Object.values(S.info.defs.spells), L = lvl('magic');
  const staff = S.me.equip.mainhand && S.info.defs.items[S.me.equip.mainhand].infinite;
  const cost = (q) => Object.entries(q).map(([r, n]) => { const have = r === staff ? '∞' : invCount(r + '_rune'); const ok = r === staff || invCount(r + '_rune') >= n; return `<span style="color:${ok ? '#8fd18f' : '#e88'}">${n} ${r} (${have})</span>`; }).join(', ');
  const row = (x) => { const low = L < x.level, on = S.me.spell === x.id || S.castArmed === x.id;
    return `<div class="recipe ${low ? 'no' : ''}"><div><b>${esc(x.name)}</b> <small>Magic ${x.level}${low ? ' <span style="color:#e88">(too low)</span>' : ''} · ${x.xp} xp${x.type === 'combat' ? ' · max hit ' + magicMax(x) : ''}</small><small>${cost(x.runes)}</small></div><div><button class="btn ${on ? 'primary' : ''}" data-sp="${x.id}" ${low ? 'disabled' : ''}>${x.type === 'combat' ? (S.me.spell === x.id ? 'Selected' : 'Select') : (S.castArmed === x.id ? 'Pick item…' : 'Cast')}</button></div></div>`; };
  const mt = S.mtab || 'combat', types = { combat: 'Attack', enchant: 'Enchant', alch: 'Alchemy', charge: 'Orbs' };
  const note = { combat: '', enchant: '<div class="mutep">Cast, then click gem jewellery in your Pack.</div>', alch: '<div class="mutep">Cast, then click any item in your Pack. It turns into Gold and trains Magic.</div>', charge: '<div class="mutep">Cast, then click an empty glass orb in your Pack. It costs 8 runes times the orb\'s tier, and a bigger orb needs more Magic. Then use the powered orb with a staff pole at the workbench.</div>' }[mt];
  const stopBtn = `<button class="btn" id="spClear" style="width:100%;margin-bottom:5px" ${S.me.spell ? '' : 'disabled'}>Stop Casting</button>`;
  $('panel').innerHTML = `<div class="sjt">${Object.entries(types).map(([k, n]) => `<button data-mt="${k}" class="${mt === k ? 'on' : ''}">${n}</button>`).join('')}</div>` + stopBtn + note + sp.filter((x) => x.type === mt).sort((p, q) => p.level - q.level).map(row).join('') +
    `<div class="mutep">Get runes by mining Rune essence and binding it at an altar. Zephyr's portal leads to the Rune Hub.</div>`;
  $('panel').querySelectorAll('[data-mt]').forEach((b) => (b.onclick = () => { S.mtab = b.dataset.mt; renderMagic(); }));
  $('panel').querySelectorAll('button[data-sp]').forEach((b) => b.onclick = () => { const x = S.info.defs.spells[b.dataset.sp]; if (x.type === 'combat') send({ type: 'spell', id: x.id }); else { S.castArmed = S.castArmed === x.id ? null : x.id; if (S.castArmed) { S.tab = 'inventory'; buildTabs(); renderPanel(); toast(x.type === 'alch' ? `${x.name}: click the item to turn into Gold` : x.type === 'charge' ? `${x.name}: click an empty glass orb` : `${x.name}: click a ${x.gem} ring or amulet`); } else renderMagic(); } });
  if ($('spClear')) $('spClear').onclick = () => send({ type: 'spell', id: null });
}
function renderCombat() {
  if (S.tab !== 'combat') return;
  $('panel').innerHTML = Object.entries(STANCE_INFO).map(([k, [n, d]]) => `<button class="btn stance ${S.me.stance === k ? 'on' : ''}" data-s="${k}"><b>${n}</b><br><small>${d}</small></button>`).join('') +
    `<button class="btn stance" id="runBtn">Run: <b>${S.me.run ? 'ON' : 'OFF'}</b> <small>(${Math.floor(S.me.energy)} energy)</small></button>${S.me.slayer && S.me.slayer.task ? `<div class="recipe"><div><b>Slayer task</b><small>${S.me.slayer.task.left} / ${S.me.slayer.task.total} ${esc(S.me.slayer.task.name)} left · ${S.me.slayer.points} pts</small></div></div>` : ''}<div class="recipe"><div><b>Attack style: ${attackStyleName()}</b><small>Bows fire the best arrows in your pack. Pick a spell in the Magic tab to cast it instead; runes are used up (a matching staff makes them free).</small></div></div><div class="mutep">Combat is tick-based (0.6s ticks). Weapon speed is measured in ticks. Eat food to heal; you slowly regenerate, and heal fast in town.</div>`;
  $('panel').querySelectorAll('.stance[data-s]').forEach((b) => b.onclick = () => send({ type: 'stance', value: b.dataset.s }));
  $('runBtn').onclick = () => send({ type: 'run', value: !S.me.run });
}
let rebinding = null;
function renderSettings() {
  if (S.tab !== 'settings') return; const k = settings.keys;
  $('panel').innerHTML = `
  <div class="setrow"><label>Camera sensitivity <span>${settings.sens.toFixed(1)}</span></label><input type="range" min="0.3" max="2.5" step="0.1" value="${settings.sens}" id="sSens"></div>
  <div class="setrow"><label>Zoom speed <span>${settings.zoomSpeed.toFixed(1)}</span></label><input type="range" min="0.3" max="2.5" step="0.1" value="${settings.zoomSpeed}" id="sZoom"></div>
  <div class="setrow"><label>Max camera distance <span>${settings.maxDist}</span></label><input type="range" min="8" max="30" step="1" value="${settings.maxDist}" id="sMax"></div>
  <div class="setrow"><label><span>Show tile grid</span><input type="checkbox" id="sGrid" ${settings.grid !== false ? 'checked' : ''}></label></div>
  <div class="setrow"><label><span>Camera smoothing</span><input type="checkbox" id="sSmooth" ${settings.smooth ? 'checked' : ''}></label></div>
  <div class="setrow"><label><span>Invert vertical</span><input type="checkbox" id="sInv" ${settings.invertY ? 'checked' : ''}></label></div>
  <div class="mutep">Move keys (click to rebind)</div>
  ${['up', 'down', 'left', 'right'].map((a) => `<div class="kb"><span style="text-transform:capitalize">${a}</span><button class="btn" data-k="${a}">${rebinding === a ? 'press key…' : k[a].toUpperCase()}</button></div>`).join('')}
  <button class="btn" id="sReset" style="margin-top:8px">Reset to defaults</button> <button class="btn" id="sLogout" style="margin-top:8px">Log out</button>`;
  const bind = (id, fn) => { $(id).oninput = fn; $(id).onchange = fn; };
  bind('sSens', (e) => { settings.sens = +e.target.value; saveSettings(); e.target.previousElementSibling.lastElementChild.textContent = settings.sens.toFixed(1); });
  bind('sZoom', (e) => { settings.zoomSpeed = +e.target.value; saveSettings(); });
  bind('sMax', (e) => { settings.maxDist = +e.target.value; saveSettings(); });
  bind('sGrid', (e) => { settings.grid = e.target.checked; saveSettings(); });
  bind('sSmooth', (e) => { settings.smooth = e.target.checked; saveSettings(); }); bind('sInv', (e) => { settings.invertY = e.target.checked; saveSettings(); });
  $('panel').querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { rebinding = b.dataset.k; renderSettings(); });
  $('sLogout').onclick = doLogout;
  $('sReset').onclick = () => { settings = structuredClone(DEFAULT_SETTINGS); saveSettings(); renderSettings(); };
}

function updateHud() {
  const m = S.me, hp = Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100));
  $('hpOrb').style.setProperty('--f', hp + '%'); $('hptxt').textContent = m.hp;
  $('enOrb').style.setProperty('--f', Math.max(0, Math.min(100, m.energy)) + '%'); $('enOrb').classList.toggle('off', !m.run); $('entxt').textContent = Math.floor(m.energy);
  $('zone').textContent = S.zone;
  if (S.tab === 'combat') renderCombat();
}
$('enOrb').onclick = () => send({ type: 'run', value: !S.me.run });
function chatLine(html) { const log = $('chatlog'); const d = document.createElement('div'); d.innerHTML = html; log.appendChild(d); while (log.children.length > 120) log.firstChild.remove(); log.scrollTop = log.scrollHeight; }
let toastT; function toast(t) { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => (e.style.display = 'none'), 2600); }
function showCtx(x, y, entries) { const c = $('ctx'); c.innerHTML = '<div class="hdr">Choose Option</div>'; for (const en of entries) { const d = document.createElement('div'); d.className = 'opt'; d.textContent = en.label; d.onclick = () => { hideCtx(); en.fn(); }; c.appendChild(d); } c.style.left = Math.min(x, VW() - 170) + 'px'; c.style.top = Math.min(y, innerHeight - entries.length * 30 - 10) + 'px'; c.style.display = 'block'; }
function hideCtx() { $('ctx').style.display = 'none'; }
addEventListener('click', (e) => { if (!$('ctx').contains(e.target)) hideCtx(); });

// ---- modals ----
let craftStation = null;
function openCraft(station) { craftStation = station; $('craftModal').style.display = 'block'; renderCraft(); }
const invCount = (id) => S.me.inv.filter((s) => s && s.id === id).reduce((a, s) => a + s.qty, 0);
function renderCraft() {
  if (!craftStation) return;
  const rs = Object.values(S.info.defs.recipes).filter((r) => r.station === craftStation);
  $('craftBody').innerHTML = `<h3>${{ furnace: 'Furnace — smelting & jewellery', anvil: 'Anvil — smithing', range: 'Cooking — range or fire', workbench: 'Workbench — fletching & crafting' }[craftStation] || 'Crafting'}</h3>` + rs.map((r) => {
    const lv = lvl(r.skill), ok = lv >= r.reqLevel && Object.entries(r.inputs).every(([id, q]) => invCount(id) >= q);
    const need = Object.entries(r.inputs).map(([id, q]) => `${q}× ${itemName(id)} <span style="color:${invCount(id) >= q ? '#8fd18f' : '#e88'}">(${invCount(id)})</span>`).join(', ');
    return `<div class="recipe ${ok ? '' : 'no'}"><div><b>${esc(r.name)}</b> <small>${S.info.defs.skills[r.skill].name} ${r.reqLevel} · ${r.xp} xp${lv < r.reqLevel ? ' <span style="color:#e88">(too low)</span>' : ''}</small><small>${need}</small>${S.info.defs.items[r.output].heal ? `<small>Heals ${S.info.defs.items[r.output].heal}</small>` : ''}</div><div><button class="btn" data-r="${r.id}" data-n="1" ${ok ? '' : 'disabled'}>×1</button> <button class="btn" data-r="${r.id}" data-n="28" ${ok ? '' : 'disabled'}>All</button></div></div>`;
  }).join('');
  $('craftBody').querySelectorAll('button[data-r]').forEach((b) => b.onclick = () => { send({ type: 'craft', recipe: b.dataset.r, count: +b.dataset.n }); $('craftModal').querySelector('.x').click(); }); // the window closes once the action starts
}
// ---- quests (Marla). Marker over her head follows the quest she is on: red ! = can start, blue dots = in progress, green arrow = go back to her ----
const questCfgs = () => Object.values(S.info.quests);
const isStoryQ = (id) => { const c = S.info && S.info.quests && questCfgs().find((x) => x.id === id); return !!c && c.kind === 'story'; };
const questNow = () => (S.me.quests || []).find((q) => q.state !== 2 && !isStoryQ(q.id)) || null; // Marla's chain; story quests are told by their own NPC
// Where a story step points. Camp stones: their tile. Talk / hand-in steps: the NPC, or the way to them (house door, then stairs, then the NPC).
const inkFor = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11 < 110 ? '#fff' : '#000'; }; // readable letters on any marker colour
const GROWS = { up: 0, ground: 1, basement: 2 };
function guildAtC(x, y) {
  const R = S.info.realm && S.info.realm.guilds && S.info.realm.guilds.region; if (!R) return null;
  for (let bi = 0; bi < (S.info.guilds || []).length; bi++) for (const fl of Object.keys(GROWS)) { const ox = R.x0 + bi * R.colStep, oy = R.y0 + GROWS[fl] * R.rowStep; if (x >= ox && y >= oy && x < ox + R.w && y < oy + R.h) return { bi, fl }; }
  return null;
}
const floorOfC = (x, y) => { const F = S.info.floors || []; for (let i = 0; i < F.length; i++) if (x >= F[i][0] && y >= F[i][1] && x < F[i][0] + 32 && y < F[i][1] + 32) return i + 1; return 0; };
// which part of the world a tile is in: s = surface, g = a guild room, d = a Deep Halls floor, r = the Rune Realm
const zoneOf = (x, y) => { const g = guildAtC(x, y); if (g) return { k: 'g', bi: g.bi, fl: g.fl }; if (y >= 256) { const f = floorOfC(x, y); return f ? { k: 'd', f } : { k: 'r' }; } return { k: 's' }; };
const sameZone = (a, b) => a.k === b.k && (a.k === 'g' ? a.bi === b.bi && a.fl === b.fl : a.k === 'd' ? a.f === b.f : true);
// t = { x, y, label } -> the thing to head for NOW: t itself when you are in its part of the world, else the door / stairs / rope / portal that leads there
function routeTo(t, px, pz) {
  const here = zoneOf(px, pz), there = zoneOf(t.x, t.y), props = S.info.props || [], L = t.label;
  const P = (id, label) => { const o = props.find((q) => q.id === id); return o ? { x: o.x, y: o.y, label } : null; };
  if (sameZone(here, there)) return t;
  if (here.k === 's') {
    if (there.k === 'g') { const d = S.info.guilds[there.bi].door; return { x: d.x + (d.face === 'e' ? 1 : -1), y: d.y, label: L + ' (door)' }; }
    if (there.k === 'd') return P('down0', L + ' (stairs down)');
    return there.k === 'r' ? P('town_portal', L + ' (portal)') : t;
  }
  if (here.k === 'g') return there.k === 'g' && there.bi === here.bi || here.fl !== 'ground' ? P(`g${here.bi}_${here.fl}_st`, L + ' (stairs)') : P(`g${here.bi}_out`, 'Way out');
  if (here.k === 'd') { if (there.k === 'd') return P(there.f > here.f ? `down${here.f}` : `up${here.f}`, L + (there.f > here.f ? ' (stairs down)' : ' (stairs up)')); return here.f > 1 ? P(`rope${here.f}`, 'Rope out') : P('up1', 'Stairs out'); }
  let best = null, bd = 40; for (const q of props) if (String(q.id || '').startsWith('from_')) { const d = Math.hypot(q.x - px, q.y - pz); if (d < bd) { bd = d; best = q; } }
  return best ? { x: best.x, y: best.y, label: 'Portal to the hub' } : P('hub_out', 'Portal to town');
}
// of the places a monster lives, the nearest one in this part of the world, else the fewest floors away
function pickHunt(spots, px, pz) {
  const here = zoneOf(px, pz), fh = here.k === 'd' ? here.f : 0; let best = null, bc = 1e9;
  for (const s of spots) { const cost = Math.abs(s.f - fh) * 1000 + Math.hypot(s.x - px, s.y - pz); if (cost < bc) { bc = cost; best = s; } }
  return best;
}
// one marker per running story line, in that NPC's own colour and letters
const questSpots = () => {
  const out = [], me = S.myId && S.players.get(S.myId); if (!me) return out; const px = me.mesh.position.x, pz = me.mesh.position.z;
  for (const q of S.me.quests || []) {
    if (q.state !== 1 || !q.stage) continue; const cf = questCfgs().find((x) => x.id === q.id); if (!cf) continue; const st = q.stage; let base = null, shape = 'dia';
    if (st.spot) base = { x: st.spot.x, y: st.spot.y, label: 'Camp stone' };
    else if (st.npc) { const n = (S.info.npcs || []).find((x) => x.id === st.npc); if (n) { base = { x: n.x, y: n.y, label: n.name.split(' ')[0] }; shape = 'dot'; } }
    else if (st.hunt && st.hunt.length) { const h = pickHunt(st.hunt, px, pz); if (h) { base = { x: h.x, y: h.y, label: st.huntName || 'Monsters' }; shape = 'sq'; } }
    const t = base && routeTo(base, px, pz); if (!t) continue;
    out.push({ x: t.x, y: t.y, label: t.label, id: q.id, col: cf.color || '#ffd24a', tag: cf.tag || cf.giver[0], who: cf.giver.split(' ')[0], round: shape === 'dot', sq: shape === 'sq' });
  }
  return out;
};
S.questSpots = questSpots;
// a story NPC talks: pages you click through (Next / Close)
function qsayOpen(m) {
  S.qsay = { ...m, i: 0 }; let el = $('qsayModal'); if (!el) { el = document.createElement('div'); el.className = 'modal'; el.id = 'qsayModal'; document.getElementById('hud').appendChild(el); } el.style.display = 'block'; qsayRender();
}
function qsayRender() {
  const s = S.qsay, el = $('qsayModal'); if (!s || !el) return; const last = s.i >= s.lines.length - 1;
  el.innerHTML = `<span class="x">✕</span><h3>${esc(s.name)}</h3><div class="mutep">${esc(s.title)}</div><p id="qsayText" style="min-height:3.6em;margin:10px 0">${esc(s.lines[s.i])}</p><div class="mutep">${s.i + 1} / ${s.lines.length}</div><div style="margin-top:6px"><button class="btn primary" id="qsayNext">${last ? 'Close' : 'Next'}</button></div>`;
  el.querySelector('.x').onclick = () => { el.style.display = 'none'; };
  $('qsayNext').onclick = () => { if (last) el.style.display = 'none'; else { s.i++; qsayRender(); } };
}
function setQuestMark() { const q = questNow(); if (S.questMark) S.questMark.set(!q || q.locked ? null : q.state === 0 ? 'start' : (q.ready ? 'done' : 'busy')); }
function openQuest(id) { S.questShow = id || null; let m = $('questModal'); if (!m) { m = document.createElement('div'); m.className = 'modal wide'; m.id = 'questModal'; m.innerHTML = '<span class="x">✕</span><div id="questBody"></div>'; document.getElementById('hud').appendChild(m); m.querySelector('.x').onclick = () => { m.style.display = 'none'; }; } m.style.display = 'block'; renderQuest(); }
function renderQuest() {
  const views = S.me.quests; if (!views) return; const cfgs = questCfgs(), q = views.find((v) => v.id === S.questShow) || questNow() || views[views.length - 1], cfg = cfgs.find((c) => c.id === q.id), body = $('questBody'), met = new Set(q.met);
  const steps = cfg.kind === 'story' ? cfg.stages.map((x) => ({ id: x.id, text: x.text })) : cfg.kind === 'bring' ? cfg.steps.map((x) => ({ id: x.npc, text: x.text })) : cfg.npcs.map((id) => { const n = S.info.npcs.find((x) => x.id === id); return { id, text: 'Meet ' + (n ? n.name : id) }; });
  const list = steps.map((x) => `<li class="${met.has(x.id) ? 'done' : ''}"><span class="cb"></span>${esc(x.text)}</li>`).join('');
  const pre = cfg.requires && cfgs.find((c) => c.id === cfg.requires);
  const story = cfg.kind === 'story', state = q.locked ? 'Locked' : q.state === 0 ? 'Not started' : q.state === 1 ? (q.ready ? 'Ready: tell Marla' : 'In progress') : 'Complete';
  const say = q.locked ? `Finish the quest ${pre ? pre.name : 'before this one'} first.` : q.state === 0 ? (story ? 'Talk to ' + cfg.giver.split(' ')[0] + ' to begin.' : cfg.intro) : q.state === 1 ? (story ? 'Now: ' + q.step : q.ready ? cfg.ready : cfg.busy) : cfg.done;
  // reward line -> one card per part: "All shops open, 500 Gold, 2 Quest points"
  const rw = cfg.reward.replace('{gold}', cfg.gold).replace('{points}', cfg.points).split(/,\s*(?:and\s+)?/).filter(Boolean).map((t) => { const k = /gold/i.test(t) ? 'coin' : /quest point/i.test(t) ? 'qp' : 'star'; return `<div class="rw"><span class="rwi ${k}">${k === 'qp' ? (t.match(/\d+/) || [''])[0] : ''}</span><span>${esc(t)}</span></div>`; }).join('');
  const go = q.locked || story ? '' : q.state === 0 ? '<button class="btn primary" id="qGo">Start quest</button>' : q.ready ? '<button class="btn primary" id="qGo">Finish quest</button>' : '';
  body.innerHTML = `<h3>${esc(cfg.name)}</h3><div class="qgiver"><div class="who"><b>${esc(cfg.giver)}</b></div><div class="chips"><em>${esc(cfg.difficulty)}</em><em>${esc(cfg.length)}</em><em class="st">${state}</em></div></div>
    <p class="qsay">${esc(say)}</p>
    <h4>${esc(cfg.listTitle)} <small>(${q.met.length} / ${q.total})</small></h4><ul class="qcheck">${list}</ul>
    <div class="mutep qrtitle">Reward</div><div class="qrewards">${rw}</div>
    <div class="qactions"><button class="btn" id="qLater">${go ? 'Later' : 'Close'}</button>${views[0].state === 2 ? '<button class="btn" id="qShop">Open shop</button>' : ''}${go}</div>`;
  if ($('qGo')) $('qGo').onclick = () => send({ type: q.state === 0 ? 'questStart' : 'questFinish', id: q.id });
  if ($('qShop')) $('qShop').onclick = () => { $('questModal').style.display = 'none'; send({ type: 'shopNow' }); };
  $('qLater').onclick = () => { $('questModal').style.display = 'none'; };
}
function openShop() { S.shopOpen = true; S.shopTab = null; S.shopBuyQty = 1; $('shopModal').style.display = 'block'; renderShop(); }
// ---- shop tiles + item detail panel ----
// A shop shows only icon + name tiles. Click a tile to see stats, level, description and price.
function shopTiles(ids, ctx, keys, owned, label) {
  return `<div class="stgrid shoptiles">${ids.map((i, n) => { const d = S.info.defs.items[i]; return `<div class="stcell shoptile ${owned && owned(i, n) ? 'kept' : ''}" data-item="${i}" data-ctx="${ctx}" data-key="${keys ? keys[n] : ''}" title="${esc(d.name)}"><span class="ico" style="width:32px;height:32px;background-image:url(${iconUrl(i)})"></span><small>${esc(label ? label(i, n) : d.name)}</small></div>`; }).join('')}</div>`;
}
function bindShopTiles(root) { root.querySelectorAll('.shoptile').forEach((el) => { el.onclick = () => { S.itemPanel = { id: el.dataset.item, ctx: el.dataset.ctx, key: el.dataset.key }; renderItemPanel(); }; }); }
function itemStatLines(id) { const p = itemTip(id).split('<br>'); return p.slice(2).filter((l) => !l.startsWith('Value ')); }
// What a tile costs and how to buy it, depending on which shop it came from.
function panelOffer(ip) {
  const d = S.info.defs.items[ip.id];
  if (ip.ctx === 'shop' || ip.ctx === 'npc') return S.itemPanel && (ip.ctx === 'npc' ? S.npcOpen : S.shopOpen) ? { cur: 'Gold', cost: buyCost(d), have: invCount('gold'), multi: !!d.stack, qty: 1, send: (q) => (ip.ctx === 'npc' ? { type: 'npcBuy', npc: S.npcOpen, item: ip.id, qty: q } : { type: 'shopBuy', item: ip.id, qty: q }) } : null;
  if (ip.ctx === 'guild') { const r = S.guild && S.info.guildShop.rewards[+ip.key]; return r ? { cur: 'Marks', cost: r.marks, have: invCount('marks'), multi: false, qty: r.qty || 1, send: () => ({ type: 'guildShop', action: 'buy:' + ip.key }), note: `Heals ${S.guild.shop.ration.heal}.` } : null; }
  if (ip.ctx === 'bag') { const b = S.guild && S.info.skillBags.list.find((x) => x.id === ip.id); return b ? { cur: 'Gold', cost: b.price, have: invCount('gold'), multi: false, qty: 1, owned: invCount(ip.id) > 0, send: () => ({ type: 'guildShop', action: 'bag:' + ip.id }), note: `Legendary. Lucky drop: 1 in ${b.odds.toLocaleString('en-US')} ${S.info.defs.skills[b.skill].name} actions.` } : null; }
  if (ip.ctx === 'slayer') { const r = S.slayer && S.slayer.open && S.slayer.rewards.find((x) => x.id === ip.id); return r ? { cur: 'Points', cost: r.points, have: S.slayer.points, multi: false, qty: 1, send: () => ({ type: 'slayer', action: 'buy:' + ip.id }), note: d.heal ? `Heals ${S.slayer.ration.heal}.` : '' } : null; }
  return null;
}
function renderItemPanel() {
  const m = $('itemModal'), ip = S.itemPanel; if (!ip || !S.info) { m.style.display = 'none'; return; }
  if (ip.ctx === 'shop' && S.shopOpen) { m.style.display = 'none'; return; } // the shop shows this detail inside its own window (renderShop)
  const o = panelOffer(ip); if (!o) { S.itemPanel = null; m.style.display = 'none'; return; }
  const d = S.info.defs.items[ip.id], afford = (n) => o.have >= o.cost * n && !o.owned;
  const req = d.reqSkill ? `${S.info.defs.skills[d.reqSkill].name} level ${d.reqLevel}` : 'None', low = d.reqSkill && ((S.me.skills || {})[d.reqSkill] !== undefined) && lvl(d.reqSkill) < d.reqLevel;
  const stats = itemStatLines(ip.id).filter((l) => !l.startsWith('Requires '));
  $('itemBody').innerHTML = `<h3>${esc(d.name)}</h3><div class="ipHead"><span class="ico" style="width:56px;height:56px;background-image:url(${iconUrl(ip.id)})"></span><div><div class="mutep">Level needed</div><b${low ? ' style="color:#e88"' : ''}>${esc(req)}${low ? ' (too low)' : ''}</b></div></div>
    <div class="mutep">Description</div><div>${esc(d.examine)}${o.note ? ' ' + esc(o.note) : ''}</div>
    ${stats.length ? `<div class="mutep" style="margin-top:8px">Stats</div><div>${stats.join('<br>')}</div>` : ''}
    <div class="mutep" style="margin-top:8px">Shop price</div><div><b style="color:var(--gold)">${o.cost.toLocaleString('en-US')} ${o.cur}</b>${o.qty > 1 ? ` <small>(you get ${o.qty})</small>` : ''} <small>(you have ${o.have.toLocaleString('en-US')})</small></div>
    <div class="cqty" style="margin-top:10px">${o.owned ? '<b style="color:#7dff9d">You have it</b>' : `<button class="btn primary" data-ib="1" ${afford(1) ? '' : 'disabled'}>Buy · ${o.cost.toLocaleString('en-US')}</button>${o.multi ? `<button class="btn" data-ib="10" ${afford(10) ? '' : 'disabled'}>×10 · ${(o.cost * 10).toLocaleString('en-US')}</button>` : ''}`}</div>`;
  $('itemBody').querySelectorAll('[data-ib]').forEach((b) => (b.onclick = () => send(o.send(+b.dataset.ib))));
  m.style.display = 'block';
}
$('itemModal').querySelector('.x').addEventListener('click', () => { S.itemPanel = null; $('itemModal').style.display = 'none'; });
function renderShop() {
  if (!S.shopOpen) return;
  const stock = S.info.shop.stock, q0 = questNow(), defs = S.info.defs.items;
  S.shopTab = S.shopTab || (stock.length ? 'buy' : 'sell'); S.shopQty = S.shopQty || {}; S.shopBuyQty = S.shopBuyQty || 1;
  // what Marla will buy from your pack: one entry per kind of item
  const own = new Map(); S.me.inv.forEach((s, i) => { if (s && s.id !== 'gold' && s.id !== 'marks' && !isLocked(i)) own.set(s.id, (own.get(s.id) || 0) + s.qty); });
  const own2 = (id) => own.get(id) || 1;
  const card = (id, sel, price, tag) => `<div class="gcard ${sel ? 'sel' : ''}" data-gc="${id}" title="${esc(defs[id].name)}"><span class="ico" style="background-image:url(${iconUrl(id)})"></span><b>${esc(defs[id].name)}</b><span class="price"><i class="coin"></i>${price.toLocaleString('en-US')}</span>${tag ? `<i class="q">${tag}</i>` : ''}</div>`;
  const facts = (rows) => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const head = (id) => { const d = defs[id]; const st = itemStatLines(id).filter((l) => !l.startsWith('Requires ')); return `<span class="ico big" style="background-image:url(${iconUrl(id)})"></span><h4>${esc(d.name)}</h4><p>${esc(d.examine)}</p>${st.length ? `<p class="st">${st.join('<br>')}</p>` : ''}`; };
  let cards = '', detail = '';
  if (S.shopTab === 'buy') {
    const sel = S.itemPanel && S.itemPanel.ctx === 'shop' && stock.includes(S.itemPanel.id) ? S.itemPanel.id : stock[0];
    if (sel) {
      if (S.shopBuyFor !== sel) { S.shopBuyFor = sel; S.shopBuyQty = 1; }
      S.itemPanel = { id: sel, ctx: 'shop', key: '' };
      const o = panelOffer(S.itemPanel), n = o.multi ? Math.max(1, Math.min(28, S.shopBuyQty)) : 1, maxN = o.multi ? Math.max(1, Math.min(28, Math.floor(o.have / o.cost))) : 1;
      cards = stock.map((id) => card(id, id === sel, buyCost(defs[id]), invCount(id) > 0 ? invCount(id) : '')).join('');
      detail = `${head(sel)}${facts([['Price', `<i class="coin"></i>${o.cost.toLocaleString('en-US')}`], ['You own', invCount(sel)], ['Sells back', `<i class="coin"></i>${sellPrice(defs[sel])}`]])}
        <div class="qty"><button class="btn" data-bd ${n <= 1 ? 'disabled' : ''}>−</button><b class="sq">${n}</b><button class="btn" data-bu ${n >= maxN ? 'disabled' : ''}>+</button><button class="btn" data-bm ${n >= maxN ? 'disabled' : ''}>All</button></div>
        <button class="btn primary wide" data-bb ${o.have >= o.cost * n ? '' : 'disabled'}>Buy for ${(o.cost * n).toLocaleString('en-US')}</button>`;
      S.shopBuyMax = maxN;
    } else { cards = '<div class="mutep gempty">I have nothing for sale right now. The helpers around town sell tools, staffs and runes. I still buy things from you!</div>'; detail = '<div class="mutep">Nothing to show.</div>'; }
  } else {
    const ids = [...own.keys()], sel = own.has(S.shopSel) ? S.shopSel : ids[0];
    if (sel) {
      const have = own.get(sel), q = Math.max(1, Math.min(have, S.shopQty[sel] || 1)), each = sellPrice(defs[sel]);
      cards = ids.map((id) => card(id, id === sel, sellPrice(defs[id]), own.get(id) > 1 ? own.get(id) : '')).join('');
      detail = `${head(sel)}${facts([['Sells for', `<i class="coin"></i>${each} each`], ['You own', have], ['Total', `<i class="coin"></i>${each * q}`]])}
        <div class="qty"><button class="btn" data-sd="${sel}" ${q <= 1 ? 'disabled' : ''}>−</button><b class="sq">${q}</b><button class="btn" data-su="${sel}" ${q >= have ? 'disabled' : ''}>+</button><button class="btn" data-sm="${sel}" ${q >= have ? 'disabled' : ''}>All</button></div>
        <button class="btn primary wide" data-ss="${sel}">Sell for ${each * q}</button>`;
    } else { cards = '<div class="mutep gempty">Nothing in your pack that I can buy.</div>'; detail = '<div class="mutep">Nothing to show.</div>'; }
  }
  $('shopBody').innerHTML = `<h3><span>${esc(S.info.shop.name)}'s Goods</span><span class="purse"><i class="coin"></i>${invCount('gold').toLocaleString('en-US')} gold</span></h3>
    <div class="stabs"><button data-st="buy" class="${S.shopTab === 'buy' ? 'on' : ''}">Buy</button><button data-st="sell" class="${S.shopTab === 'sell' ? 'on' : ''}">Sell</button><button id="shopQuests">Quests${q0 && !q0.locked && q0.state === 0 ? '<i class="dot"></i>' : ''}</button></div>
    <div class="mutep sbnote">I pay 60% of an item's value. Pick an item, then an amount.</div>
    <div class="sbody"><div class="goods">${cards}</div><div class="detail">${detail}</div></div>`;
  const B = $('shopBody'), setQ = (id, n) => { S.shopQty[id] = Math.max(1, Math.min(own2(id), n)); renderShop(); };
  B.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { S.shopTab = b.dataset.st; S.itemPanel = null; renderShop(); }));
  B.querySelectorAll('[data-gc]').forEach((el) => (el.onclick = () => { if (S.shopTab === 'buy') S.itemPanel = { id: el.dataset.gc, ctx: 'shop', key: '' }; else S.shopSel = el.dataset.gc; renderShop(); }));
  B.querySelectorAll('[data-sd]').forEach((b) => b.onclick = () => setQ(b.dataset.sd, (S.shopQty[b.dataset.sd] || 1) - 1));
  B.querySelectorAll('[data-su]').forEach((b) => b.onclick = () => setQ(b.dataset.su, (S.shopQty[b.dataset.su] || 1) + 1));
  B.querySelectorAll('[data-sm]').forEach((b) => b.onclick = () => setQ(b.dataset.sm, own2(b.dataset.sm)));
  B.querySelectorAll('[data-ss]').forEach((b) => b.onclick = () => { const id = b.dataset.ss; send({ type: 'shopSellItem', item: id, qty: Math.max(1, Math.min(own2(id), S.shopQty[id] || 1)) }); S.shopQty[id] = 1; });
  B.querySelectorAll('[data-bd]').forEach((b) => b.onclick = () => { S.shopBuyQty = Math.max(1, S.shopBuyQty - 1); renderShop(); });
  B.querySelectorAll('[data-bu]').forEach((b) => b.onclick = () => { S.shopBuyQty = Math.min(S.shopBuyMax, S.shopBuyQty + 1); renderShop(); });
  B.querySelectorAll('[data-bm]').forEach((b) => b.onclick = () => { S.shopBuyQty = S.shopBuyMax; renderShop(); });
  B.querySelectorAll('[data-bb]').forEach((b) => b.onclick = () => { const o = panelOffer(S.itemPanel); if (o) send(o.send(Math.max(1, Math.min(S.shopBuyMax, S.shopBuyQty)))); });
}
// ---- storage chest UI ----
// "Noted" items: same rule as the server (src/notes.js). A note is made on the fly for any item that cannot stack.
function withNotes(items) {
  const made = {};
  return new Proxy(items, { get(t, k, r) {
    if (typeof k === 'string' && k.startsWith('note_') && !(k in t)) { const b = t[k.slice(5)]; if (!b || b.stack || b.noNote) return undefined; return (made[k] ||= { id: k, name: b.name + ' (noted)', value: b.value, stack: true, noteOf: b.id, examine: 'A note for ' + b.name + '. Put it in a chest to get the real item back.' }); }
    return Reflect.get(t, k, r);
  } });
}
// Noted on + click an item in the chest: ask how many to take as a note (only when there is more than one).
function askNoted(slot) {
  const it = S.chest && S.chest.items[slot]; if (!it) return false; const d = S.info.defs.items[it.id]; if (!d || d.stack || !S.info.defs.items['note_' + it.id]) return false;
  const total = S.chest.items.reduce((a, s) => a + (s && s.id === it.id ? s.qty : 0), 0); if (total < 2) return false;
  let dlg = $('notedDlg'); if (!dlg) { dlg = document.createElement('div'); dlg.id = 'notedDlg'; document.body.appendChild(dlg); dlg.onclick = (e) => { if (e.target === dlg) dlg.style.display = 'none'; }; }
  let n = Math.min(total, Math.max(1, S.chestQty || 1)); dlg.style.display = 'block';
  const draw = () => {
    dlg.innerHTML = `<div class="ndbox"><b>Take as notes</b><div class="ndrow"><span class="ico" style="width:40px;height:40px;background-image:url(${iconUrl('note_' + it.id)})"></span><div><b>${esc(d.name)}</b><small>In the chest: ${total}</small></div></div>
      <div class="ndctl"><button class="btn" id="ndDn" ${n <= 1 ? 'disabled' : ''}>▼</button><input id="ndN" type="number" min="1" max="${total}" value="${n}"><button class="btn" id="ndUp" ${n >= total ? 'disabled' : ''}>▲</button></div>
      <div class="ndq">${[1, 10, 100].filter((q) => q < total).map((q) => `<button class="btn" data-nq="${q}">${q}</button>`).join('')}<button class="btn" data-nq="${total}">All</button></div>
      <div class="ndgo"><button class="btn" id="ndNo">Cancel</button><button class="btn primary" id="ndOk">Take ${n}</button></div></div>`;
    const set = (v) => { n = Math.max(1, Math.min(total, Math.floor(+v) || 1)); draw(); };
    $('ndDn').onclick = () => set(n - 1); $('ndUp').onclick = () => set(n + 1); $('ndN').onchange = (e) => set(e.target.value);
    dlg.querySelectorAll('[data-nq]').forEach((b) => (b.onclick = () => set(+b.dataset.nq)));
    $('ndNo').onclick = () => { dlg.style.display = 'none'; };
    $('ndOk').onclick = () => { dlg.style.display = 'none'; send({ type: 'chestMove', dir: 'out', slot, qty: n, noted: true }); };
  };
  draw(); return true;
}
function isLocked(i) { return Array.isArray(S.me.locks) && S.me.locks.includes(i); } // item locked to its pack slot: cannot be deposited
function closeChestUi(tell) { if (S.chest && tell) send({ type: 'chestClose' }); S.chest = null; $('chestModal').style.display = 'none'; }
function renderChest() {
  const ch = S.chest; if (!ch) return; const m = $('chestModal'); m.style.display = 'block'; const body = $('chestBody');
  const title = ch.kind === 'community' ? 'Community Chest' : 'Storage Chest';
  if (ch.mode === 'setpin' || ch.mode === 'locked') {
    const set = ch.mode === 'setpin';
    body.innerHTML = `<h3>${title}</h3><div class="mutep">${set ? 'First time here. Choose a <b>4-digit PIN</b> for your chest. You will need it every time you open it, and only an admin can reset it.' : 'Enter your 4-digit PIN.'}</div>
      <input id="pinA" class="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••">${set ? '<input id="pinB" class="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="confirm">' : ''}
      <div><button class="btn primary" id="pinGo">${set ? 'Set PIN' : 'Unlock'}</button></div><div id="pinErr" class="mutep"></div>`;
    const go = () => { const a = $('pinA').value, b = set ? $('pinB').value : a; if (!/^\d{4}$/.test(a)) { $('pinErr').textContent = 'The PIN must be exactly 4 digits.'; return; } if (a !== b) { $('pinErr').textContent = 'The two PINs do not match.'; return; } send({ type: 'chestPin', pin: a }); $('pinA').value = ''; if (set) $('pinB').value = ''; };
    $('pinGo').onclick = go; for (const id of ['pinA', 'pinB']) if ($(id)) $(id).addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
    setTimeout(() => $('pinA') && $('pinA').focus(), 0); return;
  }
  const items = ch.items, used = items.filter(Boolean).length; const comm = ch.kind === 'community';
  const BS = ch.bagSlots || 0, nb = BS ? Math.ceil(ch.slots / BS) : 1; if (!(S.chestBag >= 0 && S.chestBag < nb)) S.chestBag = 0; if (ch.kind !== 'personal') S.chestBag = 0;
  const bagLo = BS && ch.kind === 'personal' ? S.chestBag * BS : 0, bagHi = BS && ch.kind === 'personal' ? Math.min(ch.slots, bagLo + BS) : ch.slots;
  const bagTabs = BS && ch.kind === 'personal' && nb > 1 ? `<div class="cbags">${Array.from({ length: nb }, (_, k) => { const lo = k * BS, hi = Math.min(ch.slots, lo + BS), u = items.slice(lo, hi).filter(Boolean).length; return `<button class="btn ${k === S.chestBag ? 'primary' : ''}" data-bag="${k}" title="${u} / ${hi - lo} used">${lo >= 300 ? 'Extra ' + (k - 4) : 'Bag ' + (k + 1)}<small>${u}/${hi - lo}</small></button>`; }).join('')}</div>` : '';
  const cell = (s, i, dir) => `<div class="slot${dir === 'in' && isLocked(i) ? ' locked' : ''}" data-dir="${dir}" data-i="${i}">${s ? slotHtml(s.id, s.qty) : ''}</div>`;
  body.innerHTML = `<h3>${title} <small style="color:var(--mute)">${used} / ${ch.slots} slots</small></h3>
    <div class="cqty">Click amount: ${[[1, '1'], [10, '10'], ['x', 'X'], [100, '100'], [0, 'All']].map(([q, n]) => `<button class="btn ${(q === 'x' ? S.chestMode === 'x' : S.chestMode !== 'x' && S.chestQty === q) ? 'primary' : ''}" data-q="${q}">${n}</button>`).join('')}${S.chestMode === 'x' ? `<input id="chX" class="chx" type="number" min="1" max="99999999" value="${S.chestX || 1}" title="How many to move per click">` : ''}
    ${!comm ? (ch.upCost == null ? '<span class="mutep">Maximum size reached</span>' : `<button class="btn" id="chestBuy" ${invCount('gold') >= ch.upCost ? '' : 'disabled'}>+${ch.upAdd} slots · ${ch.upCost} Gold</button>`) : '<span class="mutep">Shared by everyone. No upgrades.</span>'}</div>
    <div class="mutep">Click or drag items between the chest and your pack. Drop on a slot to place it there.</div>
    ${bagTabs}<div class="cgrid" id="cgrid">${items.slice(bagLo, bagHi).map((s, k) => cell(s, bagLo + k, 'out')).join('')}</div>
    <div class="mutep" id="packLbl">Your pack <small>(drop chest items here)</small></div><div class="cgrid pack">${S.me.inv.map((s, i) => cell(s, i, 'in')).join('')}</div>
    <div class="cdep"><button class="cic${S.chestNoted ? ' on' : ''}" id="chNoted" title="Noted: take items out as notes (one slot, any amount)" style="background-image:url(${iconUrl('ui_noted')})"></button><button class="cic" id="depEq" title="Deposit all equipped items" style="background-image:url(${iconUrl('ui_deposit_equipped')})"></button><button class="cic" id="depInv" title="Deposit all inventory" style="background-image:url(${iconUrl('ui_backpack')})"></button></div>`;
  $('chNoted').onclick = () => { S.chestNoted = !S.chestNoted; renderChest(); };
  $('depInv').onclick = () => send({ type: 'chestDepositAll', what: 'inventory' }); $('depEq').onclick = () => send({ type: 'chestDepositAll', what: 'equipped' });
  body.querySelectorAll('.cqty [data-q]').forEach((b) => (b.onclick = () => { if (b.dataset.q === 'x') { S.chestMode = 'x'; S.chestQty = S.chestX || 1; } else { S.chestMode = null; S.chestQty = +b.dataset.q; } renderChest(); if (b.dataset.q === 'x' && $('chX')) { $('chX').focus(); $('chX').select(); } }));
  if ($('chX')) { const cx = $('chX'); cx.addEventListener('keydown', (e) => e.stopPropagation()); cx.oninput = () => { const v = Math.max(1, Math.min(99999999, Math.floor(+cx.value) || 1)); S.chestX = v; S.chestQty = v; }; cx.onblur = () => { cx.value = S.chestX || 1; }; }
  body.querySelectorAll('.cbags [data-bag]').forEach((b) => (b.onclick = () => { S.chestBag = +b.dataset.bag; renderChest(); }));
  // drop an item on a Bag tab: it goes to the first free slot of THAT bag (from the pack or from another bag)
  body.querySelectorAll('.cbags [data-bag]').forEach((b) => {
    const k = +b.dataset.bag; b.ondragover = (e) => { e.preventDefault(); b.classList.add('over'); }; b.ondragleave = () => b.classList.remove('over');
    b.ondrop = (e) => { e.preventDefault(); b.classList.remove('over'); let f; try { f = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; } if (!f || !f.d) return;
      const lo = k * BS, hi = Math.min(ch.slots, lo + BS); if (f.d === 'out' && f.i >= lo && f.i < hi) return;
      let to = -1; for (let i = lo; i < hi; i++) if (!items[i]) { to = i; break; }
      if (to < 0) { chatLine(`<span class="sys">${esc(b.textContent.replace(/\d+\/\d+$/, ''))} is full.</span>`); return; }
      if (f.d === 'in') send({ type: 'chestMove', dir: 'in', slot: f.i, to }); else send({ type: 'chestSwap', from: f.i, to }); };
  });
  // drop a chest item on "Your pack": it goes to the first free pack slot
  { const pl = $('packLbl'); if (pl) { pl.ondragover = (e) => { e.preventDefault(); pl.classList.add('over'); }; pl.ondragleave = () => pl.classList.remove('over');
    pl.ondrop = (e) => { e.preventDefault(); pl.classList.remove('over'); let f; try { f = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; } if (f && f.d === 'out') send({ type: 'chestMove', dir: 'out', slot: f.i, noted: S.chestNoted ? true : undefined }); }; } }
  if ($('chestBuy')) $('chestBuy').onclick = () => send({ type: 'chestBuy' });
  body.querySelectorAll('.slot').forEach((el) => { // drag & drop: any slot to any slot; items stay where dropped
    const i0 = +el.dataset.i, d0 = el.dataset.dir;
    el.ondragover = (e) => { e.preventDefault(); el.classList.add('over'); }; el.ondragleave = () => el.classList.remove('over');
    el.ondrop = (e) => { e.preventDefault(); el.classList.remove('over'); let f; try { f = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; } if (!f || !f.d) return;
      if (f.d === d0) { if (f.i === i0) return; if (d0 === 'in') moveItem(f.i, i0); else send({ type: 'chestSwap', from: f.i, to: i0 }); }
      else if (f.d === 'out' && S.chestNoted && askNoted(f.i)) return;
      else send({ type: 'chestMove', dir: f.d, slot: f.i, to: i0, noted: f.d === 'out' && S.chestNoted ? true : undefined }); };
    if ((d0 === 'out' ? items : S.me.inv)[i0]) { el.draggable = true; el.ondragstart = (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ d: d0, i: i0 })); e.dataTransfer.effectAllowed = 'move'; $('tip').style.display = 'none'; }; }
  });
  body.querySelectorAll('.slot').forEach((el) => {
    const i = +el.dataset.i, dir = el.dataset.dir, s = (dir === 'out' ? items : S.me.inv)[i]; if (!s) return;
    bindTip(el, itemTip(s.id)); el.onclick = () => { $('tip').style.display = 'none'; if (dir === 'out' && S.chestNoted && askNoted(i)) return; send({ type: 'chestMove', dir, slot: i, qty: S.chestQty || undefined, noted: dir === 'out' && S.chestNoted ? true : undefined }); };
  });
}
$('chestModal').querySelector('.x').addEventListener('click', () => closeChestUi(true));

// ---- leprechaun shop + storage, slayer master ----
const storedCount = (id) => Object.values(S.me.npcStore || {}).reduce((a, b) => a + (b[id] || 0), 0);
const seedCount = (id) => invCount(id) + storedCount(id);
// NPC storage: sort what an NPC keeps into kinds, in a fixed order, so like things sit together.
function storeKind(d) {
  const id = d.id, cap = (s) => s[0].toUpperCase() + s.slice(1);
  if (d.tool) return ['Tools: ' + (['pickaxe', 'hatchet'].includes(d.tool) ? 'gathering' : ['net', 'rod', 'harpoon'].includes(d.tool) ? 'fishing' : ['trowel', 'wcan'].includes(d.tool) ? 'farming' : d.tool === 'tinderbox' ? 'fire' : 'crafting'), 10 + (['pickaxe', 'hatchet'].includes(d.tool) ? 0 : ['net', 'rod', 'harpoon'].includes(d.tool) ? 1 : ['trowel', 'wcan'].includes(d.tool) ? 2 : d.tool === 'tinderbox' ? 4 : 3)];
  if (id.startsWith('seed_')) return ['Seeds', 20];
  if (id.endsWith('_hide')) return ['Hides', 30]; if (id.endsWith('_cloth')) return ['Cloth', 31];
  if (d.slot === 'mainhand' && d.ranged) return ['Bows', 40]; if (d.ammo) return ['Arrows', 41];
  if (d.slot === 'mainhand' && d.infinite) return ['Staves', 50]; if (d.rune) return ['Runes', 51]; if (id === 'rune_essence') return ['Runes', 51];
  const m = /^([a-z]+)_(hat|gloves|slippers|robe_top|robe_bottom)$/.exec(id); if (m) return [cap(m[1]) + ' robes', 60];
  return [d.slot ? 'Armour' : 'Other', 90];
}
function groupStore(ids) {
  const g = new Map(); ids.forEach((id, n) => { const d = S.info.defs.items[id]; if (!d) return; const [label, order] = storeKind(d); if (!g.has(label)) g.set(label, { label, order, first: n, ids: [] }); g.get(label).ids.push(id); });
  const ROBE = ['hat', 'robe_top', 'robe_bottom', 'gloves', 'slippers'];
  return [...g.values()].sort((a, b) => a.order - b.order || a.first - b.first).map((x) => ({ label: x.label, ids: x.ids.sort((p, q) => { const dp = S.info.defs.items[p], dq = S.info.defs.items[q]; return (dp.tier || 0) - (dq.tier || 0) || ROBE.findIndex((r) => p.endsWith(r)) - ROBE.findIndex((r) => q.endsWith(r)) || ids.indexOf(p) - ids.indexOf(q); }) }));
}
const toolHave = (t) => { const d = S.me.equip.mainhand && S.info.defs.items[S.me.equip.mainhand]; return !!(d && d.tool === t); }; // a tool counts only while it is equipped
const buyCost = (d) => Math.max(1, Math.round(d.value * ((S.me.cha || {}).b || 1)));
const sellPrice = (d, rate = 0.6) => Math.max(1, Math.floor(d.value * rate * ((S.me.cha || {}).s || 1))); // Marla 60%, the guild helpers pay more (guildRate)
function renderNpc() {
  const id = S.npcOpen; if (!id) return; const npc = S.info.npcs.find((n) => n.id === id); const m = $('npcModal'); m.style.display = 'block'; const tab = S.npcTab || 'shop';
  const marks = invCount('gold'); const row = (d, right) => `<div class="recipe"><div style="display:flex;gap:8px;align-items:center"><span class="ico" style="width:28px;height:28px;background-image:url(${iconUrl(d.id)})"></span><div><b>${esc(d.name)}</b><small>${esc(d.examine)}</small></div></div><div style="white-space:nowrap">${right}</div></div>`;
  let h = `<h3>${esc(npc.name)}</h3><div class="mutep">${esc(npc.greeting)}</div><div class="cqty"><button class="btn ${tab === 'shop' ? 'primary' : ''}" data-tab="shop">Shop</button><button class="btn ${tab === 'store' ? 'primary' : ''}" data-tab="store">Storage</button><button class="btn" data-guide="${id}">📖 Guide</button><span class="mutep">Marks: <b style="color:var(--gold)">${marks}</b></span></div>`;
  if (tab === 'shop') {
    h += '<div class="mutep">For sale · click an item to see it</div>' + shopTiles(npc.sells, 'npc');
    const mine = S.me.inv.map((s, i) => (s && npc.buys.includes(s.id) ? { s, i } : null)).filter(Boolean);
    h += '<div class="mutep">I will buy (from your pack)</div>' + (mine.length ? mine.map(({ s, i }) => { const d = S.info.defs.items[s.id]; return row(d, `<button class="btn" data-sell="${i}">Sell${s.qty > 1 ? ' ' + s.qty : ''} · ${sellPrice(d, S.info.shop.guildRate || 0.9) * s.qty}</button>`); }).join('') : '<div class="mutep">Nothing in your pack that I buy.</div>');
  } else {
    const bank = (S.me.npcStore || {})[id] || {}, kept = (i) => bank[i] || 0;
    const groups = groupStore(npc.stores);
    h += '<div class="mutep">I keep your things safe, sorted by kind. Tools must be <b>equipped</b> to work, so take them out first.</div>';
    const busy = groups.map((g) => ({ g, rows: g.ids.filter((i) => invCount(i) > 0 || kept(i) > 0) })).filter((x) => x.rows.length);
    h += busy.length ? busy.map(({ g, rows }) => `<div class="stgrp">${esc(g.label)}</div>` + rows.map((i) => { const d = S.info.defs.items[i], pk = invCount(i), kp = kept(i);
      return row(d, `${pk ? `<span class="mutep">Pack ${pk}</span> <button class="btn" data-in="${i}" data-q="1">Keep 1</button> <button class="btn" data-in="${i}" data-q="10">10</button> <button class="btn" data-in="${i}" data-q="0">All</button>` : ''}${pk && kp ? ' <span class="stsep">|</span> ' : ''}${kp ? `<span class="mutep">Kept ${kp}</span> <button class="btn" data-out="${i}" data-q="1">Take 1</button> <button class="btn" data-out="${i}" data-q="10">10</button> <button class="btn" data-out="${i}" data-q="0">All</button>` : ''}`); }).join('')).join('') : '<div class="mutep" style="margin:8px 0">You have nothing of mine to keep yet, and nothing stored.</div>';
    h += '<details class="stall"><summary>Everything I can keep</summary>' + groups.map((g) => `<div class="stgrp">${esc(g.label)}</div><div class="stgrid">${g.ids.map((i) => { const d = S.info.defs.items[i]; return `<div class="stcell ${kept(i) ? 'kept' : invCount(i) ? 'pack' : ''}" title="${esc(d.name)}"><span class="ico" style="width:32px;height:32px;background-image:url(${iconUrl(i)})"></span><small>${esc(d.name)}</small><i>${kept(i) ? 'Kept ✔' : invCount(i) ? 'In pack' : ''}</i></div>`; }).join('')}</div>`).join('') + '</details>';
  }
  m.querySelector('#npcBody').innerHTML = h; const b = m.querySelector('#npcBody');
  b.querySelectorAll('[data-guide]').forEach((e) => (e.onclick = () => openGuide(e.dataset.guide)));
  b.querySelectorAll('[data-tab]').forEach((e) => (e.onclick = () => { S.npcTab = e.dataset.tab; renderNpc(); }));
  bindShopTiles(b); renderItemPanel();
  b.querySelectorAll('[data-sell]').forEach((e) => (e.onclick = () => send({ type: 'npcSell', npc: id, slot: +e.dataset.sell })));
  b.querySelectorAll('[data-in]').forEach((e) => (e.onclick = () => send({ type: 'npcStore', npc: id, dir: 'in', item: e.dataset.in, qty: +e.dataset.q || undefined })));
  b.querySelectorAll('[data-out]').forEach((e) => (e.onclick = () => send({ type: 'npcStore', npc: id, dir: 'out', item: e.dataset.out, qty: +e.dataset.q || undefined })));
}
$('npcModal').querySelector('.x').addEventListener('click', () => { S.npcOpen = null; $('npcModal').style.display = 'none'; });
// ================= character creator (new characters; also Poppy the Stylist) =================
const CAT = [['hs', 'hairStyles', 'Hair style', 1], ['hc', 'hairColors', 'Hair colour'], ['eye', 'eyes', 'Eyes'], ['skin', 'skin', 'Skin'], ['shirt', 'shirt', 'Shirt'], ['pants', 'pants', 'Pants'], ['shoes', 'shoes', 'Shoes']];
const cr = { r: null, scene: null, cam: null, model: null, rot: 0.5, drag: null, raf: 0 };
function randLook() { const ap = S.info.appearance, o = {}; for (const [k, list] of CAT) o[k] = Math.floor(Math.random() * ap[list].length); return o; }
function openCreator(forced) {
  const ap = S.info.appearance, me = S.players.get(S.myId); const cur = me && me.view.look;
  S.creator = { forced: !!forced, look: cur ? { ...cur } : randLook(), cat: 'hs', start: cur ? { ...cur } : null };
  $('creator').style.display = 'flex'; $('cName').textContent = S.name; $('cOk').textContent = forced ? 'Start playing! ▶' : 'Save ✔'; $('cCancel').style.display = forced ? 'none' : '';
  if (!cr.r) {
    cr.r = new THREE.WebGLRenderer({ canvas: $('cprev'), antialias: true, alpha: true }); cr.r.setSize(300, 380, false); cr.scene = new THREE.Scene();
    cr.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x55603f, 1.3)); const d = new THREE.DirectionalLight(0xfff0d0, 1.0); d.position.set(2, 4, 3); cr.scene.add(d);
    cr.cam = new THREE.PerspectiveCamera(32, 300 / 380, 0.1, 50); cr.cam.position.set(0, 1.1, 3.5); cr.cam.lookAt(0, 0.9, 0);
    const cv = $('cprev'); cv.onmousedown = (e) => { cr.drag = e.clientX; }; addEventListener('mouseup', () => { cr.drag = null; }); addEventListener('mousemove', (e) => { if (cr.drag !== null) { cr.rot += (e.clientX - cr.drag) * 0.012; cr.drag = e.clientX; } });
  }
  renderCreator(); const loop = () => { if (!S.creator) return; cr.raf = requestAnimationFrame(loop); if (cr.drag === null) cr.rot += 0.008; if (cr.model) cr.model.rotation.y = cr.rot; cr.r.render(cr.scene, cr.cam); }; cancelAnimationFrame(cr.raf); loop();
}
function closeCreator() { S.creator = null; $('creator').style.display = 'none'; cancelAnimationFrame(cr.raf); }
function creatorModel() {
  if (cr.model) cr.scene.remove(cr.model); const me = S.players.get(S.myId);
  cr.model = makeHuman(me ? me.view.equip : {}, resolveLook(S.creator.look, S.info.appearance)); cr.model.rotation.y = cr.rot; cr.scene.add(cr.model);
}
function renderCreator() {
  const ap = S.info.appearance, c = S.creator; if (!c) return; creatorModel();
  $('cTabs').innerHTML = CAT.map(([k, , n]) => `<button class="btn ${c.cat === k ? 'primary' : ''}" data-k="${k}">${n}</button>`).join('');
  const [k, list, title, isStyle] = CAT.find((x) => x[0] === c.cat);
  $('cOpts').innerHTML = `<h3>${title}</h3><div class="cgridopts">` + ap[list].map((o, i) => isStyle ? `<button class="btn cstyle ${c.look[k] === i ? 'primary' : ''}" data-i="${i}">${esc(o)}</button>` : `<button class="cswatch ${c.look[k] === i ? 'sel' : ''}" data-i="${i}" title="${esc(o.name)}" style="background:${o.hex}"></button>`).join('') + '</div>' + (isStyle ? '' : `<div class="mutep">${esc(ap[list][c.look[k]].name)}</div>`);
  $('cTabs').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { c.cat = b.dataset.k; renderCreator(); }));
  $('cOpts').querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { c.look[k] = +b.dataset.i; renderCreator(); }));
}
$('cRand').onclick = () => { if (S.creator) { S.creator.look = randLook(); renderCreator(); } };
$('cOk').onclick = () => { if (!S.creator) return; send({ type: 'look', look: S.creator.look }); closeCreator(); };
$('cCancel').onclick = closeCreator;
// ---- NPC guides: short simple pages, picture icons, and a Read-to-me button (browser speech) ----
const guide = { npc: null, ch: null, pg: 0, first: false };
const guideIcons = (t) => esc(t).replace(/\[(\w+)\]/g, (m, id) => (S.info.defs.items[id] ? `<span class="gico" title="${esc(S.info.defs.items[id].name)}" style="background-image:url(${iconUrl(id)})"></span>` : ''));
const plainText = (t) => t.replace(/\[(\w+)\]/g, (m, id) => (S.info.defs.items[id] ? S.info.defs.items[id].name + '.' : ''));
const noGuideKey = (id) => `osd.noguide.${S.name}.${id}`;
const noGuide = (id) => { try { return localStorage.getItem(noGuideKey(id)) === '1'; } catch { return false; } };
function openGuide(npcId, first) { guide.npc = npcId; guide.ch = null; guide.pg = 0; guide.first = !!first; renderGuide(); }
function closeGuide() { const was = guide.npc; guide.npc = null; if (was === 'stylist' && guide.first && $('guideModal').style.display !== 'none') { guide.first = false; setTimeout(() => openCreator(false), 0); } try { speechSynthesis.cancel(); } catch {} $('guideModal').style.display = 'none'; }
function speak(t) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(plainText(t)); u.rate = 0.85; speechSynthesis.speak(u); } catch {} }
function renderGuide() {
  if (!guide.npc) return; const g = S.info.guides[guide.npc], npc = S.info.npcs.find((n) => n.id === guide.npc), m = $('guideModal'); m.style.display = 'block'; let h;
  if (guide.ch === null) {
    h = `<h3>${esc(npc.name)}</h3><div class="gtxt">${esc(g.intro)}</div><div class="gchs">${g.chapters.map((c, i) => `<button class="btn gch" data-c="${i}"><span class="gico" style="background-image:url(${iconUrl(c.icon)})"></span>${esc(c.title)}</button>`).join('')}</div><div class="gnav">${guide.npc === 'stylist' ? '<button class="btn primary" id="gLook">🎨 Change my look</button>' : ''}<button class="btn" id="gSay">🔊 Read to me</button><button class="btn" id="gClose">Done</button></div><label class="gno"><input type="checkbox" id="gNo" ${noGuide(guide.npc) ? 'checked' : ''}> Don't pop this guide up again. I can open it by talking to ${esc(npc.name)}.</label>`;
  } else {
    const c = g.chapters[guide.ch], last = guide.pg >= c.pages.length - 1;
    h = `<h3>${esc(c.title)}</h3><div class="gtxt">${guideIcons(c.pages[guide.pg])}</div><div class="gdots">Page ${guide.pg + 1} of ${c.pages.length}</div><div class="gnav"><button class="btn" id="gBack">◀ Back</button><button class="btn" id="gSay">🔊 Read to me</button><button class="btn primary" id="gNext">${last ? 'All done ✔' : 'Next ▶'}</button></div><div class="gnav"><button class="btn" id="gList">☰ Pick another</button></div>`;
  }
  $('guideBody').innerHTML = h;
  const say = () => speak(guide.ch === null ? g.intro : g.chapters[guide.ch].pages[guide.pg]); if ($('gSay')) $('gSay').onclick = say;
  if ($('gNo')) $('gNo').onchange = () => { try { localStorage.setItem(noGuideKey(guide.npc), $('gNo').checked ? '1' : '0'); } catch {} };
  if ($('gClose')) $('gClose').onclick = closeGuide;
  if ($('gLook')) $('gLook').onclick = () => { guide.first = false; closeGuide(); openCreator(false); };
  $('guideBody').querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { guide.ch = +b.dataset.c; guide.pg = 0; renderGuide(); }));
  if ($('gBack')) $('gBack').onclick = () => { if (guide.pg > 0) guide.pg--; else guide.ch = null; renderGuide(); };
  if ($('gNext')) $('gNext').onclick = () => { const c = g.chapters[guide.ch]; if (guide.pg < c.pages.length - 1) guide.pg++; else guide.ch = null; renderGuide(); };
  if ($('gList')) $('gList').onclick = () => { guide.ch = null; renderGuide(); };
}
$('guideModal').querySelector('.x').addEventListener('click', closeGuide);
const SLOT_NAME = { head: 'Head', neck: 'Neck', body: 'Body', legs: 'Legs', hands: 'Hands', feet: 'Feet', mainhand: 'Weapon', offhand: 'Off-hand', ring: 'Ring' };
const rarCol = (id) => (S.info.slayerShop.upgrades.rarities.find((r) => r.id === id) || {}).color || '#ccc';
const modChip = (m) => m ? `<span class="modchip ${m.kind}" style="border-color:${rarCol(m.rarity)};color:${rarCol(m.rarity)}"><b>${esc(m.name)}</b> <small>${m.rarity} ${m.kind === 'debuff' ? '👎' : '👍'}</small></span> <small class="mutep">${esc(m.desc)}</small>` : '<span class="mutep">no upgrade yet</span>';
// ---- the spiral staircase pop-up: which way? ----
function renderStairs() {
  const m = S.stairs, box = $('stairsModal'); if (!m) { box.style.display = 'none'; return; } box.style.display = 'block';
  $('stairsBody').innerHTML = `<h3>Spiral stairs</h3><div class="mutep">Which way do you want to go?</div>${m.up ? `<button class="btn primary" data-sd="up" style="display:block;width:100%;margin:6px 0">⬆ Go up to the ${esc(m.up)}</button>` : ''}${m.down ? `<button class="btn primary" data-sd="down" style="display:block;width:100%;margin:6px 0">⬇ Go down to the ${esc(m.down)}</button>` : ''}<button class="btn" data-sd="" style="display:block;width:100%;margin:6px 0">Stay here</button>`;
  box.querySelectorAll('[data-sd]').forEach((b) => (b.onclick = () => { if (b.dataset.sd) send({ type: 'stairsGo', id: m.id, dir: b.dataset.sd }); S.stairs = null; renderStairs(); }));
}
$('stairsModal').querySelector('.x').addEventListener('click', () => { S.stairs = null; renderStairs(); });
// ---- Adventurers' Guild ranks: rank = Fame level (1-50), five Progression Tiers ----
function rankHtml(level, size = 40) { const R = S.info.ranks; if (!R) return ''; const r = R.ranks[Math.min(R.ranks.length, Math.max(1, level)) - 1], t = R.tiers.find((x) => x.id === r.tier);
  return `<span class="rankbox"><img class="rkico" src="${rankIcon(r.n)}" width="${size}" height="${size}" alt=""><span><b>${esc(r.title)}</b><small>Rank ${r.n} · ${esc(t.name)} tier</small></span></span>`; }
const rewardText = (rw) => [`${rw.marks} Marks`, ...(rw.items || []).map((i) => `${i.qty} ${S.info.defs.items[i.id].name.toLowerCase()}`), ...(rw.fame ? [`${rw.fame} Fame`] : [])].join(', ');
function guildStatsHtml(st) { const nm = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }; return Object.keys(nm).map((k) => { const x = (st || {})[k] || { done: 0, streak: 0 }; return `<div class="prow"><span>${nm[k]} jobs</span><b>${x.done} done · streak ${x.streak}</b></div>`; }).join(''); }
// ---- Adventurers' Guild job board (daily / weekly / monthly jobs, Fame level) ----
function leftText(ms) { if (ms <= 0) return 'soon'; const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d}d ${h}h left` : h ? `${h}h ${m % 60}m left` : `${m}m left`; }

// ---- skilling bags: an extra 28-slot pack. Pack on the left, bag on the right. Click to move (Shift = all of that kind). ----
function renderEBag() {
  const b = S.ebag; if (!b) return; const m = $('bagModal'), def = S.info.defs.items[b.id]; if (!def || invCount(b.id) < 1) { S.ebag = null; m.style.display = 'none'; return; }
  const have = invCount('rune_essence');
  $('bagBody').innerHTML = `<h3 class="leg">${esc(def.name)}</h3><div class="mutep">${esc(def.examine)} Mined essence goes in when your pack is full. The altars use it too.</div>
    <div class="cqty"><span class="mutep">Essence in bag: ${b.n} / ${b.cap}</span></div>
    <div class="cqty"><button class="btn" id="ebIn">Put essence in (${have})</button><button class="btn" id="ebOut">Take essence out</button></div>`;
  $('ebIn').onclick = () => send({ type: 'ebagFill' }); $('ebOut').onclick = () => send({ type: 'ebagEmpty' }); m.style.display = 'block';
}
$('bagModal').querySelector('.x').addEventListener('click', () => { S.ebag = null; });
function renderBag() {
  const b = S.bag; if (!b) return; const m = $('bagModal'), def = S.info.defs.items[b.id]; if (!def || invCount(b.id) < 1) { S.bag = null; m.style.display = 'none'; return; }
  const ok = new Set((S.info.skillBags.list.find((x) => x.id === b.id) || { accepts: [] }).accepts); // this bag only holds its own kind of thing
  const cell = (s, i, side) => `<div class="slot" data-side="${side}" data-i="${i}" ${s && side === 'in' && !ok.has(s.id) ? 'style="opacity:.3;cursor:not-allowed"' : ''}>${s ? slotHtml(s.id, s.qty) : ''}</div>`;
  const used = b.slots.filter(Boolean).length;
  $('bagBody').innerHTML = `<h3 class="leg">${esc(def.name)}</h3><div class="mutep">${esc(def.examine)} Click an item to move it. Hold Shift to move every one. Faded items do not fit.</div>
    <div class="cqty"><button class="btn" id="bagIn">Put everything in</button><button class="btn" id="bagOut">Take everything out</button><span class="mutep">${used} / ${b.slots.length}</span></div>
    <div class="bgs"><div><h4>Your pack</h4><div class="grid">${S.me.inv.map((s, i) => cell(s, i, 'in')).join('')}</div></div><div><h4>${esc(def.name)}</h4><div class="grid">${b.slots.map((s, i) => cell(s, i, 'out')).join('')}</div></div></div>`;
  $('bagBody').querySelectorAll('.slot').forEach((el) => { const i = +el.dataset.i, side = el.dataset.side, s = (side === 'in' ? S.me.inv : b.slots)[i]; if (!s) return; bindTip(el, itemTip(s.id)); el.onclick = (e) => { if (side === 'in' && !ok.has(s.id)) return toast('That does not go in the ' + def.name.toLowerCase() + '.'); send({ type: 'sbagMove', id: b.id, dir: side, slot: i, all: !!e.shiftKey }); }; });
  $('bagIn').onclick = () => send({ type: 'sbagAll', id: b.id, dir: 'in' }); $('bagOut').onclick = () => send({ type: 'sbagAll', id: b.id, dir: 'out' });
  m.style.display = 'block';
}
$('bagModal').querySelector('.x').addEventListener('click', () => { S.bag = null; $('bagModal').style.display = 'none'; });
function renderGuild() {
  const g = S.guild; if (!g) return; const m = $('guildModal'); m.style.display = 'block'; const npc = S.info.npcs.find((n) => n.role === 'guildmaster' || n.role === 'guild'), GS = S.info.guildShop, sh = g.shop, gtab = S.gtab || 'daily';
  const jobTabs = ['daily', 'weekly', 'monthly'], names = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }, isJob = jobTabs.includes(gtab);
  const pct = g.next ? Math.min(100, ((g.xp - g.floor) / (g.next - g.floor)) * 100) : 100, marks = invCount('marks');
  const tabs = [...jobTabs.map((k) => [k, names[k]]), ['ranks', 'Ranks'], ['upgrades', 'Upgrades'], ['rations', 'Rations'], ['bags', 'Bags'], ['charms', 'Charms' + (sh.charms.active.length ? ' (' + sh.charms.active.length + ')' : '')], ['tiers', 'Tiers']];
  let h = `<h3>${esc(npc.name)}</h3><div class="mutep">${esc(npc.greeting)}</div><div style="display:flex;align-items:center;gap:8px">${rankHtml(g.level, 44)}<b style="margin-left:8px">Fame level ${g.level}</b><span class="mutep">${g.next ? `${g.xp - g.floor} / ${g.next - g.floor} to the next level` : 'Top level!'}</span></div><div class="fame"><i style="width:${pct}%"></i></div>
    <div class="cqty">${tabs.map(([k, n]) => `<button class="btn ${k === gtab ? 'primary' : ''}" data-gt="${k}">${n}</button>`).join('')}<button class="btn" data-guide="guildmaster">📖 Guide</button><span class="mutep">Marks: <b style="color:#7cc4ff">${marks}</b></span></div>`;
  const row = (icon, name, sub, right) => `<div class="recipe"><div style="display:flex;gap:8px;align-items:center">${icon ? `<span class="ico" style="width:28px;height:28px;background-image:url(${iconUrl(icon)})"></span>` : ''}<div><b>${name}</b><small>${sub}</small></div></div><div style="white-space:nowrap;text-align:right">${right}</div></div>`;
  if (isJob) {
    const per = g.periods.find((x) => x.id === gtab) || g.periods[0], left = per.ends - (g.now + (Date.now() - g.at));
    h += `<div class="mutep">${leftText(left)}</div>`;
    h += per.tasks.map((t) => { const claimable = !t.done && (t.kind === 'kill' ? t.have >= t.need : t.pack > 0 || t.have >= t.need);
      const what = t.kind === 'kill' ? `Defeat ${t.need} ${esc(t.name)}${t.need === 1 ? '' : 's'}` : `Bring ${t.need} ${esc(t.name)}`;
      const btn = t.done ? '<span class="mutep">Done ✔</span>' : `<button class="btn ${claimable ? 'primary' : ''}" data-gc="${t.id}" ${claimable ? '' : 'disabled'}>${t.kind === 'kill' ? 'Claim reward' : t.have + t.pack >= t.need ? 'Hand in & claim' : 'Hand in'}</button>`;
      return `<div class="jb ${t.done ? 'done' : ''}"><div style="display:flex;justify-content:space-between;gap:8px"><b>${what}</b>${btn}</div><div class="bar"><i style="width:${Math.min(100, (t.have / t.need) * 100)}%"></i></div><div class="mutep">${t.have} / ${t.need}${t.kind === 'bring' && !t.done ? ` · in your pack: ${t.pack}` : ''} · Reward: ${t.marks} Marks, ${t.rep} Fame</div></div>`; }).join('');
    h += '<div class="mutep">Jobs are the same for everyone and change when the day, week or month ends. Do jobs to win Marks and grow your Fame. Famous heroes get friendlier shops.</div><div class="mutep">Shop</div>';
    h += shopTiles(GS.rewards.map((r) => r.id), 'guild', GS.rewards.map((_, i) => i), null, (id, n) => (GS.rewards[n].qty > 1 ? GS.rewards[n].qty + ' × ' : '') + S.info.defs.items[id].name);
  } else if (gtab === 'ranks') {
    const R = S.info.ranks, cur = R.ranks[g.level - 1], tier = R.tiers.find((x) => x.id === cur.tier), nx = R.ranks[g.level];
    h += `<div class="rkhead">${rankHtml(g.level, 64)}</div><div class="mutep">${esc(tier.blurb)}</div>${nx ? `<div class="mutep">Next rank: <b>${esc(nx.title)}</b> — reward: ${esc(rewardText(nx.reward))}</div>` : '<div class="mutep"><b>You reached the top rank!</b></div>'}`;
    h += R.tiers.map((t) => `<div class="rktier ${g.level >= t.from ? '' : 'dim'}"><div><b>${esc(t.name)}</b> <small class="mutep">ranks ${t.from}–${t.to}</small></div><div class="rkstrip">${R.ranks.filter((r) => r.n >= t.from && r.n <= t.to).map((r) => `<img src="${rankIcon(r.n)}" width="28" height="28" class="${g.level >= r.n ? '' : 'dim'}" title="${r.n}. ${esc(r.title)} — ${esc(r.design)}">`).join('')}</div><small class="mutep">Finish this tier: ${esc(rewardText(R.ranks[t.to - 1].reward))}</small></div>`).join('');
    h += '<div class="mutep">Fame gives you a rank. Hover an icon to see its name. Every new rank pays Marks.</div>';
  } else if (gtab === 'upgrades') {
    const U = GS.upgrades, total = U.rarities.reduce((a, r) => a + r.weight, 0);
    h += `<div class="mutep">Roll a random upgrade for a slot. It might be a good one 👍 or a bad one 👎. Rarer ones are much harder to roll. You choose to keep it or toss it. Upgrades stay on the slot, whatever you wear there.</div>
    <div class="mutep">${U.rarities.map((r) => `<span style="color:${r.color}">${r.name} ${(100 * r.weight / total).toFixed(r.weight < 50 ? 1 : 0)}%</span>`).join(' · ')} · ${Math.round(U.debuffChance * 100)}% of rolls are bad</div>`;
    const chip = (x) => x ? `<span class="modchip ${x.kind}" style="border-color:${(U.rarities.find((r) => r.id === x.rarity) || {}).color};color:${(U.rarities.find((r) => r.id === x.rarity) || {}).color}"><b>${esc(x.name)}</b> <small>${x.rarity} ${x.kind === 'debuff' ? '👎' : '👍'}</small></span> <small class="mutep">${esc(x.desc)}</small>` : '<span class="mutep">no upgrade yet</span>';
    if (sh.pending) { const old = sh.slots.find((x) => x.slot === sh.pending.slot).mod; h += `<div class="recipe pend"><div><b>New roll for ${SLOT_NAME[sh.pending.slot]}</b><div>${chip(sh.pending.mod)}</div><small>Now: ${old ? esc(old.name) + ' — ' + esc(old.desc) : 'nothing'}</small></div><div style="white-space:nowrap"><button class="btn primary" data-sa="keep">Keep new</button> <button class="btn" data-sa="toss">Toss it</button></div></div>`; }
    h += sh.slots.map((x) => row(x.item, `${SLOT_NAME[x.slot]}${x.item ? ' · ' + esc(S.info.defs.items[x.item].name) : ''}`, chip(x.mod), `<button class="btn" data-sa="roll:${x.slot}" ${!sh.pending && marks >= x.cost ? '' : 'disabled'}>Roll · ${x.cost} Marks</button>`)).join('');
    h += `<details><summary class="mutep">What can I get? (${U.buffs.length} good, ${U.debuffs.length} bad)</summary>${[['Good', U.buffs], ['Bad', U.debuffs]].map(([n, l]) => `<div class="mutep">${n}</div>` + U.rarities.map((r) => l.filter((x) => x.rarity === r.id).map((x) => `<div class="modrow"><span style="color:${r.color}">${esc(x.name)} <small>(${r.name})</small></span><small>${esc(x.desc)} · ${x.cats.join('/')}</small></div>`).join('')).join('')).join('')}</details>`;
  } else if (gtab === 'bags') {
    const gold = invCount('gold'); h += `<div class="mutep">Legendary bags. Each one is a whole extra pack of 28 slots, and it catches things you gather when your pack is full. They cost a crazy amount of Gold! It is much cheaper to keep working and get one as a lucky drop.</div>`;
    h += shopTiles(S.info.skillBags.list.map((b) => b.id), 'bag', null, (id) => invCount(id) > 0);
  } else if (gtab === 'rations') {
    const r = sh.ration; h += `<div class="mutep">Make your Guild rations heal more. The upgrade works on every Guild ration you own, now and later.</div>` + row('guild_ration', `Guild ration +${r.tier}`, `Heals ${r.heal}${r.cost !== null ? ` → ${r.nextHeal} at +${r.tier + 1}` : ' (top tier!)'}`, r.cost !== null ? `<button class="btn" data-sa="ration" ${marks >= r.cost ? '' : 'disabled'}>+${r.tier + 1} · ${r.cost} Marks</button>` : '<b style="color:#7cc4ff">MAX +5</b>');
  } else if (gtab === 'charms') {
    h += `<div class="mutep">A charm is a perk for <b>every monster</b> until the day ends (midnight UTC). You can hold ${sh.charms.max} at once.</div>`;
    h += GS.boons.list.map((b) => { const on = sh.charms.active.includes(b.id); return row(null, esc(b.name) + (on ? ' ✔' : ''), esc(b.desc), on ? '<b style="color:#7dff9d">Active</b>' : `<button class="btn" data-sa="charm:${b.id}" ${sh.charms.active.length < sh.charms.max && marks >= b.cost ? '' : 'disabled'}>${b.cost} Marks</button>`); }).join('');
  } else {
    h += `<div class="mutep">Bigger jobs on the board. Each tier makes the jobs 25% bigger and pays a little more Marks and Fame.</div>`;
    h += sh.unlocks.map((u) => row(null, `${names[u.period]} board ${'★'.repeat(u.tier)}${'☆'.repeat(u.max - u.tier)}`, u.cost !== null ? `Next: jobs +${u.bonus}% bigger` : 'Top tier!', u.cost !== null ? `<button class="btn" data-sa="tier:${u.period}" ${marks >= u.cost ? '' : 'disabled'}>Tier ${u.tier + 1} · ${u.cost} Marks</button>` : '<b style="color:#7cc4ff">MAX</b>')).join('');
  }
  $('guildBody').innerHTML = h;
  $('guildBody').querySelectorAll('[data-gt]').forEach((b) => (b.onclick = () => { S.gtab = b.dataset.gt; renderGuild(); }));
  $('guildBody').querySelectorAll('[data-gc]').forEach((b) => (b.onclick = () => send({ type: 'guildClaim', id: b.dataset.gc })));
  $('guildBody').querySelectorAll('[data-sa]').forEach((b) => (b.onclick = () => send({ type: 'guildShop', action: b.dataset.sa }))); bindShopTiles($('guildBody')); renderItemPanel();
  $('guildBody').querySelectorAll('[data-guide]').forEach((e) => (e.onclick = () => openGuide(e.dataset.guide)));
}
$('guildModal').querySelector('.x').addEventListener('click', () => { S.guild = null; $('guildModal').style.display = 'none'; });
function renderSlayer() {
  const s = S.slayer; if (!s || !s.open) return; const m = $('slayerModal'); m.style.display = 'block'; const npc = S.info.npcs.find((n) => n.role === 'slayer'), SH = S.info.slayerShop, tab = S.slayTab || 'job';
  const t = s.task; const tabs = [['job', 'Job'], ['upgrades', 'Upgrades'], ['rations', 'Rations'], ['boons', 'Boons'], ['unlocks', 'Unlocks']];
  let h = `<h3>${esc(npc.name)}</h3><div class="mutep">${esc(npc.greeting)}</div><div class="cqty">${tabs.map(([k, n]) => `<button class="btn ${tab === k ? 'primary' : ''}" data-st="${k}">${n}${k === 'boons' && s.boons.active.length ? ' (' + s.boons.active.length + ')' : ''}</button>`).join('')}<button class="btn" data-guide="${npc.id}">📖 Guide</button><span class="mutep">Points: <b style="color:var(--gold)">${s.points}</b></span></div>`;
  const row = (icon, name, sub, right) => `<div class="recipe"><div style="display:flex;gap:8px;align-items:center">${icon ? `<span class="ico" style="width:28px;height:28px;background-image:url(${iconUrl(icon)})"></span>` : ''}<div><b>${name}</b><small>${sub}</small></div></div><div style="white-space:nowrap;text-align:right">${right}</div></div>`;
  if (tab === 'job') {
    h += `<div class="recipe"><div><b>${t ? `Kill ${t.left} more ${esc(t.name)}${t.left === 1 ? '' : 's'}` : 'No job yet'}</b><small>${t ? `${t.total - t.left} / ${t.total} done${t.tier ? ` · Big job tier ${t.tier}` : ''}` : `Your combat level is ${s.combat}.`}</small></div><div style="white-space:nowrap">${t ? `<button class="btn" data-a="cancel" ${s.points >= s.cancelCost ? '' : 'disabled'} title="Costs ${s.cancelCost} points and breaks your streak">Cancel · ${s.cancelCost} pts</button>` : '<button class="btn primary" data-a="get">Get a task</button>'}</div></div>
    <div class="mutep">Streak: ${s.streak} (every ${s.streakEvery}th task pays x5 points) · Tasks done: ${s.done}</div>
    <div class="mutep">Finish a job to win Gold and Slayer Points. Spend points on the other tabs. Active boons: ${s.boons.active.length ? s.boons.active.map((b) => esc(SH.boons.list.find((x) => x.id === b).name)).join(', ') : 'none'}.</div><div class="mutep">Rewards</div>`;
    h += shopTiles(s.rewards.map((r) => r.id), 'slayer');
  } else if (tab === 'upgrades') {
    const U = SH.upgrades, total = U.rarities.reduce((a, r) => a + r.weight, 0);
    h += `<div class="mutep">Roll a random upgrade for a slot. It might be a good one 👍 or a bad one 👎. Rarer ones are much harder to roll. You choose to keep it or toss it. Upgrades stay on the slot, whatever you wear there.</div>
    <div class="mutep">${U.rarities.map((r) => `<span style="color:${r.color}">${r.name} ${(100 * r.weight / total).toFixed(r.weight < 50 ? 1 : 0)}%</span>`).join(' · ')} · ${Math.round(U.debuffChance * 100)}% of rolls are bad</div>`;
    if (s.pending) { const old = s.slots.find((x) => x.slot === s.pending.slot).mod; h += `<div class="recipe pend"><div><b>New roll for ${SLOT_NAME[s.pending.slot]}</b><div>${modChip(s.pending.mod)}</div><small>Now: ${old ? esc(old.name) + ' — ' + esc(old.desc) : 'nothing'}</small></div><div style="white-space:nowrap"><button class="btn primary" data-a="keep">Keep new</button> <button class="btn" data-a="toss">Toss it</button></div></div>`; }
    h += s.slots.map((x) => row(x.item, `${SLOT_NAME[x.slot]}${x.item ? ' · ' + esc(S.info.defs.items[x.item].name) : ''}`, modChip(x.mod), `<button class="btn" data-a="roll:${x.slot}" ${!s.pending && s.points >= x.cost ? '' : 'disabled'}>Roll · ${x.cost} pts</button>`)).join('');
    h += `<details><summary class="mutep">What can I get? (${U.buffs.length} good, ${U.debuffs.length} bad)</summary>${[['Good', U.buffs], ['Bad', U.debuffs]].map(([n, l]) => `<div class="mutep">${n}</div>` + U.rarities.map((r) => l.filter((x) => x.rarity === r.id).map((x) => `<div class="modrow"><span style="color:${r.color}">${esc(x.name)} <small>(${r.name})</small></span><small>${esc(x.desc)} · ${x.cats.join('/')}</small></div>`).join('')).join('')).join('')}</details>`;
  } else if (tab === 'rations') {
    const r = s.ration; h += `<div class="mutep">Make your Slayer rations heal more. The upgrade works on every ration you own, now and later.</div>` + row('slayer_ration', `Slayer ration +${r.tier}`, `Heals ${r.heal}${r.cost !== null ? ` → ${r.nextHeal} at +${r.tier + 1}` : ' (top tier!)'}`, r.cost !== null ? `<button class="btn" data-a="ration" ${s.points >= r.cost ? '' : 'disabled'}>+${r.tier + 1} · ${r.cost} pts</button>` : '<b style="color:var(--gold)">MAX +5</b>');
  } else if (tab === 'boons') {
    h += `<div class="mutep">A boon is a perk for your <b>current job only</b>. You can hold ${s.boons.max} at once. ${t ? `Job: ${esc(t.name)}.` : '<b>Get a job first.</b>'}</div>`;
    h += SH.boons.list.map((b) => { const on = s.boons.active.includes(b.id); return row(null, esc(b.name) + (on ? ' ✔' : ''), esc(b.desc), on ? '<b style="color:#7dff9d">Active</b>' : `<button class="btn" data-a="boon:${b.id}" ${t && s.boons.active.length < s.boons.max && s.points >= b.cost ? '' : 'disabled'}>${b.cost} pts</button>`); }).join('');
  } else {
    h += `<div class="mutep">Unlock bigger jobs for each monster. Bigger jobs mean more kills, more Gold and a few more points.</div>`;
    h += s.unlocks.map((u) => row(null, `${esc(u.name)} <small>(level ${u.level})</small> ${'★'.repeat(u.tier)}${'☆'.repeat(u.max - u.tier)}`, `Job size ${u.min}–${u.maxCount}${u.next ? ` → ${u.next.min}–${u.next.max}` : ' (top tier!)'}`, u.cost !== null ? `<button class="btn" data-a="unlock:${u.monster}" ${s.points >= u.cost ? '' : 'disabled'}>Tier ${u.tier + 1} · ${u.cost} pts</button>` : '<b style="color:var(--gold)">MAX</b>')).join('');
  }
  m.querySelector('#slayerBody').innerHTML = h; bindShopTiles(m.querySelector('#slayerBody')); renderItemPanel(); m.querySelectorAll('[data-guide]').forEach((e) => (e.onclick = () => openGuide(e.dataset.guide))); m.querySelectorAll('[data-a]').forEach((e) => (e.onclick = () => send({ type: 'slayer', action: e.dataset.a })));
  m.querySelectorAll('[data-st]').forEach((e) => (e.onclick = () => { S.slayTab = e.dataset.st; renderSlayer(); }));
}
$('slayerModal').querySelector('.x').addEventListener('click', () => { if (S.slayer) S.slayer.open = false; $('slayerModal').style.display = 'none'; });

// ---- farm plot UI ----
function renderPlot() {
  const i = S.plotOpen; if (i === null || !S.me.farm) return; const m = $('plotModal'); m.style.display = 'block'; const b = $('plotBody'); const pi = plotInfo(i); const f = S.me.farm;
  const tools = (t) => toolHave(t);
  let h = `<h3>Farm plot ${i + 1}</h3>`;
  if (pi.state === 'locked') h += f.nextCost == null ? '<div class="mutep">All plots are unlocked.</div>' : `<div class="mutep">This plot is locked. Plots cost more each time (next: <b style="color:var(--gold)">${f.nextCost} Gold</b>). You have ${invCount('gold')}.</div><button class="btn primary" id="plotBuyB" ${invCount('gold') >= f.nextCost ? '' : 'disabled'}>Buy next plot · ${f.nextCost}</button>`;
  else if (pi.state === 'empty') {
    const seeds = Object.values(S.info.defs.crops).filter((c) => seedCount(c.seed) > 0);
    h += `<div class="mutep">${tools('trowel') ? 'Choose a seed to plant.' : 'Equip a <b>trowel</b> to plant (Fergus sells them).'}</div>` + (seeds.length ? seeds.map((c) => `<div class="recipe ${lvl('farming') >= c.reqLevel ? '' : 'no'}"><div><b>${esc(c.name)}</b><small>Farming ${c.reqLevel} · ripens in ${fmtTime(c.growSeconds * 1000)} · ${seedCount(c.seed)} seeds</small></div><button class="btn" data-seed="${c.seed}">Plant</button></div>`).join('') : '<div class="mutep">You have no seeds. Fergus the Farming Leprechaun sells them.</div>');
  } else {
    const c = S.info.defs.crops[pi.crop];
    h += `<div class="recipe"><div><b>${esc(c.name)}</b><small>${pi.state === 'ripe' ? 'Ripe and ready!' : `Ripens in <span class="plotT">__T__</span>${pi.pl.watered ? ' (watered)' : ''}`}</small></div></div><div class="bar" style="height:6px;background:#14110b;margin:6px 0"><i style="display:block;height:100%;width:__P__%;background:#3aa83a" class="plotP"></i></div>`;
    if (pi.state === 'ripe') h += '<button class="btn primary" id="plotHarv">Harvest</button> ';
    else h += `<button class="btn" id="plotWater" ${pi.pl.watered || !tools('wcan') ? 'disabled' : ''}>Water${tools('wcan') ? '' : ' (needs watering can)'}</button> `;
    h += '<button class="btn" id="plotDig">Dig up</button>';
  }
  const tt = pi.left !== undefined ? fmtTime(pi.left) : '', pp = pi.prog !== undefined ? Math.round(pi.prog * 100) : 0;
  if (b._h === h) { const t = b.querySelector('.plotT'), pb = b.querySelector('.plotP'); if (t) t.textContent = tt; if (pb) pb.style.width = pp + '%'; return; } // same structure: only tick the countdown, keep buttons stable
  b._h = h; b.innerHTML = h.replace('__T__', tt).replace('__P__', pp); const on = (id, fn) => $(id) && ($(id).onclick = fn);
  on('plotBuyB', () => send({ type: 'plotBuy' })); on('plotHarv', () => send({ type: 'harvest', i })); on('plotWater', () => send({ type: 'water', i })); on('plotDig', () => send({ type: 'clearPlot', i }));
  b.querySelectorAll('[data-seed]').forEach((el) => (el.onclick = () => send({ type: 'plant', i, seed: el.dataset.seed })));
}
$('plotModal').querySelector('.x').addEventListener('click', () => closePlot());
function closePlot() { S.plotOpen = null; $('plotModal').style.display = 'none'; }
function refreshModals() { if (S.itemPanel) renderItemPanel(); if (S.bag) renderBag(); if (S.ebag) renderEBag(); if (S.guild) renderGuild(); renderCraft(); renderShop(); if (S.npcOpen) renderNpc(); if (S.chest && S.chest.mode === 'open') renderChest(); if (S.plotOpen !== null) renderPlot(); }
$('shopModal').querySelector('.x').addEventListener('click', () => (S.shopOpen = false));
$('shopBody').addEventListener('click', (e) => { if (e.target.closest('#shopQuests')) { $('shopModal').style.display = 'none'; S.shopOpen = false; send({ type: 'questOpen' }); } }); // the shop's Quests button
$('craftModal').querySelector('.x').addEventListener('click', () => (craftStation = null));

// ================= login / network =================
const remembered = () => { try { const r = JSON.parse(localStorage.getItem('osd.remember') || 'null'); return r && r.name && r.token ? r : null; } catch { return null; } };
const setRemembered = (r) => { try { if (r) localStorage.setItem('osd.remember', JSON.stringify(r)); else localStorage.removeItem('osd.remember'); } catch {} };
// ---- account bar: Log out + Remake character (see patch/account_edits.py) ----
function doLogout() {
  const r = remembered(); if (r) send({ type: 'forget', token: r.token }); setRemembered(null);
  try { sessionStorage.setItem('osd.noauto', '1'); } catch {}
  setTimeout(() => { try { if (S.ws) S.ws.close(1000, 'logout'); } catch {} }, 60); setTimeout(() => location.reload(), 250);
}
// character switcher for testing: the server keeps ONE character per account (characters/<name>.json), so switching = log out,
// then pick a recent user name here (names only, never passwords) or "+ New" and create a fresh account
const recentNames = () => { try { const r = JSON.parse(localStorage.getItem('osd.recent') || '[]'); return Array.isArray(r) ? r.filter((n) => /^[A-Za-z0-9]{3,12}$/.test(n)).slice(0, 6) : []; } catch { return []; } };
function addRecent(n) { try { localStorage.setItem('osd.recent', JSON.stringify([n, ...recentNames().filter((x) => x.toLowerCase() !== n.toLowerCase())].slice(0, 6))); } catch {} }
function renderRecent() {
  let r = $('recent'); if (!r) { r = document.createElement('div'); r.id = 'recent'; $('pw').insertAdjacentElement('afterend', r); }
  r.innerHTML = '<small>Switch character:</small>' + recentNames().map((n) => `<button class="btn" data-rn="${esc(n)}">${esc(n)}</button>`).join('') + '<button class="btn" id="recentNew" title="Make up a new name, pick a password, click Create account">+ New</button>';
  r.querySelectorAll('[data-rn]').forEach((b) => b.onclick = () => { $('u').value = b.dataset.rn; $('pw').focus(); });
  $('recentNew').onclick = () => { $('u').value = 'Hero' + String(Math.floor(Math.random() * 9000) + 1000); $('pw').value = ''; $('err').textContent = 'Pick a password, then click Create account.'; $('pw').focus(); };
}
renderRecent();
let remakeArmed = 0;
function mountAccount() {
  addRecent(S.name); renderRecent();
  let a = $('acct'); if (!a) { a = document.createElement('div'); a.id = 'acct'; $('side').insertBefore(a, $('side').firstChild); }
  a.innerHTML = `<span class="who" title="Signed in as ${esc(S.name)}">${esc(S.name)}</span><button class="btn" id="acctRemake" title="Change how your hero looks: hair, eyes, skin, clothes">Remake</button><button class="btn" id="acctOut" title="Log out and return to the login screen">Log out</button>`;
  $('acctOut').onclick = doLogout;
  $('acctRemake').onclick = () => {
    if (!remakeArmed || Date.now() - remakeArmed > 4000) { remakeArmed = Date.now(); $('acctRemake').textContent = 'Sure?'; setTimeout(() => { remakeArmed = 0; if ($('acctRemake')) $('acctRemake').textContent = 'Remake'; }, 4000); return; }
    remakeArmed = 0; $('acctRemake').textContent = 'Remake'; send({ type: 'relook' }); openCreator(false);
  };
}
function connect(create) {
  const name = $('u').value.trim(), password = $('pw').value;
  const saved = remembered(), useToken = !create && !password && saved && saved.name.toLowerCase() === name.toLowerCase();
  if (!password && !useToken) { $('err').textContent = 'Enter your password.'; return; }
  $('err').textContent = '';
  if (!/^[A-Za-z0-9]{3,12}$/.test(name)) { $('err').textContent = 'Name must be 3-12 letters/numbers.'; return; }
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); S.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify(useToken ? { type: 'login', name, token: saved.token } : { type: 'login', name, password, create, remember: $('rem').checked }));
  ws.onerror = () => ($('err').textContent = 'Could not reach the server.');
  ws.onclose = (e) => { if (S.myId) { const why = e.reason || (e.code === 4000 ? 'Logged in elsewhere' : ''); chatLine(`<span class="sys">Disconnected${why ? ' (' + esc(why) + ')' : ''}. Reload to reconnect.</span>`); toast(why || 'Disconnected'); try { sessionStorage.setItem('osd.noauto', '1'); } catch {} S.myId = null; S.plug = false; $('hud').style.display = 'none'; $('login').style.display = ''; $('err').textContent = (why ? why + '. ' : '') + 'Press Log in to reconnect.'; } };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.type === 'loginError') { $('err').textContent = m.error; if (m.forget) { setRemembered(null); $('pw').placeholder = 'Password (6+ characters)'; } ws.close(); S.ws = null; }
    else if (m.type === 'welcome') {
      S.myId = m.you; S.name = name; S.role = m.role || 'player'; if (m.token) { setRemembered({ name, token: m.token }); } else if (!useToken && !$('rem').checked) setRemembered(null); $('pw').value = '';
       S.info = m.info; S.info.defs.items = withNotes(S.info.defs.items); S.tickMs = m.info.tickMs; buildWorld(m.info); loadFresh(); buildTabs(); renderPanel(); if (m.needsLook) openCreator(true);
      $('login').style.display = 'none'; $('hud').style.display = 'block'; mountAccount();
    } else if (m.type === 'adminResult') { S.adminLog.push(...m.lines); for (const l of m.lines) chatLine(`<span class="adm">${esc(l)}</span>`); if ((S.tab === 'admin' || S.tab === 'mod') && !S.collapsed) renderAdmin(); }
    else if (m.type === 'chest') { if (m.mode === 'closed') closeChestUi(false); else { S.chest = m; renderChest(); } }
    else if (m.type === 'stylistOpen') { if (m.first && !noGuide(m.id)) openGuide(m.id, true); else openCreator(false); }
    else if (m.type === 'qsay') qsayOpen(m);
    else if (m.type === 'quest') { const { type, ...v } = m; S.me.quests = (S.me.quests || []).map((x) => (x.id === v.id ? v : x)); setQuestMark(); openQuest(v.id); }
    else if (m.type === 'npcOpen') { S.npcOpen = m.id; S.npcTab = 'shop'; renderNpc(); if (m.first && !noGuide(m.id)) openGuide(m.id, true); }
    else if (m.type === 'stairsMenu') { S.stairs = m; renderStairs(); }
    else if (m.type === 'skillBag') { S.ebag = null; S.bag = { id: m.id, slots: m.slots }; renderBag(); }
    else if (m.type === 'essenceBag') { S.bag = null; S.ebag = { id: m.id, n: m.n, cap: m.cap }; renderEBag(); }
    else if (m.type === 'guildOpen') { S.guild = { ...m, at: Date.now() }; renderGuild(); if (m.first && !noGuide('guildmaster')) openGuide('guildmaster', true); }
    else if (m.type === 'slayer') { const was = S.slayer && S.slayer.open; S.slayer = { ...m, open: m.open || was }; if (S.slayer.open) renderSlayer(); if (m.first && !noGuide(m.id || 'slayer')) openGuide(m.id || 'slayer', true); if (S.tab === 'combat') renderCombat(); }
    else if (m.type === 'plotMenu') { S.plotOpen = m.i; renderPlot(); }
    else if (m.type === 'tick') { onTick(m); Plugins.state(); }
    else Plugins.message(m); // anything else (lookup replies, future plugin messages) goes to the plugins
  };
}
{ const r = remembered(); if (r) { $('u').value = r.name; $('pw').placeholder = 'Remembered. Just press Log in'; $('rem').checked = true;
    let noauto = false; try { noauto = sessionStorage.getItem('osd.noauto') === '1'; sessionStorage.removeItem('osd.noauto'); } catch {}
    if (!noauto) setTimeout(() => connect(false), 50); } }
$('bLogin').onclick = () => connect(false); $('bCreate').onclick = () => connect(true);
$('pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(false); });


// ================= plugin host: the only things plugins are allowed to use =================
const av = { r: null, scene: null, cam: null, cache: new Map() };
function drawAvatar(p) { // small portrait of any profile (equipment + look), drawn once and cached
  const key = JSON.stringify([p.equip, p.look, p.name]); if (av.cache.has(key)) return av.cache.get(key);
  if (!av.r) {
    av.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); av.r.setSize(128, 168, false); av.scene = new THREE.Scene();
    av.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x55603f, 1.3)); const d = new THREE.DirectionalLight(0xfff0d0, 1.0); d.position.set(2, 4, 3); av.scene.add(d);
    av.cam = new THREE.PerspectiveCamera(30, 128 / 168, 0.1, 50); av.cam.position.set(0, 1.0, 4.1); av.cam.lookAt(0, 0.88, 0);
  }
  const model = makeHuman(p.equip || {}, p.look ? resolveLook(p.look, S.info.appearance) : lookFor(p.name)); model.rotation.y = 0.35; av.scene.add(model);
  av.r.render(av.scene, av.cam); const url = av.r.domElement.toDataURL('image/png'); av.scene.remove(model); av.cache.set(key, url); return url;
}
const pluginHost = { S: () => S, send: (m) => send(m), esc, iconUrl, petPic, toast, skills: () => S.info.defs.skills, xpTable: () => S.info.xpTable, levelOf: (k) => lvl(k), drawAvatar };

// ================= main loop =================
let last = now(), animT = 0;
function frame() {
  requestAnimationFrame(frame);
  const t = now(), dt = Math.min(0.1, (t - last) / 1000); last = t; animT += dt;
  if (S.myId && S.info) {
    handleHeldKeys(dt);
    let focus = null;
    for (const e of S.players.values()) {
      const p = lerpEnt(e, t); if (e.id === S.myId) focus = p;
      animateEnt(e, t, true);
      const v = e.view, bub = S.chatBubbles.get(e.id);
      let html = `<span style="color:${e.id === S.myId ? '#fff' : '#9fd6ff'}">${esc(v.name)}</span>`;
      if (v.hp < v.maxHp) html += `<div class="hpbar"><i style="width:${(v.hp / v.maxHp) * 100}%"></i></div>`;
      addLabel('p:' + e.id, html, e.mesh, 1.95);
      if (bub && bub.until > t) addLabel('b:' + e.id, esc(bub.text), e.mesh, 2.45, 'chat'); else dropLabel('b:' + e.id);
    }
    for (const e of S.monsters.values()) {
      lerpEnt(e, t); animateEnt(e, t, false);
      const v = e.view; const h = (e.def.name === 'Hollow Warden' ? 3.7 : 1.6);
      let html = `<span style="color:#ffb0a0">${esc(e.def.name)}</span> <span style="color:#aaa">(${e.def.level})</span>`;
      if (v.hp < v.maxHp) html += `<div class="hpbar"><i style="width:${(v.hp / v.maxHp) * 100}%"></i></div>`;
      addLabel('m:' + e.id, html, e.mesh, h);
    }
    for (const m of S.ground.values()) if (m.userData.float) m.children[0].position.y = 0.42 + Math.sin(animT * 3 + m.position.x) * 0.05;
    for (const n of S.nodeMesh.values()) if (n.live.userData.spot) n.live.userData.spot.scale.setScalar(1 + Math.sin(animT * 3 + n.g.position.x) * 0.15);
    for (const f of S.fires.values()) { const fl = f.userData.flames; fl.forEach((m, k) => { m.scale.set(1 + Math.sin(animT * 9 + k * 2 + f.position.x) * 0.12, 1 + Math.sin(animT * 13 + k * 3) * 0.18, 1); }); }
    updateShots(); updateFx(t, dt);
    stepChips(dt);
    if (W) { W.wtex.offset.set(animT * 0.02, animT * 0.012); for (const f of W.anim || []) f(animT); }
    for (let i = markers.length - 1; i >= 0; i--) { const mk = markers[i], a = (t - mk.t) / 650; if (a >= 1) { scene.remove(mk.sp); markers.splice(i, 1); } else { mk.sp.material.opacity = 1 - a; mk.sp.scale.setScalar(0.6 + a * 0.25); } }
    updateCamera(dt, focus);
    const myFl = (S.myId && S.players.get(S.myId)) ? floorOf(S.players.get(S.myId).mesh.position.x, S.players.get(S.myId).mesh.position.z) : 0; S.myFloor = typeof myFl === 'number' ? myFl : 0;
    { const me2 = S.myId && S.players.get(S.myId); clipToFloor(me2 ? guildRoomAt(me2.mesh.position.x, me2.mesh.position.z) : null); }
    for (const m of S.monsters.values()) m.mesh.visible = floorOf(m.mesh.position.x, m.mesh.position.z) === myFl;
    for (const [k, l] of labels) { const p = (l.obj.visible === false || floorOf(l.obj.position.x, l.obj.position.z) !== myFl) ? null : screenOf(l.obj, l.height); if (!p) l.el.style.display = 'none'; else { l.el.style.display = 'block'; l.el.style.left = p.x + 'px'; l.el.style.top = p.y + 'px'; } }
    drawMinimap(focus); if (S.mapT === undefined || now() - S.mapT > 500) { S.mapT = now(); const mm = $('mapModal'); if (mm && mm.style.display === 'block' && S.info && S.minimapBase) drawWorldMap(); }
  }
  { const me = S.players.get(S.myId); if (me) updateGrid(me.mesh.position); }
  renderer.render(scene, camera);
}
// Fishing line from the rod tip to a bobber that floats on the water, bobs, and dunks when a fish is caught.
// Little chips of wood / rock that fly off a tree or rock when it is hit.
const chips = [];
function spawnChips(n, rock) {
  const col = rock ? [0x8a8580, 0x6a645c, 0x9a948c] : [0xc9a070, 0x8a5a2b, 0xd9b987];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), new THREE.MeshLambertMaterial({ color: col[i % 3] }));
    m.position.set(n.g.position.x, n.g.position.y + (rock ? 0.6 : 1.0), n.g.position.z); const a = Math.random() * 6.28;
    chips.push({ m, vx: Math.cos(a) * (1 + Math.random()), vz: Math.sin(a) * (1 + Math.random()), vy: 2 + Math.random() * 1.5, life: 0.7 }); scene.add(m);
  }
}
function stepChips(dt) { for (let i = chips.length - 1; i >= 0; i--) { const c = chips[i]; c.life -= dt; c.vy -= 9 * dt; c.m.position.x += c.vx * dt; c.m.position.z += c.vz * dt; c.m.position.y += c.vy * dt; c.m.rotation.x += dt * 8; if (c.life <= 0) { scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose(); chips.splice(i, 1); } } }
function fishLine(e, t, P) {
  const on = e.hold && e.hold.includes('rod') && e.view.act === 'gather' && !e.moving && P.toolG && P.toolG.userData.tip;
  if (!on) { if (e.fish) e.fish.g.visible = false; return; }
  if (!e.fish) {
    const g = new THREE.Group(), pts = new Float32Array(9 * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xf2f2f2 })); line.frustumCulled = false;
    const bob = new THREE.Group(); bob.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe03a2a })), new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff })));
    g.add(line, bob); e.mesh.add(g); e.fish = { g, pts, geo, bob };
  }
  const F = e.fish; F.g.visible = true;
  const tip = P.toolG.localToWorld(new THREE.Vector3(...P.toolG.userData.tip)); e.mesh.worldToLocal(tip);
  const dk = e.dunk ? (t - e.dunk) / 1400 : 1;
  const dunk = dk < 1 ? Math.sin(Math.min(1, dk * 1.6) * Math.PI) * 0.22 : 0;
  const bx = 0, bz = 1.8, by = -0.17 + Math.sin(animT * 2.4) * 0.025 - dunk;
  F.bob.position.set(bx + Math.sin(animT * 1.7) * 0.02, by, bz); F.bob.visible = by > -0.3;
  for (let i = 0; i < 9; i++) { const u = i / 8; F.pts[i * 3] = tip.x + (bx - tip.x) * u; F.pts[i * 3 + 1] = tip.y + (by - tip.y) * u - Math.sin(u * Math.PI) * 0.35 * (1 - u * 0.5); F.pts[i * 3 + 2] = tip.z + (bz - tip.z) * u; }
  F.geo.attributes.position.needsUpdate = true;
}
function animateEnt(e, t, human) {
  const model = e.model || e.mesh.children[0]; if (!model) return;
  const k = Math.min(1, (t - e.swing) / 380);
  e.mesh.rotation.y += shortAngle(e.face - e.mesh.rotation.y) * 0.25;
  model.position.y = e.moving ? Math.abs(Math.sin(animT * 11)) * 0.05 : 0;
  const P = human && model.userData.parts;
  if (P) {
    const sw = e.moving ? Math.sin(animT * 11) : 0;
    P.legL.rotation.x = sw * 0.75; P.legR.rotation.x = -sw * 0.75; P.armL.rotation.x = -sw * 0.55;
    let ar = -sw * 0.55;
    const rod = e.hold && e.hold.includes('rod');
    if (rod) { // fishing: arm holds the rod out steady, a small tug when a fish bites
      const dk = e.dunk ? (t - e.dunk) / 700 : 1;
      ar = e.view.act === 'gather' && !e.moving ? -1.0 + (dk < 1 ? Math.sin(dk * Math.PI) * 0.35 : 0) + Math.sin(animT * 1.3) * 0.02 : -0.2 - sw * 0.5;
      if (e.view.act !== 'gather' || e.moving) ar = -sw * 0.55;
    } else if (k < 1) ar = -0.55 * (e.view.act && !e.moving ? 1 : 0) - Math.sin(k * Math.PI) * 1.2; else if (!e.moving && e.view.act) ar = -0.55; // tool held ready; it only swings on each real hit
    P.armR.rotation.x = ar;
    fishLine(e, t, P);
  } else if (!human) { model.position.z = k < 1 ? Math.sin(k * Math.PI) * 0.3 : 0; model.rotation.z = e.moving ? Math.sin(animT * 10) * 0.06 : 0; }
  if (model.userData.drive) model.userData.drive(e, t); // glTF monsters: pick the idle/walk/attack/death clip
}
const shortAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

function toggleWorldMap() {
  const m = $('mapModal'); if (!S.info || !S.minimapBase) return;
  if (m.style.display === 'block') { m.style.display = 'none'; return; }
  const me = S.myId && S.players.get(S.myId); S.mapLayer = me && me.mesh.position.z >= (S.info.underY || 1e9) ? 2 : 1;
  drawWorldMap(); m.style.display = 'block';
}
// Two layers: 1 = the surface (top 256x256), 2 = the Underworld (the 256x256 below it). Each is drawn at 2 pixels per tile.
function setMapLayer(n) { S.mapLayer = n; drawWorldMap(); }
window.setMapLayer = setMapLayer;
function drawWorldMap() {
  const U = S.info.underY || 256, layer = S.mapLayer || 1, y0 = layer === 2 ? U : 0, SZ = 256, k = 512 / SZ, tp = 4; // tp = minimap pixels per tile
  const c = $('worldmap').getContext('2d'); c.imageSmoothingEnabled = false; c.fillStyle = '#000'; c.fillRect(0, 0, 512, 512);
  c.drawImage(S.minimapBase, 0, y0 * tp, SZ * tp, SZ * tp, 0, 0, 512, 512);
  c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; const cs = S.info.cell || 64;
  const tag = (txt, x, y, col) => { const w = c.measureText(txt).width + 8; x = Math.max(w / 2 + 2, Math.min(512 - w / 2 - 2, x)); c.fillStyle = '#000a'; c.fillRect(x - w / 2, y - 8, w, 16); c.fillStyle = col; c.fillText(txt, x, y + 4); };
  if (layer === 1) {
    for (const r of S.info.regions || []) tag(r.name, (r.cell[0] + 0.5) * cs * k, (r.cell[1] + 0.5) * cs * k, '#ffd24a');
    tag('Hollowmere', 128 * k, 128 * k - 16, '#ffffff');
  } else {
    c.font = 'bold 9px sans-serif';
    (S.info.floors || []).forEach(([fx, fy], i) => tag(String(i + 1), (fx + 15) * k, (fy - U + 15) * k, '#9fb0c8'));
    c.font = 'bold 12px sans-serif';
    const rl = S.info.realm; if (rl) { tag('Rune Hub', (rl.hub.ox + rl.hub.size / 2) * k, (rl.hub.oy - U + rl.hub.size / 2) * k, '#ffffff');
      for (const r of rl.rooms) tag(r.name, (r.ox + 15.5) * k, (r.oy - U + 15.5) * k, '#ffffff'); }
  }
  // other adventurers: a cyan dot each (hover a dot to see the name)
  S.mapDots = [];
  for (const p of S.players.values()) { if (p.id === S.myId) continue; const x = p.mesh.position.x, z = p.mesh.position.z; if ((z >= U ? 2 : 1) !== layer) continue;
    const dx = x * k, dy = (z - y0) * k; c.fillStyle = '#5cf'; c.strokeStyle = '#06203a'; c.lineWidth = 1.5; c.beginPath(); c.arc(dx, dy, 4, 0, 7); c.fill(); c.stroke(); S.mapDots.push({ x: dx, y: dy, name: (p.view && p.view.name) || 'Adventurer' }); }
  questSpots().forEach((sp, i) => { if ((sp.y >= U ? 2 : 1) !== layer) return; const X = (sp.x + 0.5) * k + (i % 3) * 7 - 7, Y = (sp.y - y0 + 0.5) * k - Math.floor(i / 3) * 4; c.fillStyle = sp.col; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); if (sp.round) c.arc(X, Y, 7, 0, 6.3); else if (sp.sq) c.rect(X - 6, Y - 6, 12, 12); else { c.moveTo(X, Y - 8); c.lineTo(X + 6, Y); c.lineTo(X, Y + 8); c.lineTo(X - 6, Y); c.closePath(); } c.fill(); c.stroke(); c.fillStyle = inkFor(sp.col); c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.fillText(sp.tag, X, Y + 3); });
  const me = S.myId && S.players.get(S.myId); const px = me ? me.mesh.position.x : undefined, pz = me ? me.mesh.position.z : undefined;
  if (px !== undefined && (pz >= U ? 2 : 1) === layer) { c.fillStyle = '#fff'; c.strokeStyle = '#f00'; c.lineWidth = 2; c.beginPath(); c.arc(px * k, (pz - y0) * k, 5, 0, 7); c.fill(); c.stroke(); }
  for (const b of document.querySelectorAll('#mapLayers button')) b.classList.toggle('on', +b.dataset.l === layer);
}
function drawMinimap(focus) {
  const c = $('minimap').getContext('2d'), R = 75, span = 40, N = S.info.N; const px = focus ? focus.x : 128, pz = focus ? focus.z : 128;
  c.save(); c.clearRect(0, 0, 150, 150); c.beginPath(); c.arc(R, R, R, 0, Math.PI * 2); c.clip(); c.fillStyle = '#000'; c.fillRect(0, 0, 150, 150);
  const s = 150 / span; c.imageSmoothingEnabled = false;
  c.drawImage(S.minimapBase, (px - span / 2 + 0.5) * 4, (pz - span / 2 + 0.5) * 4, span * 4, span * 4, 0, 0, 150, 150);
  const dot = (x, z, col, r) => { c.fillStyle = col; c.beginPath(); c.arc((x - px) * s + R, (z - pz) * s + R, r, 0, 7); c.fill(); };
  for (const g of S.ground.values()) dot(g.position.x, g.position.z, '#ff0', 1.5);
  const fl0 = floorOf(px, pz); for (const m of S.monsters.values()) if (floorOf(m.mesh.position.x, m.mesh.position.z) === fl0) dot(m.mesh.position.x, m.mesh.position.z, '#f33', 2.5);
  for (const p of S.players.values()) { if (p.id === S.myId) continue; if (floorOf(p.mesh.position.x, p.mesh.position.z) !== fl0) continue; dot(p.mesh.position.x, p.mesh.position.z, '#06203a', 4.2); dot(p.mesh.position.x, p.mesh.position.z, '#5cf', 3); }
  if (focus) for (const sp of questSpots()) { let dx = (sp.x - px) * s, dz = (sp.y - pz) * s; const d = Math.hypot(dx, dz), lim = R - 7; if (d > lim) { dx = dx / d * lim; dz = dz / d * lim; } const X = R + dx, Y = R + dz; c.fillStyle = sp.col; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); if (sp.round) c.arc(X, Y, 5, 0, 6.3); else if (sp.sq) c.rect(X - 5, Y - 5, 10, 10); else { c.moveTo(X, Y - 6); c.lineTo(X + 5, Y); c.lineTo(X, Y + 6); c.lineTo(X - 5, Y); c.closePath(); } c.fill(); c.stroke(); c.fillStyle = inkFor(sp.col); c.font = 'bold 7px sans-serif'; c.textAlign = 'center'; c.fillText(sp.tag, X, Y + 2.5); }
  if (focus) { dot(px, pz, '#000', 4.2); dot(px, pz, '#fff', 3); }
  c.restore();
}
requestAnimationFrame(frame);
