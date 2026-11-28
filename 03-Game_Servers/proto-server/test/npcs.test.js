import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32, zoneName } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
import { wield } from './helpers.js';

const data = loadData();
function setup(seed = 9) {
  const world = buildWorld(data); const clk = { t: 5_000_000 };
  const game = new Game(data, world, { rng: mulberry32(seed), clock: () => clk.t });
  const add = (name = 'Tester') => { const p = game.addPlayer(game.newCharacter(name), (m) => p.out.push(m)); p.out = []; return p; };
  const run = (n) => { for (let i = 0; i < n; i++) game.tick(); };
  return { game, world, add, run, clk };
}
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const last = (p, type) => [...p.out].reverse().find((m) => m.type === type);
const at = (world, id) => world.props.find((q) => q.npcId === id);
const stand = (world, p, id) => { const n = at(world, id); p.x = n.x; p.y = n.y + 1; if (!world.walkable(p.x, p.y)) { p.x = n.x + 1; p.y = n.y; } p.intent = null; };
const take = (game, p, id) => game.takeAny(p, id);

test('NPC layout: each is placed by their theme on a walkable spot; Marla no longer sells farming/fishing/mining supplies', () => {
  const { world } = setup(); const ids = data.config.npcs.map((n) => n.id); assert.deepEqual(ids, ['farmer', 'fisher', 'miner', 'woodcutter', 'mage', 'slayer', 'stylist', 'capemaster', 'guildmaster', 'smith', 'cook', 'firetender', 'fletcher', 'crafter']);
  assert.deepEqual(data.config.npcs.map((n) => n.race), ['leprechaun', 'hillbilly', 'dwarf', 'elf', 'mage', 'slayer', 'human', 'human', 'human', 'human', 'human', 'human', 'human', 'human']);
  const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const where = (id) => zoneName(at(world, id).x, at(world, id).y);
  assert.deepEqual(['woodcutter', 'miner', 'fisher', 'farmer', 'guildmaster', 'slayer', 'capemaster', 'stylist', 'smith', 'cook', 'firetender', 'fletcher', 'crafter'].map(where), ['Woodcutting Guild', 'Mining Guild', 'Fishing Guild', 'Farming Guild', "Adventurers' Hall", "Slayers' Lounge", 'Hall of Capes', 'Hall of Capes', 'Smithing Guild', 'Cooking Guild', 'Firemaking Guild', 'Fletching Guild', 'Crafting Guild'], 'each helper lives on their guild floor');
  assert.equal(where('mage'), 'The Rune Shrine', 'Zephyr stays by his portal');
  for (const n of world.props.filter((p) => p.kind === 'npc')) assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => world.walkable(n.x + a, n.y + b)), 'reachable ' + n.npcId);
  const marla = data.config.shop.stock;
  for (const id of ['trowel', 'watering_can', 'seed_potato', 'seed_mint', 'small_net', 'fine_net', 'fishing_rod', 'bronze_pickaxe', 'bronze_hatchet']) assert.ok(!marla.includes(id), id + ' moved off Marla');
  const farmer = data.config.npcs[0]; for (const id of ['trowel', 'watering_can', 'seed_potato', 'seed_onion', 'seed_wheat', 'seed_tomato', 'seed_mint']) assert.ok(farmer.sells.includes(id) && farmer.stores.includes(id), id);
  assert.ok(data.config.npcs[1].sells.includes('fishing_rod') && data.config.npcs[2].sells.includes('bronze_pickaxe') && data.config.npcs[3].sells.includes('bronze_hatchet'));
});

