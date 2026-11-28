import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
import { wield } from './helpers.js';

const data = loadData();

function setup(seed = 7) {
  const world = buildWorld(data);
  const game = new Game(data, world, { rng: mulberry32(seed) });
  const add = (name = 'Tester') => {
    const p = game.addPlayer(game.newCharacter(name), (m) => { p.out.push(m); });
    p.out = []; return p;
  };
  const run = (n, until) => { for (let i = 0; i < n; i++) { game.tick(); if (until && until()) return true; } return !until; };
  return { game, world, add, run };
}
const place = (p, x, y) => { p.x = x; p.y = y; };
const nodeOf = (game, def) => game.nodes.find((n) => n.def.id === def);
const near = (game, n) => { // a walkable tile next to a node
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (game.world.walkable(n.x + dx, n.y + dy)) return { x: n.x + dx, y: n.y + dy };
};

test('new character has start kit, vigor 10 and full HP', () => {
  const { game, add } = setup(); const p = add();
  assert.equal(game.level(p, 'vigor'), 10); assert.equal(game.level(p, 'mining'), 1);
  assert.equal(p.hp, 10); assert.equal(count(p.inv, 'bronze_pickaxe'), 1);
});

test('movement: server walks the player to the clicked tile, one/two tiles per tick, and rejects bad input', () => {
  const { game, add, run } = setup(); const p = add();
  game.handle(p, { type: 'move', x: 9999, y: 3 }); assert.equal(p.intent, null);
  game.handle(p, { type: 'move', x: '5', y: 3 }); assert.equal(p.intent, null);
  p.run = false;
  game.handle(p, { type: 'move', x: 128, y: 132 });
  game.tick(); assert.deepEqual([p.x, p.y], [128, 129]); // walking = 1 tile/tick
  run(10, () => p.x === 128 && p.y === 132);
  assert.deepEqual([p.x, p.y], [128, 132]);
  p.run = true; const e0 = p.energy;
  game.handle(p, { type: 'move', x: 128, y: 128 }); game.tick();
  assert.equal(p.y, 130); assert.ok(p.energy < e0); // running = 2 tiles/tick, drains energy
});

test('mining -> smelting -> smithing -> equip: the full production chain', () => {
  const { game, add, run } = setup(); const p = add('Smith');
  const trade = (def, n) => { // mine n of a node type
    wield(game, p, 'bronze_pickaxe'); let got = 0; const before = count(p.inv, data.nodes[def].yield);
    for (const node of game.nodes.filter((x) => x.def.id === def)) {
      place(p, ...Object.values(near(game, node)));
      game.handle(p, { type: 'gather', id: node.id });
      run(400, () => count(p.inv, data.nodes[def].yield) - before >= n);
      if (count(p.inv, data.nodes[def].yield) - before >= n) break;
    }
    got = count(p.inv, data.nodes[def].yield) - before; assert.ok(got >= n, `${def} got ${got}`);
  };
  trade('copper_rock', 3); trade('tin_rock', 3);
  assert.ok(game.level(p, 'mining') >= 1 && p.skills.mining > 0);
  // go to the furnace
  game.handle(p, { type: 'station', station: 'furnace' });
  run(200, () => p.out.some((m) => m.type === 'tick' && m.events.some((e) => e.type === 'openStation')));
  game.handle(p, { type: 'craft', recipe: 'smelt_bronze', count: 3 });
  run(40, () => count(p.inv, 'bronze_bar') === 3);
  assert.equal(count(p.inv, 'bronze_bar'), 3); assert.equal(count(p.inv, 'copper_ore'), 0);
  assert.ok(p.skills.smithing > 0);
  // anvil: smith a sword (needs smithing 4); level first by making daggers
  game.handle(p, { type: 'station', station: 'anvil' });
  run(200, () => game.nearStation(p, 'anvil'));
  p.skills.smithing = game.xpTable[4]; // fast-forward the level requirement only
  wield(game, p, 'hammer'); game.handle(p, { type: 'craft', recipe: 'smith_bronze_sword', count: 1 });
  run(20, () => count(p.inv, 'bronze_sword') === 1);
  assert.equal(count(p.inv, 'bronze_sword'), 1); assert.equal(count(p.inv, 'bronze_bar'), 1);
  const slot = p.inv.findIndex((s) => s && s.id === 'bronze_sword');
  game.handle(p, { type: 'equip', slot });
  assert.equal(p.equip.mainhand, 'bronze_sword');
  assert.equal(count(p.inv, 'bronze_sword'), 0);
  // equip swaps: dagger goes to inventory
  const d = p.inv.findIndex((s) => s && s.id === 'bronze_dagger');
  game.handle(p, { type: 'equip', slot: d });
  assert.equal(p.equip.mainhand, 'bronze_dagger'); assert.equal(count(p.inv, 'bronze_sword'), 1);
});

