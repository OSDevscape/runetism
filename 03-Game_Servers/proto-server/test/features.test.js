import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
import { wield } from './helpers.js';
import { upgradeCost, normalizeStorage, newStorage } from '../src/storage.js';

const data = loadData(); const sc = data.config.storage;
function setup(seed = 7) {
  const world = buildWorld(data); const clk = { t: 1_000_000 }; const comm = [];
  const game = new Game(data, world, { rng: mulberry32(seed), clock: () => clk.t, onCommunity: (c, e) => comm.push(e) });
  const add = (name = 'Tester') => { const p = game.addPlayer(game.newCharacter(name), (m) => p.out.push(m)); p.out = []; return p; };
  const run = (n, until) => { for (let i = 0; i < n; i++) { game.tick(); if (until && until()) return true; } return !until; };
  return { game, world, add, run, clk, comm };
}
const place = (p, x, y) => { p.x = x; p.y = y; p.intent = null; };
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const last = (p, type) => [...p.out].reverse().find((m) => m.type === type);
const msgs = (g, p) => g.events.filter((e) => e.to === p.id && e.type === 'msg').map((e) => e.text);
const O = 96; // the hometown sits in the middle of the surface (0.26)
const CH = [30 + O, 36 + O], CC = [34 + O, 36 + O], RANGE = [36 + O, 35 + O];
const openPersonal = (g, p, pin = '1234') => { place(p, ...CH); g.handle(p, { type: 'chest', kind: 'personal' }); g.tick(); g.handle(p, { type: 'chestPin', pin }); };
const xpFor = (L) => data.config && loadDataXp(L);
const loadDataXp = (L) => new Game(data, buildWorld(data)).xpTable[L];

test('personal chest: PIN is set on first open, required afterwards, wrong PINs lock out (even across relog)', () => {
  const { game, add, run } = setup(); const p = add();
  place(p, ...CH); game.handle(p, { type: 'chest', kind: 'personal' }); run(3);
  assert.equal(last(p, 'chest').mode, 'setpin');
  game.handle(p, { type: 'chestPin', pin: '12' }); assert.equal(p.chest.unlocked, false); // must be 4 digits
  game.handle(p, { type: 'chestPin', pin: 'abcd' }); assert.equal(p.chest.unlocked, false);
  game.handle(p, { type: 'chestPin', pin: '4821' }); assert.equal(p.chest.unlocked, true); assert.equal(last(p, 'chest').mode, 'open');
  assert.ok(!JSON.stringify(p.storage).includes('4821'), 'PIN never stored in plaintext');
  game.handle(p, { type: 'chestClose' }); assert.equal(p.chest, null);
  game.handle(p, { type: 'chest', kind: 'personal' }); run(3); assert.equal(last(p, 'chest').mode, 'open', 'stays unlocked for the rest of the session');
  p.storageUnlocked = false; game.handle(p, { type: 'chestClose' }); game.handle(p, { type: 'chest', kind: 'personal' }); run(3); assert.equal(last(p, 'chest').mode, 'locked');
  for (let i = 0; i < 3; i++) game.handle(p, { type: 'chestPin', pin: '0000' });
  game.handle(p, { type: 'chestPin', pin: '4821' }); assert.equal(p.chest.unlocked, false, 'locked out even with the right PIN');
  // relogging does not reset the lockout
  const saved = game.serialize(p); game.removePlayer(p); const p2 = game.addPlayer(saved, (m) => p2.out.push(m)); p2.out = [];
  place(p2, ...CH); game.handle(p2, { type: 'chest', kind: 'personal' }); run(3);
  game.handle(p2, { type: 'chestPin', pin: '4821' }); assert.equal(p2.chest.unlocked, false);
  run(sc.pinLockTicks + 2); game.handle(p2, { type: 'chestPin', pin: '4821' }); assert.equal(p2.chest.unlocked, true);
});