test('leprechaun shop: buy only own stock, needs Gold and proximity; sell only what they buy', () => {
  const { game, world, add } = setup(); const p = add(); give(game, p, 'gold', 1000);
  game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'trowel', qty: 1 }); assert.equal(count(p.inv, 'trowel'), 0, 'too far');
  stand(world, p, 'farmer');
  game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'trowel', qty: 1 }); assert.equal(count(p.inv, 'trowel'), 1);
  game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'seed_potato', qty: 10 }); assert.equal(count(p.inv, 'seed_potato'), 10); assert.equal(count(p.inv, 'gold'), 1000 - 25 - 50);
  game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'hammer', qty: 1 }); assert.equal(count(p.inv, 'hammer'), 1, 'hammer is not his stock (only the starting one)');
  game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'fishing_rod', qty: 1 }); assert.equal(count(p.inv, 'fishing_rod'), 0);
  game.handle(p, { type: 'npcBuy', npc: 'nobody', item: 'trowel', qty: 1 }); game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'trowel', qty: 0 }); game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'trowel', qty: 1000 });
  assert.equal(count(p.inv, 'trowel'), 1);
  const poor = add('Poor'); stand(world, poor, 'farmer'); game.handle(poor, { type: 'npcBuy', npc: 'farmer', item: 'trowel', qty: 1 }); assert.equal(count(poor.inv, 'trowel'), 0, 'cannot afford');
  // selling
  give(game, p, 'mirepotato', 2); const m0 = count(p.inv, 'gold');
  game.handle(p, { type: 'npcSell', npc: 'farmer', slot: p.inv.findIndex((s) => s && s.id === 'mirepotato') }); assert.equal(count(p.inv, 'mirepotato'), 1); assert.equal(count(p.inv, 'gold'), m0 + 3);
  game.handle(p, { type: 'npcSell', npc: 'farmer', slot: p.inv.findIndex((s) => s && s.id === 'bronze_dagger') }); assert.equal(count(p.inv, 'bronze_dagger'), 1, 'does not buy daggers');
  game.handle(p, { type: 'npcSell', npc: 'farmer', slot: p.inv.findIndex((s) => s && s.id === 'seed_potato') }); assert.equal(count(p.inv, 'seed_potato'), 0, 'whole seed stack sold');
  // fisher / miner stock
  const q = add('Other'); give(game, q, 'gold', 500); stand(world, q, 'fisher');
  for (const id of ['small_net', 'fine_net', 'fishing_rod']) { game.handle(q, { type: 'npcBuy', npc: 'fisher', item: id, qty: 1 }); }
  assert.equal(count(q.inv, 'fine_net'), 1); assert.equal(count(q.inv, 'fishing_rod'), 1);
  stand(world, q, 'miner'); game.handle(q, { type: 'npcBuy', npc: 'miner', item: 'bronze_pickaxe', qty: 1 }); assert.equal(count(q.inv, 'bronze_pickaxe'), 2);
  give(game, q, 'copper_ore'); game.handle(q, { type: 'npcSell', npc: 'miner', slot: q.inv.findIndex((s) => s && s.id === 'copper_ore') }); assert.equal(count(q.inv, 'copper_ore'), 0);
  stand(world, q, 'miner'); game.handle(q, { type: 'npcSell', npc: 'fisher', slot: 0 }); // wrong NPC / out of range: ignored
});

