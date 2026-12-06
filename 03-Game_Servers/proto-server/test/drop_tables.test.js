// 0.80: monster drop tables (category -> item), tiered by monster level; 100 monsters; 30 monster pets
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { Game } from '../src/game.js';
import { buildWorld } from '../src/world.js';
const data = loadData(), M = Object.values(data.monsters), I = data.items;
const CATS = ['weapons', 'armor', 'jewelry', 'runes', 'gems', 'ore', 'food', 'ammo'];
const lvOf = (id) => { const i = I[id]; return i.reqLevel || 0; };

test('0.80: 100 monsters, 30 monster pets, every monster has a drop table with categories', () => {
  assert.equal(M.length, 100); assert.equal(data.config.pets.monsterDefs.length, 30);
  for (const m of M) { assert.ok(m.table && m.table.chance > 0 && m.table.chance <= 1, m.id); assert.ok(m.table.cats.length >= 4, m.id + ' has several categories'); for (const c of m.table.cats) { assert.ok(CATS.includes(c.cat), c.cat); assert.ok(c.weight > 0 && c.items.length >= 1); for (const e of c.items) { assert.ok(I[e.item], e.item); assert.ok(e.weight > 0 && e.min >= 1 && e.max >= e.min); } } }
});

test('0.80: higher level monsters drop higher level gear; low monsters never drop top gear and top monsters never drop starter gear', () => {
  for (const m of M) for (const c of m.table.cats) if (c.cat === 'weapons' || c.cat === 'armor') for (const e of c.items) { const lv = lvOf(e.item); assert.ok(lv <= m.level + 14, `${m.id} (${m.level}) drops ${e.item} (${lv})`); if (m.level >= 40) assert.ok(lv >= m.level * 0.5 - 8, `${m.id} drops too-weak ${e.item}`); }
  const avg = (m) => { const l = m.table.cats.filter((c) => c.cat === 'weapons' || c.cat === 'armor').flatMap((c) => c.items.map((e) => lvOf(e.item))); return l.reduce((a, b) => a + b, 0) / (l.length || 1); };
  const lo = M.filter((m) => m.level <= 20), hi = M.filter((m) => m.level >= 80); assert.ok(avg({ table: { cats: [{ cat: 'weapons', items: [] }] } }) === 0);
  const mean = (a) => a.reduce((s, m) => s + avg(m), 0) / a.length; assert.ok(mean(hi) > mean(lo) + 40, `${mean(hi)} vs ${mean(lo)}`);
});

test('0.80: different monsters have different tables; not every item is on every table', () => {
  const sig = new Set(M.map((m) => JSON.stringify(m.table.cats.map((c) => [c.cat, c.items.map((e) => e.item)])))); assert.ok(sig.size >= 90, 'tables differ: ' + sig.size);
  const allWeapons = new Set(M.flatMap((m) => m.table.cats.filter((c) => c.cat === 'weapons').flatMap((c) => c.items.map((e) => e.item)))); for (const m of M.filter((x) => x.level >= 40)) { const mine = m.table.cats.find((c) => c.cat === 'weapons'); if (mine) assert.ok(mine.items.length < allWeapons.size); }
  assert.ok(M.some((m) => !m.table.cats.some((c) => c.cat === 'jewelry')) && M.some((m) => m.table.cats.some((c) => c.cat === 'jewelry')));
});

