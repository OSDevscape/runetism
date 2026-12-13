// gltf_art.js - drop-in glTF art for the web prototype (see README.md in this folder).
//
// Import this INSTEAD of './art.js' (client.js, bestiary.js). It re-exports everything from art.js and replaces
// makeHuman, holdTool, makeMonster, makePet, makeNpc, buildScene, makeCrop, makeFire, makeLogPile and iconUrl with
// versions that use the .glb files listed in <base>/<category>/manifest.json. Every function keeps art.js's call shape.
// Anything without a delivered model (or still loading) is drawn by art.js exactly as before, and is swapped for the
// model in place once it has loaded. So a category can be switched on (or off) on its own: see GLTF_ART below.
//
// Options (set before the module loads, e.g. <script>window.GLTF_ART = { off: ['monsters'] }</script>):
//   base     where the category folders live (default './art/': art/held/, art/world/, ...)
//   off      categories to keep procedural: 'hero', 'held', 'worn', 'monsters', 'pets', 'npcs', 'world', 'icons'
//   preload  load every listed .glb at start (default true; the files are small)
//   extra    { category: { id: entry } } added to (or overriding) the manifests
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import * as ART from './art.js?v=52';
export * from './art.js?v=52';

const CFG = { base: './art/', off: [], preload: true, extra: {}, ...(globalThis.GLTF_ART || {}) };
const CATS = ['hero', 'held', 'worn', 'monsters', 'pets', 'npcs', 'world'];
const on = (cat) => !CFG.off.includes(cat);
const MAN = {};            // category -> { id: entry }
const FILES = new Map();   // url -> { gltf, err, promise }
const STATS = { glb: {}, fallback: {} };
const mark = (kind, cat, id) => { (STATS[kind][cat] ||= new Set()).add(id); if (kind === 'glb' && STATS.fallback[cat]) STATS.fallback[cat].delete(id); };
const loader = new GLTFLoader();

// ---------------------------------------------------------------- manifests + files
function entriesOf(cat, m) {
  if (!m || typeof m !== 'object') return {};
  if (cat === 'hero') return { hero: m.hero || (m.assets && m.assets.hero) || (m.items && m.items.hero) || (m.file ? m : null) };
  return m.items || m.assets || m.entries || m[cat] || {};
}
// at most 6 downloads at once: a few hundred small files in one burst can exhaust the browser's socket buffers
let active = 0; const waiting = [];
function limited(job) {
  return new Promise((res, rej) => { waiting.push(() => { active++; job().then(res, rej).finally(() => { active--; if (waiting.length) waiting.shift()(); }); }); if (active < 6) waiting.shift()(); });
}
function loadFile(cat, file) {
  const url = CFG.base + cat + '/' + file;
  let f = FILES.get(url);
  if (!f) {
    f = { gltf: null, err: null };
    f.promise = limited(() => loader.loadAsync(url)).then((g) => { markShared(g.scene); return (f.gltf = g); }, (e) => { f.err = e; console.warn('[gltf_art] could not load', url, (e && e.message) || e); return null; });
    FILES.set(url, f);
  }
  return f;
}
// art_index.json (made by out/integration/make_index.py) lists every manifest*.json per category, since a category
// may ship more than one (monsters: manifest_beast.json + manifest_humanoid.json). Without it: <cat>/manifest.json.
let INDEX = null;
const indexReady = fetch(CFG.base + 'art_index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))
  .then((j) => { INDEX = j && j.manifests; }, () => {});
export const artReady = (async () => {
  await indexReady;
  await Promise.all(CATS.filter(on).map(async (cat) => {
    for (const f of (INDEX && INDEX[cat]) || ['manifest.json']) {
      try { const r = await fetch(CFG.base + cat + '/' + f, { cache: 'no-cache' }); if (r.ok) Object.assign((MAN[cat] ||= {}), entriesOf(cat, await r.json())); } catch (e) { /* no manifest yet: procedural */ }
    }
    if (CFG.extra[cat]) Object.assign((MAN[cat] ||= {}), CFG.extra[cat]);
    // drafts are not shipped: an entry marked status 'draft' or pointing into a wip/ folder stays on his art
    for (const k of Object.keys(MAN[cat] || {})) { const e = MAN[cat][k]; if (!e || !e.file || e.status === 'draft' || /(^|\/)wip\//.test(e.file)) delete MAN[cat][k]; }
  }));
  if (CFG.preload) await Promise.all(Object.entries(MAN).flatMap(([cat, E]) => [...new Set(Object.values(E).map((e) => e.file))].map((f) => loadFile(cat, f).promise)));
  return STATS;
})();
const entry = (cat, id) => (on(cat) && MAN[cat] && MAN[cat][id]) || null;

// A fresh, recoloured copy of one asset, or null when it is not listed / not loaded yet.
function instance(cat, id, nodeName) { // nodeName: another node of the same file (an amulet's over-armour variant)
  const e = entry(cat, id); if (!e) return null;
  const f = loadFile(cat, e.file); if (!f.gltf) return null;
  const name = nodeName || e.node || e.root || e.mesh, src = name ? f.gltf.scene.getObjectByName(name) : f.gltf.scene;
  if (!src) { console.warn('[gltf_art] no node', name, 'in', e.file); return null; }
  // a skinned model WITH its bones (monster, hero) is cloned with SkeletonUtils; a skinned piece whose bones live
  // elsewhere in its file (worn armour) keeps pointing at those bones and is re-bound to the hero by bone name
  let own = false; src.traverse((o) => { if (o.isSkinnedMesh) own = o.skeleton.bones.every((b) => { let p = b; while (p && p !== src) p = p.parent; return !!p; }); });
  const obj = own ? cloneSkinned(src) : src.clone(true);
  recolour(obj, e);
  for (const n of e.hideAtStart || (e.states && e.states.hideAtStart) || []) { const o = obj.getObjectByName(n); if (o) o.visible = false; }
  obj.userData.gltf = { cat, id, entry: e, clips: f.gltf.animations || [] };
  mark('glb', cat, id); return obj;
}
// Calls then(inst) once the asset has loaded (never, if it is not listed or fails).
function later(cat, id, then) {
  (async () => { await artReady; const e = entry(cat, id); if (!e) return; const f = loadFile(cat, e.file); await f.promise; const i = f.gltf && instance(cat, id); if (i) then(i); })();
}
// Either hands the instance over now (true) or draws the fallback and calls swap(inst) later (false).
function useAsset(cat, id, now, swap) {
  const inst = instance(cat, id); if (inst) { now(inst); return true; }
  if (!(cat in MAN) || entry(cat, id)) later(cat, id, swap); // listed (or manifest still loading): swap in when ready
  mark('fallback', cat, id); return false;
}

// ---------------------------------------------------------------- materials (recolour by role name)
const MATS = new Map();
const roleOf = (m) => String(m.name || '').replace(/\.\d+$/, '');
function recolour(obj, e) {
  const obj_ = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  const col = obj_(e.colours) || obj_(e.roles) || obj_(e.materials) || {}, em = obj_(e.emissive) || {};
  obj.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m) => mat(m, col, em)) : mat(o.material, col, em); });
}
function mat(m, col, em) {
  const r = roleOf(m), c = col[r], g = em[r], key = m.uuid + '|' + (c || '') + '|' + (g ? g.join() : '');
  let out = MATS.get(key); if (out) return out;
  out = m.clone(); out.roughness = 1; out.metalness = 0; // shading comes from the file: smooth parts carry smooth normals (smooth contract), creases are split edges
  if (c) out.color.set(c);
  if (g) { out.emissive.set(Array.isArray(g) ? g[0] : g); out.emissiveIntensity = Array.isArray(g) ? (g[1] ?? 1) : 1; }
  else if (r === 'glow' && c) { out.emissive.set(c); out.emissiveIntensity = 0.9; }
  out.needsUpdate = true; MATS.set(key, out); SHARED.add(out); return out; // cached: many models use it
}