test('personal chest: deposit/withdraw, stacking, partial qty, per-player instances, persistence', () => {
  const { game, add, run } = setup(); const a = add('Alice'), b = add('Bobby');
  openPersonal(game, a); give(game, a, 'gold', 500); give(game, a, 'copper_ore', 2);
  const slot = (p, id) => p.inv.findIndex((s) => s && s.id === id);
  game.handle(a, { type: 'chestMove', dir: 'in', slot: slot(a, 'gold'), qty: 200 }); assert.equal(count(a.inv, 'gold'), 300); assert.equal(count(a.storage.items, 'gold'), 200);
  game.handle(a, { type: 'chestMove', dir: 'in', slot: slot(a, 'gold') }); assert.equal(count(a.inv, 'gold'), 0); assert.equal(count(a.storage.items, 'gold'), 500);
  game.handle(a, { type: 'chestMove', dir: 'in', slot: slot(a, 'copper_ore') }); game.handle(a, { type: 'chestMove', dir: 'in', slot: slot(a, 'copper_ore') });
  assert.equal(count(a.storage.items, 'copper_ore'), 2);
  // bad input never moves anything
  const before = JSON.stringify(a.storage.items);
  for (const m of [{ dir: 'in', slot: -1 }, { dir: 'in', slot: 99 }, { dir: 'in', slot: 'x' }, { dir: 'sideways', slot: 0 }, { dir: 'out', slot: 500 }, { dir: 'out', slot: 0.5 }]) game.handle(a, { type: 'chestMove', ...m });
  assert.equal(JSON.stringify(a.storage.items), before);
  game.handle(a, { type: 'chestMove', dir: 'out', slot: a.storage.items.findIndex((s) => s && s.id === 'gold'), qty: 100 }); assert.equal(count(a.inv, 'gold'), 100);
  // Bobby has his own separate, still-unset chest
  place(b, ...CH); game.handle(b, { type: 'chest', kind: 'personal' }); run(3); assert.equal(last(b, 'chest').mode, 'setpin');
  game.handle(b, { type: 'chestMove', dir: 'out', slot: 0 }); assert.equal(count(b.storage.items, 'gold'), 0);
  // a locked chest cannot be used
  const c = add('Carol'); place(c, ...CH); game.handle(c, { type: 'chest', kind: 'personal' }); run(3); give(game, c, 'gold', 5);
  game.handle(c, { type: 'chestMove', dir: 'in', slot: c.inv.findIndex((s) => s && s.id === 'gold') }); assert.equal(count(c.inv, 'gold'), 5);
  // persistence round-trip
  const re = normalizeStorage(JSON.parse(JSON.stringify(game.serialize(a))).storage, sc);
  assert.equal(count(re.items, 'gold'), 400); assert.ok(re.pin);
});

test('personal chest: capacity, full inventory on withdraw, closes when you walk away', () => {
  const { game, add, run } = setup(); const p = add(); openPersonal(game, p);
  p.storage.items.fill({ id: 'bone', qty: 1 }); // every chest slot full of non-stackables
  give(game, p, 'copper_ore'); game.handle(p, { type: 'chestMove', dir: 'in', slot: p.inv.findIndex((s) => s && s.id === 'copper_ore') });
  assert.equal(count(p.inv, 'copper_ore'), 1, 'storage full: item stays in inventory');
  p.inv = p.inv.map((s, i) => s || { id: 'bone', qty: 1 }); // fill inventory
  game.handle(p, { type: 'chestMove', dir: 'out', slot: 0 }); assert.equal(count(p.storage.items, 'bone'), sc.baseSlots, 'inventory full: nothing withdrawn');
  place(p, 30, 30); run(2); assert.equal(p.chest, null); assert.equal(last(p, 'chest').mode, 'closed');
  game.handle(p, { type: 'chestMove', dir: 'out', slot: 0 }); assert.equal(count(p.storage.items, 'bone'), sc.baseSlots);
});

