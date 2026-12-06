import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData(); const world = buildWorld(data);
const mk = () => { const game = new Game(data, world, { rng: mulberry32(4) }); const p = game.addPlayer(game.newCharacter('T'), () => {}); const q = world.props.find((x) => x.kind === 'npc' && x.npcId === 'capemaster'); p.x = q.x; p.y = q.y + 1; return { game, p }; };

test('skill capes: one per skill, level 99 to buy and wear, small boosts; the maxed cape needs every skill', () => {
  for (const s of Object.values(data.skills)) { const c = data.items[`${s.id}_cape`]; assert.ok(c && c.slot === 'back' && c.reqLevel === 99 && c.reqSkill === s.id, s.id); }
  const { game, p } = mk(); game.giveItem(p, 'gold', 30000);
  game.handle(p, { type: 'npcBuy', npc: 'capemaster', item: 'mining_cape', qty: 1 }); assert.equal(count(p.inv, 'mining_cape'), 0, 'level 98 cannot buy');
  p.skills.mining = game.xpTable[99]; game.handle(p, { type: 'npcBuy', npc: 'capemaster', item: 'mining_cape', qty: 1 }); assert.equal(count(p.inv, 'mining_cape'), 1); assert.equal(count(p.inv, 'gold'), 5000);
  const slot = p.inv.findIndex((s) => s && s.id === 'mining_cape'); game.handle(p, { type: 'equip', slot }); assert.equal(p.equip.back, 'mining_cape');
  assert.equal(game.equipSum(p, 'def'), data.items.mining_cape.def);
  game.giveItem(p, 'gold', 100000); game.handle(p, { type: 'npcBuy', npc: 'capemaster', item: 'maxed_cape', qty: 1 }); assert.equal(count(p.inv, 'maxed_cape'), 0, 'not every skill is 99');
  for (const k of Object.keys(data.skills)) p.skills[k] = game.xpTable[99];
  game.handle(p, { type: 'npcBuy', npc: 'capemaster', item: 'maxed_cape', qty: 1 }); assert.equal(count(p.inv, 'maxed_cape'), 1);
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'maxed_cape') }); assert.equal(p.equip.back, 'maxed_cape');
});

test('pets: found by training (chance grows with XP), one per skill, follow, persist, can be dismissed', () => {
  assert.equal(data.config.pets.defs.length, 12);
  const { game, p } = mk(); assert.deepEqual(p.pets, []);
  game._petRng = () => 0.5; game.addXp(p, 'mining', 100); assert.deepEqual(p.pets, [], 'a high roll finds nothing');
  game._petRng = () => 0; game.addXp(p, 'mining', 10); assert.deepEqual(p.pets, ['rocky']); assert.equal(p.pet, 'rocky'); assert.equal(game.playerView(p).pet, 'rocky');
  game.addXp(p, 'mining', 10); assert.equal(p.pets.length, 1, 'no duplicates');
  game.addXp(p, 'strength', 10); game.addXp(p, 'blade', 10); assert.equal(p.pets.length, 1, 'combat skills have no pet');
  game.addXp(p, 'fishing', 10); assert.deepEqual(p.pets, ['rocky', 'heron']);
  game.handle(p, { type: 'pet', id: 'heron' }); assert.equal(p.pet, 'heron'); game.handle(p, { type: 'pet', id: 'sprout' }); assert.equal(p.pet, 'heron', 'cannot call a pet you do not own');
  game.handle(p, { type: 'pet', id: null }); assert.equal(p.pet, null);
  const saved = JSON.parse(JSON.stringify(game.serialize(p))); const q = game.addPlayer({ ...saved, name: 'T2' }, () => {}); assert.deepEqual(q.pets, ['rocky', 'heron']); game.handle(p, { type: 'pet', id: 'heron' }); assert.equal(game.addPlayer({ ...JSON.parse(JSON.stringify(game.serialize(p))), name: 'T3' }, () => {}).pet, 'heron', 'the called pet is remembered');
  assert.deepEqual(game.normalizePets(['rocky', 'bogus', 'rocky']), ['rocky']);
  assert.ok(game.staticInfo().pets.length === 12);
});

test('monster pets: only some monsters have one, drop on kill with their own odds, no duplicates; skilling odds are easy and varied', () => {
  const P = data.config.pets; assert.equal(P.monsterDefs.length, 30); assert.ok(P.monsterDefs.length < Object.keys(data.monsters).length);
  assert.ok(P.monsterDefs.every((d) => data.monsters[d.monster] && d.chance >= 20 && d.chance <= 500));
  assert.ok(new Set(P.monsterDefs.map((d) => d.chance)).size >= 10, 'varied odds'); assert.ok(new Set(P.defs.map((d) => d.xp)).size >= 4);
  assert.ok(P.defs.every((d) => d.xp <= 10000), 'skilling pets are no longer 1 in 45,000');
  const { game, p } = mk(); const m = { def: data.monsters.marsh_skitter }; const dummy = { def: data.monsters.thornhide_boar };
  game._petRng = () => 0.5; game.petByMonster('marsh_skitter'); // high roll: nothing
  assert.equal(game.petByMonster('marsh_skitter').id, 'mp_marsh_skitter'); assert.equal(game.petByMonster('hollow_warden'), undefined, 'not every monster has a pet');
  assert.ok(game.givePet(p, game.petByMonster('marsh_skitter'))); assert.ok(!game.givePet(p, game.petByMonster('marsh_skitter'))); assert.deepEqual(p.pets, ['mp_marsh_skitter']);
  assert.equal(game.staticInfo().monsterPets.length, 30);
  { const { game: g2, p: p2 } = mk(); const kill = (id) => { const mm = g2.monsters.find((x) => x.def.id === id); mm.alive = true; g2.killMonster(mm, p2); };
    g2._petRng = () => 0.999; kill('marsh_skitter'); assert.deepEqual(p2.pets, [], 'high roll: no pet'); g2._petRng = () => 0; kill('hollow_warden'); assert.deepEqual(p2.pets, [], 'no pet for this monster');
    kill('marsh_skitter'); assert.deepEqual(p2.pets, ['mp_marsh_skitter'], 'low roll on a kill gives the pet'); }
  const saved = JSON.parse(JSON.stringify(game.serialize(p))); const q = game.addPlayer({ ...saved, name: 'T3' }, () => {}); assert.deepEqual(q.pets, ['mp_marsh_skitter']);
});
