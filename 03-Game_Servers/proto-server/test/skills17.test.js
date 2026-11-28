import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
import { wield, craftH } from './helpers.js';

const data = loadData();
function setup(seed = 11) {
  const world = buildWorld(data); const game = new Game(data, world, { rng: mulberry32(seed) });
  const add = () => { const p = game.addPlayer(game.newCharacter('T'), () => {}); p.inv = p.inv.map((s) => (s && ['small_net', 'hammer', 'tinderbox', 'bronze_dagger', 'raw_shrimp'].includes(s.id) ? null : s)); return p; };
  const run = (n) => { for (let i = 0; i < n; i++) game.tick(); };
  return { game, world, add, run };
}
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const lvl = (g, p, s, L) => { p.skills[s] = g.xpTable[L]; };
const at = (p, x, y) => { p.x = x; p.y = y; p.intent = null; };
const BENCH = [128, 124], FURN = [126, 124], ANV = [130, 124];
const spawnNear = (g, def, x, y) => g.spawnMonster ? g.spawnMonster(def, x, y) : null;

test('five new skills exist; shrine altars and workbench are in the world; essence/gem/gold rocks are placed', () => {
  for (const s of ['ranged', 'magic', 'fletching', 'crafting', 'runecrafting']) assert.ok(data.skills[s], s);
  assert.equal(data.skills.ranged.group, 'combat'); assert.equal(data.skills.magic.group, 'combat');
  const { world } = setup();
  assert.deepEqual(world.props.filter((p) => p.kind === 'altar').map((p) => p.altar).sort(), ['air', 'chaos', 'cosmic', 'earth', 'fire', 'nature', 'water', 'wrath']);
  assert.ok(world.props.some((p) => p.kind === 'workbench'));
  for (const d of ['essence_rock', 'gold_rock', 'sapphire_rock', 'diamond_rock']) assert.ok(world.nodes.some((n) => n.def === d), d);
  // every altar is reachable on foot
  const { game } = setup(); const p = game.addPlayer(game.newCharacter('W'), () => {});
  for (const a of world.props.filter((q) => q.kind === 'altar')) { at(p, a.x, a.y + 6); game.handle(p, { type: 'altar', id: a.altar }); lvl(game, p, 'runecrafting', 30); for (let i = 0; i < 80 && p.intent; i++) game.tick(); assert.equal(p.intent, null, a.altar + ' reachable'); }
});

test('runecrafting: essence becomes runes at the matching altar, level-gated, bonus runes with level', () => {
  const { game, add } = setup(); const p = add(); const alt = (id) => game.world.props.find((q) => q.kind === 'altar' && q.altar === id);
  give(game, p, 'rune_essence', 10);
  const a = alt('air'); at(p, a.x, a.y + 1); game.handle(p, { type: 'altar', id: 'air' }); game.tick(); game.tick();
  assert.equal(count(p.inv, 'rune_essence'), 0); assert.equal(count(p.inv, 'air_rune'), 10); assert.ok(p.skills.runecrafting > 0);
  give(game, p, 'rune_essence', 5); const c = alt('cosmic'); at(p, c.x, c.y + 1); game.handle(p, { type: 'altar', id: 'cosmic' }); game.tick(); game.tick();
  assert.equal(count(p.inv, 'rune_essence'), 5, 'cosmic needs level 27'); assert.equal(count(p.inv, 'cosmic_rune'), 0);
  lvl(game, p, 'runecrafting', 27); game.handle(p, { type: 'altar', id: 'cosmic' }); game.tick(); game.tick();
  assert.equal(count(p.inv, 'cosmic_rune'), 5 * (1 + Math.floor(27 / 11)));
});

test('mining essence, gold and gems; gems and gold are level gated', () => {
  const { game, add, run } = setup(); const p = add(); wield(game, p, 'bronze_pickaxe');
  const n = game.nodes.find((x) => x.def.id === 'essence_rock'); at(p, n.x, n.y + 1); game.handle(p, { type: 'gather', id: n.id }); run(60);
  assert.ok(count(p.inv, 'rune_essence') >= 1, 'essence mined'); assert.equal(n.depleted, false, 'essence rocks never run out');
  const d = game.nodes.find((x) => x.def.id === 'diamond_rock'); at(p, d.x, d.y + 1); game.handle(p, { type: 'gather', id: d.id }); run(20);
  assert.equal(count(p.inv, 'uncut_diamond'), 0); assert.equal(p.intent, null);
});