test('crafting is refused when away from the station or missing materials', () => {
  const { game, add, run } = setup(); const p = add();
  game.handle(p, { type: 'craft', recipe: 'smelt_bronze', count: 1 }); assert.equal(p.crafting, null);
  place(p, 30, 28);
  game.handle(p, { type: 'craft', recipe: 'smelt_bronze', count: 1 }); run(3);
  assert.equal(count(p.inv, 'bronze_bar'), 0);
});

test('equipment level requirements are enforced', () => {
  const { game, add } = setup(); const p = add();
  game.giveItem(p, 'iron_sword', 1);
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'iron_sword') });
  assert.equal(p.equip.mainhand, undefined);
});

test('woodcutting and fishing grant items and XP; missing tool / level blocks gathering', () => {
  const { game, add, run } = setup(); const p = add();
  const tree = nodeOf(game, 'thorn_tree');
  place(p, ...Object.values(near(game, tree)));
  game.handle(p, { type: 'gather', id: tree.id }); run(3); assert.equal(count(p.inv, 'logs'), 0, 'a hatchet in the pack is not enough');
  assert.ok(p.out.flatMap((m) => m.events || []).some((e) => e.type === 'msg' && /Equip your hatchet first/.test(e.text)));
  wield(game, p, 'bronze_hatchet'); game.handle(p, { type: 'gather', id: tree.id });
  assert.ok(run(300, () => count(p.inv, 'logs') >= 1)); assert.ok(p.skills.woodcutting > 0);
  const spot = nodeOf(game, 'shrimp_spot'); const shrimp0 = count(p.inv, 'raw_shrimp');
  place(p, ...Object.values(near(game, spot))); wield(game, p, 'small_net');
  game.handle(p, { type: 'gather', id: spot.id });
  assert.ok(run(300, () => count(p.inv, 'raw_shrimp') > shrimp0)); assert.ok(p.skills.fishing > 0);
  // level gate
  wield(game, p, 'bronze_pickaxe'); const iron = nodeOf(game, 'iron_rock'); place(p, ...Object.values(near(game, iron)));
  game.handle(p, { type: 'gather', id: iron.id }); run(10);
  assert.equal(count(p.inv, 'iron_ore'), 0);
  assert.ok(p.out.flatMap((m) => m.events || []).some((e) => e.type === 'msg' && /level 15 Mining/.test(e.text)));
  // tool gate
  const trout = nodeOf(game, 'shrimp_spot'); game.handle(p, { type: 'unequip', slot: 'mainhand' }); p.inv = p.inv.map((s) => (s && s.id === 'small_net' ? null : s));
  place(p, ...Object.values(near(game, trout))); const c = count(p.inv, 'raw_shrimp');
  game.handle(p, { type: 'gather', id: trout.id }); run(30); assert.equal(count(p.inv, 'raw_shrimp'), c);
});

test('combat: player kills a boar, earns combat XP, loot drops to the killer, node respawns monster', () => {
  const { game, add, run } = setup(1); const p = add('Fighter');
  const boar = game.monsters.find((m) => m.def.id === 'thornhide_boar');
  p.skills.vigor = game.xpTable[40]; p.hp = 40; // so the test is about the mechanics, not luck
  place(p, boar.x + 1, boar.y);
  game.handle(p, { type: 'attack', id: boar.id });
  assert.ok(run(300, () => !boar.alive), 'boar dies');
  assert.ok(p.skills.blade > 0 && p.skills.vigor > game.xpTable[40]);
  const drops = game.ground.filter((g) => g.ownerId === p.id); assert.ok(drops.some((g) => g.item === 'boar_bones'));
  // another player cannot take owner-only loot yet
  const q = add('Thief'); place(q, boar.x, boar.y);
  game.handle(q, { type: 'pickup', id: drops[0].id }); run(2);
  assert.equal(count(q.inv, 'boar_bones'), 0);
  // owner picks it up
  game.handle(p, { type: 'pickup', id: drops.find((g) => g.item === 'boar_bones').id }); run(5);
  assert.equal(count(p.inv, 'boar_bones'), 1);
  // respawn
  run(boar.def.respawnTicks + 2); assert.ok(boar.alive); assert.equal(boar.hp, boar.def.hp);
});

