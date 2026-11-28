import test from 'node:test';
import { wield } from './helpers.js';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData();
const setup = (seed = 11) => { const game = new Game(data, buildWorld(data), { rng: mulberry32(seed) }); return { game, add: () => game.addPlayer(game.newCharacter('T'), () => {}), run: (n) => { for (let i = 0; i < n; i++) game.tick(); } }; };
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const TIERS = ['bronze', 'iron', 'steel', 'cinder', 'gloom', 'emberite', 'voidsteel', 'starsteel', 'dawnsteel', 'aether'];

test('every metal tier has gauntlets (hands) and boots (feet), smithed from one bar, gated like the helm', () => {
  for (const t of TIERS) {
    const helm = data.items[t + '_helm'];
    for (const [kind, slot] of [['gauntlets', 'hands'], ['boots', 'feet']]) {
      const it = data.items[`${t}_${kind}`], r = data.recipes[`smith_${t}_${kind}`];
      assert.ok(it && r, `${t}_${kind}`); assert.equal(it.slot, slot); assert.equal(it.reqSkill, 'guard'); assert.equal(it.reqLevel, helm.reqLevel);
      assert.ok(it.def > 0 && it.def < helm.def, 'a bit less defence than the helm'); assert.deepEqual(r.inputs, { [t + '_bar']: 1 }); assert.equal(r.station, 'anvil'); assert.equal(r.output, `${t}_${kind}`);
    }
  }
});

test('smithing bronze boots and gauntlets works, and they can be worn', () => {
  const { game, add, run } = setup(); const p = add(); give(game, p, 'bronze_bar', 2); p.skills.smithing = game.xpTable[20];
  p.x = 130; p.y = 124; p.intent = null; wield(game, p, 'hammer');
  for (const k of ['boots', 'gauntlets']) { game.handle(p, { type: 'craft', recipe: `smith_bronze_${k}`, count: 1 }); run(6); assert.equal(count(p.inv, `bronze_${k}`), 1, k); game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === `bronze_${k}`) }); }
  assert.equal(p.equip.feet, 'bronze_boots'); assert.equal(p.equip.hands, 'bronze_gauntlets');
});

test('ranged shot events say which arrow, magic ones which spell', () => {
  const { game, add, run } = setup(); const p = add(); const mon = game.monsters.find((x) => x.def.id === 'thornhide_boar');
  const shots = []; const ev = game.event.bind(game); game.event = (e) => { if (e.type === 'shot') shots.push(e); ev(e); };
  give(game, p, 'thorn_shortbow'); give(game, p, 'bronze_arrow', 5); game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'thorn_shortbow') });
  p.x = mon.x - 5; p.y = mon.y; mon.hp = 9999; game.handle(p, { type: 'attack', id: mon.id }); run(12);
  assert.ok(shots.length && shots[0].kind === 'arrow' && shots[0].arrow === 'bronze_arrow');
  const q = add(); give(game, q, 'air_rune', 10); game.handle(q, { type: 'spell', id: 'wind_strike' }); q.x = mon.x - 5; q.y = mon.y; shots.length = 0;
  game.handle(q, { type: 'attack', id: mon.id }); run(12); assert.ok(shots.some((s) => s.spell === 'wind_strike' && s.kind === 'air'));
});

test('shooting a monster draws it toward you', () => {
  const { game, add, run } = setup(); const p = add(); const mon = game.monsters.find((x) => x.def.id === 'thornhide_boar');
  give(game, p, 'thorn_shortbow'); give(game, p, 'bronze_arrow', 20); game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'thorn_shortbow') });
  p.x = mon.x - 5; p.y = mon.y; mon.hp = 9999; mon.target = null; const d0 = Math.abs(mon.x - p.x);
  game.handle(p, { type: 'attack', id: mon.id }); run(12);
  assert.equal(mon.target, p.id); assert.ok(Math.abs(mon.x - p.x) < d0, 'the monster walked closer');
  // a monster busy with someone far away is pulled over too, but one fighting up close is left alone
  const q = add(); q.x = mon.x + 12; q.y = mon.y; mon.target = q.id; game.handle(p, { type: 'attack', id: mon.id }); run(4); assert.equal(mon.target, p.id, 'far target is dropped');
});
