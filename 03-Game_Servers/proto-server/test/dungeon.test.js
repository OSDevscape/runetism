import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32, floorAt, floorStart, floorCenter, FLOOR_COUNT, FLOOR_MONSTERS, SURFACE_EXIT } from '../src/world.js';
import { Game } from '../src/game.js';
import { findPath, cheb } from '../src/pathfind.js';

const data = loadData();
const world = buildWorld(data);

test('dungeon: 52 floors on layer 2, each a maze whose centre is reachable from the arrival tile', () => {
  assert.equal(FLOOR_COUNT, 52);
  for (let f = 1; f <= FLOOR_COUNT; f++) {
    const s = floorStart(f), c = floorCenter(f);
    assert.equal(floorAt(s.x, s.y), f); assert.ok(world.walkable(s.x, s.y), `arrival ${f}`);
    const path = findPath(world.N, world.walkable, s.x, s.y, (x, y) => cheb(x, y, c.x, c.y) <= 1 && world.walkable(x, y), 30000);
    assert.ok(path && path.length > 8, `centre of floor ${f} is a real walk away`);
  }
});

test('dungeon: stairs down at the centre, stairs up + rope beside the arrival tile, everything links up', () => {
  const by = (id) => world.props.find((p) => p.id === id);
  for (let f = 1; f <= FLOOR_COUNT; f++) {
    const up = by('up' + f), s = floorStart(f); assert.ok(up, 'up stairs ' + f); assert.ok(cheb(up.x, up.y, s.x, s.y) <= 1);
    if (f > 1) { const rope = by('rope' + f); assert.ok(rope && cheb(rope.x, rope.y, s.x, s.y) <= 1, 'rope ' + f); assert.deepEqual(rope.dest, SURFACE_EXIT, 'rope goes all the way out'); }
    if (f < FLOOR_COUNT) { const d = by('down' + f), c = floorCenter(f); assert.deepEqual([d.x, d.y], [c.x, c.y], 'down stairs in the middle'); assert.deepEqual(d.dest, floorStart(f + 1)); }
    else assert.equal(by('down' + FLOOR_COUNT), undefined, 'bottom floor has no way down');
    if (f > 1) assert.equal(floorAt(up.dest.x, up.dest.y), f - 1, 'up stairs go one floor up');
    assert.ok(world.walkable(up.dest.x, up.dest.y), 'landing tiles are walkable');
  }
  assert.deepEqual(by('up1').dest, SURFACE_EXIT); assert.deepEqual(by('down0').dest, floorStart(1));
});

test('dungeon: several monsters on every maze floor progressively harder', () => {
  let prev = 0, mazes = 0;
  for (let f = 1; f <= FLOOR_COUNT; f++) {
    const here = world.monsterSpawns.filter((m) => floorAt(m.x, m.y) === f);
    mazes++; assert.ok(here.length >= 12, `floor ${f} has ${here.length} monsters`);
    assert.equal(new Set(here.map((m) => `${m.x},${m.y}`)).size, here.length, 'no stacked spawns');
    const lv = Math.max(...here.filter((m) => !['hollow_warden', 'hollow_king'].includes(m.def)).map((m) => data.monsters[m.def].level)); assert.ok(lv >= prev, `floor ${f} top level ${lv} >= ${prev}`); prev = lv;
    for (const [d] of FLOOR_MONSTERS[f - 1]) assert.ok(data.monsters[d], d);
  }
  assert.equal(mazes, 52); assert.ok(prev >= 95, 'the last floors are the hardest');
  assert.equal(world.monsterSpawns.filter((m) => m.def === 'hollow_warden').length, 1);
  assert.equal(world.monsterSpawns.filter((m) => m.def === 'hollow_king').length, 1);
});

test('dungeon: walking the stairs and the rope moves you through the floors (server protocol)', () => {
  const clk = { t: 1e6 }; const game = new Game(data, world, { rng: mulberry32(3), clock: () => clk.t });
  const p = game.addPlayer(game.newCharacter('Climber'), () => {}); p.hp = 999;
  const run = (n) => { for (let i = 0; i < n; i++) game.tick(); };
  p.x = SURFACE_EXIT.x; p.y = SURFACE_EXIT.y;
  game.handle(p, { type: 'stairs', id: 'down0' }); run(6); assert.equal(floorAt(p.x, p.y), 1, 'down into floor 1');
  const c = floorCenter(1); p.x = c.x; p.y = c.y + 1; game.handle(p, { type: 'stairs', id: 'down1' }); run(4); assert.equal(floorAt(p.x, p.y), 2, 'centre stairs lead to floor 2');
  game.handle(p, { type: 'stairs', id: 'up2' }); run(4); assert.equal(floorAt(p.x, p.y), 1, 'up stairs one floor');
  const c4 = floorCenter(4); p.x = c4.x; p.y = c4.y + 1; game.handle(p, { type: 'stairs', id: 'down4' }); run(4); assert.equal(floorAt(p.x, p.y), 5);
  game.handle(p, { type: 'stairs', id: 'rope5' }); run(4); assert.equal(floorAt(p.x, p.y), 0, 'the rope goes all the way out'); assert.deepEqual([p.x, p.y], [SURFACE_EXIT.x, SURFACE_EXIT.y]);
  game.handle(p, { type: 'stairs', id: 'nope' }); assert.equal(p.intent, null);
});