test('stance decides which skill gets XP', () => {
  const { game, add, run } = setup(3); const p = add();
  p.skills.vigor = game.xpTable[50]; p.hp = 50;
  game.handle(p, { type: 'stance', value: 'aggressive' });
  const boar = game.monsters.find((m) => m.def.id === 'thornhide_boar'); place(p, boar.x + 1, boar.y);
  game.handle(p, { type: 'attack', id: boar.id }); run(300, () => !boar.alive);
  assert.ok(p.skills.might > 0); assert.equal(p.skills.blade || 0, 0);
});

test('monsters: aggressive ones attack, passive ones leave you alone, nothing enters the safe town', () => {
  const { game, add, run } = setup(5); const p = add();
  const gnawer = game.monsters.find((m) => m.def.id === 'cellar_gnawer');
  const boar = game.monsters.find((m) => m.def.id === 'thornhide_boar');
  place(p, boar.x + 2, boar.y + 2); const hp0 = p.hp; run(30); assert.equal(boar.target, null); assert.equal(p.hp, hp0);
  place(p, gnawer.x + 2, gnawer.y); p.skills.vigor = game.xpTable[60]; p.hp = 60;
  run(15, () => gnawer.target === p.id); assert.equal(gnawer.target, p.id);
  run(40); assert.ok(p.hp < 60 || p.out.flatMap((m) => m.events).some((e) => e.type === 'hit' && e.by === gnawer.id));
  place(p, 128, 128); run(10); assert.equal(gnawer.target, null);
  for (const m of game.monsters) assert.ok(!(m.x >= 118 && m.x <= 138 && m.y >= 120 && m.y <= 136));
});

test('death: protected items kept, rest dropped, respawn in town with full HP', () => {
  const { game, add, run } = setup(9); const p = add('Doomed');
  for (const id of ['iron_ore', 'iron_ore', 'iron_bar', 'raw_trout']) game.giveItem(p, id, 1);
  game.giveItem(p, 'gold', 500);
  const before = p.inv.filter(Boolean).length;
  const gnawer = game.monsters.find((m) => m.def.id === 'cellar_gnawer');
  place(p, gnawer.x + 1, gnawer.y); p.hp = 1; p.intent = null;
  gnawer.target = p.id; gnawer.atkCd = 0;
  // make sure the first hit lands
  game.rng = () => 0.5; // lands the hit (hit chance > 0.5) for non-zero damage
  run(5, () => p.x === 128 && p.y === 128);
  game.rng = mulberry32(1);
  assert.deepEqual([p.x, p.y], [128, 128]); assert.equal(p.hp, 10);
  const kept = p.inv.filter(Boolean);
  assert.equal(kept.length, 3);
  assert.ok(kept.some((s) => s.id === 'gold'));
  assert.ok(game.ground.filter((g) => g.ownerId === p.id).length === before - 3);
});

test("shop: Marla's store is empty (everything moved to helpers); she still buys items and pays Gold", () => {
  const { game, add, run } = setup(); const p = add();
  assert.deepEqual(data.config.shop.stock, []);
  place(p, 124, 129); game.giveItem(p, 'gold', 100);
  for (const id of ['hammer', 'staff_air', 'air_rune', 'knife', 'needle']) { const n = count(p.inv, id); game.handle(p, { type: 'shopBuy', item: id, qty: 1 }); assert.equal(count(p.inv, id), n, id + ' is not for sale'); }
  assert.equal(count(p.inv, 'gold'), 100);
  const slot = p.inv.findIndex((s) => s && s.id === 'raw_shrimp'); place(p, 5, 5);
  game.handle(p, { type: 'shopSell', slot }); assert.equal(count(p.inv, 'raw_shrimp'), 2, 'too far to sell');
  place(p, 124, 129); game.handle(p, { type: 'shopSell', slot }); assert.equal(count(p.inv, 'raw_shrimp'), 1); assert.equal(count(p.inv, 'gold'), 103);
});

test('eating heals, dropping creates a ground item, chat is sanitised and rate limited', () => {
  const { game, add, run } = setup(); const p = add(); p.hp = 5;
  game.handle(p, { type: 'eat', slot: p.inv.findIndex((s) => s && s.id === 'raw_shrimp') });
  assert.equal(p.hp, 8);
  game.handle(p, { type: 'drop', slot: p.inv.findIndex((s) => s && s.id === 'hammer') });
  assert.ok(game.ground.some((g) => g.item === 'hammer'));
  game.handle(p, { type: 'chat', text: 'hi\u0000 there' }); game.handle(p, { type: 'chat', text: 'spam' });
  game.tick();
  const chats = p.out.at(-1).events.filter((e) => e.type === 'chat'); assert.equal(chats.length, 1); assert.equal(chats[0].text, 'hi there');
});