test('leprechaun storage: tools+seeds only, per NPC, stored tools do NOT count (take them out and equip them), seeds are planted from storage, state persists', () => {
  const { game, world, add, run } = setup(); const p = add(); give(game, p, 'gold', 500); stand(world, p, 'farmer');
  for (const id of ['trowel', 'watering_can']) game.handle(p, { type: 'npcBuy', npc: 'farmer', item: id, qty: 1 });
  game.handle(p, { type: 'npcBuy', npc: 'farmer', item: 'seed_potato', qty: 5 });
  const mv = (dir, item, qty) => game.handle(p, { type: 'npcStore', npc: 'farmer', dir, item, qty });
  mv('in', 'trowel'); mv('in', 'watering_can'); mv('in', 'seed_potato', 3);
  assert.equal(count(p.inv, 'trowel'), 0); assert.equal(count(p.inv, 'seed_potato'), 2); assert.deepEqual(p.npcStore.farmer, { trowel: 1, watering_can: 1, seed_potato: 3 });
  mv('in', 'gold'); mv('in', 'bronze_hatchet'); mv('in', 'copper_ore'); assert.equal(Object.keys(p.npcStore.farmer).length, 3, 'only farming tools/seeds can be stored');
  game.handle(p, { type: 'npcStore', npc: 'fisher', dir: 'in', item: 'seed_potato' }); assert.equal(count(p.inv, 'seed_potato'), 2, 'fisher is too far away / does not store seeds');
  assert.ok(!game.hasTool(p, 'trowel') && !game.hasTool(p, 'wcan'), 'stored tools do not count');
  mv('out', 'trowel'); mv('out', 'watering_can'); wield(game, p, 'trowel'); assert.ok(game.hasTool(p, 'trowel'), 'equipped trowel counts');
  // plant: uses pack seeds first, then stored seeds; no trowel in the pack needed
  const plot = world.farmPlots[0]; p.x = plot.x; p.y = plot.y + 1;
  for (let i = 0; i < 5; i++) { p.x = world.farmPlots[i].x; p.y = world.farmPlots[i].y + 1; game.handle(p, { type: 'plant', i, seed: 'seed_potato' }); }
  assert.equal(p.farm.patches.slice(0, 5).filter(Boolean).length, 5, 'all five planted'); assert.equal(count(p.inv, 'seed_potato'), 0); assert.equal(p.npcStore.farmer.seed_potato, undefined, 'bank emptied');
  p.x = world.farmPlots[0].x; p.y = world.farmPlots[0].y + 1; game.handle(p, { type: 'water', i: 0 }); assert.equal(p.farm.patches[0].watered, false, 'trowel in hand, not a watering can');
  wield(game, p, 'watering_can'); game.handle(p, { type: 'water', i: 0 }); assert.equal(p.farm.patches[0].watered, true, 'equipped watering can works');
  // withdraw: partial when the pack is nearly full
  stand(world, p, 'farmer'); game.handle(p, { type: 'unequip', slot: 'mainhand' }); mv('in', 'trowel'); mv('in', 'watering_can'); mv('out', 'trowel'); assert.equal(count(p.inv, 'trowel'), 1); assert.equal(p.npcStore.farmer.trowel, undefined);
  mv('in', 'trowel'); mv('in', 'watering_can', 5);
  p.inv = p.inv.map((s) => s || { id: 'bone', qty: 1 }); mv('out', 'trowel'); assert.equal(count(p.inv, 'trowel'), 0, 'full pack: nothing withdrawn'); assert.ok(p.npcStore.farmer.trowel);
  // persistence + validation
  const saved = JSON.parse(JSON.stringify(game.serialize(p))); saved.npcStore.fisher = { trowel: 4, fine_net: 2 }; saved.npcStore.ghost = { trowel: 1 }; saved.npcStore.farmer.junk = 3; saved.npcStore.farmer.trowel = -5;
  game.removePlayer(p); const q = game.addPlayer(saved, () => {}); assert.deepEqual(q.npcStore.fisher, { fine_net: 2 }); assert.equal(q.npcStore.ghost, undefined); assert.equal(q.npcStore.farmer.junk, undefined); assert.equal(q.npcStore.farmer.trowel, undefined);
  // stored net/pickaxe/rod are usable for gathering
  const r = add('Fisher2'); r.inv = r.inv.map((s) => (s && ['small_net', 'bronze_pickaxe'].includes(s.id) ? null : s)); assert.ok(!game.hasTool(r, 'net') && !game.hasTool(r, 'pickaxe'));
  stand(world, r, 'fisher'); give(game, r, 'gold', 200); game.handle(r, { type: 'npcBuy', npc: 'fisher', item: 'fishing_rod', qty: 1 }); game.handle(r, { type: 'npcStore', npc: 'fisher', dir: 'in', item: 'fishing_rod' });
  assert.equal(game.toolTier(r, 'rod'), 0, 'a stored rod does not count'); game.handle(r, { type: 'npcStore', npc: 'fisher', dir: 'out', item: 'fishing_rod' }); wield(game, r, 'fishing_rod');
  assert.equal(game.toolTier(r, 'rod'), 1); assert.equal(count(r.inv, 'fishing_rod'), 0);
  run(1);
});