test('personal chest: slot upgrades are incremental in size and cost, paid in Gold, capped', () => {
  const { game, add } = setup(); const p = add(); openPersonal(game, p);
  assert.equal(p.storage.slots, sc.baseSlots); const costs = [];
  game.handle(p, { type: 'chestBuy' }); assert.equal(p.storage.slots, sc.baseSlots, 'cannot afford');
  for (let i = 0; i < 3; i++) { const c = upgradeCost(p.storage, sc); costs.push(c); give(game, p, 'gold', c); game.handle(p, { type: 'chestBuy' }); assert.equal(count(p.inv, 'gold'), 0); }
  assert.deepEqual(costs, [sc.upgradeBaseCost, sc.upgradeBaseCost + sc.upgradeCostStep, sc.upgradeBaseCost + 2 * sc.upgradeCostStep]);
  assert.equal(p.storage.slots, sc.baseSlots + 3 * sc.slotsPerUpgrade); assert.equal(p.storage.items.length, p.storage.slots);
  const st = newStorage(sc); st.slots = sc.maxSlots; assert.equal(upgradeCost(st, sc), null);
  const big = normalizeStorage({ slots: 99999, items: [] }, sc); assert.equal(big.slots, sc.maxSlots);
  // upgraded size survives a save/load
  assert.equal(normalizeStorage(JSON.parse(JSON.stringify(p.storage)), sc).slots, p.storage.slots);
});

test('community chest: 250 free slots, shared by everyone, no PIN, no upgrades, changes are reported', () => {
  const { game, add, run, comm } = setup(); const a = add('Alice'), b = add('Bobby');
  place(a, ...CC); game.handle(a, { type: 'chest', kind: 'community' }); run(3);
  const o = last(a, 'chest'); assert.equal(o.mode, 'open'); assert.equal(o.slots, 250); assert.equal(o.items.length, 250);
  give(game, a, 'copper_ore', 1); game.handle(a, { type: 'chestMove', dir: 'in', slot: a.inv.findIndex((s) => s && s.id === 'copper_ore') });
  assert.equal(comm.length, 1); assert.equal(comm[0].who, 'Alice');
  place(b, ...CC); game.handle(b, { type: 'chest', kind: 'community' }); run(3);
  assert.equal(count(last(b, 'chest').items, 'copper_ore'), 1);
  game.handle(a, { type: 'chestBuy' }); assert.equal(game.community.slots, 250);
  game.handle(b, { type: 'chestMove', dir: 'out', slot: game.community.items.findIndex((s) => s && s.id === 'copper_ore') });
  assert.equal(count(b.inv, 'copper_ore'), 1); assert.equal(count(last(a, 'chest').items, 'copper_ore'), 0, 'Alice sees the change live');
  assert.equal(comm.at(-1).dir, 'out'); assert.equal(comm.at(-1).who, 'Bobby');
  game.community.items.fill({ id: 'bone', qty: 1 }); give(game, a, 'copper_ore'); game.handle(a, { type: 'chestMove', dir: 'in', slot: a.inv.findIndex((s) => s && s.id === 'copper_ore') });
  assert.equal(count(game.community.items, 'copper_ore'), 0, 'full chest refuses');
});

test('firemaking: tinderbox + logs make a fire (xp, limits, expiry); needs the tool and the level', () => {
  const { game, add, run } = setup(); const p = add(); place(p, 20 + O, 30 + O);
  assert.equal(game.hasTool(p, 'tinderbox'), false, 'in the pack is not enough'); wield(game, p, 'tinderbox'); assert.ok(game.hasTool(p, 'tinderbox'));
  give(game, p, 'logs', 5); const slot = () => p.inv.findIndex((s) => s && s.id === 'logs');
  game.handle(p, { type: 'light', slot: slot() }); run(6, () => game.fires.length === 1);
  assert.equal(game.fires.length, 1); assert.deepEqual([game.fires[0].x, game.fires[0].y], [20 + O, 30 + O]); assert.equal(count(p.inv, 'logs'), 4); assert.equal(p.skills.firemaking, 40);
  place(p, 20 + O, 30 + O); game.handle(p, { type: 'light', slot: slot() }); run(8); assert.equal(game.fires.length, 1, 'one fire per tile'); assert.equal(count(p.inv, 'logs'), 4);
  for (const x of [21, 22, 23]) { place(p, x + O, 30 + O); game.handle(p, { type: 'light', slot: slot() }); run(8); }
  assert.equal(game.fires.length, 3, `max ${data.config.fire.maxPerPlayer} fires per player`);
  game.handle(p, { type: 'light', slot: p.inv.findIndex((s) => s && s.id === 'bone') }); // not burnable
  give(game, p, 'oak_logs'); game.handle(p, { type: 'light', slot: p.inv.findIndex((s) => s && s.id === 'oak_logs') }); assert.equal(p.intent, null, 'needs firemaking 15');
  game.handle(p, { type: 'unequip', slot: 'mainhand' }); p.inv = p.inv.map((s) => (s && s.id === 'tinderbox' ? null : s)); game.handle(p, { type: 'light', slot: slot() }); assert.equal(p.intent, null, 'needs a tinderbox');
  run(130); assert.equal(game.fires.length, 0, 'fires burn out');
});

