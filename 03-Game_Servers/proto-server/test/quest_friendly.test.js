import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData(), Q = data.config.quests.friendlyFaces;
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(3), questGate: true }); const sent = []; const p = game.addPlayer(game.newCharacter('Q1'), (m) => sent.push(m)); p.x = game.shop.x; p.y = game.shop.y + 1; return { game, p, sent }; };

test('Friendly Faces: shops are shut until you meet all 14 Guild Masters and report to Marla', () => {
  const { game, p, sent } = mk(); assert.equal(Q.npcs.length, 14);
  assert.equal(game.questView(p).state, 0);
  game.handle(p, { type: 'shopSellItem', item: 'logs', qty: 1 }); // gated, no crash
  game.handle(p, { type: 'questFinish' }); assert.equal(p.quests.friendly_faces.state, 0, 'cannot finish before starting');
  p.guides.miner = true; game.handle(p, { type: 'questStart' });
  const v = game.questView(p); assert.equal(v.state, 1); assert.deepEqual(v.met, ['miner'], 'already-met helpers count');
  game.handle(p, { type: 'questFinish' }); assert.equal(p.quests.friendly_faces.state, 1, 'not ready');
  for (const id of Q.npcs) game.questMeet(p, id);
  assert.ok(game.questView(p).ready); const g0 = count(p.inv, 'gold');
  game.handle(p, { type: 'questFinish' });
  assert.equal(p.quests.friendly_faces.state, 2); assert.equal(count(p.inv, 'gold') - g0, Q.gold); assert.equal(p.qp, Q.points);
  game.handle(p, { type: 'questFinish' }); assert.equal(p.qp, Q.points, 'reward only once');
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.equal(back.quests.friendly_faces.state, 2); assert.equal(back.qp, Q.points);
  const at = p.quests.friendly_faces.at; assert.ok(at && !isNaN(Date.parse(at)), 'completion date stored'); assert.equal(back.quests.friendly_faces.at, at, 'date survives save/load');
});
test('selling is refused before the quest and works after', () => {
  const { game, p } = mk(); p.inv = p.inv.map(() => null); game.giveItem(p, 'logs', 3);
  game.handle(p, { type: 'shopSellItem', item: 'logs', qty: 3 }); assert.equal(count(p.inv, 'logs'), 3, 'closed');
  p.quests.friendly_faces.state = 2; game.handle(p, { type: 'shopSellItem', item: 'logs', qty: 3 }); assert.equal(count(p.inv, 'logs'), 0, 'open');
});