// ---------------------------------------------------------------- disposing (shared vs owned)
// Models share most GPU resources: an instance's geometry is the loaded file's, its materials come from MATS, and
// textures ride on those materials. Those are tagged SHARED when they are made and are never freed by disposeModel.
// What a model owns (his procedural boxes and flat() materials, canvas textures, a cloned skeleton) is freed.
const SHARED = new WeakSet();
const TEX_SLOTS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap'];
function markShared(root) {
  root.traverse((o) => {
    if (o.geometry) SHARED.add(o.geometry);
    if (o.isSkinnedMesh && o.skeleton) SHARED.add(o.skeleton);
    for (const m of o.material ? [].concat(o.material) : []) { SHARED.add(m); for (const s of TEX_SLOTS) if (m[s]) SHARED.add(m[s]); }
  });
}
/** Remove a model made by makeHuman / makeMonster / makePet / makeNpc / makeCrop / makeFire / makeLogPile (or any
 *  object holding them) from the scene and free the GPU memory it owns, leaving shared, cached resources alone.
 *  Safe to call twice and on null. */
export function disposeModel(root) {
  if (!root || (root.userData && root.userData.disposed)) return;
  if (root.parent) root.parent.remove(root);
  const inTree = new Set(); root.traverse((o) => inTree.add(o));
  for (const r of LIVE) if (inTree.has(r.root)) { if (r.mixer) { r.mixer.stopAllAction(); r.mixer.uncacheRoot(r.root); } LIVE.delete(r); }
  const done = new Set(), free = (x) => { if (x && !SHARED.has(x) && !done.has(x)) { done.add(x); x.dispose(); } };
  root.traverse((o) => {
    free(o.geometry);
    if (o.isSkinnedMesh) free(o.skeleton);
    for (const m of o.material ? [].concat(o.material) : []) { if (SHARED.has(m)) continue; for (const s of TEX_SLOTS) free(m[s]); free(m); }
  });
  root.userData.disposed = true;
}
const hexStr = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);

// ---------------------------------------------------------------- one ticker for every animated model
// Mixers (tree sway, fire flicker, monster clips) and the glTF hero's limb sync run here, on their own
// requestAnimationFrame, so client.js's frame() needs no change. Models that leave the scene are dropped after 15 s.
const LIVE = new Set();
const track = (rec) => { rec.seen = performance.now(); LIVE.add(rec); return rec; };
const inScene = (o) => { while (o.parent) o = o.parent; return !!o.isScene; };
let lastT = performance.now();
(function tick() {
  requestAnimationFrame(tick);
  const t = performance.now(), dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  for (const r of LIVE) {
    if (!inScene(r.root)) { if (t - r.seen > 15000) LIVE.delete(r); continue; }
    r.seen = t; if (r.sync) r.sync(dt); if (r.mixer) r.mixer.update(dt);
  }
})();
function clipsOf(inst) {
  const mixer = new THREE.AnimationMixer(inst), acts = {};
  for (const c of inst.userData.gltf.clips) acts[c.name] = mixer.clipAction(c);
  const find = (n) => acts[n] || Object.entries(acts).find(([k]) => k.toLowerCase().endsWith(n))?.[1] || null;
  return { mixer, acts, find };
}
// World assets: loop every clip the manifest lists (sway, flicker, jump) under `root` (the object holding the nodes).
function loopClips(inst, root) {
  const names = Object.keys((inst.userData.gltf.entry || {}).clips || {}); if (!names.length) return;
  const mixer = new THREE.AnimationMixer(root);
  for (const c of inst.userData.gltf.clips) if (names.includes(c.name)) mixer.clipAction(c).play();
  mixer.update(Math.random() * 3); track({ root, mixer });
}

