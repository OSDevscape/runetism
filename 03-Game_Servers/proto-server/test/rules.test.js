import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { makeXpTable, levelForXp } from '../src/xp.js';
import { hitChance, maxHit, resolveAttack } from '../src/combat.js';
import { makeInventory, addItem, removeItem, count, freeSlots } from '../src/inventory.js';
import { findPath, cheb } from '../src/pathfind.js';
import { buildWorld, floorAt, floorStart, FLOOR_COUNT } from '../src/world.js';

const data = loadData();

test('game data loads and cross-references validate', () => {
  assert.ok(Object.keys(data.items).length > 20);
  assert.equal(Object.keys(data.skills).length, 18);
  for (const s of ['cooking', 'firemaking', 'farming']) assert.ok(data.skills[s], s);
});

test('content: 7 dishes with distinct healing, tools in start kit, every crop/recipe/shop item resolves', () => {
  const dishes = ['hearth_loaf', 'mirepotato_mash', 'fish_soup', 'boar_sammich', 'trout_plate', 'pike_pie', 'warden_stew'];
  const heals = dishes.map((d) => data.items[d].heal); assert.equal(new Set(heals).size, 7); assert.deepEqual([...heals].sort((a, b) => a - b), heals);
  for (const d of dishes) assert.ok(Object.values(data.recipes).some((r) => r.output === d && r.skill === 'cooking'), d);
  for (const t of ['bronze_pickaxe', 'bronze_hatchet', 'small_net', 'hammer', 'tinderbox']) assert.ok(data.config.startKit.includes(t), t);
  assert.equal(Object.keys(data.crops).length, 14);
  for (const c of Object.values(data.crops)) assert.ok(data.items[c.seed].stack && c.growSeconds > 0 && c.yieldMax >= c.yieldMin);
  for (const i of ['iron_pickaxe', 'iron_hatchet', 'iron_dagger', 'iron_legs', 'iron_shield', 'fine_net', 'fishing_rod']) assert.ok(data.items[i], i);
  assert.ok(data.items.iron_pickaxe.tier > data.items.bronze_pickaxe.tier);
  assert.equal(data.config.storage.communitySlots, 250);
});

test('xp table is strictly increasing and levels round-trip', () => {
  const t = makeXpTable(data.config.xpCurve, 99);
  assert.equal(t[1], 0);
  for (let L = 2; L <= 99; L++) assert.ok(t[L] > t[L - 1], `level ${L}`);
  for (let L = 1; L <= 99; L++) {
    assert.equal(levelForXp(t, t[L]), L);
    if (L < 99) assert.equal(levelForXp(t, t[L + 1] - 1), L);
  }
  assert.equal(levelForXp(t, 1e12), 99);
  console.log('  xp for level 10/50/99:', t[10], t[50], t[99]);
});

test('hit chance formula is bounded and monotonic', () => {
  assert.ok(hitChance(100, 100) > 0 && hitChance(100, 100) < 1);
  assert.ok(hitChance(2000, 100) > hitChance(500, 100));
  assert.ok(hitChance(100, 2000) < hitChance(100, 500));
  assert.ok(hitChance(1e6, 1) < 1);
});

test('max hit scales with level and bonus', () => {
  const d = data.config.combat.maxHitDivisor;
  assert.equal(maxHit(9, 3, d), 2); // level-1 fighter with a dagger
  assert.ok(maxHit(40, 30, d) > maxHit(20, 30, d));
  assert.ok(maxHit(40, 60, d) > maxHit(40, 30, d));
});

test('resolveAttack: damage within range, hit rate near expected (seeded)', () => {
  let s = 12345; const rng = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const att = 800, def = 640, mh = 5, expected = hitChance(att, def);
  let hits = 0; const N = 20000;
  for (let i = 0; i < N; i++) { const r = resolveAttack(att, def, mh, rng); if (r.hit) hits++; assert.ok(r.dmg >= 0 && r.dmg <= mh); }
  assert.ok(Math.abs(hits / N - expected) < 0.02, `${hits / N} vs ${expected}`);
});

test('inventory: stacking, capacity, removal, no duplication', () => {
  const inv = makeInventory(4);
  assert.equal(addItem(inv, data.items.gold, 50), 0);
  assert.equal(addItem(inv, data.items.gold, 25), 0);
  assert.equal(count(inv, 'gold'), 75); assert.equal(freeSlots(inv), 3);
  assert.equal(addItem(inv, data.items.copper_ore, 5), 2); // only 3 free slots, non-stackable
  assert.equal(count(inv, 'copper_ore'), 3);
  assert.equal(removeItem(inv, 'copper_ore', 4), false);
  assert.equal(count(inv, 'copper_ore'), 3); // failed removal changes nothing
  assert.equal(removeItem(inv, 'gold', 30), true);
  assert.equal(count(inv, 'gold'), 45);
});

test('world: every node, prop and monster spawn is reachable from town spawn (and the big map is connected)', () => {
  const w = buildWorld(data), N = w.N, spawn = data.config.spawn;
  const flood = (sx, sy) => { const seen = new Uint8Array(N * N), q = [sy * N + sx]; seen[sy * N + sx] = 1;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % N, y = (c / N) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (w.walkable(nx, ny) && !seen[ny * N + nx]) { seen[ny * N + nx] = 1; q.push(ny * N + nx); } } } return seen; };
  const reach = [flood(spawn.x, spawn.y), ...w.props.filter((q) => q.kind === 'portal' || q.kind === 'door' || q.style === 'spiral').flatMap((q) => (q.opts ? Object.values(q.opts) : [q.dest])).map((d) => flood(d.x, d.y)), ...Array.from({ length: FLOOR_COUNT }, (_, i) => { const s = floorStart(i + 1); return flood(s.x, s.y); })];
  const near = (x, y, adj) => reach.some((seen) => { for (let dy = -adj; dy <= adj; dy++) for (let dx = -adj; dx <= adj; dx++) if (w.walkable(x + dx, y + dy) && seen[(y + dy) * N + x + dx]) return true; return false; });
  for (const n of w.nodes) assert.ok(near(n.x, n.y, 1), `node ${n.def}@${n.x},${n.y}`);
  for (const p of w.props) assert.ok(near(p.x, p.y, 1), `prop ${p.kind}@${p.x},${p.y}`);
  for (const m of w.monsterSpawns) { assert.ok(w.monsterWalkable(m.x, m.y), `spawn ${m.def}@${m.x},${m.y} walkable`); assert.ok(near(m.x, m.y, 0), `monster ${m.def}@${m.x},${m.y}`); }
  assert.equal(w.monsterSpawns.filter((m) => m.def === 'hollow_warden').length, 1);
  // every new region is reachable on foot from the town spawn
  for (const r of data.regions.regions) { const x = r.cell[0] * 64 + 32, y = r.cell[1] * 64 + 32; assert.ok(reach[0][y * N + x] || [...Array(5)].some((_, k) => reach[0][(y + k) * N + x]), `region ${r.id} connected to town`); }
});

test('pathfinding does not cut corners', () => {
  const blocked = new Set(['1,0', '0,1']);
  const walk = (x, y) => x >= 0 && y >= 0 && x < 3 && y < 3 && !blocked.has(`${x},${y}`);
  assert.equal(findPath(3, walk, 0, 0, (x, y) => x === 1 && y === 1), null);
});
