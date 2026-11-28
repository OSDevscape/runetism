import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32, zoneName, isSafe, GATHER_SAFE } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData(), world = buildWorld(data);
const mk = () => { const game = new Game(data, world, { rng: mulberry32(5) }); const p = game.addPlayer(game.newCharacter('R'), () => {}); const run = (n) => { for (let i = 0; i < n; i++) game.tick(); }; return { game, p, run }; };
const lvl = (g, p, s, L) => { p.skills[s] = g.xpTable[L]; };
const man = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

test('rocks, trees and fish get better the farther they are from the hometown (and every region has all three)', () => {
  const far = (n) => Math.hypot(n.x - 128, n.y - 128);
  for (const n of world.nodes) {
    const def = data.nodes[n.def];
    if (far(n) <= 45) assert.ok(def.reqLevel <= 30, `${n.def}@${n.x},${n.y} (level ${def.reqLevel}) is too good for the hometown meadow`);
    if (def.reqLevel >= 50) assert.ok(far(n) >= 70, `${n.def} level ${def.reqLevel} must be well away from town`);
    if (def.reqLevel >= 75) assert.ok(far(n) >= 100, `${n.def} level ${def.reqLevel} must be far from town`);
  }
  for (const id of ['aether_rock', 'dawnbirch_tree', 'lanternfish_spot']) assert.ok(world.nodes.some((n) => n.def === id), id + ' exists somewhere');
  assert.ok(world.nodes.length >= 500, 'the surface is full of gathering spots');
  assert.ok(!world.nodes.some((n) => far(n) < 60 && ['lobster_spot', 'shark_spot', 'manta_spot', 'lanternfish_spot'].includes(n.def)), 'no deep-sea fish near the hometown');
});

test('gathering areas are safe from monsters: nothing starts, walks or aggros inside', () => {
  for (const n of world.nodes) { assert.ok(world.safeAt(n.x + 1, n.y) || !world.monsterWalkable(n.x + 1, n.y)); assert.ok(!world.monsterWalkable(n.x, n.y + 1) || !world.safeAt(n.x, n.y + 1)); }
  for (const m of world.monsterSpawns) for (const n of world.nodes) assert.ok(Math.max(Math.abs(m.x - n.x), Math.abs(m.y - n.y)) > GATHER_SAFE, `${m.def}@${m.x},${m.y} starts inside the safe zone of ${n.def}@${n.x},${n.y}`);
  const { game, p } = mk(); const mon = game.monsters.find((m) => m.def.aggressive && m.alive); let n = null, out = null;
  for (const c of world.nodes.filter((q) => q.def === 'copper_rock' || q.def === 'tin_rock' || q.def === 'thorn_tree')) {
    if (!world.walkable(c.x + 1, c.y)) continue;
    for (let dy = -4; dy <= 4 && !out; dy++) for (let dx = -4; dx <= 4; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === GATHER_SAFE + 1 && world.monsterWalkable(c.x + dx, c.y + dy)) { out = [c.x + dx, c.y + dy]; n = c; break; }
    if (out) break;
  }
  assert.ok(out, 'found a spot just outside a safe zone'); p.x = n.x + 1; p.y = n.y; mon.x = out[0]; mon.y = out[1]; mon.sx = out[0]; mon.sy = out[1];
  for (let i = 0; i < 10; i++) game.tick();
  assert.equal(mon.target, null, 'the monster does not go for someone standing in the safe zone'); assert.equal(p.hp, game.maxHp(p));
});