// ---------------------------------------------------------------- poses, read from art.js itself
// art.js keeps its hand poses private; ask its own makeHuman/holdTool for them so nothing is copied.
const POSES = {};
function poseFor(kind) {
  if (POSES[kind]) return POSES[kind];
  const probe = { sword: 'bronze_sword', staff: 'staff_air', bow: 'shortbow' }[kind];
  return (POSES[kind] = ART.makeHuman({ mainhand: probe }, ART.lookFor('x')).userData.parts.weaponPose);
}
const toolCache = {};
function hisTool(id) { // his tool group for `id` (geometry + userData.pose / tip), built by his own holdTool
  const d = ART.makeHuman({ mainhand: 'bronze_sword' }, ART.lookFor('x')); ART.holdTool(d, id);
  const t = d.userData.parts.toolG; if (t) t.parent.remove(t); return t;
}
const toolPose = (id) => (toolCache[id] ||= hisTool(id).userData.pose);
const applyPose = (hand, p) => { hand.rotation.set(p.rx, 0, p.rz); hand.position.set(p.x, p.y, p.z); }; // same as art.js
const HELD_POSE = { staff: 'staff', battlestaff: 'staff', archstaff: 'staff', stormstaff: 'staff', starstaff: 'staff', shortbow: 'bow', longbow: 'bow' };
const weaponPoseOf = (inst) => poseFor(HELD_POSE[inst.userData.gltf.entry.node] || 'sword');

// ---------------------------------------------------------------- humans
const WORN_SLOTS = ['head', 'body', 'legs', 'hands', 'feet', 'back', 'neck', 'ring'];
export function makeHuman(equip, look) {
  const eq = equip || {};
  const hero = gltfHuman(eq, look); if (hero) return hero;
  const g = ART.makeHuman(equip, look), P = g.userData.parts;
  // held gear on his body: the model goes into his weapon group / offhand spot, his pose code is untouched
  if (eq.mainhand) useAsset('held', eq.mainhand, (i) => putWeapon(P, i), (i) => putWeapon(P, i));
  if (eq.offhand) useAsset('held', eq.offhand, (i) => putShield(g, i), (i) => putShield(g, i));
  if (eq.ammo) useAsset('held', eq.ammo, (i) => putQuiver(g, i), (i) => putQuiver(g, i));
  return g;
}
function putWeapon(P, inst) {
  P.weapon.clear(); P.weapon.add(inst); P.weaponPose = weaponPoseOf(inst);
  if (!P.holding) applyPose(P.hand, P.weaponPose);
}
function putShield(g, inst) { // his shield: a disc at (-0.46, 0.85, 0.12) facing forward; hide it, put the model there
  for (const c of g.children) if (c.isMesh && Math.abs(c.position.x + 0.46) < 0.01 && Math.abs(c.position.y - 0.85) < 0.01) c.visible = false;
  const s = new THREE.Group(); s.position.set(-0.46, 0.85, 0.06); s.add(inst); g.add(s);
}
function putQuiver(g, inst) { const q = new THREE.Group(); q.position.set(0.1, 0.92, -0.16); q.rotation.z = -0.35; q.add(inst); g.add(q); }

// Tools in hand while gathering. Same call as art.js; the tool model replaces his tool geometry, his pose stays.
export function holdTool(model, id) {
  const P = model && model.userData.parts; if (!P) return;
  if (model.userData.gltfHero) return heroHoldTool(model, P, id);
  ART.holdTool(model, id); if (!id || !P.toolG) return;
  const tg = P.toolG, put = (inst) => {
    if (P.toolG !== tg) return; // changed meanwhile
    tg.clear(); tg.scale.setScalar(1); tg.position.set(0, 0, 0); tg.add(inst);
    const tip = inst.userData.gltf.entry.tip; if (tip) tg.userData.tip = tip; else delete tg.userData.tip;
  };
  useAsset('held', id, put, put);
}