test('fletching: shafts, headed arrows, unstrung and strung bows; level and tool needed', () => {
  const { game, add, run } = setup(); const p = add(); at(p, ...BENCH);
  give(game, p, 'logs', 4); craftH(game, p, 'fletch_shafts', 1); run(4);
  assert.equal(count(p.inv, 'arrow_shaft'), 15); assert.ok(p.skills.fletching > 0);
  give(game, p, 'bronze_arrowhead', 15); craftH(game, p, 'fletch_bronze_arrows', 1); run(4);
  assert.equal(count(p.inv, 'bronze_arrow'), 15); assert.equal(count(p.inv, 'arrow_shaft'), 0);
  craftH(game, p, 'fletch_thorn_shortbow_u', 1); run(4); assert.equal(count(p.inv, 'thorn_shortbow_u'), 1);
  give(game, p, 'bowstring'); craftH(game, p, 'fletch_thorn_shortbow', 1); run(4); assert.equal(count(p.inv, 'thorn_shortbow'), 1);
  craftH(game, p, 'fletch_oak_longbow_u', 1); give(game, p, 'oak_logs'); craftH(game, p, 'fletch_oak_longbow_u', 1); run(4);
  assert.equal(count(p.inv, 'oak_longbow_u'), 0, 'level 20 needed');
  game.handle(p, { type: 'unequip', slot: 'mainhand' }); p.inv = p.inv.map((s) => (s && s.id === 'knife' ? null : s)); game.handle(p, { type: 'craft', recipe: 'fletch_shafts', count: 1 }); run(4); assert.equal(count(p.inv, 'arrow_shaft'), 0, 'no knife, no shafts');
  assert.ok(!game.nearStation(Object.assign({}, p, { x: 5, y: 5 }), 'workbench'));
});

test('crafting: bowstring, leather and studded armour, gem cutting, gold jewellery', () => {
  const { game, add, run } = setup(); const p = add(); at(p, ...BENCH);
  give(game, p, 'hide', 8); craftH(game, p, 'craft_leather_coif', 1); run(4); assert.equal(count(p.inv, 'leather_coif'), 1);
  craftH(game, p, 'craft_leather_body', 1); run(4); assert.equal(count(p.inv, 'leather_body'), 0, 'level 9 needed');
  lvl(game, p, 'crafting', 25); craftH(game, p, 'craft_leather_body', 1); run(4); assert.equal(count(p.inv, 'leather_body'), 1);
  give(game, p, 'iron_bar', 2); craftH(game, p, 'craft_studded_body', 1); run(4);
  assert.equal(count(p.inv, 'studded_body'), 1); // level 23, 3 hide + 2 iron bars
  give(game, p, 'uncut_sapphire'); craftH(game, p, 'cut_sapphire', 1); run(4); assert.equal(count(p.inv, 'sapphire'), 1);
  at(p, ...FURN); give(game, p, 'gold_bar', 3); give(game, p, 'ring_mould');
  craftH(game, p, 'craft_gold_ring', 1); run(4); assert.equal(count(p.inv, 'gold_ring'), 1);
  craftH(game, p, 'craft_sapphire_ring', 1); run(4); assert.equal(count(p.inv, 'sapphire_ring'), 1);
  assert.equal(count(p.inv, 'sapphire'), 0);
  game.handle(p, { type: 'craft', recipe: 'craft_gold_amulet', count: 1 }); run(4); assert.equal(count(p.inv, 'gold_amulet'), 0, 'no amulet mould (only a ring mould)');
});

test('gear: new slots (neck, ring, hands, feet), leather needs Ranged, bonuses add up', () => {
  const { game, add } = setup(); const p = add();
  give(game, p, 'leather_vambraces'); give(game, p, 'leather_boots'); give(game, p, 'ring_of_gales'); give(game, p, 'amulet_of_embers'); give(game, p, 'studded_legs');
  for (const id of ['leather_vambraces', 'leather_boots', 'ring_of_gales', 'amulet_of_embers']) game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === id) });
  assert.deepEqual([p.equip.hands, p.equip.feet, p.equip.ring, p.equip.neck], ['leather_vambraces', 'leather_boots', 'ring_of_gales', 'amulet_of_embers']);
  assert.equal(game.equipSum(p, 'ratk'), 2 + 1 + 6); assert.equal(game.equipSum(p, 'str'), 7);
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'studded_legs') }); assert.equal(p.equip.legs, undefined, 'needs Ranged 10');
});

test('ranged: bow fires arrows from range, uses ammo, trains Ranged; no arrows = no attack', () => {
  const { game, add, run } = setup(); const p = add(); give(game, p, 'thorn_shortbow'); give(game, p, 'bronze_arrow', 30);
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'thorn_shortbow') });
  const m = game.spawnMonster ? null : null; const mon = game.monsters.find((x) => x.def.id === 'thornhide_boar');
  const shots = []; const ev = game.event.bind(game); game.event = (e) => { if (e.type === 'shot') shots.push(e); ev(e); };
  at(p, mon.x - 5, mon.y); mon.hp = 9999; game.handle(p, { type: 'attack', id: mon.id }); run(30);
  assert.ok(shots.length && shots[0].kind === 'arrow' && Math.max(Math.abs(shots[0].from.x - shots[0].to.x), Math.abs(shots[0].from.y - shots[0].to.y)) >= 3, 'first shot is from a distance');
  assert.ok(count(p.inv, 'bronze_arrow') < 30, 'arrows spent'); assert.ok(p.skills.ranged > 0, 'ranged xp');
  p.inv = p.inv.map((s) => (s && s.id === 'bronze_arrow' ? null : s)); const n0 = shots.length; game.handle(p, { type: 'attack', id: mon.id }); run(10); assert.equal(shots.length, n0, 'no arrows, no shots');
});

