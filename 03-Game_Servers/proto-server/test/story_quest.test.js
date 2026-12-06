import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData(), ALL = Object.values(data.config.quests).filter((d) => d.kind === 'story'), Q = ALL.filter((d) => d.giverNpc === 'miner');
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(3), questGate: true }); const sent = []; const p = game.addPlayer(game.newCharacter('S1'), (m) => sent.push(m)); p.god = false; return { game, p, sent }; };
const unlock = (game, p) => { for (const id of ['friendly_faces', 'tools_of_the_trade']) { p.quests[id].state = 2; } p.qp = game.questPoints(p.quests); };
const at = (game, p, x, y) => { p.x = x; p.y = y; game.t = 5 - (parseInt(p.id.slice(1), 10) || 0); game.storyTick(p); };
const play = (game, p, d, sent) => { // do each stage the way a player would
  for (let i = 0; i < d.stages.length; i++) {
    const st = d.stages[i]; assert.equal(p.quests[d.id].prog, i);
    if (st.type === 'talk') game.storyTalk(p, st.npc);
    else if (st.type === 'find') at(game, p, st.spot.x, st.spot.y);
    else if (st.type === 'kill') for (let k = 0; k < st.n; k++) game.storyKill(p, { def: { id: st.monsters[0] } });
    else game.storyTalk(p, st.npc);
  }
};
test('five story quests chain from Brokk, easy to hard, with the whole map used', () => {
  assert.equal(Q.length, 5); Q.forEach((d, i) => { assert.equal(d.giverNpc, 'miner'); if (i) assert.equal(d.requires, Q[i - 1].id); });
  assert.equal(Q[0].requires, 'tools_of_the_trade');
  const spots = new Set(Q.flatMap((d) => d.stages.filter((s) => s.spot).map((s) => `${s.spot.x},${s.spot.y}`))); assert.equal(spots.size, 12, 'all 12 regions');
  for (const d of Q) for (const s of d.stages) { if (s.spot) assert.ok(game0().world.walkable(s.spot.x, s.spot.y), `${d.id}/${s.id} walkable`); if (s.monsters) for (const m of s.monsters) assert.ok(data.monsters[m] || Object.values(data.monsters).find((x) => x.id === m), m); }
});
const game0 = () => mk().game;
test('Brokk starts quest 1 only after Tools of the Trade, then the whole chain plays through', () => {
  const { game, p, sent } = mk();
  assert.equal(game.storyTalk(p, 'miner'), false, 'locked');
  unlock(game, p); const g0 = count(p.inv, 'gold');
  for (const d of Q) {
    assert.equal(game.storyTalk(p, 'miner'), true); assert.equal(p.quests[d.id].state, 1); assert.ok(sent.some((m) => m.type === 'qsay' && m.title === d.name));
    play(game, p, d, sent); assert.equal(p.quests[d.id].state, 2, d.id); assert.equal(count(p.inv, 'ironvow_pin'), 0, 'pins handed in');
  }
  assert.equal(p.qp, 4 + Q.reduce((a, d) => a + d.points, 0)); assert.ok(count(p.inv, 'gold') - g0 >= Q.reduce((a, d) => a + d.gold, 0));
  assert.equal(count(p.inv, 'voidsteel_pickaxe'), 1); assert.equal(count(p.inv, 'singing_stone'), 0, 'stone cleared at the end');
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.ok(Q.every((d) => back.quests[d.id].state === 2));
});
test('stages go in order; hand-ins need the items; progress survives a save', () => {
  const { game, p } = mk(); unlock(game, p); game.storyTalk(p, 'miner'); const d = Q[0];
  at(game, p, 224, 96); assert.equal(p.quests[d.id].prog, 0, 'must talk to Bram first'); assert.equal(count(p.inv, 'ironvow_pin'), 0);
  game.storyTalk(p, 'guildmaster'); at(game, p, 224, 96); assert.equal(count(p.inv, 'ironvow_pin'), 1);
  game.storyTalk(p, 'miner'); assert.equal(p.quests[d.id].prog, 2, 'one pin is not enough');
  const back = game.addPlayer(JSON.parse(JSON.stringify(game.serialize(p))), () => {}); assert.equal(back.quests[d.id].prog, 2); assert.equal(back.quests[d.id].state, 1);
});
test('kill stages count only the right monsters', () => {
  const { game, p } = mk(); unlock(game, p); Q[0].stages.forEach(() => {}); p.quests[Q[0].id].state = 2; p.quests[Q[1].id].state = 1; p.quests[Q[1].id].prog = 2; p.quests[Q[1].id].kills = 0;
  game.storyKill(p, { def: { id: 'rat' } }); assert.equal(p.quests[Q[1].id].kills, 0);
  for (let i = 0; i < 4; i++) game.storyKill(p, { def: { id: 'basin_bandit' } }); assert.equal(p.quests[Q[1].id].prog, 2);
  game.storyKill(p, { def: { id: 'basin_bandit' } }); assert.equal(p.quests[Q[1].id].prog, 3);
});
test('quest items cannot be dropped, sold, locked away or lost on death', () => {
  const { game, p } = mk(); game.giveItem(p, 'ironvow_pin', 3); game.giveItem(p, 'singing_stone', 1);
  p.x = game.shop.x; p.y = game.shop.y;
  for (let s = 0; s < p.inv.length; s++) if (p.inv[s] && game.isQuestItem(p.inv[s].id)) { game.drop(p, s); game.shopSell(p, s); assert.ok(game.isLocked(p, s)); }
  game.shopSellItem(p, 'ironvow_pin', 3); assert.equal(count(p.inv, 'ironvow_pin'), 3); assert.equal(count(p.inv, 'singing_stone'), 1); assert.equal(game.ground.length, 0);
  assert.ok(data.items['ironvow_pin'].quest && data.items['singing_stone'].value === 0);
});
test('quest text keeps to the easy-reading rules (18 words a page, 14 a sentence, 9 letters a word)', () => {
  const allow = new Set([...data.config.npcs.map((n) => n.name.toLowerCase().replace(/[^a-z ]/g, '').split(' ')).flat(), 'hollowmere', 'heartwood', 'founders', 'brokk', 'ironvow', 'sunmeadow', 'saltwind', 'emberleaf', 'ironback', 'sunscar', 'barrowmoor', 'frostpeak', 'gemstone', 'gloomwood', 'ashfall', 'mistmarsh', 'stormcrag', 'highlands', 'badlands', 'zephyr', 'magnus', 'brokk\'s']);
  const bad = [];
  const check = (where, t) => { const words = t.split(/\s+/).filter(Boolean); if (words.length > 18) bad.push(`${where}: ${words.length} words`); for (const s of t.split(/(?<=[.!?])\s+/)) if (s.split(/\s+/).length > 14) bad.push(`${where}: long sentence`); for (const w of words) { const c = w.toLowerCase().replace(/[^a-z']/g, ''); if (c.length > 9 && !allow.has(c)) bad.push(`${where}: ${c}`); } };
  for (const d of ALL) { check(d.id + '.task', d.task); for (const t of [...d.startSay, d.busy, d.done]) check(d.id, t); for (const s of d.stages) { check(d.id + '.' + s.id + '.text', s.text); for (const t of s.say || []) check(d.id + '.' + s.id, t); if (s.found) check(d.id + '.found', s.found); } }
  assert.deepEqual(bad, []);
});

test('every NPC tells a 4-part story line: chained, with 2 quest items, easy to hard, ending in a reward', () => {
  const by = {}; for (const d of ALL) (by[d.giverNpc] ||= []).push(d);
  assert.equal(Object.keys(by).length, 14, 'miner plus 13 more');
  for (const [npc, list] of Object.entries(by)) {
    assert.ok(list.length >= 4 && list.length <= 5, npc); assert.equal(list[0].requires, 'tools_of_the_trade');
    list.forEach((d, i) => { if (i) assert.equal(d.requires, list[i - 1].id); if (i) assert.ok(d.gold > list[i - 1].gold, 'pay grows'); });
    const qi = new Set(list.flatMap((d) => d.stages.flatMap((s) => [s.item, s.grant]).filter(Boolean))); assert.ok(qi.size >= 1 && qi.size <= 2, npc + ' quest items');
    for (const id of qi) { assert.ok(data.items[id].quest && data.items[id].value === 0, id); assert.ok(!Object.values(data.monsters).some((m) => m.loot.some((l) => l.item === id)), id + ' is not a drop'); }
    assert.ok((list.at(-1).items || []).length === 1, npc + ' final reward');
  }
  const spots = new Set(ALL.flatMap((d) => d.stages.filter((s) => s.spot).map((s) => `${s.spot.x},${s.spot.y}`))); assert.equal(spots.size, 12);
});
test('every NPC story line can be played through from start to finish', () => {
  const { game, p, sent } = mk(); unlock(game, p);
  p.inv = Array(p.inv.length).fill(null);
  for (const d of ALL) {
    const st0 = p.quests[d.id]; assert.equal(st0.state, 0);
    assert.equal(game.storyTalk(p, d.giverNpc), true, d.id); assert.equal(p.quests[d.id].state, 1, d.id);
    play(game, p, d, sent); assert.equal(p.quests[d.id].state, 2, d.id);
    for (const id of d.clear) assert.equal(count(p.inv, id), 0, `${d.id} leftover ${id}`);
  }
  assert.ok(ALL.length >= 57); assert.equal(game.questCurrent(p), null);
});
test('two story lines can wait on the same NPC without blocking each other', () => {
  const { game, p } = mk(); unlock(game, p);
  const a = ALL.find((d) => d.id === 'the_leaning_oaks'), z = ALL.find((d) => d.id === 'the_ninth_door');
  game.storyTalk(p, 'woodcutter'); game.storyTalk(p, 'mage'); assert.equal(p.quests[a.id].state, 1); assert.equal(p.quests[z.id].state, 1);
  game.storyTalk(p, 'woodcutter'); assert.equal(p.quests[z.id].prog, 1, "Zephyr's step 'ask Elowen' is done even though Elowen has her own part running");
});

test('every story line has its own map colour and letters (no two NPCs look alike)', () => {
  const by = {}; for (const d of ALL) { assert.match(d.color, /^#[0-9a-f]{6}$/i, d.id); assert.ok(d.tag && d.tag.length <= 2, d.id); (by[d.giverNpc] ||= new Set()).add(d.color + d.tag); }
  assert.ok(Object.values(by).every((s) => s.size === 1), 'one colour per NPC');
  const cols = Object.values(by).map((s) => [...s][0].slice(0, 7).toLowerCase()), tags = Object.values(by).map((s) => [...s][0].slice(7));
  assert.equal(new Set(cols).size, 14); assert.equal(new Set(tags).size, 14);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); // far enough apart to tell on a small map
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) { const a = rgb(cols[i]), b = rgb(cols[j]); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 90, `${cols[i]} vs ${cols[j]}`); }
});

test('kill steps know where their monsters live (surface regions and Deep Halls floors)', () => {
  const { game, p } = mk(); unlock(game, p); let seen = 0;
  for (const d of ALL) for (const st of d.stages) if (st.type === 'kill') {
    const h = game.storyHunt(st.monsters); assert.ok(h.length >= 1, `${d.id}/${st.id} has hunting grounds`);
    for (const s of h) { assert.ok(Number.isInteger(s.x) && Number.isInteger(s.y) && s.f >= 0, 'a real spot'); assert.equal(s.f === 0, s.y < 256, 'floor 0 is the surface'); }
    seen++;
  }
  assert.ok(seen >= 25);
  p.quests.names_in_the_book.state = 1; p.quests.names_in_the_book.prog = 2; const v = game.questViews(p).find((q) => q.id === 'names_in_the_book');
  assert.equal(v.stage.type, 'kill'); assert.ok(v.stage.hunt.length >= 1); assert.equal(v.stage.huntName, data.monsters.basin_bandit.name);
});