// --- the glTF hero (used once out/hero has a manifest; until then makeHuman above draws his body) ---
// Body parts his animateEnt swings (parts.legL/legR/armL/armR .rotation.x) are plain proxy objects; the ticker turns
// each matching bone by the same angle about the character's X axis, so his walk/swing/fishing motion drives the rig.
const LIMB = { legL: 'thigh_L', legR: 'thigh_R', armL: 'upperarm_L', armR: 'upperarm_R' };
function gltfHuman(eq, look) {
  if (!entry('hero', 'hero')) return null;
  // slot rules (worn README, coordinator 2026-12-06/07): a ring is hidden under anything in the hands slot; an amulet worn over
  // a body item shows that body family's over-armour mesh (manifest items[amulet].over[family]) so it rides outside the collar
  // (coordinator 2026-12-07) a cape is not drawn while a quiver is worn in the ammo slot: both hang on the back and
  // crossed by up to 418 mm; the quiver wins because the arrows over the shoulder are what make the archer read
  const quiver = eq.ammo && entry('held', eq.ammo) && entry('held', eq.ammo).file === 'quivers.glb';
  const worn = WORN_SLOTS.filter((s) => eq[s] && !(s === 'ring' && eq.hands) && !(s === 'back' && quiver));
  const bodyFam = eq.body && entry('worn', eq.body) ? entry('worn', eq.body).family : null;
  // all-or-nothing per player: a worn item without a model would leave a hole, so then the whole player stays procedural
  if (worn.some((s) => !instanceReady('worn', eq[s]))) { mark('fallback', 'hero', 'hero'); return null; }
  const inst = instance('hero', 'hero'); if (!inst) return null;
  const L = look || ART.lookFor('x');
  recolour(inst, { colours: { skin: hexStr(L.skin), hair: hexStr(L.hair), eyes: hexStr(L.eye ?? 0x1a1410), shirt: hexStr(L.shirt), pants: hexStr(L.pants), shoes: hexStr(L.shoes ?? 0x3a2a1c) } });
  const bones = {}; inst.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  inst.updateMatrixWorld(true);
  // hair: nodes hair_<style index>[_name]; all hidden under a helmet
  inst.traverse((o) => { const m = /^hair_(\d+)(_|$)/.exec(o.name); if (m) o.visible = !eq.head && +m[1] === (L.hairStyle | 0); }); // hair_02_long = his style 2
  const hidden = new Set();
  for (const s of worn) {
    const e0 = entry('worn', eq[s]), over = s === 'neck' && bodyFam && e0 && e0.over ? e0.over[bodyFam] : null;
    const w = (over && instance('worn', eq[s], over)) || instance('worn', eq[s]), we = w.userData.gltf.entry;
    for (const h of we.hides || we.covers || []) hidden.add(h).add('body_' + h); // RIG FINAL: group 'torso' = mesh body_torso
    if (we.attach && bones[we.attach]) { bones[we.attach].add(w); continue; }
    const meshes = []; w.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
    for (const m of meshes) { m.bind(new THREE.Skeleton(m.skeleton.bones.map((b) => bones[b.name] || b), m.skeleton.boneInverses), m.bindMatrix); m.frustumCulled = false; inst.add(m); }
    if (!meshes.length) inst.add(w);
  }
  // covers name hero body-part nodes (the hero lane's hide groups); bones share some names ('hips') and are never hidden
  inst.traverse((o) => { if (hidden.has(o.name) && !o.isBone) o.visible = false; });
  const parts = {}, rest = {}, axis = {}, q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  for (const [k, bn] of Object.entries(LIMB)) {
    const b = bones[bn]; parts[k] = new THREE.Object3D(); if (!b) continue;
    rest[k] = b.quaternion.clone(); axis[k] = X.clone().applyQuaternion(b.parent.getWorldQuaternion(q).invert());
  }
  // hand: a grip lined up with the character at rest, under the main-hand attach bone; his poses turn it
  const ab = bones.attach_mainhand || bones.hand_R, grip = new THREE.Group(); grip.quaternion.copy(ab.getWorldQuaternion(q).invert()); ab.add(grip);
  const hand = new THREE.Group(); grip.add(hand); parts.hand = hand;
  const wg = new THREE.Group(); hand.add(wg); parts.weapon = wg; parts.weaponPose = poseFor('sword');
  if (eq.mainhand) {
    const w = instance('held', eq.mainhand);
    if (w) { wg.add(w); parts.weaponPose = weaponPoseOf(w); }
    else { const his = ART.makeHuman({ mainhand: eq.mainhand }, L).userData.parts; wg.add(...his.weapon.children); parts.weaponPose = his.weaponPose; }
  }
  hand.rotation.set(parts.weaponPose.rx, 0, parts.weaponPose.rz);
  for (const [slot, bn] of [['offhand', 'attach_offhand'], ['ammo', 'attach_back']]) {
    if (!eq[slot] || !bones[bn]) continue; const w = instance('held', eq[slot]); if (!w) continue;
    const gr = new THREE.Group(); gr.quaternion.copy(bones[bn].getWorldQuaternion(q).invert()); gr.add(w); bones[bn].add(gr);
    // a quiver sits against whatever torso is worn (held manifest items[id].seat[<body family>|none], metres forward)
    const seat = slot === 'ammo' && entry('held', eq[slot]) && entry('held', eq[slot]).seat;
    if (seat) w.position.z += seat[bodyFam || 'none'] ?? seat.none;
  }
  const g = new THREE.Group(); g.add(inst); g.scale.setScalar(0.92); g.userData.parts = parts; g.userData.gltfHero = true;
  track({ root: g, sync: () => { for (const k in rest) bones[LIMB[k]].quaternion.copy(rest[k]).premultiply(q.setFromAxisAngle(axis[k], parts[k].rotation.x)); } });
  return g;
}
function instanceReady(cat, id) { const e = entry(cat, id); if (!e) return false; const f = loadFile(cat, e.file); return !!f.gltf; }
function heroHoldTool(model, P, id) {
  if ((P.holding || null) === (id || null)) return; P.holding = id || null;
  if (P.toolG) { P.hand.remove(P.toolG); P.toolG = null; }
  const pose = id ? toolPose(id) : P.weaponPose;
  P.weapon.visible = !id; P.hand.rotation.set(pose.rx, 0, pose.rz);
  if (!id) return;
  const tg = new THREE.Group(); tg.userData.pose = pose; P.toolG = tg; P.hand.add(tg);
  const inst = instance('held', id);
  if (inst) { tg.add(inst); if (inst.userData.gltf.entry.tip) tg.userData.tip = inst.userData.gltf.entry.tip; }
  else { const his = hisTool(id); tg.add(his); if (his.userData.tip) tg.userData.tip = his.userData.tip.map((v, i) => v * his.scale.getComponent(i) + his.position.getComponent(i)); }
}

