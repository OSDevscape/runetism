import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData();
const mk = (seed = 21) => { const game = new Game(data, buildWorld(data), { rng: mulberry32(seed) }); const p = game.addPlayer(game.newCharacter('T'), () => {}); p.inv = p.inv.map(() => null); return { game, p, run: (n) => { for (let i = 0; i < n; i++) game.tick(); } }; };
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const bench = (game, p) => { const b = game.stationTiles.find((x) => x.kind === 'workbench'); p.x = b.x; p.y = b.y + 1; p.equip.mainhand = 'knife'; };
const craft = (game, p, id, run) => { bench(game, p); game.startCraft(p, id, 1); run(6); };

test('quivers: 3 tiers, levels 10 / 40 / 75, saving more arrows each time', () => {
  const T = data.config.quiver.tiers; assert.equal(T.length, 3); assert.deepEqual(T.map((t) => t.level), [10, 40, 75]);
  assert.ok(T[0].pct < T[1].pct && T[1].pct < T[2].pct);
  for (const t of T) { const d = data.items[t.id]; assert.equal(d.slot, 'ammo'); assert.equal(d.quiver, t.pct); assert.equal(data.recipes['sew_' + t.id].reqLevel, t.level); }
  assert.ok(data.recipes.sew_quiver_2.inputs.quiver_1 === 1 && data.recipes.sew_quiver_3.inputs.quiver_2 === 1 && !data.recipes.sew_quiver_1.inputs.quiver_1);
});
test('Ranger hide can drop from any monster, rarely', () => {
  const { game, p } = mk(); const dropped = []; game.dropGround = (id, q) => dropped.push(id); const m = game.monsters[0];
  game.rng = () => 0; game.killMonster(m, p); assert.ok(dropped.includes('ranger_hide'), 'drops when the roll is lucky');
  dropped.length = 0; game.rng = () => 0.999; game.killMonster(game.monsters[1], p); assert.ok(!dropped.includes('ranger_hide'), 'not usually');
  assert.ok(data.config.quiver.odds >= 20, 'rare');
});
test('sewing quivers: Fletching level, previous quiver needed, only one quiver, upgrade swaps it', () => {
  const { game, p, run } = mk(); give(game, p, 'ranger_hide', 40); p.skills.fletching = game.xpTable[9];
  craft(game, p, 'sew_quiver_1', run); assert.equal(count(p.inv, 'quiver_1'), 0, 'level 10 needed');
  p.skills.fletching = game.xpTable[10]; craft(game, p, 'sew_quiver_1', run); assert.equal(count(p.inv, 'quiver_1'), 1);
  craft(game, p, 'sew_quiver_1', run); assert.equal(count(p.inv, 'quiver_1'), 1, 'only one quiver');
  p.skills.fletching = game.xpTable[75]; craft(game, p, 'sew_quiver_3', run); assert.equal(count(p.inv, 'quiver_3'), 0, 'cannot skip a tier');
  craft(game, p, 'sew_quiver_2', run); assert.equal(count(p.inv, 'quiver_2'), 1); assert.equal(count(p.inv, 'quiver_1'), 0, 'old quiver is used up');
});
test('Ammo slot: the quiver goes in, picked arrows stay in the pack, and arrows are not handed back', () => {
  const { game, p } = mk(); give(game, p, 'quiver_1'); give(game, p, 'iron_arrow', 30); give(game, p, 'bronze_arrow', 10); p.skills.ranged = game.xpTable[10];
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'bronze_arrow') }); assert.equal(p.equip.ammo, 'bronze_arrow'); assert.equal(count(p.inv, 'bronze_arrow'), 10, 'arrows stay in the pack');
  assert.equal(game.bestArrow(p, { ranged: true }).id, 'bronze_arrow', 'the picked arrow goes first');
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'quiver_1') }); assert.equal(p.equip.ammo, 'quiver_1'); assert.equal(count(p.inv, 'bronze_arrow'), 10, 'no phantom arrow appeared');
  assert.equal(game.bestArrow(p, { ranged: true }).id, 'iron_arrow', 'with a quiver the best arrow is used');
  game.handle(p, { type: 'unequip', slot: 'ammo' }); assert.equal(count(p.inv, 'quiver_1'), 1); assert.equal(p.equip.ammo, undefined);
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'iron_arrow') }); game.handle(p, { type: 'unequip', slot: 'ammo' }); assert.equal(count(p.inv, 'iron_arrow'), 30, 'unequipping arrows adds none');
  assert.equal(game.equipSum(p, 'rstr'), 0, 'the Ammo slot adds no gear strength by itself');
});
test('a quiver puts shot arrows back in the pack (some of them)', () => {
  const shoot = (withQuiver) => {
    const { game, p, run } = mk(5); const mon = game.monsters.find((x) => x.def.id === 'thornhide_boar'); let shots = 0, saved = 0; const ev = game.event.bind(game); game.event = (e) => { if (e.type === 'shot') shots++; if (e.type === 'arrowSaved') saved++; ev(e); };
    give(game, p, 'thorn_shortbow'); give(game, p, 'bronze_arrow', 200); game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'thorn_shortbow') });
    if (withQuiver) { give(game, p, 'quiver_3'); game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'quiver_3') }); }
    p.x = mon.x - 5; p.y = mon.y; mon.hp = 99999; p.hp = 99999; p.maxHp = 99999; game.handle(p, { type: 'attack', id: mon.id }); for (let i = 0; i < 120; i++) { p.hp = 99999; mon.hp = 99999; game.tick(); }
    return { shots, saved, used: 200 - count(p.inv, 'bronze_arrow') };
  };
  const a = shoot(false), b = shoot(true);
  assert.ok(a.shots > 10); assert.equal(a.used, a.shots, 'no quiver: every shot costs an arrow'); assert.equal(a.saved, 0);
  assert.ok(b.saved > 0 && b.used === b.shots - b.saved, 'quiver: saved arrows are not used up'); assert.ok(b.saved / b.shots > 0.3 && b.saved / b.shots < 0.9, 'roughly the quiver percentage');
});
