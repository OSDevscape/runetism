import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData();
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(4) }); const p = game.addPlayer(game.newCharacter('T'), () => {}); p.inv = p.inv.map(() => null); return { game, p, run: (n) => { for (let i = 0; i < n; i++) game.tick(); } }; };
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const at = (game, p, kind) => { const b = game.stationTiles.find((x) => x.kind === kind); p.x = b.x; p.y = b.y + 1; };
const make = (game, p, run, id) => { game.startCraft(p, id, 1); run(8); };
const FAM = ['staff', 'battlestaff', 'archstaff', 'stormstaff', 'starstaff'], EL = ['air', 'water', 'earth', 'fire'];

test('sand pits exist in the world and can be mined (Mining)', () => {
  const g = new Game(data, buildWorld(data), { rng: mulberry32(4) }); const pits = g.nodes.filter((n) => n.def.id === 'sand_pit'); assert.ok(pits.length >= 20, 'pits: ' + pits.length);
  assert.equal(data.nodes.sand_pit.skill, 'mining'); assert.equal(data.nodes.sand_pit.yield, 'sand'); assert.equal(data.nodes.sand_pit.reqLevel, 1);
});
test('every elemental staff can be crafted, each tier from its own logs and orb', () => {
  for (let t = 0; t < 5; t++) for (const e of EL) { const r = data.recipes[`attach_${FAM[t]}_${e}`]; assert.ok(r, `${FAM[t]}_${e}`); assert.deepEqual(r.inputs, { [`staffpole_${t + 1}`]: 1, [`orb_${e}_${t + 1}`]: 1 }); assert.equal(r.output, `${FAM[t]}_${e}`); assert.ok(r.req2.skill === 'magic' && r.xp2.magic > 0 && r.skill === 'crafting'); assert.equal(r.req2.level, data.items[r.output].reqLevel, 'equip level = craft Magic level'); }
  const poles = Object.values(data.recipes).filter((r) => r.output.startsWith('staffpole_')); const logsFor = {}; for (const r of poles) (logsFor[r.output] ||= []).push(Object.keys(r.inputs)[0]);
  assert.deepEqual(logsFor.staffpole_1, ['logs', 'oak_logs']); assert.deepEqual(logsFor.staffpole_2, ['bogwillow_logs']); assert.deepEqual(logsFor.staffpole_3, ['emberbark_logs', 'gloomyew_logs']); assert.deepEqual(logsFor.staffpole_4, ['starelm_logs']); assert.deepEqual(logsFor.staffpole_5, ['dawnbirch_logs']);
});
test('the whole chain: sand -> molten glass -> orb -> charged orb -> staff, with xp in 5 skills', () => {
  const { game, p, run } = mk(); const xp0 = { ...p.skills };
  give(game, p, 'sand', 2); at(game, p, 'furnace'); make(game, p, run, 'melt_glass'); make(game, p, run, 'melt_glass'); assert.equal(count(p.inv, 'molten_glass'), 2);
  p.skills.crafting = game.xpTable[3]; make(game, p, run, 'craft_orb_1'); assert.equal(count(p.inv, 'orb_u_1'), 1);
  give(game, p, 'air_rune', 8); game.handle(p, { type: 'cast', spell: 'charge_air', slot: p.inv.findIndex((s) => s && s.id === 'orb_u_1') });
  assert.equal(count(p.inv, 'orb_air_1'), 1); assert.equal(count(p.inv, 'orb_u_1'), 0); assert.equal(count(p.inv, 'air_rune'), 0);
  give(game, p, 'logs', 2); p.equip.mainhand = 'knife'; at(game, p, 'workbench'); make(game, p, run, 'fletch_pole_thorn'); assert.equal(count(p.inv, 'staffpole_1'), 1);
  p.skills.crafting = game.xpTable[5]; make(game, p, run, 'attach_staff_air'); assert.equal(count(p.inv, 'staff_air'), 1); assert.equal(count(p.inv, 'staffpole_1'), 0);
  for (const k of ['smithing', 'fletching', 'magic']) assert.ok((p.skills[k] || 0) > (xp0[k] || 0), k + ' xp');
  assert.ok(p.skills.crafting > game.xpTable[5], 'crafting xp from the attach step');
});
test('wrong tiers do not fit, and levels are needed', () => {
  const { game, p, run } = mk(); at(game, p, 'workbench'); give(game, p, 'staffpole_2'); give(game, p, 'orb_air_1'); p.skills.crafting = game.xpTable[99]; p.skills.magic = game.xpTable[99];
  for (const id of ['attach_staff_air', 'attach_battlestaff_air']) make(game, p, run, id); assert.equal(count(p.inv, 'staff_air') + count(p.inv, 'battlestaff_air'), 0, 'tier 2 pole + tier 1 orb makes nothing');
  const q = mk(); at(q.game, q.p, 'workbench'); give(q.game, q.p, 'staffpole_3'); give(q.game, q.p, 'orb_fire_3'); q.p.skills.crafting = q.game.xpTable[60]; make(q.game, q.p, q.run, 'attach_archstaff_fire'); assert.equal(count(q.p.inv, 'archstaff_fire'), 0, 'Magic 45 needed');
  const c = mk(); give(c.game, c.p, 'orb_u_3'); give(c.game, c.p, 'fire_rune', 99); c.game.handle(c.p, { type: 'cast', spell: 'charge_fire', slot: 0 }); assert.equal(count(c.p.inv, 'orb_fire_3'), 0, 'Magic 45 to charge a tier 3 orb'); assert.equal(count(c.p.inv, 'fire_rune'), 99);
  const d = mk(); give(d.game, d.p, 'orb_u_2'); give(d.game, d.p, 'water_rune', 99); d.p.skills.magic = d.game.xpTable[20]; d.game.handle(d.p, { type: 'cast', spell: 'charge_water', slot: 0 }); assert.equal(count(d.p.inv, 'water_rune'), 99 - 16, 'tier 2 costs 16 runes'); assert.equal(count(d.p.inv, 'orb_water_2'), 1);
});
test('staffs cost more in the shop than before', () => {
  assert.ok(data.items.staff_air.value >= 240 && data.items.starstaff_fire.value >= 5000);
});