test('cooking: grill at a fire or the range, burn chance falls with level, dishes heal different amounts', () => {
  const { game, add, run } = setup(5); const p = add(); place(p, ...RANGE); p.inv = p.inv.map((s) => (s && ['knife', 'needle', 'chisel'].includes(s.id) ? null : s));
  give(game, p, 'raw_shrimp', 20);
  game.handle(p, { type: 'craft', recipe: 'grill_shrimp', count: 22 }); run(120);
  const cooked = count(p.inv, 'cooked_shrimp'), burnt = count(p.inv, 'burnt_food');
  assert.equal(cooked + burnt, 22); assert.ok(burnt >= 1 && cooked > burnt, `${cooked} cooked, ${burnt} burnt`);
  assert.equal(game.level(p, 'cooking') > 1, true);
  // high level never burns
  p.skills.cooking = game.xpTable[20]; p.inv = p.inv.map((s) => (s && s.id === 'cooked_shrimp' ? null : s)); give(game, p, 'raw_shrimp', 10); const b0 = count(p.inv, 'burnt_food');
  game.handle(p, { type: 'craft', recipe: 'grill_shrimp', count: 10 }); run(60); assert.equal(count(p.inv, 'burnt_food'), b0);
  // not near a range: refused
  place(p, 10 + O, 10 + O); give(game, p, 'raw_shrimp'); game.handle(p, { type: 'craft', recipe: 'grill_shrimp' }); assert.equal(p.crafting, null);
  // a lit fire counts as a range
  place(p, 20 + O, 30 + O); give(game, p, 'logs'); wield(game, p, 'tinderbox'); game.handle(p, { type: 'light', slot: p.inv.findIndex((s) => s && s.id === 'logs') }); run(6);
  const c0 = count(p.inv, 'cooked_shrimp'); game.handle(p, { type: 'craft', recipe: 'grill_shrimp' }); run(6); assert.equal(count(p.inv, 'cooked_shrimp'), c0 + 1);
  game.handle(p, { type: 'useFire', id: game.fires[0].id }); place(p, 21 + O, 31 + O); run(4);
  // dishes: need exact ingredients and level; heal amounts differ
  p.skills.cooking = game.xpTable[40]; place(p, ...RANGE); p.inv = p.inv.map(() => null);
  for (const [id, q] of [['hearthwheat', 4], ['mirepotato', 5], ['raw_sardine', 1], ['bog_onion', 1], ['cooked_boar', 3], ['sunberry', 1], ['marshmint', 1]]) give(game, p, id, q);
  for (const r of ['cook_loaf', 'cook_loaf', 'cook_mash', 'cook_soup', 'cook_sammich', 'cook_stew']) { game.handle(p, { type: 'craft', recipe: r }); run(6); }
  const out = ['hearth_loaf', 'mirepotato_mash', 'fish_soup', 'boar_sammich', 'warden_stew'];
  for (const o of out) assert.equal(count(p.inv, o), 1, o);
  p.hp = 1; p.skills.vigor = game.xpTable[60]; const healed = [];
  for (const o of out) { p.hp = 1; game.handle(p, { type: 'eat', slot: p.inv.findIndex((s) => s && s.id === o) }); healed.push(p.hp - 1); }
  assert.deepEqual(healed, out.map((o) => data.items[o].heal)); assert.equal(new Set(healed).size, 5);
  game.handle(p, { type: 'craft', recipe: 'cook_pike_pie' }); run(6); assert.equal(count(p.inv, 'pike_pie'), 0, 'missing ingredients');
  p.skills.cooking = 0; give(game, p, 'raw_trout'); game.handle(p, { type: 'craft', recipe: 'grill_trout' }); run(6); assert.equal(count(p.inv, 'cooked_trout'), 0, 'level 20 needed');
});