// ---------------------------------------------------------------- monsters, pets, NPCs
// Holder group: his model now, the glTF model swapped in when it loads. Animation state comes from
// holder.userData.drive(e, t), one line at the end of client.js animateEnt (see the patch); without it the
// model just plays its idle clip.
function holder(fallback) { const h = new THREE.Group(); h.add(fallback); return h; }
function swapInto(h, inst) { h.clear(); h.add(inst); }
function rigMonster(h, inst, scale) {
  inst.scale.multiplyScalar(scale || 1);
  const { mixer, find } = clipsOf(inst); let cur = null, swing = 0, dead = false;
  const play = (n, once) => {
    const a = find(n); if (!a || (a === cur && !once)) return !!a;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!once; a.fadeIn(0.12).play();
    if (cur && cur !== a) cur.fadeOut(0.12); cur = a; return true;
  };
  play('idle'); mixer.update(Math.random());
  h.userData.drive = (e, t) => {
    if (h.children[0] !== inst) return;
    h.rotation.z = 0; // the clip walks; his body wobble is for the box models
    if (e.view && e.view.hp <= 0) { if (!dead) { dead = true; play('death', true); } return; }
    dead = false;
    if (e.swing && e.swing !== swing && t - e.swing < 600) { swing = e.swing; play('attack', true); return; }
    if (cur && cur.loop === THREE.LoopOnce && cur.isRunning()) return; // let attack/hurt finish
    play(e.moving ? 'walk' : 'idle') || play('idle');
  };
  track({ root: h, mixer });
}
export function makeMonster(id) {
  let h; const put = (inst) => { const e = inst.userData.gltf.entry; swapInto(h, inst); rigMonster(h, inst, e.scale); };
  h = holder(new THREE.Group());
  if (!useAsset('monsters', id, put, put)) swapInto(h, ART.makeMonster(id));
  return h;
}
export function makePet(id, monster) {
  if (entry('pets', id) || !(monster && entry('monsters', monster))) {
    let h; const put = (inst) => { swapInto(h, inst); rigMonster(h, inst, inst.userData.gltf.entry.scale); };
    h = holder(new THREE.Group()); if (!useAsset('pets', id, put, put)) swapInto(h, ART.makePet(id, monster)); return h;
  }
  const g = new THREE.Group(); g.add(makeMonster(monster)); g.scale.setScalar(0.32); return g; // his rule: a monster pet is the monster at 0.32
}
// NPC models are authored at his pre-scale size with look.scale already baked in, so only his 0.92 applies
function npcHolder(inst) { const g = new THREE.Group(); g.scale.setScalar(0.92 * ((inst.userData.gltf.entry.scale) || 1)); g.add(inst); idleClip(inst, g); return g; }
export function makeNpc(def) {
  let h; const put = (inst) => swapInto(h, npcHolder(inst));
  h = holder(new THREE.Group()); if (!useAsset('npcs', def.id, put, put)) swapInto(h, ART.makeNpc(def)); return h;
}
function idleClip(inst, root) { const { mixer, find } = clipsOf(inst); const a = find('idle'); if (!a) return; a.play(); mixer.update(Math.random() * 2); track({ root, mixer }); }

// ---------------------------------------------------------------- world: nodes, stations, NPC spots, crops, fire
const LEAF_GONE = [[], [4], [4, 1], [4, 1, 2, 3]]; // his tree rule (art.js setWear), by leaf index
export function buildScene(info, scene) {
  const before = new Set(scene.children);
  const W = ART.buildScene(info, scene);
  const defOf = new Map((info.nodes || []).map((n) => [n.id, n.def]));
  for (const [nid, n] of W.nodeMesh) { const d = defOf.get(nid); if (d) useAsset('world', d, (i) => upgradeNode(n, i), (i) => upgradeNode(n, i)); }
  for (const g of scene.children) {
    if (before.has(g)) continue; const p = g.userData.pick; if (!p) continue;
    if (p.kind === 'station') useAsset('world', p.station, (i) => upgradeProp(g, i), (i) => upgradeProp(g, i));
    else if (p.kind === 'shop') { // the shopkeeper inside his stall is a plain makeHuman; the NPC lane's 'shop' model replaces it
      const keeper = g.children.find((c) => c.userData && c.userData.parts); const put = (inst) => { if (!keeper || !keeper.parent) return; const w = npcHolder(inst); w.position.copy(keeper.position); w.rotation.copy(keeper.rotation); g.remove(keeper); g.add(w); };
      useAsset('npcs', 'shop', put, put);
    } else if (p.kind === 'npc') { const def = (info.npcs || []).find((x) => x.id === p.id); if (def) { g.clear(); g.add(makeNpc(def)); } } // his model until the NPC's .glb is in
  }
  townUpgrade(info, scene, before, W);
  townGround(info, scene, W);
  return W;
}