test('Rune Realm: portal from town to hub to a room and back; every altar has its own themed room', () => {
  const { game, p, run } = mk(); const por = world.props.find((q) => q.id === 'town_portal'), npc = data.config.npcs.find((x) => x.id === 'mage');
  assert.ok(Math.max(Math.abs(por.x - npc.x), Math.abs(por.y - npc.y)) <= 3);
  assert.equal(world.props.filter((q) => q.kind === 'altar').length, data.config.altars.length);
  p.x = por.x; p.y = por.y + 1; game.handle(p, { type: 'stairs', id: 'town_portal' }); run(4); assert.equal(zoneName(p.x, p.y), 'The Rune Hub');
  assert.ok(isSafe(p.x, p.y)); assert.ok(!game.monsters.some((m) => zoneName(m.x, m.y).includes('Room') || zoneName(m.x, m.y) === 'The Rune Hub'), 'no monsters in the realm');
  for (const a of data.config.altars) {
    game.handle(p, { type: 'stairs', id: 'to_' + a.id }); run(40); assert.equal(zoneName(p.x, p.y), a.name.replace(/ altar$/i, '') + ' Room', a.id);
    const rows = world.rows; assert.equal(rows[a.y][a.x - 3], a.floor, 'the room floor is tinted for its rune');
    assert.ok(world.props.some((q) => q.kind === 'decor' && q.rune === a.id), 'decorations for ' + a.id);
    game.handle(p, { type: 'stairs', id: 'from_' + a.id }); run(40); assert.equal(zoneName(p.x, p.y), 'The Rune Hub', 'back to the hub from ' + a.id);
  }
  game.handle(p, { type: 'stairs', id: 'hub_out' }); run(40); assert.equal(zoneName(p.x, p.y), 'The Rune Shrine', 'back beside Zephyr');
});

test('Nature altar: level 20, makes nature runes; the other altars still work inside the realm', () => {
  const { game, p, run } = mk(); const a = data.config.altars.find((x) => x.id === 'nature'); assert.equal(a.reqLevel, 20); assert.equal(data.items.nature_rune.rune, 'nature');
  game.giveItem(p, 'rune_essence', 8); p.x = a.x; p.y = a.y + 1; game.handle(p, { type: 'altar', id: 'nature' }); run(3); assert.equal(count(p.inv, 'nature_rune'), 0, 'needs level 20');
  lvl(game, p, 'runecrafting', 20); game.handle(p, { type: 'altar', id: 'nature' }); run(3); assert.ok(count(p.inv, 'nature_rune') >= 8);
});

test('High Alchemy: Magic 25, nature + fire runes, item -> Gold a bit above Marla, Magic XP, no fighting needed', () => {
  const { game, p, run } = mk(); const sp = data.spells.high_alchemy; assert.deepEqual([sp.type, sp.level], ['alch', 25]); assert.ok(data.config.alchemy.payRate > data.config.shop.sellRate && data.config.alchemy.payRate <= 0.9, 'rivals Marla (0.6) without breaking the economy');
  const slot = () => p.inv.findIndex((s) => s && s.id === 'steel_sword'); game.giveItem(p, 'steel_sword', 2); game.giveItem(p, 'nature_rune', 3); game.giveItem(p, 'fire_rune', 20);
  game.handle(p, { type: 'cast', spell: 'high_alchemy', slot: slot() }); assert.equal(count(p.inv, 'steel_sword'), 2, 'level too low'); assert.equal(count(p.inv, 'gold'), 0);
  lvl(game, p, 'magic', 25); const xp0 = p.skills.magic, price = Math.floor(data.items.steel_sword.value * data.config.alchemy.payRate);
  game.handle(p, { type: 'cast', spell: 'high_alchemy', slot: slot() });
  assert.equal(count(p.inv, 'steel_sword'), 1); assert.equal(count(p.inv, 'gold'), price); assert.equal(count(p.inv, 'nature_rune'), 2); assert.equal(count(p.inv, 'fire_rune'), 18); assert.equal(p.skills.magic - xp0, sp.xp);
  assert.ok(price > Math.floor(data.items.steel_sword.value * data.config.shop.sellRate), 'pays more than Marla');
  game.handle(p, { type: 'cast', spell: 'high_alchemy', slot: slot() }); assert.equal(count(p.inv, 'steel_sword'), 1, 'cooldown between casts');
  run(4); game.handle(p, { type: 'cast', spell: 'high_alchemy', slot: slot() }); assert.equal(count(p.inv, 'steel_sword'), 0);
  const ms = p.inv.findIndex((s) => s && s.id === 'gold'); game.handle(p, { type: 'cast', spell: 'high_alchemy', slot: ms }); assert.equal(count(p.inv, 'nature_rune'), 1, 'cannot alch Gold');
  const z = data.config.npcs.find((n) => n.id === 'mage'); assert.ok(z.sells.includes('nature_rune') && z.buys.includes('nature_rune'));
});
