import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { regionName } from '../src/regions.js';
import { Game } from '../src/game.js';

const data = loadData(); const world = buildWorld(data);

test('big map: two 256x256 layers, twelve regions around the basin with nodes and monsters, zone names match', () => {
  assert.equal(world.N, 512);
  const R = data.regions.regions; assert.equal(R.length, 12); assert.equal(new Set(R.map((r) => r.cell.join())).size, 12, 'one region per cell');
  for (const r of R) assert.ok(!(r.cell[0] >= 1 && r.cell[0] <= 2 && r.cell[1] >= 1 && r.cell[1] <= 2), `${r.id} must not sit in the middle`);
  for (const r of R) {
    const cx = r.cell[0] * 64 + 32, cy = r.cell[1] * 64 + 32;
    assert.equal(regionName(cx, cy), r.name, r.id);
    const inside = (o) => o.x >= r.cell[0] * 64 && o.x < r.cell[0] * 64 + 64 && o.y >= r.cell[1] * 64 && o.y < r.cell[1] * 64 + 64;
    const g = new Game(data, world, { rng: mulberry32(1) });
    assert.ok(g.nodes.filter(inside).length >= 12, `${r.id} nodes`);
    for (const kind of ['_tree', '_rock', '_spot']) assert.ok(g.nodes.filter(inside).some((n) => n.def.id.endsWith(kind)), `${r.id} has ${kind}s`); // trees, rocks and fish everywhere
    assert.ok(world.monsterSpawns.filter(inside).length >= 3, `${r.id} monsters`);
  }
});

test('static info carries the region list for the world map', () => {
  const info = new Game(data, world, { rng: mulberry32(1) }).staticInfo();
  assert.equal(info.regions.length, 12); assert.equal(info.cell, 64); assert.ok(info.regions.every((r) => r.name && r.cell.length === 2));
});