// ---------------------------------------------------------------- town (fg-town): guild houses, chests, stall, doors, farm plots, guild decor
// Each swap keeps what the game hangs on the group (pick data, labels, canvas sign, crop holder, lock, keeper) and replaces only his drawn boxes.
const isBoxMesh = (c) => c.isMesh && c.geometry && c.geometry.type === 'BoxGeometry';
function townUpgrade(info, scene, before, W) {
  const fresh = scene.children.filter((c) => !before.has(c));
  const shopLabel = (W.labels || []).find((l) => l.key === 'npc:shop'); if (shopLabel) shopLabel.h = 2.35; // his 2.7 floats ~0.6 above the keeper's head (and over the awning)
  const key = (x, z) => x.toFixed(2) + ',' + z.toFixed(2);
  const at = new Map(fresh.map((g) => [key(g.position.x, g.position.z), g]));
  for (const gb of info.guilds || []) { // the four guild houses: a Group at the house centre, no pick data
    const [x0, y0, x1, y1] = gb.house, g = at.get(key((x0 + x1) / 2, (y0 + y1) / 2)); if (!g || g.userData.pick) continue;
    const swap = (i) => swapHouse(g, i, gb); useAsset('world', 'guild_house', swap, swap);
  }
  for (const g of fresh) {
    const p = g.userData.pick; if (!p) continue;
    if (p.kind === 'chest') { const put = (i) => { g.clear(); g.add(i); }; useAsset('world', p.which === 'community' ? 'chest_community' : 'chest_storage', put, put); }
    else if (p.kind === 'shop') { const put = (i) => swapStall(g, i); useAsset('world', 'market_stall', put, put); }
    else if (p.door) {
      const pr = (info.props || []).find((q) => q.id === p.id), face = pr && pr.face, out = face === 'e' || face === 'w', sg = face === 'e' ? 1 : face === 'w' ? -1 : 0;
      const put = (i) => { g.clear(); if (out) { i.rotation.y = sg * Math.PI / 2; i.position.set(sg * 0.52, 0, 0); } else i.position.set(0, 0, 0.55); g.add(i); };
      useAsset('world', out ? 'door_out' : 'door_in', put, put);
    }
  }
  for (const pl of W.plots || []) { // farm plots: the bed is the model; the crop holder and the lock stay his
    if (!pl) continue; const put = (i) => { for (const c of [...pl.g.children]) if (c !== pl.cropHolder && c !== pl.lock) pl.g.remove(c); pl.g.add(i); townPlots = true; pl.cropHolder.traverse((o) => { if (o.name === 'soil') o.visible = false; }); };
    useAsset('world', 'farm_plot', put, put);
  }
  townRugs(info, fresh);
  (async () => { // guild decor + spiral stairs: group at the prop's tile; his boxes go, a canvas icon plane (banner) stays
    await artReady;
    for (const p of info.props || []) {
      let id = null;
      if (p.kind === 'decor') id = 'decor_' + p.style;
      else if (p.kind === 'stairs' && p.style === 'spiral') { const o = p.opts || {}; id = o.up && o.down ? 'stairs_spiral_both' : o.up ? 'stairs_spiral_up' : 'stairs_spiral_down'; }
      if (!id || !entry('world', id)) continue;
      const g = at.get(key(p.x, p.y)); if (!g) continue;
      const stairs = p.kind === 'stairs';
      const put = (i) => {
        for (const c of [...g.children]) if (!(c.isMesh && c.geometry && c.geometry.type === 'PlaneGeometry')) g.remove(c); g.add(i);
        if (stairs && W && W.terrainY) { // the floor here is lumpy terrain, and the curb is flat: stand it on the LOWEST ground under its ring so no side hangs in the air (the high side sinks into the floor)
          let lo = Infinity; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; lo = Math.min(lo, W.terrainY(p.x + Math.cos(a) * 1.05, p.y + Math.sin(a) * 1.05)); }
          lo = Math.min(lo, W.terrainY(p.x, p.y)); g.position.y = lo - 0.03;
        }
        if (stairs && p.opts && p.opts.up) { // the steps wind up round the post: each one gets a stone block under it down to the floor, so the stair stands on the ground and does not hang from the post
          const stone = new THREE.MeshStandardMaterial({ color: 0x6f6252, roughness: 1, flatShading: true }), stone2 = new THREE.MeshStandardMaterial({ color: 0x9a8a74, roughness: 1, flatShading: true });
          for (let k = 0; k < 12; k++) {
            const a = k * 0.62, top = 0.55 + k * 0.24 - 0.05, blk = new THREE.Mesh(new THREE.BoxGeometry(0.6, top + 0.1, 0.3), k % 2 ? stone : stone2);
            blk.position.set(Math.cos(a) * 0.42, (top - 0.1) / 2, Math.sin(a) * 0.42); blk.rotation.y = -a; g.add(blk);
          }
        }
      };
      useAsset('world', id, put, put);
    }
  })();
}
// Ground detail: instanced tufts, flowers, pebbles and cobbles over the plaza (the terrain mesh and its tile colours are untouched).
function townGround(info, scene, W) {
  (async () => {
    await artReady; const ids = ['scatter_tuft', 'scatter_flower_pink', 'scatter_flower_yellow', 'scatter_pebble', 'scatter_cobble'];
    if (!ids.every((id) => entry('world', id))) return;
    const N = info.N, rows = info.rows, S = info.safe || { x0: 22, y0: 24, x1: 42, y1: 40 }, M = 3;
    let seed = 20261207; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? '#' : rows[y][x]);
    const list = Object.fromEntries(ids.map((i) => [i, []]));
    const d = new THREE.Object3D();
    const put = (id, x, z, sc, spin, tilt = 0) => { d.position.set(x, W.terrainY(x, z), z); d.rotation.set(tilt, spin, 0); d.scale.setScalar(sc); d.updateMatrix(); list[id].push(d.matrix.clone()); };
    for (let y = S.y0 - M; y <= S.y1 + M; y++) for (let x = S.x0 - M; x <= S.x1 + M; x++) {
      const t = at(x, y); if (W.blocked[y * N + x]) continue;
      const jx = () => x + (rnd() - 0.5) * 0.9, jz = () => y + (rnd() - 0.5) * 0.9;
      if (t === '.') {
        for (let k = 0; k < 2; k++) if (rnd() < 0.55) put('scatter_tuft', jx(), jz(), 0.8 + rnd() * 0.7, rnd() * 6.28, (rnd() - 0.5) * 0.2);
        if (rnd() < 0.08) put(rnd() < 0.5 ? 'scatter_flower_pink' : 'scatter_flower_yellow', jx(), jz(), 0.9 + rnd() * 0.5, rnd() * 6.28);
        if (rnd() < 0.04) put('scatter_pebble', jx(), jz(), 0.7 + rnd() * 0.8, rnd() * 6.28);
      } else if (t === ',') {
        const edge = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((q) => q === '.');
        if (rnd() < 0.5) put('scatter_pebble', jx(), jz(), 0.5 + rnd() * 0.7, rnd() * 6.28);
        if (rnd() < 0.35) put('scatter_cobble', jx(), jz(), 0.7 + rnd() * 0.6, rnd() * 6.28);
        if (edge && rnd() < 0.6) put('scatter_pebble', jx(), jz(), 0.9 + rnd() * 0.6, rnd() * 6.28);
      }
    }
    for (const id of ids) {
      const inst = instance('world', id), L = list[id]; if (!inst || !L.length) continue;
      inst.updateMatrixWorld(true);
      inst.traverse((o) => {
        if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, L.length), base = o.matrixWorld.clone();
        L.forEach((m, k) => im.setMatrixAt(k, m.clone().multiply(base))); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; scene.add(im);
      });
    }
  })();
}
function swapHouse(g, inst, gb) {
  const sign = g.children.find((c) => c.isMesh && c.geometry && c.geometry.type === 'PlaneGeometry'), body = g.children.find(isBoxMesh);
  for (const c of [...g.children]) if (c !== sign && c !== body) g.remove(c);
  if (body) body.visible = false; // stays in the scene: the camera-collision ray still hits it
  if (gb.door.face === 'w') inst.scale.x = -1; // west door: MIRROR the east model (turning it 180 deg would swing the off-centre door and sign to the other side of the wall)
  g.add(inst);
}