test('farming: plant, water, grow on the wall clock, harvest, locked plots, incremental plot prices', () => {
  const { game, add, run, clk, world } = setup(); const p = add(); const P = world.farmPlots; const at = (i) => place(p, P[i].x, P[i].y + 1);
  const tool = (id) => { const i = p.inv.findIndex((x) => x && x.id === id); if (i >= 0 && p.equip.mainhand !== id) game.handle(p, { type: 'equip', slot: i }); }; // the right tool in hand, if you have it
  const seed = (id = 'seed_potato') => p.inv.findIndex((s) => s && s.id === id);
  assert.equal(P.length, 12); assert.equal(p.farm.unlocked, 6); assert.equal(game.farmView(p).plots.length, 12);
  at(0); tool('trowel'), game.handle(p, { type: 'plant', i: 0, seed: 'seed_potato' }); assert.equal(p.farm.patches[0], null, 'no seed yet');
  tool('trowel'), game.handle(p, { type: 'plant', i: 0, seed: 'seed_potato' }); give(game, p, 'seed_potato', 3); give(game, p, 'seed_wheat', 1);
  tool('trowel'), game.handle(p, { type: 'plant', i: 0, seed: 'seed_potato' }); assert.equal(p.farm.patches[0], null, 'needs a trowel'); give(game, p, 'trowel');
  tool('trowel'), game.handle(p, { type: 'plant', i: 0, seed: 'seed_potato' }); assert.ok(p.farm.patches[0]); assert.equal(count(p.inv, 'seed_potato'), 2); assert.ok(p.skills.farming > 0);
  tool('trowel'), game.handle(p, { type: 'plant', i: 0, seed: 'seed_potato' }); assert.equal(count(p.inv, 'seed_potato'), 2, 'plot already used');
  tool('trowel'), game.handle(p, { type: 'plant', i: 1, seed: 'seed_wheat' }); assert.equal(p.farm.patches[1], null, 'wheat needs Farming 10');
  tool('trowel'), game.handle(p, { type: 'plant', i: 7, seed: 'seed_potato' }); assert.equal(p.farm.patches[7], null, 'plot 8 is locked');
  place(p, 5, 5); tool('trowel'), game.handle(p, { type: 'plant', i: 2, seed: 'seed_potato' }); assert.equal(p.farm.patches[2], null, 'too far away'); at(0);
  game.handle(p, { type: 'harvest', i: 0 }); assert.equal(count(p.inv, 'mirepotato'), 0, 'not ripe');
  const g = data.crops.potato.growSeconds * 1000; clk.t += g * 0.5; tool('watering_can'), game.handle(p, { type: 'water', i: 0 }); assert.equal(p.farm.patches[0].watered, false, 'needs a watering can'); give(game, p, 'watering_can'); tool('watering_can'), game.handle(p, { type: 'water', i: 0 }); assert.equal(p.farm.patches[0].watered, true);
  const ready = game.farmView(p).plots[0].ready; assert.equal(ready, Math.round(1_000_000 + g * 0.75), 'watering cuts growth time by 25%');
  clk.t = ready - 1; game.handle(p, { type: 'harvest', i: 0 }); assert.equal(count(p.inv, 'mirepotato'), 0);
  clk.t = ready; const xp0 = p.skills.farming; game.handle(p, { type: 'harvest', i: 0 });
  const got = count(p.inv, 'mirepotato'); assert.ok(got >= 3 && got <= 5); assert.equal(p.farm.patches[0], null); assert.ok(p.skills.farming > xp0);
  // growth continues while offline (wall clock), survives save/load
  tool('trowel'), game.handle(p, { type: 'plant', i: 0, seed: 'seed_potato' }); const saved = JSON.parse(JSON.stringify(game.serialize(p))); game.removePlayer(p);
  clk.t += g + 1; const q = game.addPlayer(saved, (m) => q.out.push(m)); q.out = []; place(q, P[0].x, P[0].y + 1);
  game.handle(q, { type: 'harvest', i: 0 }); assert.ok(count(q.inv, 'mirepotato') >= 3, 'ripened while away');
  // full inventory keeps the crop
  place(q, P[3].x, P[3].y + 1); game.handle(q, { type: 'plant', i: 3, seed: 'seed_potato' }); clk.t += g + 1;
  q.inv = q.inv.map((s) => s || { id: 'bone', qty: 1 }); game.handle(q, { type: 'harvest', i: 3 }); assert.ok(q.farm.patches[3], 'crop stays when the pack is full');
  game.handle(q, { type: 'clearPlot', i: 3 }); assert.equal(q.farm.patches[3], null);
  // buying plots: incremental costs, needs Gold and presence at the farm
  const f = data.config.farming; q.inv = q.inv.map(() => null); give(game, q, 'gold', 100000); place(q, 5, 5);
  game.handle(q, { type: 'plotBuy' }); assert.equal(q.farm.unlocked, 6, 'must be at the farm'); place(q, P[0].x, P[0].y + 1);
  const spent = []; for (let i = 0; i < 6; i++) { const m0 = count(q.inv, 'gold'); game.handle(q, { type: 'plotBuy' }); spent.push(m0 - count(q.inv, 'gold')); }
  assert.deepEqual(spent, [0, 1, 2, 3, 4, 5].map((k) => f.plotBaseCost + f.plotCostStep * k)); assert.equal(q.farm.unlocked, 12);
  game.handle(q, { type: 'plotBuy' }); assert.equal(q.farm.unlocked, 12); assert.equal(game.farmView(q).nextCost, null);
  // plots are per-player
  const r = add('Other'); assert.equal(r.farm.patches.filter(Boolean).length, 0);
});