test('slayer master: tasks scale with combat level, kills count, completion pays Gold + points + XP, streak bonus, cancel and rewards', () => {
  const { game, world, add } = setup(3); const p = add(); stand(world, p, 'slayer');
  const kill = (id) => { const m = game.monsters.find((x) => x.def.id === id); m.alive = true; game.killMonster(m, p); };
  assert.equal(game.combatLevel(p), 3);
  game.handle(p, { type: 'slayer', action: 'get' }); const t = p.slayer.task; assert.equal(t.monster, 'marsh_skitter', 'a fresh character only qualifies for skitters');
  assert.ok(t.total >= 8 && t.total <= 15 && t.left === t.total);
  game.handle(p, { type: 'slayer', action: 'get' }); assert.equal(p.slayer.task.total, t.total, 'cannot stack tasks');
  kill('thornhide_boar'); assert.equal(p.slayer.task.left, t.total, 'off-task kills do not count');
  const m0 = count(p.inv, 'gold'); kill('marsh_skitter'); assert.equal(p.slayer.task.left, t.total - 1); assert.ok(p.skills.slayer > 0);
  for (let i = 1; i < t.total; i++) kill('marsh_skitter');
  assert.equal(p.slayer.task, null); assert.equal(p.slayer.points, 4); assert.equal(p.slayer.streak, 1); assert.equal(p.slayer.done, 1);
  assert.ok(p.inv.some((s) => s && s.id === 'gold') && count(p.inv, 'gold') >= m0 + 6 * t.total, 'Gold paid');
  assert.equal(last(p, 'slayer').task, null); assert.equal(last(p, 'slayer').points, 4);
  // streak bonus on the 10th task
  p.slayer.streak = 9; game.handle(p, { type: 'slayer', action: 'get' }); const t2 = p.slayer.task.total; for (let i = 0; i < t2; i++) kill('marsh_skitter');
  assert.equal(p.slayer.points, 4 + 4 * data.slayer.streakMult, 'every 10th task pays x5 points');
  // harder tasks unlock with combat level
  for (const s of ['blade', 'might', 'guard', 'vigor']) p.skills[s] = game.xpTable[20];
  const seen = new Set(); for (let i = 0; i < 400; i++) { p.slayer.task = null; game.handle(p, { type: 'slayer', action: 'get' }); seen.add(p.slayer.task.monster); }
  assert.ok(seen.has('ashbone_walker') && seen.has('cellar_gnawer') && !seen.has('hollow_warden'), [...seen].join());
  // cancel costs points and breaks the streak
  p.slayer.points = 5; p.slayer.streak = 4; game.handle(p, { type: 'slayer', action: 'cancel' }); assert.ok(p.slayer.task, 'not enough points'); assert.equal(p.slayer.streak, 4);
  p.slayer.points = 25; game.handle(p, { type: 'slayer', action: 'cancel' }); assert.equal(p.slayer.task, null); assert.equal(p.slayer.points, 25 - data.slayer.cancelCost); assert.equal(p.slayer.streak, 0);
  // reward shop
  p.slayer.points = 10; game.handle(p, { type: 'slayer', action: 'buy:slayer_ration' }); assert.equal(count(p.inv, 'slayer_ration'), 1); assert.equal(p.slayer.points, 0);
  game.handle(p, { type: 'slayer', action: 'buy:slayer_ration' }); assert.equal(count(p.inv, 'slayer_ration'), 1, 'no points left'); game.handle(p, { type: 'slayer', action: 'buy:nothing' });
  assert.ok(data.items.slayer_ration.heal > 20);
  // distance + persistence
  p.x = 10; p.y = 10; p.slayer.task = null; game.handle(p, { type: 'slayer', action: 'get' }); assert.equal(p.slayer.task, null, 'must be at the Slayer Master');
  stand(world, p, 'slayer'); game.handle(p, { type: 'slayer', action: 'get' }); const saved = JSON.parse(JSON.stringify(game.serialize(p))); game.removePlayer(p);
  const q = game.addPlayer(saved, () => {}); assert.deepEqual(q.slayer.task, saved.slayer.task); assert.equal(q.slayer.done, saved.slayer.done);
  saved.slayer.task = { monster: 'dragon', left: 3, total: 3 }; saved.slayer.points = -4; game.removePlayer(q); const r = game.addPlayer(saved, () => {}); assert.equal(r.slayer.task, null); assert.equal(r.slayer.points, 0 + (Number.isInteger(saved.slayer.points) && saved.slayer.points >= 0 ? saved.slayer.points : 0));
});

