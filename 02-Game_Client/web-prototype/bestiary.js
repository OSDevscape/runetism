// The Bestiary: a book listing every monster. Monsters you have killed show their picture, stats, strengths and weaknesses;
// the rest show a big question mark and a blank entry.
import * as THREE from 'three';
import { makeMonster, makePet, iconUrl } from './art.js?v=46';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let R = null, scene = null, cam = null; const pics = new Map();
function pic(id) {
  if (pics.has(id)) return pics.get(id);
  let u = '';
  try {
    if (!R) { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(200, 200, false); scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff4e0, 0x55603f, 1.4)); const d = new THREE.DirectionalLight(0xfff0d0, 1.1); d.position.set(2, 4, 3); scene.add(d); cam = new THREE.PerspectiveCamera(34, 1, 0.1, 80); }
    const g = makeMonster(id); scene.add(g); const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z, 0.6);
    cam.position.set(c.x + r * 0.8, c.y + r * 0.4, c.z + r * 1.35); cam.lookAt(c); R.render(scene, cam); scene.remove(g); u = R.domElement.toDataURL();
  } catch { u = ''; }
  pics.set(id, u); return u;
}
// strengths / weaknesses: how the monster compares with others of a similar level
function traits(m, all) {
  const near = all.filter((o) => o.id !== m.id && Math.abs(o.level - m.level) <= 10); if (!near.length) return { strong: [], weak: [] };
  const rank = (key, dir = 1) => near.filter((o) => (o[key] - m[key]) * dir < 0).length / near.length; // share of neighbours that m beats
  const rows = [['hp', 'Lots of hitpoints', 'Few hitpoints', 1], ['defence', 'Tough defence', 'Easy to hit', 1], ['attack', 'Accurate attacker', 'Clumsy attacker', 1], ['maxHit', 'Hits hard', 'Hits softly', 1], ['speed', 'Slow to strike', 'Strikes fast', -1]];
  const strong = [], weak = [];
  for (const [k, hi, lo, dir] of rows) { const r = rank(k, dir === 1 ? 1 : -1); if (r >= 0.72) strong.push(hi); else if (r <= 0.28) weak.push(lo); }
  if (m.aggressive) strong.push('Attacks on sight'); else weak.push('Passive until attacked');
  if (m.respawnTicks >= 100) strong.push('Slow to respawn'.replace('Slow to respawn', 'Rare — respawns slowly'));
  return { strong, weak };
}
export function openBestiary(S) {
  const box = document.getElementById('beastModal'), mons = Object.values(S.info.defs.monsters).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)), seen = (id) => !!(S.me.mons && S.me.mons[id] && S.me.mons[id].kc > 0);
  const known = mons.filter((m) => seen(m.id)).length; if (!S.beast) S.beast = { sel: null }; if (!S.beast.sel || !S.info.defs.monsters[S.beast.sel]) S.beast.sel = (mons.find((m) => seen(m.id)) || mons[0]).id;
  const m = S.info.defs.monsters[S.beast.sel], ok = seen(m.id), rec = (S.me.mons || {})[m.id] || {};
  const left = mons.map((x, i) => { const k = seen(x.id); return `<div class="bi ${x.id === m.id ? 'on' : ''} ${k ? '' : 'unk'}" data-b="${x.id}"><span>${k ? esc(x.name) : '???'}</span><small>${k ? 'Lv ' + x.level : ''}</small></div>`; }).join('');
  let right;
  if (!ok) right = `<div class="bpic unk">?</div><h4>???</h4><div class="mutep" style="text-align:center">You have not defeated this monster yet.<br>Defeat it once to fill in this page.</div>`;
  else {
    const t = traits(m, mons), u = pic(m.id), srow = (a, b) => `<div class="prow"><span>${a}</span><b>${b}</b></div>`;
    const loot = (m.loot || []).map((l) => { const it = S.info.defs.items[l.item] || { name: l.item }; return `<div class="bd"><img width="20" height="20" src="${iconUrl(l.item)}"> ${esc(it.name)} <small>${l.min === l.max ? l.min : l.min + '–' + l.max} · ${l.chance >= 1 ? 'always' : Math.round(l.chance * 1000) / 10 + '%'}</small></div>`; }).join('');
    right = `<div class="bpic">${u ? `<img src="${u}" width="150" height="150">` : ''}</div><h4>${esc(m.name)} <small>Level ${m.level}</small></h4>
      <div class="bcols"><div>${srow('Hitpoints', m.hp)}${srow('Attack', m.attack)}${srow('Strength', m.strength)}${srow('Defence', m.defence)}</div><div>${srow('Max hit', m.maxHit)}${srow('Speed', (m.speed * 0.6).toFixed(1) + ' s')}${srow('Respawn', Math.round(m.respawnTicks * 0.6) + ' s')}${srow('Temper', m.aggressive ? 'Aggressive' : 'Passive')}</div></div>
      <div class="bcols"><div><div class="bh good">Strengths</div>${t.strong.length ? t.strong.map((s) => `<div class="bd">▲ ${esc(s)}</div>`).join('') : '<div class="bd mutep">Nothing special</div>'}</div><div><div class="bh bad">Weaknesses</div>${t.weak.length ? t.weak.map((s) => `<div class="bd">▼ ${esc(s)}</div>`).join('') : '<div class="bd mutep">Nothing special</div>'}</div></div>
      <div class="bh">Drops</div><div class="bdrops">${loot}</div><div class="mutep" style="margin-top:6px">Defeated ${rec.kc || 0} time${rec.kc === 1 ? '' : 's'}${rec.pb ? ' · fastest kill ' + rec.pb + ' s' : ''}</div>`;
  }
  box.innerHTML = `<span class="x" id="beastX">✕</span><div class="bookhead">Bestiary <small>${known} / ${mons.length} discovered</small></div><div class="book"><div class="bpage left">${left}</div><div class="bspine"></div><div class="bpage right">${right}</div></div>`;
  box.style.display = 'block';
  box.querySelector('#beastX').onclick = () => closeBestiary();
  box.querySelectorAll('[data-b]').forEach((e) => (e.onclick = () => { S.beast.sel = e.dataset.b; openBestiary(S); }));
  const cur = box.querySelector('.bi.on'); if (cur) cur.scrollIntoView({ block: 'nearest' });
}
export function closeBestiary() { const b = document.getElementById('beastModal'); if (b) b.style.display = 'none'; }
export const bestiaryOpen = () => { const b = document.getElementById('beastModal'); return !!b && b.style.display === 'block'; };

// a picture of a pet (for the Discord Notifier thumbnail): drawn once with the same little studio as the Bestiary
const ppics = new Map();
export function petPic(id, monster) {
  const k = (monster || '') + ':' + id; if (ppics.has(k)) return ppics.get(k);
  let u = '';
  try {
    pic('rat'); // makes sure the shared renderer, scene and camera exist
    if (R) { const g = makePet(id, monster); scene.add(g); const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z, 0.3);
      cam.position.set(c.x + r * 0.8, c.y + r * 0.4, c.z + r * 1.35); cam.lookAt(c); R.render(scene, cam); scene.remove(g); u = R.domElement.toDataURL(); }
  } catch { u = ''; }
  ppics.set(k, u); return u;
}