test('0.80: rollTable picks a category by weight, then an item by weight, and respects the table chance', () => {
  const g = new Game(data, buildWorld(data), { rng: () => 0.5 }), def = { table: { chance: 0.5, cats: [{ cat: 'a', weight: 1, items: [{ item: 'bone', weight: 1, min: 1, max: 1 }] }, { cat: 'b', weight: 3, items: [{ item: 'air_rune', weight: 1, min: 2, max: 4 }, { item: 'fire_rune', weight: 3, min: 2, max: 4 }] }] } };
  assert.equal(g.rollTable(def, () => 0.9), null, 'table does not fire');
  const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
  assert.deepEqual(g.rollTable(def, seq(0.1, 0.1)), { cat: 'a', item: 'bone', qty: 1 });
  const r = g.rollTable(def, seq(0.1, 0.9, 0.9, 0.99)); assert.equal(r.cat, 'b'); assert.equal(r.item, 'fire_rune'); assert.ok(r.qty >= 2 && r.qty <= 4);
  const tally = {}; let n = 0; const g2 = new Game(data, buildWorld(data), { rng: Math.random }); for (let k = 0; k < 20000; k++) { const d = g2.rollTable(data.monsters.crypt_lord); if (d) { tally[d.cat] = (tally[d.cat] || 0) + 1; n++; } }
  assert.ok(Math.abs(n / 20000 - data.monsters.crypt_lord.table.chance) < 0.02, 'table chance: ' + n / 20000); assert.ok(Object.keys(tally).length >= 4);
});

test('0.80: killing a monster can drop a table item on the ground (wired into killMonster)', () => {
  const g = new Game(data, buildWorld(data), { rng: () => 0.01 }), p = g.addPlayer ? null : null; void p;
  const seen = []; const orig = g.dropGround.bind(g); g.dropGround = (item, q, ...r) => { seen.push(item); return orig(item, q, ...r); };
  const m = g.world.monsterSpawns[0] ? Object.assign({}, { def: data.monsters.crypt_lord, x: 10, y: 10, id: 'mx' }) : null;
  g.msg = () => {}; g.event = () => {}; g.touch = () => {}; g.addXp = () => {}; const killer = { id: 'k', hp: 10, inv: [], mons: {}, quests: {} };
  try { g.killMonster(m, killer); } catch { /* bookkeeping after the drops needs a full player; the drops happen first */ }
  const tableItems = new Set(data.monsters.crypt_lord.table.cats.flatMap((c) => c.items.map((e) => e.item)));
  assert.ok(seen.some((i) => tableItems.has(i)), 'a table item dropped: ' + seen.join());
});

const itemChances = (cat) => { const out = []; for (const m of M) { const T = m.table, tw = T.cats.reduce((a, c) => a + c.weight, 0); for (const c of T.cats) if (c.cat === cat) { const iw = c.items.reduce((a, e) => a + e.weight, 0); for (const e of c.items) out.push({ m, e, p: T.chance * (c.weight / tw) * (e.weight / iw) }); } } return out; };

test('0.81: weapons come at about 1 in 190 per item, armor at 1 in 270-500', () => {
  const w = itemChances('weapons'), a = itemChances('armor'), mean = (l) => l.reduce((s, x) => s + x.p, 0) / l.length;
  assert.ok(1 / mean(w) > 160 && 1 / mean(w) < 230, 'weapons 1 in ' + 1 / mean(w)); assert.ok(1 / mean(a) > 330 && 1 / mean(a) < 430, 'armor 1 in ' + 1 / mean(a));
  for (const x of a) assert.ok(1 / x.p > 250 && 1 / x.p < 540, `${x.m.id} ${x.e.item} 1 in ${1 / x.p}`);
});

test('0.81: a pricey item is rarer than a cheap one on the same table (every category)', () => {
  let ok = 0, all = 0;
  for (const m of M) for (const c of m.table.cats) for (let i = 0; i < c.items.length; i++) for (let j = 0; j < c.items.length; j++) { const a = I[c.items[i].item].value, b = I[c.items[j].item].value; if (a < b * 0.6) { all++; if (c.items[i].weight >= c.items[j].weight) ok++; } }
  assert.ok(all > 1000 && ok / all > 0.97, `${ok}/${all}`);
  for (const m of M) for (const c of m.table.cats) { const ws = c.items.map((e) => e.weight); assert.ok(Math.min(...ws) > 0); }
});
