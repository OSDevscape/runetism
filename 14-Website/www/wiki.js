// The Wiki: every item and monster, with everything the game knows. Needs no database (data/wiki.json is built from the real game data).
import * as THREE from 'three';
import { skillIcon } from './skillicons.js?v=1';
import { iconUrl, makeMonster, makeNpc, makePet } from './art.js?v=4';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => Number(n || 0).toLocaleString();
let W = null, byItem = {}, byMon = {}, byNpc = {}, skillName = {}, rarCol = {}, app = null;
const st = { nq: '', tab: 'items', q: '', cat: 'all', rar: 'all', sort: 'name', mq: '', mflt: 'all', msort: 'level', ptab: 'skilling' };

const CATS = [['all', 'All'], ['weapon', 'Weapons'], ['armor', 'Armour'], ['jewelry', 'Jewellery'], ['cape', 'Capes'], ['tool', 'Tools'], ['food', 'Food'], ['rune', 'Runes & staffs'], ['ammo', 'Ammo'], ['bone', 'Bones'], ['gem', 'Gems'], ['log', 'Logs'], ['material', 'Other / materials']];
function catOf(i) {
  if (i.cape) return 'cape'; if (i.slot === 'mainhand' || i.slot === 'offhand' && i.ratk) return 'weapon';
  if (i.slot === 'ring' || i.slot === 'neck') return 'jewelry'; if (i.slot) return 'armor'; if (i.tool) return 'tool'; if (i.ammo) return 'ammo';
  if (i.rune || i.id === 'rune_essence') return 'rune'; if (i.bury) return 'bone'; if (i.heal) return 'food'; if (i.burn) return 'log';
  if (i.gem || /^(uncut_|sapphire|emerald|ruby|diamond|moonstone|sunstone|starstone|voidstone|dawnstone)/.test(i.id)) return 'gem'; return 'material';
}
const SLOT = { head: 'Head', body: 'Body', legs: 'Legs', hands: 'Hands', feet: 'Feet', back: 'Cape', neck: 'Amulet', ring: 'Ring', mainhand: 'Weapon (main hand)', offhand: 'Shield / off hand' };
const sk = (id) => `<span class="sico sm" title="${esc(skillName[id] || id)}" style="background-image:url(${skillIcon(id)})"></span>`;
const secs = (ticks) => +(ticks * 0.6).toFixed(1);
const il = (id, name) => `<a class="wl" href="#/wiki/item/${esc(id)}">${esc(name || (byItem[id] ? byItem[id].name : id))}</a>`;
const ml = (id, name) => `<a class="wl" href="#/wiki/monster/${esc(id)}">${esc(name || (byMon[id] ? byMon[id].name : id))}</a>`;
const ico = (id, s = 32) => `<img class="wi" width="${s}" height="${s}" alt="" src="${iconUrl(id)}">`;
const pct = (c) => (c >= 1 ? 'Always' : (c * 100 >= 10 ? (c * 100).toFixed(0) : (c * 100).toFixed(1)) + '%') + (c < 1 && c > 0 ? ' (1 in ' + Math.round(1 / c) + ')' : '');
const rng = (a, b) => (a === b ? nf(a) : nf(a) + '–' + nf(b));
const row = (k, v) => (v === undefined || v === null || v === '' ? '' : `<div class="sr"><span>${k}</span><b>${v}</b></div>`);
const sect = (title, n, body) => (body ? `<div class="card"><details><summary>${title}${n !== undefined ? ` <span class="muted">(${n})</span>` : ''}</summary>${body}</details></div>` : '');
const tbl = (h, rows) => `<div class="tw"><table><tr>${h.map((x) => `<th${/^#/.test(x) ? ' class="n"' : ''}>${x.replace(/^#/, '')}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c, i) => `<td${/^#/.test(h[i]) ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
const rpill = (r) => `<span class="rp" style="color:${rarCol[r] || '#ccc'};border-color:${rarCol[r] || '#555'}">${r}</span>`;

// ---- 3D monster pictures (one shared renderer, cached as images) ----
let R = null, scene = null, cam = null; const pics = new Map();
function monPic(id) {
  if (pics.has(id)) return pics.get(id);
  try {
    if (!R) { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(160, 160, false); scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff4e0, 0x55603f, 1.4)); const d = new THREE.DirectionalLight(0xfff0d0, 1.1); d.position.set(2, 4, 3); scene.add(d); cam = new THREE.PerspectiveCamera(34, 1, 0.1, 80); }
    const g = id.startsWith('npc:') ? makeNpc(byNpc[id.slice(4)]) : id.startsWith('mpet:') ? makePet(null, id.slice(5)) : makeMonster(id); scene.add(g); const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z, 0.6);
    cam.position.set(c.x + r * 0.8, c.y + r * 0.4, c.z + r * 1.35); cam.lookAt(c); R.render(scene, cam); scene.remove(g);
    const u = R.domElement.toDataURL(); pics.set(id, u); return u;
  } catch { pics.set(id, ''); return ''; }
}
// a picture of one pet (skilling pets by id, monster pets by their monster) for the player pages
export const petPic = (d) => monPic(d.kind === 'monster' ? 'mpet:' + d.monster : 'pet_' + d.id);
const npic = (id, s = 96) => { const u = monPic('npc:' + id); return u ? `<img class="wi mon" width="${s}" height="${s}" alt="" src="${u}">` : `<div class="wi mon" style="width:${s}px;height:${s}px"></div>`; };
const mpic = (id, s = 96) => { const u = monPic(id); return u ? `<img class="wi mon" width="${s}" height="${s}" alt="" src="${u}">` : `<div class="wi mon" style="width:${s}px;height:${s}px"></div>`; };