// Guild rugs: guilds.js paints each rug as floor tiles (outer rect 6 x 7, inner rect 4 x 5, chars from TILE_COL), which the terrain smears
// through vertex colours. A real rug model is laid over those tiles, keyed off the tile chars (his guilds.js and art.js stay untouched); its
// vertices are lifted onto the terrain under them, and border/field are recoloured from the tile colours read out of art.js.
let tileCols = null;
function loadTileCols() {
  if (!tileCols) tileCols = fetch(new URL('./art.js', import.meta.url)).then((r) => r.text()).then((t) => {
    const m = /const TILE_COL = \{([^}]*)\}/.exec(t), out = {}; if (m) for (const k of m[1].matchAll(/(?:'(.)'|(\w)):\s*0x([0-9a-fA-F]{6})/g)) out[k[1] || k[2]] = parseInt(k[3], 16);
    return out;
  }).catch(() => ({}));
  return tileCols;
}
function rugRects(rows, f) {
  const xs = [], ys = [];
  for (let y = f.oy + 1; y < f.oy + f.h - 1; y++) for (let x = f.ox + 1; x < f.ox + f.w - 1; x++) if (rows[y][x] !== 'g') { xs.push(x); ys.push(y); }
  if (!xs.length) return null;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 - x0 !== 5 || y1 - y0 !== 6 || xs.length !== 42) return null; // only the 6 x 7 rug this game draws; anything else keeps his tiles
  const oc = rows[y0][x0], ix = [], iy = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (rows[y][x] !== oc) { ix.push(x); iy.push(y); }
  if (Math.min(...ix) !== x0 + 1 || Math.max(...ix) !== x1 - 1 || Math.min(...iy) !== y0 + 1 || Math.max(...iy) !== y1 - 1 || ix.length !== 20) return null;
  return { cx: (x0 + x1) / 2, cz: (y0 + y1) / 2, outer: oc, inner: rows[y0 + 1][x0 + 1] };
}
function townRugs(info, fresh) {
  const terr = fresh.filter((c) => c.isMesh && c.geometry && c.geometry.attributes.position).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
  if (!terr || !info.rows || !info.N) return;
  const P = terr.geometry.attributes.position, N = info.N, V = N + 1, rows = info.rows;
  const hAt = (x, z) => { // bilinear over his vertex grid (vertex (i, j) sits at world (i - 0.5, j - 0.5))
    const u = Math.max(0, Math.min(N - 1e-6, x + 0.5)), v = Math.max(0, Math.min(N - 1e-6, z + 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const g = (ii, jj) => P.getY(jj * V + ii);
    return g(i, j) * (1 - a) * (1 - b) + g(i + 1, j) * a * (1 - b) + g(i, j + 1) * (1 - a) * b + g(i + 1, j + 1) * a * b;
  };
  const jobs = [];
  for (const gb of info.guilds || []) for (const f of Object.values(gb.floors || {})) { const r = rugRects(rows, f); if (r) jobs.push(r); }
  if (!jobs.length) return;
  Promise.all([artReady, loadTileCols()]).then(([, cols]) => {
    for (const r of jobs) {
      const put = (inst) => {
        const g = new THREE.Group(); g.position.set(r.cx, 0, r.cz); g.add(inst);
        const bc = new THREE.Color(cols[r.outer] ?? 0x5a1a10), fc = new THREE.Color(cols[r.inner] ?? 0xa8322c);
        const paint = { border: bc, field: fc, weave_a: fc.clone().lerp(new THREE.Color(0xe8d9a8), 0.5), weave_b: bc.clone().lerp(new THREE.Color(0x000000), 0.45), weave_c: bc.clone().lerp(new THREE.Color(0xe8d9a8), 0.4) };
        inst.traverse((o) => {
          if (!o.isMesh) return;
          const pos = (o.geometry = o.geometry.clone()).attributes.position;
          for (let k = 0; k < pos.count; k++) pos.setY(k, pos.getY(k) + hAt(r.cx + pos.getX(k), r.cz + pos.getZ(k)) - 0.03); // the model is already 0.06 thick: this leaves the rug top 0.03 over the floor, so feet do not sink in
          pos.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox();
          const cl = (m) => { const c = m.clone(), role = roleOf(m); if (paint[role]) c.color.copy(paint[role]); return c; };
          o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material);
        });
        scene_add(g);
      };
      useAsset('world', 'guild_rug', put, put);
    }
  });
  function scene_add(g) { terr.parent.add(g); }
}
function swapStall(g, inst) { // his counter/awning/goods boxes go; the keeper (a group) and the quest marker sprite stay
  for (const c of [...g.children]) if (isBoxMesh(c)) g.remove(c);
  g.add(inst);
}
function upgradeProp(g, inst) { g.clear(); g.add(inst); loopClips(inst, inst); }
function upgradeNode(n, inst) {
  const live = inst.getObjectByName('live'), dead = inst.getObjectByName('dead');
  n.live.clear(); n.dead.clear();
  // the model's live/dead go into his live/dead groups (client.js shows/hides those); anything else (a rim) into g
  const rest = inst.children.filter((c) => c !== live && c !== dead);
  if (live) { live.visible = true; n.live.add(live); } if (dead) { dead.visible = true; n.dead.add(dead); }
  for (const c of rest) n.g.add(c);
  const e = inst.userData.gltf.entry, find = (nm) => n.g.getObjectByName(nm);
  const wear = (e.wear || []).map(find).filter(Boolean), leaves = (e.leaves || []).map(find).filter(Boolean);
  n.setWear = (st) => { wear.forEach((o, k) => { o.visible = st > k; }); const gone = LEAF_GONE[st] || []; leaves.forEach((o, k) => { o.visible = !gone.includes(k); }); };
  n.live.userData.spot = find('ring') || null;
  if (Object.keys(e.clips || {}).length) { const holderInst = { userData: inst.userData }; loopClips(holderInst, n.g); }
}
let townPlots = false;
function hideCropSoil(root) { const o = root.getObjectByName('soil'); if (o) o.visible = false; }
export function makeCrop(crop, p, ripe) {
  const id = 'crop_' + crop, stage = (inst) => {
    const st = ripe ? 'ripe' : p < 0.4 ? 'stage_1' : p < 0.75 ? 'stage_2' : 'stage_3';
    for (const s of inst.userData.gltf.entry.stages || ['stage_1', 'stage_2', 'stage_3', 'ripe']) { const o = inst.getObjectByName(s); if (o) o.visible = s === st; }
    if (townPlots) hideCropSoil(inst); // the town's farm_plot supplies the earth; the crop's own soil mound would lie across its ridges
    return inst;
  };
  const h = holder(new THREE.Group()); h.position.y = 0.1;
  if (!useAsset('world', id, (i) => swapInto(h, stage(i)), (i) => swapInto(h, stage(i)))) { const f = ART.makeCrop(crop, p, ripe); f.position.y = 0; swapInto(h, f); }
  return h;
}
export function makeFire() {
  const h = holder(new THREE.Group()), put = (i) => { swapInto(h, i); h.userData.flames = []; loopClips(i, i); };
  if (!useAsset('world', 'fire', put, put)) { const f = ART.makeFire(); h.userData.flames = f.userData.flames; swapInto(h, f); }
  return h;
}
export function makeLogPile() {
  const h = holder(new THREE.Group()), put = (i) => swapInto(h, i);
  if (!useAsset('world', 'log_pile', put, put)) swapInto(h, ART.makeLogPile());
  return h;
}

// ---------------------------------------------------------------- icons + card art (out/icons, out/cards)
// Rendered from the models by the icon lane (out/icons/manifest.json). iconUrl(id) returns the 24x24 PNG (same size and
// pixelated drawing as art.js's canvas icons) when one exists, else his drawn icon. cardArtUrl(card, v) returns the card
// portrait for a trading card (v 'a' = the alt-art pose), or null so his cardArt() draws it as before.
// Two files, merged: manifest.json (item icons + item cards) and manifest_creatures.json (monster/pet/npc cards), so the
// item set can ship while the creature cards are still changing. Either may be missing.
let ICONS = null;
const getJson = (f) => fetch(CFG.base + 'icons/' + f, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null), () => null);
// The creature list is fetched only when the index names creature manifests (an index with monsters/pets/npcs all []
// means none ship, so asking would only log a 404); with no index at all it is tried.
const wantCreatures = () => !INDEX || ['monsters', 'pets', 'npcs'].some((c) => INDEX[c] && INDEX[c].length);
const iconsReady = on('icons') ? indexReady.then(() => Promise.all([getJson('manifest.json'), wantCreatures() ? getJson('manifest_creatures.json') : null])).then(([a, b]) => {
  if (a || b) ICONS = { icons: { ...(a && a.icons) }, cards: { ...(a && a.cards), ...(b && b.cards) } };
}) : Promise.resolve();
// 128px renders (art/icons128/manifest128.json, from the icon lane's scratch re-render) win over the 24px ones; ids without one fall back to the
// 24px render or his drawn sprite. A fallback data: URL is turned into a blob: URL (synchronously) so the stylesheet can keep drawing those few
// pixel icons with hard edges while the 128px ones scale smoothly: [style*="blob:"] { image-rendering: pixelated }.
let ICONS128 = null;
const BLOB = new Map();
function pixelBlob(u) {
  if (!u || !u.startsWith('data:image/png;base64,')) return u;
  let b = BLOB.get(u); if (b) return b;
  try { const bin = atob(u.slice(22)), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); b = URL.createObjectURL(new Blob([a], { type: 'image/png' })); } catch (e) { b = u; }
  BLOB.set(u, b); return b;
}
const icons128P = Promise.all(['manifest128.json', 'manifest128_extra.json'].map((f) => fetch(CFG.base + 'icons128/' + f, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null), () => null).catch(() => null)))
  .then((ms) => { for (const m of ms) if (m && m.icons) ICONS128 = { ...(ICONS128 || {}), ...m.icons }; }); // _extra = the ids a second lane renders (same size and look)