test('two players see each other and private events stay private', () => {
  const { game, add } = setup(); const a = add('Alice'), b = add('Bobby');
  game.msg(a, 'secret'); game.tick();
  const ta = a.out.at(-1), tb = b.out.at(-1);
  assert.equal(ta.players.length, 2); assert.equal(tb.players.length, 2);
  assert.ok(ta.events.some((e) => e.text === 'secret')); assert.ok(!tb.events.some((e) => e.text === 'secret'));
});

test('level-up event fires and raises max HP via Vigor', () => {
  const { game, add } = setup(); const p = add();
  game.addXp(p, 'vigor', game.xpTable[11] - p.skills.vigor);
  assert.equal(game.maxHp(p), 11);
  game.tick(); assert.ok(p.out.at(-1).events.some((e) => e.type === 'levelup' && e.skill === 'vigor' && e.level === 11));
});

test('inventory move: swaps/moves slots, never creates or loses items, rejects bad input, forces resync', () => {
  const { game, add } = setup(); const p = add();
  const snapshot = () => JSON.stringify(p.inv.filter(Boolean).map((x) => `${x.id}:${x.qty}`).sort());
  const before = snapshot();
  const a = p.inv[0], b = p.inv[1];
  game.handle(p, { type: 'invMove', from: 0, to: 1 });
  assert.equal(p.inv[0], b); assert.equal(p.inv[1], a); assert.equal(snapshot(), before);
  game.handle(p, { type: 'invMove', from: 0, to: 20 }); // into an empty slot
  assert.equal(p.inv[0], null); assert.equal(p.inv[20], b); assert.equal(snapshot(), before);
  for (const bad of [{ from: -1, to: 3 }, { from: 0, to: 28 }, { from: '1', to: 2 }, { from: 1.5, to: 2 }, { from: 2, to: 2 }, {}, { from: null, to: 1 }]) game.handle(p, { type: 'invMove', ...bad });
  assert.equal(snapshot(), before);
  p.syncFull = false; game.handle(p, { type: 'invMove', from: 99, to: 1 }); assert.equal(p.syncFull, true); // resync even when rejected
});

test('equipped tools: the tool in the main hand is the one shown in the hand; only an equipped tool counts', () => {
  const { game, add } = setup(); const p = add();
  assert.equal(game.heldTool(p), null); assert.equal(game.hasTool(p, 'hatchet'), false, 'a hatchet in the pack does not count');
  wield(game, p, 'bronze_hatchet'); assert.equal(game.hasTool(p, 'hatchet'), true); assert.equal(game.heldTool(p), 'bronze_hatchet'); assert.equal(game.playerView(p).hold, 'bronze_hatchet');
  assert.equal(game.hasTool(p, 'pickaxe'), false, 'only one tool is in hand at a time');
  wield(game, p, 'small_net'); assert.equal(game.heldTool(p), 'small_net'); assert.ok(p.inv.some((s) => s && s.id === 'bronze_hatchet'), 'the hatchet went back to the pack');
  game.handle(p, { type: 'unequip', slot: 'mainhand' }); assert.equal(game.heldTool(p), null);
  for (const id of ['hammer', 'knife', 'needle', 'chisel', 'tinderbox', 'trowel', 'watering_can', 'harpoon', 'fishing_rod']) { wield(game, p, id); assert.equal(game.heldTool(p), id); }
  // a tool in hand still lets you fight (bare hands speed, no crash)
  assert.ok(game.weapon(p).tool);
});

test('Might and Guard make run energy last longer and come back faster', () => {
  const { game, add } = setup(); const a = add('Weak'), b = add('Strong');
  place(a, 128, 128); place(b, 140, 128);
  b.skills.might = 13034431; b.skills.guard = 13034431; // level 99 both
  assert.ok(game.stamina(b) > 5 && game.stamina(a) === 1);
  for (const q of [a, b]) { q.run = true; q.energy = 100; }
  game.handle(a, { type: 'move', x: 128, y: 160 }); game.handle(b, { type: 'move', x: 140, y: 160 });
  for (let i = 0; i < 20; i++) game.tick();
  const dropA = 100 - a.energy, dropB = 100 - b.energy;
  assert.ok(dropA >= 15 && dropB < dropA / 3, `weak lost ${dropA}, strong lost ${dropB}`);
  // standing still: the strong runner refills faster
  a.energy = 0; b.energy = 0; a.intent = b.intent = null; a.path = b.path = null;
  for (let i = 0; i < 30; i++) game.tick();
  assert.ok(b.energy > a.energy, `refill ${a.energy} vs ${b.energy}`);
});