test('tools: iron tools gather faster than bronze; trout/pike need a rod; migration gives old saves a tinderbox', () => {
  const { game, add } = setup(); const p = add();
  assert.equal(game.toolTier(p, 'pickaxe'), 0); wield(game, p, 'bronze_pickaxe'); assert.equal(game.toolTier(p, 'pickaxe'), 1); wield(game, p, 'iron_pickaxe'); assert.equal(game.toolTier(p, 'pickaxe'), 2);
  assert.equal(game.toolTier(p, 'rod'), 0); assert.equal(data.nodes.trout_spot.tool, 'rod'); assert.equal(data.nodes.pike_spot.tool, 'rod'); assert.equal(data.nodes.sardine_spot.tool, 'net');
  const old = game.newCharacter('Oldie'); old.inv = old.inv.map((s) => (s && s.id === 'tinderbox' ? null : s)); delete old.ver; delete old.storage; delete old.farm;
  const o = game.addPlayer(old, () => {}); assert.ok(o.inv.some((x) => x && x.id === 'tinderbox'), 'old saves get a tinderbox in the pack'); assert.equal(o.storage.slots, sc.baseSlots); assert.equal(o.farm.unlocked, 6);
  for (const r of ['smith_iron_pickaxe', 'smith_iron_hatchet', 'smith_iron_legs', 'smith_iron_shield', 'smith_iron_dagger']) assert.ok(data.recipes[r], r);
});


