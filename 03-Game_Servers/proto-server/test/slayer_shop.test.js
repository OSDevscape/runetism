import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData(); const SH = data.slayerShop;
function setup(seed = 5) {
  const world = buildWorld(data); const clk = { t: 5_000_000 };
  const game = new Game(data, world, { rng: mulberry32(seed), clock: () => clk.t });
  const p = game.addPlayer(game.newCharacter('Shopper'), (m) => p.out.push(m)); p.out = [];
  const vex = world.props.find((q) => q.npcId === 'slayer'); p.x = vex.x; p.y = vex.y + 1; if (!world.walkable(p.x, p.y)) { p.x = vex.x + 1; p.y = vex.y; }
  const act = (a) => game.handle(p, { type: 'slayer', action: a });
  return { game, world, p, act };
}

test('shop data: 20 buffs + 20 debuffs, 5 rarities that get steadily rarer, every rarity rolls for every slot kind', () => {
  assert.equal(SH.upgrades.buffs.length, 20); assert.equal(SH.upgrades.debuffs.length, 20);
  const w = SH.upgrades.rarities.map((r) => r.weight); assert.equal(w.length, 5);
  for (let i = 1; i < w.length; i++) assert.ok(w[i] < w[i - 1] / 2, 'each rarity is much harder to get');
  assert.deepEqual(Object.values(SH.slots).filter((v, i, a) => a.indexOf(v) === i).sort(), ['gear', 'jewelry', 'weapon']);
  assert.deepEqual(Object.keys(SH.slots).sort(), ['body', 'feet', 'hands', 'head', 'legs', 'mainhand', 'neck', 'offhand', 'ring']);
  assert.equal(SH.rations.maxTier, 5); assert.ok(SH.unlocks.maxTier >= 3); assert.ok(SH.boons.list.length >= 6);
  for (const m of SH.upgrades.buffs) assert.ok(Object.values(m.fx)[0] * (m.fx.speed ? -1 : 1) > 0, `${m.id} is a buff`);
  for (const m of SH.upgrades.debuffs) assert.ok(Object.values(m.fx)[0] * (m.fx.speed ? -1 : 1) < 0, `${m.id} is a debuff`);
});

test('upgrade roll: costs points by slot kind, waits for keep/toss, toss keeps the old mod, no double rolling', () => {
  const { game, p, act } = setup(); p.slayer.points = 500;
  act('roll:mainhand'); assert.equal(p.slayer.points, 500 - SH.upgrades.rollCost.weapon); assert.ok(p.slayer.pending && p.slayer.pending.slot === 'mainhand');
  const first = p.slayer.pending.id; act('roll:head'); assert.equal(p.slayer.points, 500 - SH.upgrades.rollCost.weapon, 'must decide first');
  act('keep'); assert.equal(p.slayer.mods.mainhand.id, first); assert.equal(p.slayer.pending, null);
  act('roll:mainhand'); const second = p.slayer.pending.id; act('toss'); assert.equal(p.slayer.mods.mainhand.id, first, 'old kept'); assert.equal(p.slayer.pending, null);
  act('roll:ring'); assert.equal(p.slayer.points, 500 - 2 * SH.upgrades.rollCost.weapon - SH.upgrades.rollCost.jewelry);
  assert.ok(game.modIndex[p.slayer.pending.id].cats.includes('jewelry'), 'ring gets jewelry mods'); act('keep');
  p.slayer.points = 5; act('roll:body'); assert.equal(p.slayer.pending, null, 'not enough points'); assert.equal(p.slayer.points, 5);
  assert.ok(second); act('roll:nope'); act('roll:mainhand');
});

test('upgrade rolls: rarities follow the weights and about 30% are debuffs', () => {
  const { game, p, act } = setup(11); const seen = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 }; let bad = 0, n = 4000;
  for (let i = 0; i < n; i++) { p.slayer.points = 100; act('roll:' + ['head', 'ring', 'mainhand'][i % 3]); const d = game.modIndex[p.slayer.pending.id]; seen[d.rarity]++; if (d.kind === 'debuff') bad++; act('toss'); }
  assert.ok(seen.common > seen.uncommon && seen.uncommon > seen.rare && seen.rare > seen.epic && seen.epic > seen.legendary, JSON.stringify(seen));
  assert.ok(seen.legendary > 0 && seen.legendary < n * 0.03, 'legendaries exist but are rare: ' + seen.legendary);
  assert.ok(bad / n > 0.25 && bad / n < 0.35, `debuff share ${bad / n}`);
});