// ---- items ----
function itemStats(i) {
  const out = [];
  if (i.slot) out.push(row('Slot', SLOT[i.slot] || i.slot));
  if (i.reqSkill) out.push(row('Requires', `${sk(i.reqSkill)} ${i.reqLevel}`));
  if (i.slot && (i.atk !== undefined || i.def !== undefined)) { out.push(row('Melee attack', '+' + i.atk), row('Melee strength', '+' + i.str), row('Defence', '+' + i.def)); }
  if (i.ratk !== undefined) out.push(row('Ranged attack', '+' + i.ratk)); if (i.rstr !== undefined) out.push(row('Ranged strength', '+' + i.rstr));
  if (i.matk !== undefined) out.push(row('Magic attack', '+' + i.matk)); if (i.speed) out.push(row('Attack speed', `${i.speed} ticks (${secs(i.speed)} s)`));
  if (i.range) out.push(row('Range', i.range + ' tiles')); if (i.ranged) out.push(row('Ranged weapon', 'Yes — fires ' + esc(i.ammo || 'arrows')));
  if (i.ammo && !i.ranged) out.push(row('Ammo type', esc(i.ammo)));
  if (i.infinite) out.push(row('Free runes', `Never runs out of <b>${esc(i.infinite)}</b> runes`));
  if (i.heal) out.push(row('Heals', i.heal + ' HP'));
  if (i.bury) out.push(row('Bury for', i.bury + ' Prayer XP'));
  if (i.tool) out.push(row('Tool', esc(i.tool) + (i.tier ? ' · tier ' + i.tier : '')));
  if (i.burn) out.push(row('Burns', `Firemaking ${i.burn.level} · ${i.burn.xp} XP · lasts ${secs(i.burn.ticks)} s`));
  if (i.cape) out.push(row('Cape', 'Skill cape (level 99)')); if (i.capeAll) out.push(row('Cape', 'Max cape (level 99 in every skill)'));
  if (i.gem) out.push(row('Set with', esc(i.gem))); if (i.enchantsToName && i.enchantsTo) out.push(row('Enchants into', il(i.enchantsTo, i.enchantsToName)));
  if (i.stack) out.push(row('Stackable', 'Yes'));
  return out.join('');
}
function itemPage(id) {
  const i = byItem[id]; if (!i) return `<div class="card">No such item. <a href="#/wiki">Back to the wiki</a></div>`;
  const best = [], eq = i.slot ? true : false;
  const head = `<div class="card whead">${ico(i.id, 64)}<div><h2>${esc(i.name)}</h2><div class="muted">${esc(i.examine)}</div><div style="margin-top:6px">${rpill(i.rarity)} <span class="rp">${CATS.find((c) => c[0] === catOf(i))[1]}</span></div></div></div>`;
  const facts = `<div class="card"><h2>Stat block</h2><div class="eqi">${row('Item id', `<code>${esc(i.id)}</code>`)}${row('Value', nf(i.value) + ' Gold')}${row('Shop buy-back', nf(i.shopBuyBack) + ' Gold each (Marla pays ' + Math.round(W.sellRate * 100) + '%)')}${itemStats(i)}</div></div>`;
  const parts = [];
  parts.push(sect('Dropped by', i.droppedBy.length, i.droppedBy.length ? tbl(['Monster', '#Level', '#Amount', 'Chance'], i.droppedBy.map((d) => [ml(d.id, d.name), d.level, rng(d.min, d.max), pct(d.chance)])) : ''));
  parts.push(sect('Gathered from', i.gatheredFrom.length, i.gatheredFrom.length ? tbl(['Source', 'Skill', '#Level', '#XP', 'Tool', '#In world'], i.gatheredFrom.map((g) => [esc(g.name), sk(g.skill), g.level, g.xp, esc(g.tool || '—'), nf(g.count)])) : ''));
  parts.push(sect('How to make it', i.madeBy.length, i.madeBy.length ? tbl(['Recipe', 'Where', 'Skill', '#Level', '#XP', 'Ingredients'], i.madeBy.map((r) => [esc(r.name), esc(r.station) + (r.tool ? ' + ' + esc(r.tool) : ''), sk(r.skill), r.level, r.xp, Object.entries(r.inputs).map(([k, n]) => `${n}× ${il(k)}`).join(', ') + (r.qty > 1 ? ` → makes ${r.qty}` : '')])) : ''));
  parts.push(sect('Used to make', i.usedIn.length, i.usedIn.length ? tbl(['Recipe', 'Skill', '#Level', 'Makes', '#Needs'], i.usedIn.map((r) => [esc(r.name), sk(r.skill), r.level, il(r.output), r.qty])) : ''));
  parts.push(sect('Farming', i.grownFrom.length + i.seedOf.length, (i.grownFrom.length ? '<p>Grown from ' + i.grownFrom.map((c) => `${il(c.seed)} (farming ${c.level}, ${c.growSeconds}s, yields ${c.yieldMin}–${c.yieldMax}, ${c.harvestXp} XP)`).join('; ') + '.</p>' : '') + (i.seedOf.length ? '<p>Plant it to grow ' + i.seedOf.map((c) => `${il(c.produce)} (farming ${c.level}, ${c.growSeconds}s)`).join('; ') + '.</p>' : '')));
  parts.push(sect('Runecrafting altar', i.altar.length, i.altar.length ? i.altar.map((a) => `<p>Made at the <b>${esc(a.name)}</b> (runecrafting ${a.level}, ${a.xp} XP per essence).</p>`).join('') : ''));
  parts.push(sect('Spells that use it', (i.usedBySpells || []).length, (i.usedBySpells || []).length ? tbl(['Spell', 'Type', '#Magic level', '#Runes'], i.usedBySpells.map((s) => [esc(s.name), esc(s.type), s.level, s.qty])) : ''));
  parts.push(sect('Shops', undefined, `<p>${i.soldBy.length ? 'Sold by: <b>' + i.soldBy.map(esc).join(', ') + '</b> for ' + nf(i.value) + ' Gold each.' : 'Not sold by any shop.'}</p><p>${i.boughtBy.length ? 'Bought by: ' + i.boughtBy.map(esc).join(', ') + '.' : ''}</p><p>Marla Quillfeather buys almost anything for ${nf(i.shopBuyBack)} Gold each.</p>`));
  parts.push(sect('Enchanting', i.enchantedFrom.length + (i.enchantsTo ? 1 : 0), (i.enchantedFrom.length ? `<p>Made by enchanting: ${i.enchantedFrom.join(', ')}.</p>` : '') + (i.enchantsTo ? `<p>Cast an enchant spell to turn it into ${il(i.enchantsTo, i.enchantsToName)}.</p>` : '')));
  return `<p><a href="#/wiki">← Wiki</a></p>${head}${facts}${parts.join('')}`;
}
// ---- monsters ----
function monPage(id) {
  const m = byMon[id]; if (!m) return `<div class="card">No such monster. <a href="#/wiki">Back to the wiki</a></div>`;
  const head = `<div class="card whead">${mpic(m.id, 128)}<div><h2>${esc(m.name)}</h2><div class="muted">Combat level ${m.level}${m.boss ? ' · boss' : ''}${m.aggressive ? ' · aggressive' : ' · passive until attacked'}</div></div></div>`;
  const dps = (m.maxHit / 2) / secs(m.speed);
  const stats = `<div class="card"><h2>Stat block</h2><div class="eqi">${row('Monster id', `<code>${esc(m.id)}</code>`)}${row('Combat level', m.level)}${row('Hitpoints', m.hp)}${row('Attack', m.attack)}${row('Strength', m.strength)}${row('Defence', m.defence)}${row('Attack bonus', m.atkBonus)}${row('Strength bonus', m.strBonus)}${row('Defence bonus', m.defBonus)}${row('Max hit', m.maxHit)}${row('Attack speed', `${m.speed} ticks (${secs(m.speed)} s)`)}${row('Rough damage per second', '≈ ' + dps.toFixed(1) + ' if every hit lands (average roll)')}${row('Aggressive', m.aggressive ? 'Yes — attacks you on sight (not inside safe zones)' : 'No')}${row('Respawn', `${m.respawnTicks} ticks (${secs(m.respawnTicks)} s)`)}${row('Combat XP', 'about ' + nf(m.hp * 4 * (m.xpMult || 1)) + ' per kill (4 per damage dealt, up to its HP)')}${row('Average Gold per kill', m.avgGold)}${row('Average drop value', m.avgLootValue + ' Gold')}</div></div>`;
  const parts = [];
  parts.push(sect('Drops', m.loot.length, tbl(['Item', '#Amount', 'Chance', '#Value each'], m.loot.map((l) => [`${ico(l.item, 22)} ${il(l.item, l.name)}`, rng(l.min, l.max), pct(l.chance), nf(l.value)]))));
  const where = m.zones.length ? tbl(['Area', '#Spawn points'], m.zones.map(([z, n]) => [esc(z), n])) : '';
  parts.push(sect('Where to find it', m.zones.length, where + `<p class="muted">${nf(m.spawnCount)} spawn points in the world. See the <a href="#/maps">Maps</a> page for exactly where.</p>`));
  parts.push(sect('Slayer job', m.slayer ? 1 : 0, m.slayer ? `<div class="eqi">${row('Kills per job', m.slayer.min + '–' + m.slayer.max)}${row('Needs combat level', m.slayer.minCombat)}${row('Slayer points', m.slayer.points)}${row('Marks per kill', m.slayer.goldPerKill)}${row('Slayer XP per kill', m.slayer.xpPerKill)}</div>` : ''));
  const bones = m.loot.filter((l) => byItem[l.item] && byItem[l.item].bury).map((l) => byItem[l.item]);
  parts.push(sect('Prayer', bones.length, bones.map((b) => `<p>Buries ${il(b.id)} for <b>${b.bury}</b> Prayer XP each.</p>`).join('')));
  const nb = (a) => { const i = W.monsters.findIndex((x) => x.id === a.id); return [W.monsters[i - 1], W.monsters[i + 1]]; };
  const lv = [...W.monsters].sort((a, b) => a.level - b.level), k = lv.findIndex((x) => x.id === m.id);
  parts.push(`<div class="card"><h2>Nearby in level</h2><div class="chips">${lv.slice(Math.max(0, k - 3), k + 4).filter((x) => x.id !== m.id).map((x) => `<a class="chip" href="#/wiki/monster/${x.id}">${esc(x.name)} <span class="muted">L${x.level}</span></a>`).join('')}</div></div>`);
  return `<p><a href="#/wiki">← Wiki</a></p>${head}${stats}${parts.join('')}`;
}