test('woodcutting elf: sells/stores hatchets (a stored hatchet does not chop), buys logs', () => {
  const { game, world, add } = setup(); const p = add(); give(game, p, 'gold', 200); stand(world, p, 'woodcutter');
  game.handle(p, { type: 'npcBuy', npc: 'woodcutter', item: 'bronze_hatchet', qty: 1 }); assert.equal(count(p.inv, 'bronze_hatchet'), 2);
  game.handle(p, { type: 'npcStore', npc: 'woodcutter', dir: 'in', item: 'bronze_hatchet', qty: 2 }); assert.equal(count(p.inv, 'bronze_hatchet'), 0); assert.ok(!game.hasTool(p, 'hatchet'), 'a stored hatchet is not in hand');
  give(game, p, 'logs', 3); const m0 = count(p.inv, 'gold'); game.handle(p, { type: 'npcSell', npc: 'woodcutter', slot: p.inv.findIndex((s) => s && s.id === 'logs') }); assert.ok(count(p.inv, 'gold') > m0);
  game.handle(p, { type: 'npcStore', npc: 'fisher', dir: 'in', item: 'bronze_hatchet' }); game.handle(p, { type: 'npcStore', npc: 'woodcutter', dir: 'in', item: 'copper_ore' }); assert.equal(Object.keys(p.npcStore.woodcutter).length, 1);
});

test('talking to an NPC walks there and opens the right window', () => {
  const { game, world, add, run } = setup(); const p = add(); const fm = at(world, 'farmer'); p.x = fm.x; p.y = fm.y + 5; run(1);
  game.handle(p, { type: 'npc', id: 'farmer' }); run(40); assert.equal(last(p, 'npcOpen').id, 'farmer');
  p.out = []; { const sl = at(world, 'slayer'); p.x = sl.x; p.y = sl.y + 5; run(1); } game.handle(p, { type: 'npc', id: 'slayer' }); run(80); assert.equal(last(p, 'slayer').open, true);
  p.out = []; game.handle(p, { type: 'npc', id: 'nobody' }); run(2); assert.equal(p.intent, null);
});

test('Brokk keeps chisel+hammer, Elowen keeps knife+tinderbox, the leprechaun keeps the needle; stored tools are not in hand', () => {
  const { game, world, add } = setup(); const p = add(); p.inv = p.inv.map(() => null);
  const want = { crafter: ['chisel', 'needle'], smith: ['hammer'], fletcher: ['knife'], firetender: ['tinderbox'] };
  for (const [npc, items] of Object.entries(want)) {
    stand(world, p, npc);
    for (const it of items) {
      give(game, p, it, 1); game.handle(p, { type: 'npcStore', npc, dir: 'in', item: it });
      assert.equal(count(p.inv, it), 0, `${it} stored with ${npc}`); assert.equal(p.npcStore[npc][it], 1);
      assert.ok(!game.hasTool(p, data.items[it].tool), `stored ${it} is not in hand`);
    }
  }
  stand(world, p, 'fisher'); give(game, p, 'needle', 1); game.handle(p, { type: 'npcStore', npc: 'fisher', dir: 'in', item: 'needle' }); assert.equal(count(p.inv, 'needle'), 1, 'wrong NPC refuses');
});

