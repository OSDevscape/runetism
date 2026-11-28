import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { loadData } from '../src/data.js';
const data = loadData();
const SETS = { woodcutting: ['lumberjack', 'woodcutter'], mining: ['prospector', 'miner'], fishing: ['angler', 'fisher'], smithing: ['blacksmith', 'smith'], cooking: ['chef', 'cook'], firemaking: ['pyro', 'firetender'], farming: ['harvester', 'farmer'], fletching: ['archer', 'fletcher'], crafting: ['tailor', 'crafter'] };
const ORDER = [['boots', 'feet', 40], ['legs', 'legs', 45], ['body', 'body', 50], ['gauntlets', 'hands', 55], ['helm', 'head', 60]];
test('skilling outfits: 9 skills x 5 pieces, feet to head from level 40 up by 5, sold by that skill helper, dearer each piece', () => {
  for (const [skill, [pre, helper]] of Object.entries(SETS)) {
    const npc = data.config.npcs.find((n) => n.id === helper); let last = 0;
    for (const [suf, slot, lvl] of ORDER) {
      const d = data.items[`${pre}_${suf}`]; assert.ok(d, `${pre}_${suf}`);
      assert.equal(d.slot, slot); assert.equal(d.reqSkill, skill); assert.equal(d.reqLevel, lvl); assert.equal(d.outfit, skill); assert.ok(d.value > last, 'dearer each piece'); last = d.value;
      assert.ok(npc.sells.includes(d.id) && npc.buys.includes(d.id), `${helper} sells ${d.id}`);
    }
  }
});
test('skilling outfits: every worn piece adds its % to that skill only', () => {
  const game = new Game(data, buildWorld(data), { rng: mulberry32(3) }); const p = game.addPlayer(game.newCharacter('T'), () => {});
  p.skills.woodcutting = 100000; p.skills.mining = 100000; const base = () => { const b = p.skills.woodcutting; game.addXp(p, 'woodcutting', 100); return p.skills.woodcutting - b; };
  assert.equal(Math.round(base()), 100);
  const pct = data.items.lumberjack_boots.outfitPct; let n = 0;
  for (const [suf, slot] of ORDER) { p.equip[slot] = `lumberjack_${suf}`; n++; assert.equal(Math.round(base() * 100) / 100, Math.round(100 * (1 + pct * n / 100) * 100) / 100, `${n} pieces`); }
  const m0 = p.skills.mining; game.addXp(p, 'mining', 100); assert.equal(Math.round(p.skills.mining - m0), 100, 'other skills unchanged');
});
