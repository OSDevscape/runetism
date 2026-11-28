import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData();
function setup(seed = 21) {
  const game = new Game(data, buildWorld(data), { rng: mulberry32(seed) });
  const add = (name = 'T') => { const p = game.addPlayer(game.newCharacter(name), (m) => p.out.push(m)); p.out = []; return p; };
  const run = (n) => { for (let i = 0; i < n; i++) game.tick(); };
  return { game, add, run };
}
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const lvl = (g, p, s, L) => { p.skills[s] = g.xpTable[L]; };
const slot = (p, id) => p.inv.findIndex((s) => s && s.id === id);

test('Prayer is a skill; every monster that drops bones has its own bone with its own Prayer XP, rising with monster level', () => {
  assert.ok(data.skills.prayer); const rows = [];
  for (const m of Object.values(data.monsters)) { const b = m.loot.map((l) => data.items[l.item]).filter((i) => i.bury); assert.equal(b.length, 1, m.id + ' drops exactly one kind of bone'); rows.push({ lvl: m.level, id: b[0].id, xp: b[0].bury }); }
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, 'no two monsters share a bone');
  assert.ok(rows.find((r) => r.id === 'warden_bones').xp >= 80, 'the boss bones are a treat'); rows.splice(rows.findIndex((r) => r.id === 'warden_bones'), 1);
  rows.sort((a, b) => a.lvl - b.lvl); for (let i = 1; i < rows.length; i++) assert.ok(rows[i].xp > rows[i - 1].xp, `${rows[i].id} gives more XP than ${rows[i - 1].id}`);
});

test('bury: removes one bone, gives that bone\'s Prayer XP, counts it, one per tick, rejects non-bones, survives save/load', () => {
  const { game, add, run } = setup(); const p = add();
  give(game, p, 'bone', 3); give(game, p, 'void_bones', 2); give(game, p, 'logs');
  game.handle(p, { type: 'bury', slot: slot(p, 'logs') }); assert.equal(p.skills.prayer || 0, 0, 'logs cannot be buried'); assert.equal(count(p.inv, 'logs'), 1);
  game.handle(p, { type: 'bury', slot: slot(p, 'bone') }); assert.equal(count(p.inv, 'bone'), 2); assert.equal(p.skills.prayer, 4.5);
  game.handle(p, { type: 'bury', slot: slot(p, 'bone') }); assert.equal(count(p.inv, 'bone'), 2, 'only one bury per tick');
  run(1); game.handle(p, { type: 'bury', slot: slot(p, 'void_bones') }); assert.equal(p.skills.prayer, 94.5);
  game.handle(p, { type: 'bury', slot: 99 }); game.handle(p, { type: 'bury', slot: -1 });
  assert.deepEqual(p.buried, { bone: 1, void_bones: 1 });
  const saved = JSON.parse(JSON.stringify(game.serialize(p))); assert.deepEqual(saved.buried, { bone: 1, void_bones: 1 });
  const q = game.addPlayer({ ...saved, name: 'T2' }, () => {}); assert.deepEqual(q.buried, { bone: 1, void_bones: 1 });
  const bad = game.addPlayer({ ...saved, name: 'T3', buried: { bone: -4, logs: 5, nope: 2, void_bones: 'x', boar_bones: 2 } }, () => {}); assert.deepEqual(bad.buried, { boar_bones: 2 });
  const prof = game.profileOf(p, true); assert.equal(prof.bonesBuried, 2); assert.equal(prof.bones[0].id, 'void_bones'); assert.ok(prof.skills.find((s) => s.id === 'prayer'));
});

test('Might sets hit size for Blade AND Ranged; Prayer sets hit size for Magic (not Ranged/Blade/Magic level)', () => {
  const { game, add } = setup(); const p = add(); const arrow = data.items.bronze_arrow, spell = data.spells.wind_strike || Object.values(data.spells).find((s) => s.type === 'combat');
  const m0 = game.meleeMaxHit(p), r0 = game.rangedMaxHit(p, arrow), g0 = game.magicMaxHit(p, spell);
  lvl(game, p, 'blade', 60); lvl(game, p, 'ranged', 60); lvl(game, p, 'magic', 60);
  assert.equal(game.meleeMaxHit(p), m0, 'Blade level does not change melee hit size'); assert.equal(game.rangedMaxHit(p, arrow), r0, 'Ranged level does not change ranged hit size'); assert.equal(game.magicMaxHit(p, spell), g0, 'Magic level does not change magic hit size');
  lvl(game, p, 'might', 60); assert.ok(game.meleeMaxHit(p) > m0, 'Might raises melee hits'); assert.ok(game.rangedMaxHit(p, arrow) > r0, 'Might raises ranged hits'); assert.equal(game.magicMaxHit(p, spell), g0, 'Might does not change magic hits');
  lvl(game, p, 'prayer', 60); assert.ok(game.magicMaxHit(p, spell) > g0, 'Prayer raises magic hits');
  lvl(game, p, 'prayer', 99); const hi = game.magicMaxHit(p, spell); lvl(game, p, 'prayer', 1); assert.ok(hi > game.magicMaxHit(p, spell) && game.magicMaxHit(p, spell) >= 1);
});