test('mods change the numbers: max HP, damage taken, food healing; speed and accuracy mods exist', () => {
  const { game, p } = setup(); const base = game.maxHp(p);
  p.slayer.mods = { ring: { id: 'vital' }, body: { id: 'unyielding' }, neck: { id: 'gourmet' } };
  assert.equal(game.maxHp(p), base + 2); const fx = game.modFx(p); assert.equal(fx.guard, 10); assert.equal(fx.heal, 20);
  p.slayer.mods = { ring: { id: 'frail' }, mainhand: { id: 'leaden' } }; assert.equal(game.maxHp(p), base - 1); assert.equal(game.modFx(p).speed, 1);
  p.slayer.mods = { mainhand: { id: 'lightning' } }; assert.equal(game.modFx(p).speed, -1);
  p.slayer.mods = { neck: { id: 'gourmet' } }; p.hp = 1; give(game, p, 'slayer_ration'); game.eat(p, p.inv.findIndex((s) => s && s.id === 'slayer_ration')); assert.equal(p.hp, Math.min(game.maxHp(p), 1 + Math.round(data.items.slayer_ration.heal * 1.2)));
});
function give(g, p, id, q = 1) { assert.equal(g.giveItem(p, id, q), 0); }

test('a mod that does not fit the slot kind is dropped on load', () => {
  const { game, p } = setup(); const raw = JSON.parse(JSON.stringify(p.slayer)); raw.mods = { mainhand: { id: 'padded' }, head: { id: 'padded' }, bogus: { id: 'sharp' } }; raw.pending = { slot: 'ring', id: 'sharp' };
  const s = game.normalizeSlayer(raw); assert.deepEqual(Object.keys(s.mods), ['head']); assert.equal(s.pending, null);
});

test('slayer ration tiers +1..+5: pay points, heal more, stop at +5', () => {
  const { game, p, act } = setup(); p.slayer.points = 1000; const base = data.items.slayer_ration.heal; let spent = 0;
  for (let t = 1; t <= 5; t++) { act('ration'); spent += SH.rations.costs[t - 1]; assert.equal(p.slayer.ration, t); assert.equal(p.slayer.points, 1000 - spent); }
  act('ration'); assert.equal(p.slayer.ration, 5); assert.equal(p.slayer.points, 1000 - spent, 'no sixth tier');
  p.hp = 1; p.skills.vigor = game.xpTable[60]; give(game, p, 'slayer_ration'); game.eat(p, p.inv.findIndex((s) => s && s.id === 'slayer_ration')); assert.equal(p.hp, 1 + base + 5 * SH.rations.healPerTier);
  const v = game.slayerView(p); assert.equal(v.ration.tier, 5); assert.equal(v.ration.cost, null);
});

test('boons: need a job, max 3, cost points, work on the job monster only, vanish when the job ends', () => {
  const { game, p, act } = setup(); p.slayer.points = 200;
  act('boon:heavy_hands'); assert.equal(p.slayer.boons.length, 0, 'no job yet');
  act('get'); const mon = p.slayer.task.monster;
  act('boon:heavy_hands'); act('boon:tough_skin'); act('boon:gold_rush'); act('boon:sharp_eyes'); assert.equal(p.slayer.boons.length, 3); assert.equal(p.slayer.points, 200 - 6 - 6 - 5);
  act('boon:heavy_hands'); assert.equal(p.slayer.boons.length, 3);
  assert.equal(game.boonFx(p, mon).dmg, 10); assert.equal(game.boonFx(p, 'thornhide_boar').dmg, undefined, 'only your job monster');
  const m = game.monsters.find((x) => x.def.id === mon);
  game.killMonster(m, p); assert.equal(p.slayer.task.left, p.slayer.task.total - 1);
  p.slayer.task.left = 1; game.killMonster(game.monsters.find((x) => x.def.id === mon && x.alive === true) || { ...m, alive: true, def: m.def }, p);
  assert.equal(p.slayer.task, null); assert.deepEqual(p.slayer.boons, [], 'boons end with the job');
});