// ---- NPCs ----
const NPC_ID = { vex: 'slayer', brokk: 'miner', quill: 'capemaster', marla: 'shop', zephyr: 'mage', elowen: 'woodcutter', fergus: 'farmer', cletus: 'fisher', poppy: 'stylist' };
const nl = (id, name) => `<a class="wl" href="#/wiki/npc/${esc(id)}">${esc(name || (byNpc[id] ? byNpc[id].name : id))}</a>`;
const ROLE = { supply: 'Supplier & tool keeper', slayer: 'Slayer Master', stylist: 'Stylist', shop: 'Shopkeeper' };
function npcPage(id) {
  const n = byNpc[id]; if (!n) return `<div class="card">No such character. <a href="#/wiki">Back to the wiki</a></div>`; const L = n.lore;
  const head = `<div class="card whead">${npic(n.id, 128)}<div><h2>${esc(n.name)}</h2><div class="muted">${L ? esc(L.epithet) : ''}</div><div style="margin-top:6px"><span class="rp">${esc(n.race)}</span> <span class="rp">${esc(ROLE[n.role] || n.role)}</span> <span class="rp">${esc(n.zone)}</span></div></div></div>`;
  const facts = `<div class="card"><h2>At a glance</h2><div class="eqi">${row('Character id', `<code>${esc(n.id)}</code>`)}${row('Race', esc(n.race))}${row('Role', esc(ROLE[n.role] || n.role))}${row('Found at', `${esc(n.zone)} · tile ${n.x}, ${n.y}`)}${L ? row('Age', esc(L.age)) + row('Origin', esc(L.origin)) + row('Faction', esc(L.faction)) + row('Manner of speech', esc(L.voice)) : ''}${row('In-game greeting', '“' + esc(n.greeting) + '”')}</div>${L ? `<p style="margin-top:10px"><b>Appearance.</b> ${esc(L.appearance)}</p>` : ''}</div>`;
  const story = L ? `<div class="card"><h2>Background</h2><p class="lede">${esc(L.summary)}</p>${L.background.map((p) => `<p class="lore">${esc(p)}</p>`).join('')}</div>` : '';
  const parts = [];
  if (L) {
    parts.push(sect('Personality, goals & fears', L.personality.length + L.goals.length + L.fears.length, `<h3 class="sub">Personality</h3><ul>${L.personality.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h3 class="sub">Wants</h3><ul>${L.goals.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h3 class="sub">Fears</h3><ul>${L.fears.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`));
    parts.push(sect('Secrets (spoilers!)', L.secrets.length, `<ul>${L.secrets.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`));
    parts.push(sect('Relationships', L.relationships.length, L.relationships.map((r) => `<p>${nl(NPC_ID[r.who] || r.who, byNpc[NPC_ID[r.who]] ? byNpc[NPC_ID[r.who]].name : r.who)} — ${esc(r.text)}</p>`).join('')));
    parts.push(sect('Quest-line ideas', L.quests.length, L.quests.map((q) => `<div class="qh"><h3 class="sub">${esc(q.title)}</h3><p>${esc(q.premise)}</p><ol>${q.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><p class="muted"><b>Possible rewards:</b> ${esc(q.rewards)}</p></div>`).join('')));
  }
  parts.push(sect('What they do for you', n.sells.length + n.buys.length + n.tools.length + n.teaches.length, (n.teaches.length ? `<p><b>Teaches:</b> ${n.teaches.map(esc).join(', ')}.</p>` : '') + (n.tools.length ? `<p><b>Keeps your tools safe:</b> ${n.tools.map((t) => il(t)).join(', ')}.</p>` : '') + (n.sells.length ? `<p><b>Sells (${n.sells.length}):</b> ${n.sells.map((t) => il(t)).join(', ')}.</p>` : '') + (n.buys.length ? `<p><b>Buys (${n.buys.length}):</b> ${n.buys.map((t) => il(t)).join(', ')}.</p>` : '') + (n.isShop ? `<p>Buys almost anything for ${Math.round(W.sellRate * 100)}% of its value.</p>` : '')));
  return `<p><a href="#/wiki">← Wiki</a></p>${head}${facts}${story}${parts.join('')}`;
}
function npcList() {
  const q = st.nq.toLowerCase(), l = W.npcs.filter((n) => !q || n.name.toLowerCase().includes(q) || n.race.includes(q) || n.zone.toLowerCase().includes(q));
  return `<div class="card"><div class="filters"><input id="wnq" placeholder="Search characters…" value="${esc(st.nq)}"></div><p class="muted">${l.length} character${l.length === 1 ? '' : 's'} — each has a long background that will inspire future quest lines.</p>
  <div class="wgrid mg">${l.map((n) => `<a class="wcard" href="#/wiki/npc/${n.id}" data-np="${n.id}"><div class="wi mon" style="width:56px;height:56px"></div><span><b>${esc(n.name)}</b><small>${esc(n.race)} · ${esc(n.zone)}</small></span></a>`).join('')}</div></div>`;
}
function fillNpcPics() { for (const el of app.querySelectorAll('[data-np]')) { const u = monPic('npc:' + el.dataset.np), box = el.querySelector('.wi'); if (u && box) box.outerHTML = `<img class="wi mon" width="56" height="56" alt="" src="${u}">`; } }
// ---- lists ----
const tabs = () => `<div class="pills"><button data-t="items" class="${st.tab === 'items' ? 'on' : ''}">Items (${W.items.length})</button><button data-t="monsters" class="${st.tab === 'monsters' ? 'on' : ''}">Monsters (${W.monsters.length})</button><button data-t="npcs" class="${st.tab === 'npcs' ? 'on' : ''}">NPCs (${W.npcs.length})</button><button data-t="pets" class="${st.tab === 'pets' ? 'on' : ''}">Pets (${(W.pets || []).length + (W.monsterPets || []).length})</button></div>`;
function itemList() {
  const q = st.q.toLowerCase(); let l = W.items.filter((i) => (st.cat === 'all' || catOf(i) === st.cat) && (st.rar === 'all' || i.rarity === st.rar) && (!q || i.name.toLowerCase().includes(q) || i.id.includes(q) || String(i.examine).toLowerCase().includes(q)));
  const key = { name: (a, b) => a.name.localeCompare(b.name), value: (a, b) => b.value - a.value, level: (a, b) => (a.reqLevel || 0) - (b.reqLevel || 0) || a.name.localeCompare(b.name) }[st.sort]; l = [...l].sort(key);
  const cap = 300, shown = l.slice(0, cap);
  return `<div class="card"><div class="filters"><input id="wq" placeholder="Search items…" value="${esc(st.q)}"><select id="wc">${CATS.map(([k, n]) => `<option value="${k}" ${st.cat === k ? 'selected' : ''}>${n}</option>`).join('')}</select><select id="wr"><option value="all">Any rarity</option>${W.rarity.map((r) => `<option value="${r.id}" ${st.rar === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}</select><select id="ws">${[['name', 'Sort: name'], ['value', 'Sort: value'], ['level', 'Sort: level required']].map(([k, n]) => `<option value="${k}" ${st.sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <p class="muted">${l.length} item${l.length === 1 ? '' : 's'}${l.length > cap ? ` (showing the first ${cap} — narrow the search)` : ''}</p>
  <div class="wgrid">${shown.map((i) => `<a class="wcard" href="#/wiki/item/${i.id}">${ico(i.id, 36)}<span><b>${esc(i.name)}</b><small>${i.reqLevel ? sk(i.reqSkill) + ' ' + i.reqLevel + ' · ' : ''}${nf(i.value)} Gold</small></span></a>`).join('')}</div></div>`;
}
function monList() {
  const q = st.mq.toLowerCase(); let l = W.monsters.filter((m) => (!q || m.name.toLowerCase().includes(q) || m.id.includes(q)) && (st.mflt === 'all' || (st.mflt === 'boss' && m.boss) || (st.mflt === 'agg' && m.aggressive) || (st.mflt === 'slayer' && m.slayer) || (st.mflt === 'dungeon' && m.floors.length) || (st.mflt === 'surface' && m.zones.some(([z]) => !/Deep Halls/.test(z)))));
  l = [...l].sort({ level: (a, b) => a.level - b.level, name: (a, b) => a.name.localeCompare(b.name), hp: (a, b) => b.hp - a.hp, hit: (a, b) => b.maxHit - a.maxHit }[st.msort]);
  return `<div class="card"><div class="filters"><input id="wmq" placeholder="Search monsters…" value="${esc(st.mq)}"><select id="wmf">${[['all', 'All monsters'], ['surface', 'Found on the surface'], ['dungeon', 'In the dungeon'], ['agg', 'Aggressive'], ['slayer', 'Slayer jobs'], ['boss', 'Bosses']].map(([k, n]) => `<option value="${k}" ${st.mflt === k ? 'selected' : ''}>${n}</option>`).join('')}</select><select id="wms">${[['level', 'Sort: level'], ['name', 'Sort: name'], ['hp', 'Sort: hitpoints'], ['hit', 'Sort: max hit']].map(([k, n]) => `<option value="${k}" ${st.msort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <p class="muted">${l.length} monster${l.length === 1 ? '' : 's'}</p>
  <div class="wgrid mg">${l.map((m) => `<a class="wcard" href="#/wiki/monster/${m.id}" data-mp="${m.id}"><div class="wi mon" style="width:56px;height:56px"></div><span><b>${esc(m.name)}</b><small>Level ${m.level} · ${m.hp} HP · max hit ${m.maxHit}</small></span></a>`).join('')}</div></div>`;
}
function fillPics() { const els = [...app.querySelectorAll('[data-mp]')]; let i = 0; const step = () => { for (let n = 0; n < 6 && i < els.length; n++, i++) { const u = monPic(els[i].dataset.mp), box = els[i].querySelector('.wi'); if (u && box) box.outerHTML = `<img class="wi mon" width="56" height="56" alt="" src="${u}">`; } if (i < els.length) setTimeout(step, 0); }; step(); }
function petList() {
  const sub = `<div class="pills"><button data-pt="skilling" class="${st.ptab === 'skilling' ? 'on' : ''}">Skilling</button><button data-pt="monsters" class="${st.ptab === 'monsters' ? 'on' : ''}">Monsters</button></div>`;
  if (st.ptab === 'monsters') return `<div class="card">${sub}<p class="muted">Some monsters drop a baby pet when you defeat them. Only ${(W.monsterPets || []).length} monsters have one. Weaker monsters give theirs more easily. You can only find each pet once.</p>
  <div class="wgrid mg">${(W.monsterPets || []).map((x) => `<a class="wcard" href="#/wiki/monster/${x.monster}" data-pp="${x.monster}"><div class="wi mon" style="width:56px;height:56px"></div><span><b>${esc(x.name)}</b><small>From ${esc(x.monsterName)} · Lv ${x.level} · 1 in ${nf(x.chance)} kills</small></span></a>`).join('')}</div></div>`;
  return `<div class="card">${sub}<p class="muted">Skilling pets drop at random while you train their skill: roughly 1 chance per few thousand XP gained, and the amount is different for each pet. Each skill has one pet, and you can only find each pet once.</p>
  <div class="wgrid mg">${(W.pets || []).map((x) => `<div class="wcard" data-pp="${x.id}"><div class="wi mon" style="width:56px;height:56px"></div><span><b>${esc(x.name)}</b><small>${esc(x.skillName)} · about 1 in ${nf(x.xp)} XP</small></span></div>`).join('')}</div></div>`;
}
function fillPetPics() { for (const el of app.querySelectorAll('[data-pp]')) { const u = monPic(st.ptab === 'monsters' ? el.dataset.pp : 'pet_' + el.dataset.pp), box = el.querySelector('.wi'); if (u && box) box.outerHTML = `<img class="wi mon" width="56" height="56" alt="" src="${u}">`; } }
function listPage() {
  app.innerHTML = `<div class="card"><h2>Wiki</h2><p class="muted">Every item, monster and character in Runetism, built straight from the game's data. Click anything for its full stat block, drops, recipes, shops, where to find it — or a character's full background.</p>${tabs()}</div>${st.tab === 'items' ? itemList() : st.tab === 'monsters' ? monList() : st.tab === 'pets' ? petList() : npcList()}`;
  for (const b of app.querySelectorAll('[data-pt]')) b.onclick = () => { st.ptab = b.dataset.pt; listPage(); };
  for (const b of app.querySelectorAll('[data-t]')) b.onclick = () => { st.tab = b.dataset.t; listPage(); };
  const bind = (id, key, ev = 'change') => { const e = app.querySelector('#' + id); if (!e) return; e.addEventListener(ev, () => { st[key] = e.value; const pos = e.selectionStart; listPage(); if (ev === 'input') { const n = app.querySelector('#' + id); n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } }); };
  bind('wq', 'q', 'input'); bind('wc', 'cat'); bind('wr', 'rar'); bind('ws', 'sort'); bind('wmq', 'mq', 'input'); bind('wnq', 'nq', 'input'); bind('wmf', 'mflt'); bind('wms', 'msort');
  if (st.tab === 'monsters') fillPics(); if (st.tab === 'npcs') fillNpcPics(); if (st.tab === 'pets') fillPetPics();
}
export async function wikiPage(appEl, parts) {
  app = appEl;
  if (!W) { W = await (await fetch('data/wiki.json')).json(); byItem = Object.fromEntries(W.items.map((i) => [i.id, i])); byMon = Object.fromEntries(W.monsters.map((m) => [m.id, m])); byNpc = Object.fromEntries(W.npcs.map((n) => [n.id, n])); skillName = Object.fromEntries(W.skills.map((s) => [s.id, s.name])); rarCol = Object.fromEntries(W.rarity.map((r) => [r.id, r.color])); }
  const [type, id] = parts || [];
  if (type === 'item') { app.innerHTML = itemPage(decodeURIComponent(id || '')); scrollTo(0, 0); } else if (type === 'npc') { app.innerHTML = npcPage(decodeURIComponent(id || '')); scrollTo(0, 0); } else if (type === 'monster') { app.innerHTML = monPage(decodeURIComponent(id || '')); scrollTo(0, 0); } else listPage();
}
