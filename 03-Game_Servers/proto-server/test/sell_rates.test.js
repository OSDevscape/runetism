import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData();
test('sell prices: Marla cheapest, High Alchemy in the middle, guild helpers pay the most', () => {
  const S = data.config.shop; assert.ok(S.sellRate < data.config.alchemy.payRate && data.config.alchemy.payRate < S.guildSellRate);
  const game = new Game(data, buildWorld(data), { rng: mulberry32(2) }); const p = game.addPlayer(game.newCharacter('T'), () => {}); p.inv = p.inv.map(() => null);
  const fisher = data.config.npcs.find((n) => n.id === 'fisher'); const id = fisher.buys.find((i) => data.items[i].value >= 50); const def = data.items[id];
  assert.ok(game.sellPrice(p, def) < game.alchValue(def) && game.alchValue(def) < game.sellPrice(p, def, S.guildSellRate), 'Marla < alchemy < guild helper');
  game.giveItem(p, id, 1); p.x = fisher.x; p.y = fisher.y + 1; const g0 = count(p.inv, 'gold'); game.handle(p, { type: 'npcSell', npc: 'fisher', slot: 0 });
  assert.equal(count(p.inv, 'gold') - g0, game.sellPrice(p, def, S.guildSellRate), 'the helper pays the guild rate');
});