export function iconUrl(id) {
  const g = ICONS128 && ICONS128[id]; if (g) return CFG.base + g;
  const f = ICONS && ICONS.icons && ICONS.icons[id];
  return f ? CFG.base + f : pixelBlob(ART.iconUrl(id));
}
export function cardArtUrl(c, v) {
  if (!ICONS || !ICONS.cards || !c) return null;
  // card ids are 'pet:<pet id>' for both skill pets and monster pets (mp_<monster>); a monster pet without its own
  // portrait falls back to the monster's
  const keys = c.k === 'item' ? ['item:' + c.ref] : c.k === 'monster' ? ['monster:' + c.ref] : c.k === 'npc' ? ['npc:' + c.ref]
    : c.k === 'pet' ? ['pet:' + String(c.id).replace(/^pet[:_]/, ''), c.mp ? 'monster:' + c.ref : ''] : [];
  const e = keys.map((k) => ICONS.cards[k]).find(Boolean); if (!e) return null;
  return CFG.base + (v === 'a' && e.alt ? e.alt : e.normal);
}

// Which ids are drawn from .glb and which fell back to art.js (for the harness and for debugging in the console).
export const gltfArtStatus = () => ({ manifests: Object.fromEntries(Object.entries(MAN).map(([c, E]) => [c, Object.keys(E).length])),
  glb: Object.fromEntries(Object.entries(STATS.glb).map(([c, s]) => [c, [...s]])), fallback: Object.fromEntries(Object.entries(STATS.fallback).map(([c, s]) => [c, [...s]])),
  failedFiles: [...FILES].filter(([, f]) => f.err).map(([u]) => u), ticking: LIVE.size });
export const whenArtReady = () => Promise.all([artReady, iconsReady, icons128P]);
globalThis.gltfArtStatus = gltfArtStatus;
