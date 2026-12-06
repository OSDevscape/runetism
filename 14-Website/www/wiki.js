// The Wiki: every item and monster, with everything the game knows. Needs no database (data/wiki.json is built from the real game data).
import * as THREE from 'three';
import { skillIcon } from './skillicons.js?v=1';
import { coverHtml, BACK_URL, RARN, guildArt } from './tcg_ui.js?v=3';
import { weekInfo } from './competition.js?v=1';
import { iconUrl, makeMonster, makeNpc, makePet } from './art.js?v=5';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => Number(n || 0).toLocaleString();
let W = null, byItem = {}, byMon = {}, byNpc = {}, skillName = {}, rarCol = {}, app = null;
const st = { gk: 'weapons', gs: 'melee', nq: '', tab: 'items', q: '', cat: 'all', rar: 'all', sort: 'name', mq: '', mflt: 'all', msort: 'level', ptab: 'skilling' };

const CATS = [['all', 'All'], ['weapon', 'Weapons (melee)'], ['bow', 'Bows'], ['rune', 'Runes & staffs'], ['armor', 'Armour'], ['jewelry', 'Jewellery'], ['cape', 'Capes'], ['tool', 'Tools'], ['bag', 'Bags'], ['food', 'Food'], ['ammo', 'Ammo & bait'], ['bone', 'Bones'], ['gem', 'Gems'], ['log', 'Logs'], ['ore', 'Ores & bars'], ['cloth', 'Hides & cloth'], ['crop', 'Seeds & crops'], ['material', 'Other / materials']];
// Order matters: the first rule that matches wins (tools and staffs also sit in the weapon slot, so they are checked first)
function catOf(i) {
  if (i.cape) return 'cape';
  if (i.tool) return 'tool';
  if (i.bag || i.ebag) return 'bag';
  if (i.rune || i.id === 'rune_essence' || i.id === 'runic_cloth' || i.infinite || i.poweredOrb || i.orbTier || i.staffTier || /(^|_)staff(_|$)|^(battle|arch|storm|star)staff_/.test(i.id)) return 'rune';
  if (i.ranged || /_(short|long)bow(_u)?$/.test(i.id) || i.id === 'bowstring') return 'bow';
  if (/_arrowhead$/.test(i.id) || i.id === 'arrow_shaft') return 'ammo';
  if (/_(ring|amulet)$/.test(i.id) || i.slot === 'ring' || i.slot === 'neck') return 'jewelry';
  if (i.slot === 'ammo' || i.ammo) return 'ammo';
  if (i.slot === 'mainhand' || (i.slot === 'offhand' && i.ratk)) return 'weapon';
  if (i.slot) return 'armor';
  if (i.bury) return 'bone';
  if (i.burn) return 'log';
  if (i.heal || /^(raw|cooked)_/.test(i.id) || i.id === 'burnt_food') return 'food';
  if (i.gem || /^(uncut_|sapphire|emerald|ruby|diamond|moonstone|sunstone|starstone|voidstone|dawnstone)/.test(i.id)) return 'gem';
  if (/_(ore|bar)$/.test(i.id)) return 'ore';
  if (/(^|_)hide$|_cloth$/.test(i.id)) return 'cloth';
  const has = (x) => (Array.isArray(x) ? x.length > 0 : !!x);
  if (/^seed_/.test(i.id) || has(i.grownFrom) || has(i.seedOf)) return 'crop';
  return 'material';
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
  const facts = `<div class="card"><h2>Stat block</h2><div class="eqi">${row('Item id', `<code>${esc(i.id)}</code>`)}${row('Value', nf(i.value) + ' Gold')}${row('Marla pays', nf(i.shopBuyBack) + ' Gold each (' + Math.round(W.sellRate * 100) + '%)')}${row('High Alchemy', nf(i.alch) + ' Gold')}${(i.boughtBy || []).length ? row('Guild shops pay', nf(i.guildPay) + ' Gold each') : ''}${itemStats(i)}</div></div>`;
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
  if (m.table) { const CN = { weapons: 'Weapons', armor: 'Armor', jewelry: 'Jewelry', runes: 'Runes', gems: 'Gems', ore: 'Ores & bars', food: 'Food', ammo: 'Ammo' };
    parts.push(sect('Drop table', m.table.cats.length, `<p class="muted">Each kill has a ${pct(m.table.chance)} chance to roll this table. It picks a category first (the category chance is out of all kills), then an item inside it.</p>` + m.table.cats.map((c) => `<h3 class="dtc">${CN[c.cat] || esc(c.cat)} <span class="muted">· ${pct(c.chance)} per kill · ${c.items.length} item${c.items.length === 1 ? '' : 's'}</span></h3>` + tbl(['Item', '#Amount', '#In category', 'Chance per kill'], c.items.map((e) => [`${ico(e.item, 22)} ${il(e.item, e.name)}`, rng(e.min, e.max), (e.inCat * 100).toFixed(0) + '%', pct(e.chance)]))).join('')));
  }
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
const NPC_ID = { vex: 'slayer', brokk: 'miner', quill: 'capemaster', marla: 'shop', zephyr: 'mage', elowen: 'woodcutter', fergus: 'farmer', cletus: 'fisher', poppy: 'stylist', bram: 'guildmaster', magnus: 'smith', pip: 'cook', ember: 'firetender', robin: 'fletcher', tilda: 'crafter' };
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
let T = null; // trading card catalog (data/tcg.json)
const WTABS = () => [['items', 'Items', W.items.length], ['monsters', 'Monsters', W.monsters.length], ['npcs', 'NPCs', W.npcs.length], ['pets', 'Pets', (W.pets || []).length + (W.monsterPets || []).length], ['quests', 'Quests', (W.quests || []).length], ['competitions', 'Competitions', 1], ['gear', 'Gear charts', 2], ['cards', 'Trading cards', T ? T.cards.length : 0]];
// the Wiki hamburger (under the search box): pick which section to browse
function wikiMenu() {
  const bar = document.getElementById('wikibar'), menu = document.getElementById('wikimenu'), btn = document.getElementById('wikiburger'); if (!bar) return;
  bar.hidden = false; const cur = WTABS().find((t) => t[0] === st.tab); document.getElementById('wikicur').textContent = cur ? '· ' + cur[1] : '';
  menu.innerHTML = WTABS().map(([k, n, c]) => `<button data-wt="${k}" class="${st.tab === k ? 'on' : ''}">${n} (${c})</button>`).join('');
  const shut = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); };
  if (!wikiMenu.bound) { wikiMenu.bound = true; document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('#wikibar')) shut(); }); }
  for (const b of menu.querySelectorAll('[data-wt]')) b.onclick = () => { st.tab = b.dataset.wt; shut(); if (location.hash === '#/wiki') listPage(); else location.hash = '#/wiki'; };
}
let qMine = null; // the signed-in hero's quest progress (null = unknown / not signed in / private)
const qState = (q) => { const m = (qMine || []).find((x) => x.id === q.id); return m || null; };
function questList() {
  const l = W.quests || []; if (!l.length) return `<div class="card"><h3>Quests</h3><p class="muted">No quests yet.</p></div>`;
  const gs = []; for (const q of l) { let g = gs.find((x) => x.who === q.giver); if (!g) gs.push((g = { who: q.giver, l: [] })); g.l.push(q); }
  const row = (q) => { const m = qState(q), ok = !!(m && m.state === 2); return `<button class="qwrow" data-q="${esc(q.id)}"><span>${esc(q.name)}</span><b class="${ok ? 'qok' : 'qno'}" aria-label="${ok ? 'Completed' : 'Not completed'}">${ok ? '✔' : '✗'}</b></button>`; };
  return `<div class="card qwiki">${gs.map((g) => `<h4 class="qgh">${esc(g.who)} <small class="muted">${g.l.filter((q) => { const m = qState(q); return m && m.state === 2; }).length} of ${g.l.length} done</small></h4>${g.l.map(row).join('')}`).join('')}<p class="muted">Tap a quest for the details. ✔ means your hero finished it.</p></div>`;
}
function questSheet(q) {
  const H = window.__wikiHook; if (!H) return; const m = qState(q), done = !!(m && m.state === 2), who = (m && m.who) || [];
  const d = done && m.done_at && !isNaN(Date.parse(m.done_at)) ? new Date(m.done_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const el = document.createElement('div'); el.className = 'sheetbg'; el.id = 'questsheet';
  el.innerHTML = `<div class="sheet"><div class="shgrab"></div><div class="shhead"><div><h3>${esc(q.name)}</h3><div class="muted">Given by ${esc(q.giver)} · ${esc(q.difficulty)} · ${esc(q.length)}</div></div><button class="shx" aria-label="Close">✕</button></div>
  <p>${esc(q.task)}</p><div><b>Reward:</b> ${esc(q.reward)}</div>${q.requires ? `<div class="muted">Needs the quest ${esc(q.requires)} first.</div>` : ''}<h4>${esc(q.listTitle)} (${q.steps.length})</h4>${q.steps.map((x) => `<div>${who.includes(x.npc) ? '☑' : '☐'} ${esc(x.text)}</div>`).join('')}
  <div class="qstat ${done ? 'qok' : 'qno'}">${done ? '✔ Completed' : '✗ Not completed'}</div>${done ? `<div class="qdate"><b>Completed on:</b> ${d ? esc(d) : 'date not recorded'}</div>` : ''}</div>`;
  H.showSheet(el);
}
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
let compTimer = null;
function compPage() {
  const cfg = W.competition, ids = W.skills.map((s) => s.id), wk = weekInfo(Date.now(), cfg, ids), tz = String(cfg.timezone).replace(/_/g, ' ');
  const chip = (id) => `<span class="wl" style="display:inline-flex;align-items:center;gap:4px;margin:2px 8px 2px 0">${sk(id)} ${esc(skillName[id] || id)}</span>`;
  const now = wk.on ? `<div class="sotwh">${sk(wk.skill)}<div><h3 style="margin:0">This week: ${esc(skillName[wk.skill] || wk.skill)}</h3><div class="muted">Skill ${wk.number} of ${wk.of} in this round</div></div></div>
    <p>Time until the reset: <b id="compLeft" data-end="${wk.endsAt}"></b></p><p class="muted">The week ends on Sunday at 11:59 pm (${esc(tz)} time) and a new skill starts right after.</p>
    ${wk.played.length ? `<div class="muted" style="margin-top:8px">Already played this round</div><div>${wk.played.map(chip).join('')}</div>` : ''}<div class="muted" style="margin-top:6px">${wk.left} skill${wk.left === 1 ? '' : 's'} still waiting for a turn this round.</div>`
    : `<p>The first Skill of the Week starts on <b>${new Date(wk.opensAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</b>.</p>`;
  return `<div class="card"><h2>Skill of the Week</h2>${now}</div>
  <div class="card"><h3>How it works</h3><ol class="how">
    <li><b>Everyone is in.</b> There is nothing to sign up for. Every hero who plays is in the competition.</li>
    <li><b>One skill each week.</b> The game picks a skill. For that week, train that skill as much as you can.</li>
    <li><b>XP gained counts.</b> The game counts the XP you gain in that skill from Monday 12:00 am to Sunday 11:59 pm (${esc(tz)}). Other skills do not count.</li>
    <li><b>Check the top 10.</b> The Home page shows the top 3 for the week. Tap it to see the top 10. In the game, the <i>Skill of the Week</i> plugin shows how you are doing.</li>
    <li><b>The winner gets the banner.</b> The hero with the most XP gained wins. Their name is shown in a banner at the top of the Home page until the next winner is chosen.</li>
    <li><b>No repeats.</b> Skills are picked at random, but each skill gets one turn before any skill comes round again. When all ${ids.length} have had a turn, they all go back in and a new round starts. A skill never comes twice in a row.</li>
  </ol><p class="muted">Only heroes who let others see their profile appear on the website lists. Your own plugin always shows your numbers.</p></div>`;
}
function compTick() { clearInterval(compTimer); const e = () => document.getElementById('compLeft'); if (!e()) return; const f = () => { const el = e(); if (!el) { clearInterval(compTimer); return; } const s = Math.max(0, Math.floor((+el.dataset.end - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); el.textContent = `${d}d ${h}h ${m}m ${s % 60}s`; }; f(); compTimer = setInterval(f, 1000); }
// ---- Gear charts: weapons and armour from level 1 up to the best, like a skill guide in the game ----
const GSTYLE = { melee: { name: 'Melee', weapon: 'blade', armour: 'guard', main: 'atk', mainName: 'Attack' }, ranged: { name: 'Ranged', weapon: 'ranged', armour: 'ranged', main: 'ratk', mainName: 'Ranged attack' }, magic: { name: 'Magic', weapon: 'magic', armour: 'magic', main: 'matk', mainName: 'Magic attack' } };
const GSLOTS = [['head', 'Head'], ['body', 'Body'], ['legs', 'Legs'], ['hands', 'Hands'], ['feet', 'Feet'], ['offhand', 'Shield']];
const bar = (v, max, cls = '') => `<span class="gbar ${cls}"><i style="width:${max ? Math.max(3, Math.round((v / max) * 100)) : 0}%"></i></span>`;
function gearWeapons(g) {
  const L = W.items.filter((i) => i.slot === 'mainhand' && i.reqSkill === g.weapon && !i.tool).sort((a, b) => a.reqLevel - b.reqLevel || (a[g.main] || 0) - (b[g.main] || 0) || a.name.localeCompare(b.name));
  const max = Math.max(...L.map((i) => i[g.main] || 0)), first = L[0], last = L[L.length - 1];
  const stats = (i) => g.main === 'atk' ? `Attack <b>${i.atk}</b> · Strength <b>${i.str}</b> · Speed ${i.speed}` : g.main === 'ratk' ? `Ranged <b>${i.ratk}</b>${i.rstr ? ' · Strength <b>' + i.rstr + '</b>' : ''} · Range ${i.range || '-'} · Speed ${i.speed}` : `Magic <b>${i.matk}</b> · Speed ${i.speed}${i.infinite ? ' · <span class="wl">free runes</span>' : ''}`;
  let lv = null;
  return `<p class="muted">${esc(g.name)} weapons from level ${first.reqLevel} (${esc(first.name)}: ${g.mainName} ${first[g.main]}) to level ${last.reqLevel} (${esc(last.name)}: ${g.mainName} ${last[g.main]}). Bars show ${g.mainName.toLowerCase()} compared with the best weapon.</p>
  <div class="gchart">${L.map((i) => { const head = i.reqLevel !== lv ? `<div class="glv">${sk(g.weapon)} Level ${(lv = i.reqLevel)}</div>` : ''; return head + `<a class="grow" href="#/wiki/item/${esc(i.id)}">${ico(i.id, 34)}<span class="gname"><b>${esc(i.name)}</b><small>${stats(i)}</small></span>${bar(i[g.main] || 0, max)}</a>`; }).join('')}</div>`;
}
function gearArmour(g) {
  const L = W.items.filter((i) => i.reqSkill === g.armour && GSLOTS.some((s) => s[0] === i.slot) && !i.tool);
  const key = (i) => i.id.replace(/_(helm|body|legs|shield|gauntlets|boots|coif|vambraces|hat|gloves|slippers|robe_top|robe_bottom)$/, ''), by = {}; for (const i of L) (by[key(i)] ||= []).push(i);
  const bonus = g.main === 'atk' ? null : g.main; // ranged / magic armour also adds attack
  const sets = Object.entries(by).map(([k, pcs]) => { const lo = Math.min(...pcs.map((i) => i.reqLevel)), hi = Math.max(...pcs.map((i) => i.reqLevel)); return { name: k.split('_').map((x) => x[0].toUpperCase() + x.slice(1)).join(' '), pcs, lo, hi, tot: pcs.reduce((a, i) => a + (i.def || 0), 0), bo: bonus ? pcs.reduce((a, i) => a + (i[bonus] || 0), 0) : 0 }; }).sort((a, b) => a.lo - b.lo || a.tot - b.tot);
  const max = Math.max(...sets.map((s) => s.tot)), f = sets[0], l = sets.at(-1);
  return `<p class="muted">${esc(g.name)} armour from level ${f.lo} (${esc(f.name)}: total defence ${f.tot}) to level ${l.hi} (${esc(l.name)}: total defence ${l.tot}). ${g.main === 'atk' ? 'Wear a shield with a one-handed weapon.' : `This armour also adds ${g.mainName.toLowerCase()}.`} Bars show the whole set's defence compared with the best set.</p>
  <div class="gchart">${sets.map((s) => `<div class="gset"><div class="glv">${sk(g.armour)} ${s.lo === s.hi ? 'Level ' + s.lo : 'Levels ' + s.lo + '-' + s.hi} · ${esc(s.name)}</div><div class="gpcs">${GSLOTS.map(([slot, label]) => { const i = s.pcs.find((x) => x.slot === slot); return i ? `<a class="gpc" href="#/wiki/item/${esc(i.id)}" title="${esc(i.name)} (level ${i.reqLevel})">${ico(i.id, 34)}<small>${label}</small><b>${i.def}</b></a>` : ''; }).join('')}</div><div class="gtot"><span>Set defence <b>${s.tot}</b>${s.bo ? ` · ${g.mainName} <b>+${s.bo}</b>` : ''}</span>${bar(s.tot, max, 'def')}</div></div>`).join('')}</div>`;
}
function gearPage() {
  const g = GSTYLE[st.gs] || GSTYLE.melee, kind = st.gk === 'armour' ? 'armour' : 'weapons';
  return `<div class="card"><h2>Gear charts</h2><p class="muted">How weapons and armour get stronger from level 1 to the best. Tap an item for its full stats.</p>
  <div class="gchips">${[['weapons', 'Weapons'], ['armour', 'Armour']].map(([k, n]) => `<button class="gchip ${kind === k ? 'on' : ''}" data-gk="${k}">${n}</button>`).join('')}</div>
  <div class="gchips">${Object.entries(GSTYLE).map(([k, s]) => `<button class="gchip ${st.gs === k ? 'on' : ''}" data-gs="${k}">${sk(kind === 'weapons' ? s.weapon : s.armour)} ${s.name}</button>`).join('')}</div>
  ${kind === 'weapons' ? gearWeapons(g) : gearArmour(g)}</div>`;
}
function cardsPage() {
  if (!T) return '<div class="card"><h2>Trading cards</h2><p class="muted">The card list could not load.</p></div>';
  const cnt = (c) => T.cards.filter((x) => x[4] === c).length, pc = (a, b) => `${a}% / ${b}%`, odds = [[60, 0], [26, 58], [9, 28], [4, 10], [1, 4]];
  return `<div class="card"><h2>Trading cards</h2><p>Collect a card for every item, monster, pet, character and guild in Runetism. Earn coins by playing, open packs, fill your binder and finish sets. You find it in the game's <b>Trading cards</b> plugin, and a collection shows on a hero's page on this site (the card icon next to their name).</p>
  <div style="text-align:center;margin:8px 0"><img src="${BACK_URL}" alt="Card back" style="width:110px;border-radius:8px"></div>
  <h3>How it works</h3><ol class="tcgl"><li><b>Earn card coins.</b> Every ${T.xpPerCredit} XP you gain gives 1 coin, the same XP the Hiscores count. New heroes start with 600 coins.</li><li><b>Buy packs.</b> Each pack has ${T.packSize} cards. Pick a pack kind, then pick one of its 5 cover styles. It is only for looks.</li><li><b>Fill your binder.</b> Open <i>My collection</i> to see every card. Cards you don't own show as a dark "?".</li><li><b>Sell spares.</b> Extra copies sell for coins (higher rarity and higher grade sell for more). You always keep one of each card.</li><li><b>Finish sets</b> for a one-time coin reward.</li></ol>
  <h3>Pack kinds</h3><div class="tcgpk">${T.packs.map((p, i) => `<div class="tcgpi">${coverHtml(p.id, 0, { name: p.name.replace(' Pack', ''), style: T.covers[p.id][0], w: 84, uid: 'w' })}<b>${esc(p.name)}</b><span>${p.price} coins · ${cnt(p.id)} cards</span><small>${esc(p.blurb)}</small></div>`).join('')}</div>
  <h3>Rarity, odds and sell price</h3><table class="tcgt"><tr><th>Rarity</th><th>Cards 1-6</th><th>Card 7</th><th>Base sell price</th><th>Alt art costs</th></tr>${RARN.map((n, i) => `<tr><td>${n}</td><td>${odds[i][0]}%</td><td>${odds[i][1]}%</td><td>${T.sell[i]}</td><td>${T.altPrice[i]}</td></tr>`).join('')}</table>
  <p class="muted">The 7th card in a pack is never common.</p>
  <h3>Foil and alt art</h3><ul><li><b>Foil:</b> about 1 card in ${Math.round(1 / T.foil)} comes out shiny. A foil sells for ${T.foilMult} times as much.</li><li><b>Alt art:</b> not found in packs. Open a card in your binder, tap <b>Alt art</b> and buy it. It has its own colourful frame, and sells for ${T.altMult} times as much. You can buy the same alt art <b>again and again</b> (or 5 or 10 at once) for the same price each. Every copy rolls its own grade and you keep the best, so keep buying to hunt for an <b>S</b>!</li></ul>
  <h3>Grading</h3><p>Every card you own has a <b>grade</b> from 0.00% to 100.00%, written with two decimals (like 95.32%). The grade turns into a <b>tier</b> from F up to S. Each card has exactly one tier, and the game works it out for you.</p>
  <table class="tcgt"><tr><th>Tier</th><th>Grade</th><th>Chance for a new card</th></tr>${(T.tiers || []).map(([n, lo, hi], i) => `<tr><td><span class="tc-gr t${n}" style="position:static;display:inline-flex;--w:100px">${n}</span></td><td>${(lo / 100).toFixed(2)}% – ${(hi / 100).toFixed(2)}%</td><td>${(T.tierOdds || [])[i]}%</td></tr>`).join('')}</table>
  <ul><li>A card's grade is rolled when you get it, then it never changes. It is saved with your hero.</li><li><b>Foil</b> and <b>Alt art</b> cards each have their own grade and tier, separate from the normal card.</li><li>If you get a spare copy of a card, it rolls its own grade. You keep the best grade for that card.</li><li>Nothing is graded below 40.00%, so F cards really run from 40.00% to 69.99%.</li><li>The tier shows as a small coloured badge on each card in your binder. Open a card to see its full grade.</li></ul>
  <h3>The card view</h3><p>Tap a card in your binder to see it full size. The bar under the card shows your <b>duplicates</b> (always shown, 0 if you have none), its <b>grade</b> and tier, a <b>Set</b> button, a <b>Favorite</b> button, and buttons to look at the <b>Foil</b> and <b>Alt art</b> versions. <b>Set</b> picks which version (Normal, Foil or Alt art, whichever one you are looking at) your binder shows for that card. <b>Favorite</b> is separate: it puts the card on your <b>Favorites</b> list (you get a ★ on the card). Your binder opens on <b>Owned</b> cards, with the rarest first.</p>
  <h3>Sleeves and binders</h3><p>The shop sells <b>${T.sleeves.length - 1} sleeve colours</b> that put a trim round every card, and <b>${T.binders.length - 1} more binder colours</b> that change how your collection looks when you open it.</p>
  <h3>Binder filters</h3><p>Show <b>Owned</b> (the starting view), <b>All</b> or <b>Not owned</b> cards. Switch between <b>Normal</b>, <b>Foil</b> and <b>Alt art</b>. Press <b>★ Favorites</b> to see only your favorite cards. You can also filter by pack kind, rarity, <b>rank</b> (S, A, B, C, D, E or F), a word, or a <b>set</b>.</p>
  <h3>Guild cards</h3><p>The 4 guild houses have a card that shows the sign above their door. Each guild room has its own card too: Woodcutting, Mining, Fishing, Smithing, Cooking, Firemaking, Farming, Fletching, Crafting, the Adventurers' Hall, the Slayers' Lounge and the Hall of Capes. They come in the <b>NPC &amp; Guild Pack</b>, and every guild has a set.</p>
  <h3>Selling spare cards</h3><p>Press <b>Sell cards</b> in your binder (or <b>Sell spare cards…</b> on the Packs tab). A window shows every spare card. Tap cards to pick them (a stack shows how many spares it has), then choose:</p><ul><li><b>Sell Single</b> sells <b>1</b> spare of each card you picked.</li><li><b>Sell Bulk</b> sells <b>all</b> the spares of the cards you picked.</li><li><b>Sell All</b> sells every spare card in the list.</li></ul><p>The game always asks <i>Are you sure?</i> first. You always keep one copy of every card. The price depends on <b>rarity first, then grade</b>: the grade changes the price like this.</p><table class="tcgt"><tr><th>Tier</th>${T.tiers.map((t) => `<td>${t[0]}</td>`).join('')}</tr><tr><th>Price</th>${T.gradeMult.map((m) => `<td>×${m}</td>`).join('')}</tr></table><p>So a Rare card with an S grade sells for more than a Rare card with an E grade, but a Rare card of any grade still sells for more than a Common card of the same grade.</p>
  <h3>Sleeves and binder colour on the website</h3><p>On the website and in the Android app, open <i>your own</i> character's page (the one saved in <b>Account</b>) and press the ⚙ cog in the cards window. Type your game password once, then pick any sleeve or binder colour you already own. Buying new ones is done in the game.</p>
  <h3>Sets (${T.sets.length})</h3><p class="muted">Own every card in a set once to get its reward.</p><div class="tcgsets">${T.sets.map((x) => `<span>${esc(x.name)} <i>${x.cards.length}</i> · +${x.reward}</span>`).join('')}</div></div>`;
}
function listPage() {
  app.innerHTML = `<div class="card"><h2>Wiki</h2><p class="muted">Every item, monster and character in Runetism, built straight from the game's data. Click anything for its full stat block, drops, recipes, shops, where to find it — or a character's full background.</p></div>${st.tab === 'items' ? itemList() : st.tab === 'monsters' ? monList() : st.tab === 'pets' ? petList() : st.tab === 'quests' ? questList() : st.tab === 'competitions' ? compPage() : st.tab === 'gear' ? gearPage() : st.tab === 'cards' ? cardsPage() : npcList()}`;
  for (const b of app.querySelectorAll('[data-q]')) b.onclick = () => questSheet(W.quests.find((x) => x.id === b.dataset.q));
  for (const b of app.querySelectorAll('[data-gk]')) b.onclick = () => { st.gk = b.dataset.gk; listPage(); };
  for (const b of app.querySelectorAll('[data-gs]')) b.onclick = () => { st.gs = b.dataset.gs; listPage(); };
  for (const b of app.querySelectorAll('[data-pt]')) b.onclick = () => { st.ptab = b.dataset.pt; listPage(); };
  wikiMenu();
  const bind = (id, key, ev = 'change') => { const e = app.querySelector('#' + id); if (!e) return; e.addEventListener(ev, () => { st[key] = e.value; const pos = e.selectionStart; listPage(); if (ev === 'input') { const n = app.querySelector('#' + id); n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } }); };
  bind('wq', 'q', 'input'); bind('wc', 'cat'); bind('wr', 'rar'); bind('ws', 'sort'); bind('wmq', 'mq', 'input'); bind('wnq', 'nq', 'input'); bind('wmf', 'mflt'); bind('wms', 'msort');
  if (st.tab === 'competitions') compTick();
  if (st.tab === 'monsters') fillPics(); if (st.tab === 'npcs') fillNpcPics(); if (st.tab === 'pets') fillPetPics();
}
async function ensureW() { if (!T) { try { T = await (await fetch('data/tcg.json')).json(); } catch { T = null; } } if (!W) { W = await (await fetch('data/wiki.json')).json(); byItem = Object.fromEntries(W.items.map((i) => [i.id, i])); byMon = Object.fromEntries(W.monsters.map((m) => [m.id, m])); byNpc = Object.fromEntries(W.npcs.map((n) => [n.id, n])); skillName = Object.fromEntries(W.skills.map((s) => [s.id, s.name])); rarCol = Object.fromEntries(W.rarity.map((r) => [r.id, r.color])); } }
// the picture on a trading card (items use the shared item icons; the rest are drawn once with the wiki's little studio)
export async function cardArt() { await ensureW(); return (c) => (c.k === 'item' ? iconUrl(c.ref) : c.k === 'guild' || c.k === 'room' ? guildArt(c, skillIcon) : c.k === 'monster' ? monPic(c.ref) : c.k === 'npc' ? monPic('npc:' + c.ref) : c.mp ? monPic('mpet:' + c.ref) : monPic('pet_' + c.id.slice(4))); }
export async function wikiPage(appEl, parts) {
  app = appEl;
  await ensureW();
  if (false) { W = await (await fetch('data/wiki.json')).json(); byItem = Object.fromEntries(W.items.map((i) => [i.id, i])); byMon = Object.fromEntries(W.monsters.map((m) => [m.id, m])); byNpc = Object.fromEntries(W.npcs.map((n) => [n.id, n])); skillName = Object.fromEntries(W.skills.map((s) => [s.id, s.name])); rarCol = Object.fromEntries(W.rarity.map((r) => [r.id, r.color])); }
  const [type, id] = parts || []; wikiMenu();
  if (type === 'item') { app.innerHTML = itemPage(decodeURIComponent(id || '')); scrollTo(0, 0); } else if (type === 'npc') { app.innerHTML = npcPage(decodeURIComponent(id || '')); scrollTo(0, 0); } else if (type === 'monster') { app.innerHTML = monPage(decodeURIComponent(id || '')); scrollTo(0, 0); } else { listPage(); if (st.tab === 'quests' && window.__wikiHook) window.__wikiHook.mine().then((r) => { qMine = r; if (st.tab === 'quests' && app.querySelector('.qwiki')) listPage(); }); }
}
