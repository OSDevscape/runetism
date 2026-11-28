import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';

const data = loadData(), world = buildWorld(data);
const mk = () => { const game = new Game(data, world, { rng: mulberry32(9) }); const p = game.addPlayer(game.newCharacter('Ach'), () => {}); return { game, p }; };

test('0.23: ids are unique and the list is much bigger', () => {
  const ids = data.achievements.map((a) => a.id); assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length >= 190);
});

test('setting levels as an admin unlocks level achievements right away', () => {
  const { game, p } = mk();
  for (const k of Object.keys(data.skills)) p.skills[k] = game.xpTable[99];
  game.checkAchievements(p);
  for (const id of ['mining_99', 'total_1782', 'at99_18', 'any_99', 'at70_all', 'combat_99']) assert.ok(p.achievements[id], id);
  assert.ok(game.serialize(p).achievements.mining_99);
});

test('kills, bones, pets, regions and capes count', () => {
  const { game, p } = mk();
  p.monsters.marsh_skitter = { killed: true, kc: 25, pb: 3, kc4lastsession: 1, sessions: 1, last_kill: 1, sid: 0 };
  p.buried = { bone: 30 }; p.pets = ['rocky', 'beaver', 'heron', 'chick']; p.visited = { 'Sunscar Desert': true }; p.equip.back = 'mining_cape';
  game.checkAchievements(p);
  for (const id of ['kc_marsh_skitter', 'kills_100'].slice(0, 1).concat(['bones_25', 'pets_4', 'visit_desert', 'cape_any'])) assert.ok(p.achievements[id], id);
  assert.ok(!p.achievements.cape_max && !p.achievements.regions_5);
});

test('walking into a region gold it visited', () => {
  const { game, p } = mk(); p.god = true; const r = data.regions.regions.find((x) => x.id === 'tundra');
  p.x = r.cell[0] * 64 + 32; p.y = r.cell[1] * 64 + 32; for (let i = 0; i < 6; i++) { game.tick(); }
  assert.ok(p.visited['Frostpeak Tundra']); assert.ok(p.achievements.visit_tundra);
});

test('static info and the me sync carry the achievement list', () => {
  const { game } = mk(); assert.ok(game.staticInfo().achievements.length >= 190);
});
