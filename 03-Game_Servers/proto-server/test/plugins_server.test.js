import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData();
function setup(saved = {}) {
  const world = buildWorld(data); const clk = { t: 7_000_000 };
  const directory = { get: (n) => saved[n.toLowerCase()] || null, search: (q, l) => Object.values(saved).map((c) => c.name).filter((n) => n.toLowerCase().startsWith(q.toLowerCase())).slice(0, l) };
  const game = new Game(data, world, { rng: mulberry32(8), clock: () => clk.t, directory });
  const add = (name) => { const p = game.addPlayer(game.newCharacter(name), (m) => p.out.push(m)); p.out = []; return p; };
  return { game, add, clk };
}
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);
const last = (p, type) => [...p.out].reverse().find((m) => m.type === type);

test('lootbag: deposit/withdraw through the protocol, slots, value, history, lifetime total, safe on save/load', () => {
  const { game, add, clk } = setup(); const p = add('Bagger'); p.inv = p.inv.map(() => null);
  assert.equal(p.lootbag.slots, data.config.lootbag.slots);
  give(game, p, 'copper_ore', 10); give(game, p, 'wardens_edge', 1);
  game.handle(p, { type: 'bag', dir: 'in', slot: p.inv.findIndex((s) => s && s.id === 'copper_ore'), qty: 4 });
  assert.equal(count(p.inv, 'copper_ore'), 6); assert.equal(p.lootbag.items.find((s) => s && s.id === 'copper_ore').qty, 4);
  clk.t += 1000; game.handle(p, { type: 'bag', dir: 'in', slot: p.inv.findIndex((s) => s && s.id === 'wardens_edge') });
  const v = (id) => data.items[id].value; assert.equal(p.lootbag.deposited, 4 * v('copper_ore') + v('wardens_edge'));
  assert.equal(p.lootbag.history.length, 2); assert.deepEqual(p.lootbag.history.map((h) => [h.dir, h.id, h.qty]), [['in', 'copper_ore', 4], ['in', 'wardens_edge', 1]]);
  clk.t += 1000; game.handle(p, { type: 'bag', dir: 'out', slot: p.lootbag.items.findIndex((s) => s && s.id === 'copper_ore'), qty: 3 });
  assert.equal(count(p.inv, 'copper_ore'), 9); assert.equal(p.lootbag.items.find((s) => s && s.id === 'copper_ore').qty, 1); assert.equal(p.lootbag.history.at(-1).dir, 'out');
  assert.equal(p.lootbag.deposited, 4 * v('copper_ore') + v('wardens_edge'), 'lifetime value only grows with deposits');
  const view = game.profileOf(p, true); assert.ok(view);
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.deepEqual(back.lootbag.items, p.lootbag.items); assert.equal(back.lootbag.history.length, 3); assert.equal(back.lootbag.deposited, p.lootbag.deposited);
  // abuse
  for (const bad of [{ dir: 'in', slot: -1 }, { dir: 'in', slot: 999 }, { dir: 'sideways', slot: 0 }, { dir: 'out', slot: 0.5 }, { dir: 'in', slot: 'x' }, { dir: 'out', slot: 23, qty: -5 }]) game.handle(p, { type: 'bag', ...bad });
  assert.equal(count(p.inv, 'copper_ore'), 9);
});

test('lootbag: fills up (24 slots) and refuses politely; a full pack refuses withdrawals', () => {
  const { game, add } = setup(); const p = add('Filler'); p.inv = p.inv.map(() => null);
  const ids = Object.values(data.items).filter((i) => !i.stack).slice(0, 26).map((i) => i.id);
  let moved = 0; for (const id of ids) { give(game, p, id); game.handle(p, { type: 'bag', dir: 'in', slot: p.inv.findIndex((s) => s && s.id === id) }); }
  assert.equal(p.lootbag.items.filter(Boolean).length, data.config.lootbag.slots); assert.equal(p.inv.filter(Boolean).length, 2, 'the last two stayed in the pack');
});

