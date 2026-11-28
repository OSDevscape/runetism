import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32, zoneName, layerOf, floorAt, FLOOR_COUNT, UNDER_Y } from '../src/world.js';
import { Game } from '../src/game.js';

const data = loadData(), world = buildWorld(data);

test('two layers: the hometown is in the exact middle of the surface; altars, realm and every dungeon floor are on layer 2', () => {
  assert.deepEqual(data.config.spawn, { x: 128, y: 128 }); assert.equal(zoneName(128, 128), 'Hollowmere');
  for (const p of world.props) if (['altar', 'rope'].includes(p.kind) || p.kind === 'stairs' && p.floor > 0) assert.equal(layerOf(p.x, p.y), 2, `${p.kind} ${p.id || p.altar} is underground`);
  for (const a of data.config.altars) assert.ok(world.props.some((p) => p.kind === 'altar' && p.altar === a.id && p.y >= UNDER_Y), a.id + ' altar underground');
  for (const m of world.monsterSpawns) if (floorAt(m.x, m.y)) assert.equal(layerOf(m.x, m.y), 2);
  assert.ok(world.realm.layers.under.y0 === 256 && world.realm.y0 >= 256);
});

test('Underworld layout: the centre is only the hub; eight altar rooms ring the map; no stairs, ropes or gateways lead into a room', () => {
  const rooms = world.realm.rooms, SL = [[0, 0], [7, 0], [7, 7], [0, 7], [2, 2], [5, 5], [5, 2], [2, 5]];
  assert.equal(rooms.length, 8); assert.deepEqual(data.config.altars.map((a) => a.id), ['air', 'water', 'earth', 'fire', 'nature', 'cosmic', 'chaos', 'wrath']);
  rooms.forEach((r, k) => {
    assert.deepEqual([Math.floor(r.ox / 32), Math.floor((r.oy - UNDER_Y) / 32)], SL[k], r.id + ' slot');
    assert.equal(zoneName(r.x, r.y), data.config.altars[k].name.replace(/ altar$/i, '') + ' Room');
    assert.ok(world.safeAt(r.x, r.y + 3), r.id + ' room is monster-safe');
    const inside = (p) => p.x >= r.ox && p.x < r.ox + 31 && p.y >= r.oy && p.y < r.oy + 31;
    assert.deepEqual(world.props.filter((p) => inside(p) && (p.kind === 'stairs' || p.kind === 'rope')), [], r.id + ' has no stairs');
    const ports = world.props.filter((p) => inside(p) && p.kind === 'portal'); assert.equal(ports.length, 1); assert.equal(zoneName(ports[0].dest.x, ports[0].dest.y), 'The Rune Hub');
    assert.equal(world.props.filter((p) => p.id === 'to_' + r.id).length, 1, r.id + ' portal in the hub');
  });
  for (const [sx, sy] of SL.slice(0, 4)) assert.ok([0, 7].includes(sx) && [0, 7].includes(sy), 'first four are corners');
  assert.equal(zoneName(world.realm.hub.x, world.realm.hub.y), 'The Rune Hub'); assert.equal(world.realm.hub.size, 64);
  for (const p of world.props) if (p.kind === 'stairs' || p.kind === 'rope') assert.ok(floorAt(p.x, p.y) || p.x < 256 && p.y < 256 || p.floor !== undefined, 'stairs only on floors or the surface');
});

test('chaos and wrath: runes, staffs, altars and spells exist at mid and high levels; old saves wake up in the new town', () => {
  const a = (id) => data.config.altars.find((x) => x.id === id); assert.ok(a('chaos').reqLevel > a('cosmic').reqLevel && a('wrath').reqLevel > a('chaos').reqLevel);
  assert.ok(a('chaos').reqLevel >= 40 && a('chaos').reqLevel <= 55 && a('wrath').reqLevel >= 70);
  for (const e of ['chaos', 'wrath']) { assert.ok(data.items[e + '_rune'].rune === e); assert.equal(data.items['staff_' + e].infinite, e); assert.ok(Object.values(data.spells).some((s) => s.element === e), e + ' spells'); }
  const game = new Game(data, world, { rng: mulberry32(1) });
  const old = game.newCharacter('Old'); old.layout = undefined; old.x = 32; old.y = 30;
  const p = game.addPlayer(old, () => {}); assert.deepEqual([p.x, p.y], [128, 128]); assert.equal(FLOOR_COUNT, 52);
});
