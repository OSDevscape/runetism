import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData();
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(9) }); const p = game.addPlayer(game.newCharacter('T'), (m) => p.out.push(m)); p.out = []; p.inv = p.inv.map(() => null); return { game, p }; };
const give = (game, p, id, q = 1) => game.giveItem(p, id, q);

test('skilling bags: three legendary bags, 25M each, one per gathering skill', () => {
  const L = data.config.skillBags.list; assert.deepEqual(L.map((b) => b.id).sort(), ['fish_barrel', 'gem_sack', 'log_bag', 'ore_sack']);
  for (const b of L) { const d = data.items[b.id]; assert.equal(d.bag, b.skill); assert.ok(d.value >= 800, 'legendary by value'); assert.equal(b.price, d.value); assert.ok(b.odds >= 1000); }
});
test('bag: moves items in and out, a full pack/bag stops, bags cannot nest, needs the bag in the pack', () => {
  const { game, p } = mk(); game.handle(p, { type: 'sbagMove', id: 'log_bag', dir: 'in', slot: 0 }); // no bag yet
  give(game, p, 'log_bag'); give(game, p, 'logs', 5); give(game, p, 'gold', 100);
  const lslot = p.inv.findIndex((s) => s && s.id === 'logs');
  game.handle(p, { type: 'sbagMove', id: 'log_bag', dir: 'in', slot: lslot, all: true });
  assert.equal(count(p.inv, 'logs'), 0); assert.equal(count(p.bags.log_bag, 'logs'), 5, 'all five logs moved');
  game.handle(p, { type: 'sbagMove', id: 'log_bag', dir: 'in', slot: p.inv.findIndex((s) => s && s.id === 'log_bag') }); assert.equal(count(p.bags.log_bag, 'log_bag'), 0, 'no nesting');
  game.handle(p, { type: 'sbagAll', id: 'log_bag', dir: 'out' }); assert.equal(count(p.inv, 'logs'), 5); assert.equal(count(p.bags.log_bag, 'logs'), 0);
  game.handle(p, { type: 'sbagAll', id: 'log_bag', dir: 'in' }); assert.equal(count(p.inv, 'gold'), 100, 'gold does not go in a log bag'); assert.equal(count(p.bags.log_bag, 'gold'), 0);
});
test('bag: gathering overflows into the matching bag when the pack is full, 27 + 28', () => {
  const { game, p } = mk(); give(game, p, 'log_bag'); for (let i = 0; i < 27; i++) game.giveItem(p, 'bronze_arrow', 1), p.inv[p.inv.findIndex((s) => !s)] = { id: 'logs', qty: 1 };
  p.inv = p.inv.map((s, i) => (i === 0 ? { id: 'log_bag', qty: 1 } : { id: 'logs', qty: 1 })); // 1 bag + 27 logs = full
  const d = data.nodes.thorn_tree || Object.values(data.nodes).find((n) => n.skill === 'woodcutting');
  assert.equal(game.gatherRoom(p, d), true, 'room in the bag'); for (let i = 0; i < 28; i++) game.giveGathered(p, d);
  assert.equal(count(p.bags.log_bag, d.yield), 28); assert.equal(game.gatherRoom(p, d), false, 'now everything is full');
  const q = mk(); q.p.inv = q.p.inv.map(() => ({ id: 'logs', qty: 1 })); assert.equal(q.game.gatherRoom(q.p, d), false, 'no bag, no room');
});
test('bag: saved with the hero and loaded back; Bram sells it for Gold; it cannot be dropped or sold', () => {
  const { game, p } = mk(); give(game, p, 'ore_sack'); give(game, p, 'copper_ore', 3); game.handle(p, { type: 'sbagAll', id: 'ore_sack', dir: 'in' });
  const saved = JSON.parse(JSON.stringify(game.serialize(p))); const q = game.addPlayer({ ...saved, name: 'T2' }, () => {}); assert.equal(count(q.bags.ore_sack, 'copper_ore'), 3);
  const bram = game.world.props.find((x) => x.kind === 'npc' && x.npcId === 'guildmaster'); p.x = bram.x; p.y = bram.y + 1;
  game.handle(p, { type: 'guildShop', action: 'bag:fish_barrel' }); assert.equal(count(p.inv, 'fish_barrel'), 0, 'not enough gold');
  give(game, p, 'gold', 25000000); game.handle(p, { type: 'guildShop', action: 'bag:fish_barrel' }); assert.equal(count(p.inv, 'fish_barrel'), 1); assert.equal(count(p.inv, 'gold'), 0);
  game.handle(p, { type: 'guildShop', action: 'bag:fish_barrel' }); assert.equal(count(p.inv, 'fish_barrel'), 1, 'only one');
  const gi = p.inv.findIndex((s) => s && s.id === 'fish_barrel'); game.handle(p, { type: 'drop', slot: gi }); assert.equal(count(p.inv, 'fish_barrel'), 1, 'cannot drop');
});
test('bag: legendary drop while gathering (1 in odds), only if you do not own it yet', () => {
  const { game, p } = mk(); game.rng = () => 0; game.rollBag(p, 'copper_ore'); assert.equal(count(p.inv, 'ore_sack'), 1);
  game.rollBag(p, 'tin_ore'); assert.equal(count(p.inv, 'ore_sack'), 1, 'only one'); game.rollBag(p, 'uncut_ruby'); assert.equal(count(p.inv, 'gem_sack'), 1, 'gems have their own sack'); game.rollBag(p, 'bronze_bar'); assert.equal(p.inv.filter((s) => s).length, 2);
  const q = mk(); q.game.rng = () => 0.99999; q.game.rollBag(q.p, 'raw_shrimp'); assert.equal(count(q.p.inv, 'fish_barrel'), 0);
});

test('bag: each bag holds only its own kind of thing', () => {
  const { game, p } = mk(); const ids = ['ore_sack', 'gem_sack', 'log_bag', 'fish_barrel']; for (const b of ids) give(game, p, b);
  const stuff = { copper_ore: 'ore_sack', rune_essence: 'ore_sack', uncut_ruby: 'gem_sack', ruby: 'gem_sack', logs: 'log_bag', oak_logs: 'log_bag', raw_trout: 'fish_barrel' };
  for (const [item, home] of Object.entries(stuff)) for (const b of ids) assert.equal(game.bagTakes(b, item), b === home, `${item} in ${b}`);
  for (const junk of ['gold', 'bronze_sword', 'cooked_trout', 'bronze_bar', 'hide']) for (const b of ids) assert.equal(game.bagTakes(b, junk), false, `${junk} in ${b}`);
  give(game, p, 'copper_ore', 2); give(game, p, 'logs', 2); give(game, p, 'raw_trout', 2);
  game.handle(p, { type: 'sbagAll', id: 'ore_sack', dir: 'in' }); assert.equal(count(p.bags.ore_sack, 'copper_ore'), 2); assert.equal(count(p.inv, 'logs'), 2); assert.equal(count(p.inv, 'raw_trout'), 2, 'others stay in the pack');
  const li = p.inv.findIndex((s) => s && s.id === 'logs'); game.handle(p, { type: 'sbagMove', id: 'fish_barrel', dir: 'in', slot: li, all: true }); assert.equal(count(p.inv, 'logs'), 2, 'logs refused by the barrel');
});