test('lighting: log goes down, player steps west off it, then the log (not the player tile) catches fire', () => {
  const { game, add, run } = setup(); const p = add(); place(p, 20 + O, 30 + O); give(game, p, 'logs', 2); wield(game, p, 'tinderbox');
  game.handle(p, { type: 'light', slot: p.inv.findIndex((s) => s && s.id === 'logs' ) });
  assert.deepEqual(game.playerView(p).log, { x: 20 + O, y: 30 + O }, 'log shown on the ground while lighting');
  run(1); assert.deepEqual([p.x, p.y], [19 + O, 30 + O], 'stepped west first'); assert.equal(game.fires.length, 0);
  run(8, () => game.fires.length === 1); assert.equal(game.fires.length, 1); assert.deepEqual([game.fires[0].x, game.fires[0].y], [20 + O, 30 + O], 'fire on the log tile');
  assert.deepEqual([p.x, p.y], [19 + O, 30 + O]); assert.equal(game.playerView(p).log, undefined); assert.equal(count(p.inv, 'logs'), 1);
});

test('slot lock blocks deposits; Deposit All Inventory / Equipped skip locked items; locks survive a save', () => {
  const { game, add, comm } = setup(); const p = add();
  openPersonal(game, p); assert.equal(p.chest.unlocked, true);
  p.inv.fill(null); p.inv[0] = { id: 'bronze_pickaxe', qty: 1 }; p.inv[1] = { id: 'bronze_hatchet', qty: 1 }; p.inv[2] = { id: 'bronze_pickaxe', qty: 1 };
  game.handle(p, { type: 'lockSlot', slot: 0 }); assert.equal(game.isLocked(p, 0), true);
  game.handle(p, { type: 'chestMove', dir: 'in', slot: 0 }); assert.equal(p.inv[0].id, 'bronze_pickaxe', 'locked item stays');
  game.handle(p, { type: 'chestMove', dir: 'in', slot: 2 }); assert.equal(p.inv[0].id, 'bronze_pickaxe', 'the other pickaxe goes, the locked one stays'); assert.equal(p.inv[2], null);
  p.inv[2] = { id: 'bronze_pickaxe', qty: 1 }; p.equip.head = 'bronze_helm'; p.equip.body = 'bronze_body';
  game.handle(p, { type: 'chestDepositAll', what: 'inventory' });
  assert.deepEqual(p.inv.map((s) => s && s.id).filter(Boolean), ['bronze_pickaxe'], 'only the locked item is left');
  assert.equal(count(p.storage.items, 'bronze_hatchet'), 1);
  game.handle(p, { type: 'chestDepositAll', what: 'equipped' });
  assert.deepEqual(p.equip, {}); assert.equal(count(p.storage.items, 'bronze_helm'), 1); assert.equal(count(p.storage.items, 'bronze_body'), 1);
  // save and load keeps the lock
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.equal(game.isLocked(back, 0), true);
  game.handle(p, { type: 'lockSlot', slot: 0 }); assert.equal(game.isLocked(p, 0), false);
  // community chest: same buttons, logged
  const q = add('Other'); place(q, ...CC); game.handle(q, { type: 'chest', kind: 'community' }); game.tick(); game.tick(); game.tick();
  q.inv.fill(null); q.inv[0] = { id: 'bronze_hatchet', qty: 1 }; q.inv[1] = { id: 'bronze_hatchet', qty: 1 }; game.handle(q, { type: 'lockSlot', slot: 1 });
  game.handle(q, { type: 'chestDepositAll', what: 'inventory' });
  assert.equal(count(game.community.items, 'bronze_hatchet'), 1); assert.equal(q.inv[1].id, 'bronze_hatchet'); assert.ok(comm.some((e) => e.dir === 'in' && e.item === 'bronze_hatchet'));
});