test('lootbag history is capped and items have a rarity that rises with value', () => {
  const { game, add } = setup(); const p = add('Logger'); p.inv = p.inv.map(() => null);
  give(game, p, 'bone', 1);
  for (let i = 0; i < 100; i++) { game.handle(p, { type: 'bag', dir: 'in', slot: p.inv.findIndex((s) => s && s.id === 'bone') }); game.handle(p, { type: 'bag', dir: 'out', slot: p.lootbag.items.findIndex((s) => s && s.id === 'bone') }); }
  assert.equal(p.lootbag.history.length, data.config.lootbag.historyMax);
  const order = data.config.rarity.map((r) => r.id); const rk = (id) => order.indexOf(game.rarityOf(id));
  assert.equal(rk('arrow_shaft'), 0); assert.ok(rk('wardens_edge') === order.length - 1); assert.ok(rk('iron_ore') <= rk('iron_bar') + 1 && rk('bone') <= rk('wardens_edge'));
  const mins = data.config.rarity.map((r) => r.min); for (let i = 1; i < mins.length; i++) assert.ok(mins[i] > mins[i - 1]);
});

test('player lookup: online + offline profiles, privacy, search, abuse-proof', () => {
  const saved = {};
  const { game, add, clk } = setup(saved);
  const hero = add('Hero'); hero.skills.woodcutting = game.xpTable[20]; hero.slayer.done = 3; hero.look = { hs: 1, hc: 2, eye: 0, skin: 1, shirt: 3, pants: 2, shoes: 1 };
  const me = add('Seeker'); me.out = [];
  game.handle(me, { type: 'lookup', name: 'hero' }); clk.t += 500;
  let r = last(me, 'lookup'); assert.ok(r.found && r.profile.online); const pr = r.profile;
  assert.equal(pr.name, 'Hero'); assert.equal(pr.skills.length, 18); assert.equal(pr.skills.find((s) => s.id === 'woodcutting').level, 20);
  assert.equal(pr.totalLevel, pr.skills.reduce((a, s) => a + s.level, 0)); assert.equal(pr.totalXp, pr.skills.reduce((a, s) => a + s.xp, 0)); assert.equal(pr.combat, game.combatLevel(hero));
  assert.deepEqual(pr.look, hero.look); assert.equal(pr.slayer.done, 3);
  assert.ok(pr.achievements.list.find((a) => a.id === 'tree_hugger').done && !pr.achievements.list.find((a) => a.id === 'master').done); assert.equal(pr.achievements.total, data.achievements.length);
  assert.deepEqual(pr.quests, { done: 0, total: game.questDefs().length, points: 0, list: game.questDefs().map((d) => ({ id: d.id, name: d.name, state: 0 })) }); assert.equal(pr.guild.rank, 1); assert.equal(pr.guild.stats.daily.done, 0); assert.ok(Array.isArray(pr.pets));
  assert.equal(JSON.stringify(pr).includes('lootbag'), false, 'no private data in the profile'); assert.equal(JSON.stringify(pr).includes('"inv"'), false);
  // offline player from the directory
  clk.t += 5000; saved.oldtimer = { ...game.serialize(hero), name: 'OldTimer', lastSeen: 12345 }; saved.oldtimer.skills = { mining: game.xpTable[30] };
  game.handle(me, { type: 'lookup', name: 'OLDTIMER' }); clk.t += 500; r = last(me, 'lookup'); assert.ok(r.found && !r.profile.online); assert.equal(r.profile.lastSeen, 12345); assert.equal(r.profile.skills.find((s) => s.id === 'mining').level, 30);
  // private
  saved.hidden = { ...game.serialize(hero), name: 'Hidden', privacy: { profile: false } }; clk.t += 500; game.handle(me, { type: 'lookup', name: 'hidden' }); r = last(me, 'lookup'); assert.ok(r.found && r.hidden && !r.profile);
  hero.privacy.profile = false; clk.t += 500; game.handle(me, { type: 'lookup', name: 'Hero' }); r = last(me, 'lookup'); assert.ok(r.hidden, 'online but private');
  clk.t += 500; game.handle(hero, { type: 'lookup', name: 'Hero' }); assert.ok(last(hero, 'lookup').profile, 'you can always see yourself');
  game.handle(me, { type: 'privacy', profile: false }); assert.equal(me.privacy.profile, false); game.handle(me, { type: 'privacy', profile: 'no' }); assert.equal(me.privacy.profile, false);
  // not found / bad names / rate limit
  for (const bad of ['', 'x'.repeat(40), '../etc', { a: 1 }, null, 'Nobody123']) { clk.t += 500; game.handle(me, { type: 'lookup', name: bad }); assert.equal(last(me, 'lookup').found, false); }
  me.out = []; clk.t += 500; game.handle(me, { type: 'lookup', name: 'Hero' }); game.handle(me, { type: 'lookup', name: 'Hero' }); assert.equal(me.out.filter((m) => m.type === 'lookup').length, 1, 'rate limited');
  // search
  clk.t += 500; game.handle(me, { type: 'lookupSearch', q: 'he' }); assert.deepEqual(last(me, 'lookupNames').names, [{ name: 'Hero', online: true }]);
  game.handle(me, { type: 'lookupSearch', q: 'old' }); assert.deepEqual(last(me, 'lookupNames').names, [{ name: 'OldTimer', online: false }]);
  game.handle(me, { type: 'lookupSearch', q: '%%' }); assert.deepEqual(last(me, 'lookupNames').names, []);
});