test('magic: select spell, runes consumed, staff gives free runes, level gate, trains Magic', () => {
  const { game, add, run } = setup(); const p = add(); const mon = game.monsters.find((x) => x.def.id === 'thornhide_boar');
  give(game, p, 'air_rune', 40); game.handle(p, { type: 'spell', id: 'water_strike' }); assert.equal(p.spell, null, 'level 5 needed');
  game.handle(p, { type: 'spell', id: 'wind_strike' }); assert.equal(p.spell, 'wind_strike');
  at(p, mon.x - 5, mon.y); mon.hp = 9999; game.handle(p, { type: 'attack', id: mon.id }); run(26);
  assert.ok(count(p.inv, 'air_rune') < 40 && count(p.inv, 'air_rune') % 2 === 0, 'two air runes per cast'); assert.ok(p.skills.magic > 0);
  const left = count(p.inv, 'air_rune'); give(game, p, 'staff_air'); game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'staff_air') });
  game.handle(p, { type: 'attack', id: mon.id }); run(26); assert.equal(count(p.inv, 'air_rune'), left, 'staff of air makes air runes free');
  p.inv = p.inv.map((s) => (s && s.id === 'staff_air' ? null : s)); p.equip = {}; p.inv = p.inv.map((s) => (s && s.id === 'air_rune' ? null : s));
  game.handle(p, { type: 'attack', id: mon.id }); run(10); assert.equal(p.intent, null, 'out of runes');
  game.handle(p, { type: 'spell', id: null }); assert.equal(p.spell, null);
});

test('enchanting: Cosmic + elemental runes turn gem jewellery into combat-boosted jewellery', () => {
  const { game, add } = setup(); const p = add(); const sl = (id) => p.inv.findIndex((s) => s && s.id === id);
  give(game, p, 'sapphire_ring'); give(game, p, 'cosmic_rune', 3); give(game, p, 'water_rune', 3);
  game.handle(p, { type: 'cast', spell: 'enchant_sapphire', slot: sl('sapphire_ring') }); assert.equal(count(p.inv, 'sapphire_ring'), 1, 'level 7 needed');
  lvl(game, p, 'magic', 7); game.handle(p, { type: 'cast', spell: 'enchant_emerald', slot: sl('sapphire_ring') }); assert.equal(count(p.inv, 'sapphire_ring'), 1, 'wrong gem spell');
  game.handle(p, { type: 'cast', spell: 'enchant_sapphire', slot: sl('sapphire_ring') });
  assert.equal(count(p.inv, 'ring_of_tides'), 1); assert.equal(count(p.inv, 'cosmic_rune'), 2); assert.equal(count(p.inv, 'water_rune'), 2);
  give(game, p, 'ruby_amulet'); lvl(game, p, 'magic', 30); game.handle(p, { type: 'cast', spell: 'enchant_ruby', slot: sl('ruby_amulet') }); assert.equal(count(p.inv, 'ruby_amulet'), 1, 'no fire runes');
  game.handle(p, { type: 'equip', slot: sl('ring_of_tides') }); assert.equal(game.equipSum(p, 'matk'), 6);
});

test('combat level counts the best of melee, ranged or magic', () => {
  const { game, add } = setup(); const p = add(); const base = game.combatLevel(p);
  lvl(game, p, 'ranged', 40); assert.ok(game.combatLevel(p) > base);
  const r = game.combatLevel(p); lvl(game, p, 'blade', 10); lvl(game, p, 'magic', 10); assert.equal(game.combatLevel(p), r, 'weaker melee or magic does not change it');
  lvl(game, p, 'might', 30); assert.ok(game.combatLevel(p) > r, 'Might lifts ranged combat level too'); lvl(game, p, 'prayer', 60); lvl(game, p, 'magic', 60); assert.ok(game.combatLevel(p) > r);
});

test('level up sends a private levelup (with the old level) and a public fireworks event; level 99 is big', () => {
  const { game, add } = setup(); const p = add(); const q = add(); game.events = [];
  game.addXp(p, 'mining', game.xpTable[5]); let ev = game.events;
  const lu = ev.find((e) => e.type === 'levelup'), fw = ev.find((e) => e.type === 'fireworks');
  assert.equal(lu.to, p.id); assert.equal(lu.from, 1); assert.equal(lu.level, 5); assert.equal(fw.to, undefined, 'public'); assert.equal(fw.id, p.id); assert.equal(fw.big, false);
  game.events = []; p.skills.mining = game.xpTable[98]; game.addXp(p, 'mining', game.xpTable[99] - game.xpTable[98]); assert.equal(game.events.find((e) => e.type === 'fireworks').big, true);
  game.events = []; game.addXp(p, 'mining', 1); assert.equal(game.events.some((e) => e.type === 'fireworks'), false, 'no show without a level');
});