test('noted items: take non-stackable items out as ONE note stack, any amount; a note goes back into a chest as the real item', () => {
  const { game, add } = setup(); const p = add();
  openPersonal(game, p); assert.equal(p.chest.unlocked, true);
  p.inv.fill(null); p.storage.items[0] = { id: 'bronze_sword', qty: 300 }; p.storage.items[1] = { id: 'gold', qty: 50 };
  assert.equal(game.data.items.note_bronze_sword.stack, true); assert.equal(game.data.items.note_bronze_sword.noteOf, 'bronze_sword'); assert.equal(game.data.items.note_gold, undefined, 'stackable items have no note');
  assert.equal(Object.keys(game.data.items).some((k) => k.startsWith('note_')), false, 'notes are not listed, only looked up');
  game.handle(p, { type: 'chestMove', dir: 'out', slot: 0, qty: 250, noted: true });
  assert.deepEqual(p.inv.filter(Boolean), [{ id: 'note_bronze_sword', qty: 250 }], '250 swords in ONE slot');
  game.handle(p, { type: 'chestMove', dir: 'out', slot: 0, noted: true }); // All: the other 50
  assert.deepEqual(p.inv.filter(Boolean), [{ id: 'note_bronze_sword', qty: 300 }]); assert.equal(p.storage.items[0], null);
  game.handle(p, { type: 'chestMove', dir: 'out', slot: 1, noted: true }); assert.equal(count(p.inv, 'gold'), 50, 'stackable items just come out normally');
  // plain (un-noted) withdraw still needs a slot per item
  game.handle(p, { type: 'chestMove', dir: 'in', slot: p.inv.findIndex((s) => s && s.id === 'note_bronze_sword'), qty: 40 });
  assert.equal(p.storage.items.find(Boolean).id, 'bronze_sword'); assert.equal(count(p.storage.items, 'bronze_sword'), 40); assert.equal(count(p.inv, 'note_bronze_sword'), 260);
  // Deposit All brings the rest back as real items; save/load keeps notes
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.equal(count(back.inv, 'note_bronze_sword'), 260);
  game.handle(p, { type: 'chestDepositAll', what: 'inventory' }); assert.equal(count(p.storage.items, 'bronze_sword'), 300); assert.equal(count(p.inv, 'note_bronze_sword'), 0);
});

test("Marla: sell a chosen amount of one item (locked slots stay), price is the shop rate", () => {
  const { game, add } = setup(); const p = add();
  place(p, game.shop.x, game.shop.y + 1); p.inv.fill(null);
  p.inv[0] = { id: 'bronze_sword', qty: 1 }; p.inv[1] = { id: 'bronze_sword', qty: 1 }; p.inv[2] = { id: 'bronze_sword', qty: 1 }; p.inv[3] = { id: 'note_bronze_sword', qty: 40 };
  game.lockSlot(p, 0);
  const each = game.sellPrice(p, game.data.items.bronze_sword);
  game.handle(p, { type: 'shopSellItem', item: 'bronze_sword', qty: 5 });
  assert.equal(count(p.inv, 'bronze_sword'), 1, 'the locked sword stayed'); assert.equal(count(p.inv, 'gold'), each * 2);
  game.handle(p, { type: 'shopSellItem', item: 'note_bronze_sword', qty: 15 });
  assert.equal(count(p.inv, 'note_bronze_sword'), 25); assert.equal(count(p.inv, 'gold'), each * 17, 'a note sells like the real items');
  game.handle(p, { type: 'shopSellItem', item: 'gold', qty: 1 }); assert.equal(count(p.inv, 'gold') > 0, true, 'gold is never sold');
  place(p, 10, 10); game.handle(p, { type: 'shopSellItem', item: 'note_bronze_sword', qty: 1 }); assert.equal(count(p.inv, 'note_bronze_sword'), 25, 'must be near the shop');
});

test('locking is only possible while a chest is open', () => {
  const { game, add } = setup(); const p = add(); p.inv.fill(null); p.inv[0] = { id: 'bronze_sword', qty: 1 };
  game.handle(p, { type: 'lockSlot', slot: 0 }); assert.equal(game.isLocked(p, 0), false, 'no chest open: refused');
  openPersonal(game, p); game.handle(p, { type: 'lockSlot', slot: 0 }); assert.equal(game.isLocked(p, 0), true);
  game.handle(p, { type: 'chestClose' }); game.handle(p, { type: 'lockSlot', slot: 0 }); assert.equal(game.isLocked(p, 0), true, 'chest closed: cannot unlock either');
});
