import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData();
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(11) }); const p = game.addPlayer(game.newCharacter('T'), () => {}); p.inv = p.inv.map(() => null); return { game, p }; };
const give = (game, p, id, q = 1) => assert.equal(game.giveItem(p, id, q), 0);
const lvl = (game, p, n) => { p.skills.runecrafting = game.xpTable[n]; };
const craft = (game, p, id) => { const bench = game.stationTiles.find((x) => x.kind === 'workbench'); p.x = bench.x; p.y = bench.y + 1; p.equip.mainhand = 'needle'; game.startCraft(p, id, 1); for (let i = 0; i < 6; i++) game.tick(); };

test('essence bags: five tiers, caps rise to 28, levels start at 20, previous bag needed', () => {
  const T = data.config.essenceBags.tiers; assert.deepEqual(T.map((t) => t.id), ['small', 'medium', 'large', 'huge', 'colossal'].map((n) => `essence_bag_${n}`));
  assert.equal(T[0].level, 20); assert.equal(T[4].cap, 28); for (let i = 1; i < 5; i++) { assert.ok(T[i].cap > T[i - 1].cap); assert.ok(T[i].level > T[i - 1].level); }
  assert.equal(data.config.essenceBags.minLevel, 19);
  for (let i = 0; i < 5; i++) { const r = data.recipes[`sew_${T[i].id}`]; assert.equal(r.reqLevel, T[i].level); assert.equal(r.inputs[i ? T[i - 1].id : 'x'] || 1, 1); assert.ok(r.inputs.runic_cloth > 0); if (i) assert.equal(r.inputs[T[i - 1].id], 1); }
});
test('essence bag: fill, empty, cap, altar uses bag essence, and Runic cloth only drops from level 19', () => {
  const { game, p } = mk(); give(game, p, 'essence_bag_small'); give(game, p, 'rune_essence', 12);
  game.handle(p, { type: 'ebagFill' }); assert.equal(p.ebag, 8); assert.equal(count(p.inv, 'rune_essence'), 4);
  game.handle(p, { type: 'ebagEmpty' }); assert.equal(p.ebag, 0); assert.equal(count(p.inv, 'rune_essence'), 12);
  game.handle(p, { type: 'ebagFill' }); for (let i = 0; i < 4; i++) p.inv[p.inv.findIndex((s) => s && s.id === 'rune_essence')] = null;
  const alt = game.world.props.find((q) => q.kind === 'altar' && q.altar === 'air'); p.x = alt.x; p.y = alt.y + 1;
  game.handle(p, { type: 'altar', id: 'air' }); game.tick(); game.tick(); assert.equal(p.ebag, 0, 'bag essence used'); assert.ok(count(p.inv, 'air_rune') >= 8);
  let q = mk(); q.p.skills.runecrafting = 0; for (let i = 0; i < 300; i++) q.game.rollCloth(q.p); assert.equal(count(q.p.inv, 'runic_cloth'), 0, 'below 19 never');
  lvl(q.game, q.p, 19); for (let i = 0; i < 400; i++) q.game.rollCloth(q.p); assert.ok(count(q.p.inv, 'runic_cloth') > 3, 'rare but real');
});
test('essence bag: one per hero, upgrade keeps the essence, needs level + previous bag, cannot be dropped', () => {
  const { game, p } = mk(); give(game, p, 'runic_cloth', 30); lvl(game, p, 19); craft(game, p, 'sew_essence_bag_small'); assert.equal(count(p.inv, 'essence_bag_small'), 0, 'level 20 needed');
  lvl(game, p, 20); craft(game, p, 'sew_essence_bag_small'); assert.equal(count(p.inv, 'essence_bag_small'), 1);
  craft(game, p, 'sew_essence_bag_small'); assert.equal(count(p.inv, 'essence_bag_small'), 1, 'only one bag');
  lvl(game, p, 80); craft(game, p, 'sew_essence_bag_large'); assert.equal(count(p.inv, 'essence_bag_large'), 0, 'skipping a tier fails');
  give(game, p, 'rune_essence', 8); game.handle(p, { type: 'ebagFill' }); craft(game, p, 'sew_essence_bag_medium');
  assert.equal(count(p.inv, 'essence_bag_medium'), 1); assert.equal(count(p.inv, 'essence_bag_small'), 0); assert.equal(p.ebag, 8, 'essence kept');
  const gi = p.inv.findIndex((s) => s && s.id === 'essence_bag_medium'); game.handle(p, { type: 'drop', slot: gi }); assert.equal(count(p.inv, 'essence_bag_medium'), 1);
  const saved = JSON.parse(JSON.stringify(game.serialize(p))); assert.equal(game.addPlayer({ ...saved, name: 'T2' }, () => {}).ebag, 8);
});
test('essence bag: mined essence overflows into the bag when the pack is full', () => {
  const { game, p } = mk(); p.inv = p.inv.map(() => ({ id: 'logs', qty: 1 })); p.inv[0] = { id: 'essence_bag_small', qty: 1 };
  const d = Object.values(data.nodes).find((n) => n.yield === 'rune_essence'); assert.ok(d);
  assert.equal(game.gatherRoom(p, d), true); for (let i = 0; i < 8; i++) game.giveGathered(p, d); assert.equal(p.ebag, 8); assert.equal(game.gatherRoom(p, d), false);
});
