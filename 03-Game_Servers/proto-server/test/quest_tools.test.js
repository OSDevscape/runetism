import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData(), F = data.config.quests.friendlyFaces, T = data.config.quests.toolsOfTheTrade;
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(3), questGate: true }); const sent = []; const p = game.addPlayer(game.newCharacter('Q2'), (m) => sent.push(m)); p.x = game.shop.x; p.y = game.shop.y + 1; p.inv = p.inv.map(() => null); return { game, p, sent }; };
const finishFirst = (game, p) => { game.handle(p, { type: 'questStart', id: F.id }); for (const id of F.npcs) game.questMeet(p, id); game.handle(p, { type: 'questFinish', id: F.id }); };

test('quests form a chain: Tools of the Trade is locked until Friendly Faces is done', () => {
  const { game, p } = mk(); assert.equal(game.questDefs().length, 59); assert.equal(T.requires, F.id); assert.equal(F.points, 2); assert.equal(T.points, 2);
  game.handle(p, { type: 'questStart', id: T.id }); assert.equal(p.quests[T.id].state, 0, 'cannot start early');
  assert.ok(game.questViews(p)[1].locked);
  for (const s of T.steps) game.questMeet(p, s.npc); assert.equal(p.quests[T.id].state, 0); assert.deepEqual(p.quests[T.id].met, {});
  game.handle(p, { type: 'questFinish', id: T.id }); assert.equal(p.quests[T.id].state, 0, 'cannot finish early');
  finishFirst(game, p); assert.equal(p.quests[F.id].state, 2); assert.equal(p.qp, 2); assert.ok(!game.questViews(p)[1].locked);
  assert.equal(game.questCurrent(p).id, T.id);
});
test('Tools of the Trade: hand-ins take one item, skill steps need training, then Marla pays out', () => {
  const { game, p } = mk(); finishFirst(game, p); const g0 = count(p.inv, 'gold');
  game.handle(p, { type: 'questStart', id: T.id }); assert.equal(p.quests[T.id].state, 1);
  game.questMeet(p, 'woodcutter'); assert.ok(!p.quests[T.id].met.woodcutter, 'no logs yet');
  game.giveItem(p, 'logs', 2); game.questMeet(p, 'woodcutter'); assert.ok(p.quests[T.id].met.woodcutter); assert.equal(count(p.inv, 'logs'), 1, 'took exactly one');
  game.questMeet(p, 'woodcutter'); assert.equal(count(p.inv, 'logs'), 1, 'only once');
  game.questMeet(p, 'firetender'); assert.ok(!p.quests[T.id].met.firetender, 'no ash yet');
  game.giveItem(p, 'ash', 1); game.questMeet(p, 'firetender'); assert.ok(p.quests[T.id].met.firetender); assert.equal(count(p.inv, 'ash'), 0, 'ash handed in');
  game.giveItem(p, 'air_rune', 4); game.questMeet(p, 'mage'); assert.ok(!p.quests[T.id].met.mage, 'needs 5 runes'); game.giveItem(p, 'air_rune', 1); game.questMeet(p, 'mage'); assert.ok(p.quests[T.id].met.mage); assert.equal(count(p.inv, 'air_rune'), 5, 'shown, not taken');
  assert.ok(!game.questView(p, T.id).ready);
  for (const s of T.steps) { if (s.item && !p.quests[T.id].met[s.npc]) game.giveItem(p, s.item, s.qty || 1); game.questMeet(p, s.npc); }
  assert.equal(count(p.inv, 'leather_body'), 1, 'shown, not taken');
  assert.ok(game.questView(p, T.id).ready); game.handle(p, { type: 'questFinish', id: T.id });
  assert.equal(p.quests[T.id].state, 2); assert.equal(p.qp, 4); assert.equal(count(p.inv, 'gold') - g0, T.gold); assert.ok(p.quests[T.id].at);
  assert.equal(game.questCurrent(p), null);
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.equal(back.quests[T.id].state, 2); assert.equal(back.qp, 4);
});
test('quest points are worked out from finished quests; the quest list reaches the website and profile', () => {
  const { game, p } = mk(); finishFirst(game, p); p.quests[T.id].state = 2; p.quests[T.id].at = '2026-12-01T00:00:00.000Z';
  const back = game.addPlayer(JSON.parse(JSON.stringify({ ...game.serialize(p), qp: 1 })), () => {}); assert.equal(back.qp, 4, 'recomputed');
  assert.equal(game.profileOf(back, true).quests.total, game.questDefs().length);
});
test('a burnt-out fire leaves ash on the ground for the person who lit it', () => {
  const { game, p } = mk(); game.fires.push({ id: 'f1', x: p.x + 1, y: p.y, owner: p.id, expiresAt: game.t + 1 }); game.t += 2; game.tick();
  const g = game.ground.find((x) => x.item === 'ash'); assert.ok(g && g.ownerId === p.id && g.x === p.x + 1); assert.equal(game.fires.length, 0);
});