test('playerView.face points at what the player is working on (monster, node), and is absent when idle', () => {
  const { game, world, add } = setup(); const p = add();
  assert.equal(game.playerView(p).face, undefined);
  const m = game.monsters.find((x) => x.alive); p.intent = { type: 'attack', id: m.id }; assert.deepEqual(game.playerView(p).face, { x: m.x, y: m.y });
  const n = game.nodes.find((x) => !x.depleted); p.intent = { type: 'gather', id: n.id }; assert.deepEqual(game.playerView(p).face, { x: n.x, y: n.y });
  p.intent = null; p.crafting = { recipe: Object.keys(data.recipes)[0], timer: 0, left: 1 }; game.stationTiles.length && assert.ok(game.playerView(p).face);
});

test('Mage by the realm portal sells staffs/runes, stores essence; tools moved off Marla to Elowen, Brokk and the leprechaun', () => {
  const { game, world, add } = setup(); const c = data.config, npc = (id) => c.npcs.find((n) => n.id === id);
  assert.deepEqual(c.shop.stock, []);
  const mage = npc('mage'), por = world.props.find((q) => q.id === 'town_portal'); assert.ok(por && Math.max(Math.abs(por.x - mage.x), Math.abs(por.y - mage.y)) <= 3, 'mage stands beside the realm portal');
  for (const id of ['staff_air', 'staff_water', 'staff_earth', 'staff_fire', 'air_rune', 'water_rune', 'earth_rune', 'fire_rune']) assert.ok(mage.sells.includes(id), id);
  for (const id of ['rune_essence', 'cosmic_rune', 'staff_air', 'air_rune']) assert.ok(mage.stores.includes(id), 'stores ' + id);
  for (const id of ['knife', 'bronze_arrow', 'thorn_shortbow']) assert.ok(npc('fletcher').sells.includes(id), 'Robin ' + id); assert.ok(npc('firetender').sells.includes('tinderbox'), 'Ember tinderbox');
  assert.ok(npc('smith').sells.includes('hammer'), 'Magnus hammer'); assert.ok(npc('crafter').sells.includes('chisel'), 'Tilda chisel');
  for (const id of ['needle', 'ring_mould', 'amulet_mould']) assert.ok(npc('crafter').sells.includes(id), 'Tilda ' + id);
  const p = add(); give(game, p, 'gold', 500); stand(world, p, 'mage');
  game.handle(p, { type: 'npcBuy', npc: 'mage', item: 'staff_fire', qty: 1 }); assert.equal(count(p.inv, 'staff_fire'), 1);
  game.handle(p, { type: 'npcBuy', npc: 'mage', item: 'air_rune', qty: 10 }); assert.equal(count(p.inv, 'air_rune'), 10);
  give(game, p, 'rune_essence', 10); game.handle(p, { type: 'npcStore', npc: 'mage', item: 'rune_essence', dir: 'in' });
  assert.equal(count(p.inv, 'rune_essence'), 0); assert.equal(p.npcStore.mage.rune_essence, 10);
  game.handle(p, { type: 'npcStore', npc: 'mage', item: 'rune_essence', dir: 'out', qty: 5 }); assert.equal(count(p.inv, 'rune_essence'), 5);
  stand(world, p, 'fletcher'); game.handle(p, { type: 'npcBuy', npc: 'fletcher', item: 'knife', qty: 1 }); assert.ok(count(p.inv, 'knife') >= 1);
  const q = add('Q'); give(game, q, 'gold', 100); stand(world, q, 'crafter'); game.handle(q, { type: 'npcBuy', npc: 'crafter', item: 'chisel', qty: 1 }); assert.equal(count(q.inv, 'chisel'), 2, 'start kit chisel + bought');
});