test('boon effects: gold rush adds Gold, quick spawn shortens respawn, treasure hunter rolls loot twice', () => {
  const { game, p } = setup(2); p.slayer.task = { monster: 'marsh_skitter', left: 99, total: 99, tier: 0 };
  const sk = () => game.monsters.find((x) => x.def.id === 'marsh_skitter');
  const marksOnGround = () => game.ground.filter((g) => g.item === 'gold').reduce((a, g) => a + g.qty, 0);
  let m = sk(); p.slayer.boons = []; const r0 = m.def.respawnTicks; game.killMonster(m, p); assert.equal(m.respawnAt - game.t, r0);
  m.alive = true; p.slayer.boons = ['quick_spawn']; game.killMonster(m, p); assert.equal(m.respawnAt - game.t, Math.round(r0 * 0.75));
  let plain = 0, rich = 0;
  const job = () => { p.slayer.task = { monster: 'marsh_skitter', left: 99, total: 99, tier: 0 }; };
  for (let i = 0; i < 200; i++) { job(); game.ground = []; p.slayer.boons = []; m.alive = true; game.killMonster(m, p); plain += marksOnGround(); job(); game.ground = []; p.slayer.boons = ['gold_rush', 'treasure_hunter']; m.alive = true; game.killMonster(m, p); rich += marksOnGround(); }
  assert.ok(rich > plain * 2, `treasure hunter + gold rush: ${rich} vs ${plain}`);
});

test('unlocks: tiers cost points, make jobs bigger, pay a bit more, stop at the top tier, and are remembered', () => {
  const { game, p, act } = setup(); p.slayer.points = 5000; const t = data.slayer.tasks.find((x) => x.monster === 'marsh_skitter');
  act('unlock:marsh_skitter'); assert.equal(p.slayer.unlocks.marsh_skitter, 1); assert.equal(p.slayer.points, 5000 - Math.ceil(t.points * SH.unlocks.costMult[0]));
  act('unlock:marsh_skitter'); act('unlock:marsh_skitter'); act('unlock:marsh_skitter'); assert.equal(p.slayer.unlocks.marsh_skitter, SH.unlocks.maxTier); const left = p.slayer.points; act('unlock:marsh_skitter'); assert.equal(p.slayer.points, left, 'top tier');
  act('unlock:hollow_warden'); assert.equal(p.slayer.unlocks.hollow_warden, undefined, 'only task monsters');
  act('get'); const task = p.slayer.task; assert.equal(task.monster, 'marsh_skitter'); assert.ok(task.total >= Math.round(t.min * (1 + SH.unlocks.extraPerTier * SH.unlocks.maxTier)), `job ${task.total}`); assert.equal(task.tier, SH.unlocks.maxTier);
  const v = game.slayerView(p).unlocks.find((u) => u.monster === 'marsh_skitter'); assert.equal(v.tier, SH.unlocks.maxTier); assert.equal(v.cost, null);
  assert.ok(game.slayerView(p).unlocks.length === data.slayer.tasks.length, 'every task monster is listed');
  const back = game.normalizeSlayer(JSON.parse(JSON.stringify(p.slayer))); assert.equal(back.unlocks.marsh_skitter, SH.unlocks.maxTier); assert.equal(back.task.tier, SH.unlocks.maxTier);
  const before = p.slayer.points; p.slayer.task.left = 1; game.killMonster(game.monsters.find((x) => x.def.id === 'marsh_skitter'), p);
  assert.equal(p.slayer.points - before, Math.round(t.points * (1 + SH.unlocks.extraPerTier * SH.unlocks.maxTier * SH.unlocks.pointsShare)));
});

test('every dungeon monster is a Slayer job, and jobs unlock by combat level in floor order', () => {
  const need = ['cellar_gnawer', 'mire_leech', 'ashbone_walker', 'gloom_bat', 'crypt_spider', 'rust_golem', 'wraith_acolyte', 'stone_gargoyle', 'ember_knight', 'void_stalker'];
  for (const id of need) assert.ok(data.slayer.tasks.some((t) => t.monster === id), id);
  const by = Object.fromEntries(data.slayer.tasks.map((t) => [t.monster, t]));
  for (const [a, b] of [['mire_leech', 'crypt_spider'], ['crypt_spider', 'wraith_acolyte'], ['wraith_acolyte', 'ember_knight'], ['ember_knight', 'void_stalker']]) { assert.ok(by[a].minCombat < by[b].minCombat); assert.ok(by[a].points < by[b].points); }
});