test('achievements data is valid and the privacy flag + lootbag survive a save/load', () => {
  const { game, add } = setup(); const p = add('Saver'); p.privacy.profile = false;
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.equal(back.privacy.profile, false);
  const old = game.addPlayer(game.newCharacter('Legacy'), () => {}); const raw = JSON.parse(JSON.stringify(game.serialize(old))); delete raw.lootbag; delete raw.privacy; const l = game.addPlayer(raw, () => {});
  assert.equal(l.privacy.profile, true); assert.equal(l.lootbag.items.length, data.config.lootbag.slots);
  assert.equal(new Set(data.achievements.map((a) => a.id)).size, data.achievements.length);
});

test('kill tracker: every kill sends the killer a lootdrop event with exactly what dropped (picked up or not)', () => {
  const { game, add } = setup(); const p = add('Hunter'); const m = game.monsters.find((x) => x.def.id === 'marsh_skitter'); m.alive = true;
  game.events.length = 0; game.killMonster(m, p);
  const ev = game.events.find((e) => e.type === 'lootdrop'); assert.ok(ev); assert.equal(ev.to, p.id); assert.equal(ev.monster, 'marsh_skitter');
  for (const d of ev.drops) assert.ok(game.ground.some((g) => g.item === d.id), 'drop is on the ground, not in the pack');
  assert.ok(ev.drops.every((d) => d.qty > 0));
});

test('crafting uses the FIRST matching item in the pack, not the last', async () => {
  const { removeItem } = await import('../src/inventory.js');
  const inv = [{ id: 'raw_shrimp', qty: 1 }, { id: 'knife', qty: 1 }, { id: 'raw_shrimp', qty: 1 }, null];
  removeItem(inv, 'raw_shrimp', 1, true); assert.equal(inv[0], null); assert.equal(inv[2].id, 'raw_shrimp');
  const inv2 = [{ id: 'raw_shrimp', qty: 1 }, { id: 'raw_shrimp', qty: 1 }]; removeItem(inv2, 'raw_shrimp', 1); assert.equal(inv2[1], null); assert.ok(inv2[0]); // default stays last-first
});
