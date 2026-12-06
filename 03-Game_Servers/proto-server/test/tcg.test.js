// 0.82: trading cards - catalog, packs, credits from XP, selling, alt art, sleeves, binders, saving
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { infoOf, sellValue, SELL, buildTcg, rollPack, PACKS, COVERS, SLEEVES, BINDERS, PACK_SIZE, START_CREDITS, ALT_PRICE } from '../src/tcg.js';
const data = loadData(), cat = buildTcg({ items: data.items, monsters: data.monsters, config: data.config, guilds: data.guilds });
const mk = () => { const g = new Game(data, buildWorld(data), { rng: mulberry32(5) }); const p = g.addPlayer(g.newCharacter('Cardy'), () => {}); return { g, p }; };

test('catalog: every category has cards, every card has rarity 0-4, sets are non-empty', () => {
  for (const pk of PACKS) assert.ok(cat.cards.filter((c) => c.c === pk.id).length >= PACK_SIZE, pk.id);
  assert.ok(cat.cards.length > 700 && cat.sets.length > 30);
  for (const c of cat.cards) assert.ok(c.r >= 0 && c.r <= 4 && c.n, c.id);
  for (const s of cat.sets) assert.ok(s.cards.length >= 2, s.id);
  for (const pk of PACKS) assert.equal(COVERS[pk.id].length, 5);
});
test('rollPack gives 7 cards from the right category and rare cards are rarer', () => {
  const rng = mulberry32(1), byId = Object.fromEntries(cat.cards.map((c) => [c.id, c])), tally = [0, 0, 0, 0, 0];
  for (let i = 0; i < 3000; i++) { const keys = rollPack(cat, 'weapons', rng); assert.equal(keys.length, PACK_SIZE); for (const k of keys) { const c = byId[k.replace(/[*+]$/, '')]; assert.equal(c.c, 'weapons'); tally[c.r]++; } }
  assert.ok(tally[0] > tally[1] && tally[1] > tally[2] && tally[2] > tally[3] && tally[3] > tally[4] && tally[4] > 0, tally.join());
});
test('new players start with credits; XP earns credits; saved and loaded', () => {
  const { g, p } = mk(); assert.equal(p.tcg.credits, START_CREDITS);
  g.addXp(p, 'mining', 2500); assert.ok(p.tcg.credits >= START_CREDITS + 90 && p.tcg.credits <= START_CREDITS + 110, p.tcg.credits);
  const s = JSON.parse(JSON.stringify(g.serialize(p))); const n = g.normalizeTcg(s.tcg); assert.equal(n.credits, p.tcg.credits);
});
test('open packs spends credits, adds 7 cards each; cannot open without credits', () => {
  const { g, p } = mk(); g.handle(p, { type: 'tcgOpen', cat: 'items', n: 2 });
  const n = Object.values(p.tcg.col).reduce((a, b) => a + b, 0); assert.equal(n, 14); assert.equal(p.tcg.credits, START_CREDITS - 500);
  g.handle(p, { type: 'tcgOpen', cat: 'items', n: 10 }); assert.equal(Object.values(p.tcg.col).reduce((a, b) => a + b, 0), 14);
});
test('sell keeps one of each; sell duplicates pays coins', () => {
  const { g, p } = mk(); const k = Object.keys(cat.cards)[0] && cat.cards[0].id; p.tcg.col[k] = 3; const c0 = p.tcg.credits;
  g.handle(p, { type: 'tcgSell', key: k, n: 10 }); assert.equal(p.tcg.col[k], 1); assert.ok(p.tcg.credits > c0);
  const c1 = p.tcg.credits; g.handle(p, { type: 'tcgSell', key: k, n: 1 }); assert.equal(p.tcg.credits, c1);
  p.tcg.col[cat.cards[1].id] = 4; p.tcg.col[cat.cards[2].id + '*'] = 2; g.handle(p, { type: 'tcgSellDupes' }); assert.equal(p.tcg.col[cat.cards[1].id], 1); assert.equal(p.tcg.col[cat.cards[2].id + '*'], 1);
});
test('alt art can be bought many times (same price each), sleeves and binders are bought once', () => {
  const { g, p } = mk(); p.tcg.credits = 100000; const id = cat.cards[0].id;
  const price = ALT_PRICE[cat.cards[0].r], c0 = p.tcg.credits; g.handle(p, { type: 'tcgAlt', id }); assert.equal(p.tcg.col[id + '+'], 1); assert.equal(c0 - p.tcg.credits, price);
  const c = p.tcg.credits; g.handle(p, { type: 'tcgAlt', id, n: 4 }); assert.equal(p.tcg.col[id + '+'], 5); assert.equal(c - p.tcg.credits, price * 4, 'same price for each copy');
  const best = p.tcg.gr[id + '+']; for (let i = 0; i < 20; i++) g.handle(p, { type: 'tcgAlt', id, n: 10 }); assert.ok(p.tcg.gr[id + '+'] >= best, 'keeps the best grade'); assert.equal(p.tcg.col[id + '+'], 205);
  p.tcg.credits = 10; g.handle(p, { type: 'tcgAlt', id, n: 2 }); assert.equal(p.tcg.col[id + '+'], 205, 'cannot buy without the coins'); p.tcg.credits = 100000 - 0; const c2 = p.tcg.credits;
  const sl = SLEEVES.find((s) => s.price > 0), bi = BINDERS.find((s) => s.price > 0);
  g.handle(p, { type: 'tcgShop', kind: 'sleeve', id: sl.id }); g.handle(p, { type: 'tcgShop', kind: 'binder', id: bi.id });
  assert.equal(p.tcg.sleeve, sl.id); assert.equal(p.tcg.binder, bi.id); assert.equal(p.tcg.credits, c2 - sl.price - bi.price);
  g.handle(p, { type: 'tcgShop', kind: 'sleeve', id: 'none' }); assert.equal(p.tcg.sleeve, 'none');
  const n = g.normalizeTcg({ credits: 5, sleeve: 'gold', binder: 'red', col: { nope: 5 } }); assert.equal(n.sleeve, 'none'); assert.equal(n.binder, 'brown'); assert.deepEqual(n.col, {});
});
test('finishing a set pays its reward once', () => {
  const { g, p } = mk(); const s = cat.sets[0]; for (const id of s.cards) p.tcg.col[id] = 1; const c = p.tcg.credits; g.tcgCheckSets(p); assert.equal(p.tcg.credits, c + s.reward); g.tcgCheckSets(p); assert.equal(p.tcg.credits, c + s.reward);
});

import { rollGrade, tierOf, TIERS, gradeText } from '../src/tcg.js';
test('grading: tiers match the table, grades are 2-decimal, odds are sensible', () => {
  const edge = [[10000, 'S'], [9500, 'S'], [9499, 'A'], [9000, 'A'], [8999, 'B'], [8500, 'B'], [8499, 'C'], [8000, 'C'], [7999, 'D'], [7500, 'D'], [7499, 'E'], [7000, 'E'], [6999, 'F'], [0, 'F']];
  for (const [g, t] of edge) assert.equal(tierOf(g), t, String(g)); assert.equal(gradeText(9532), '95.32'); assert.equal(gradeText(10000), '100.00'); assert.equal(gradeText(5), '0.05');
  const rng = mulberry32(9), n = {}; for (let i = 0; i < 20000; i++) { const g = rollGrade(rng); assert.ok(Number.isInteger(g) && g >= 4000 && g <= 10000); n[tierOf(g)] = (n[tierOf(g)] || 0) + 1; }
  assert.equal(Object.keys(n).length, 7); assert.ok(n.S < n.A && n.A < n.B && n.S > 600 && n.S < 1400, JSON.stringify(n));
});
test('grading: every owned variant has its own persistent grade; Favorite is a list and Set picks the binder art', () => {
  const { g, p } = mk(); const id = cat.cards[5].id; for (const v of ['', '*', '+']) g.tcgGive(p, id + v, 1);
  for (const v of ['', '*', '+']) assert.ok(Number.isInteger(p.tcg.gr[id + v]), v);
  const before = { ...p.tcg.gr }; const s = JSON.parse(JSON.stringify(g.serialize(p))); const n = g.normalizeTcg(s.tcg); assert.deepEqual(n.gr, before);
  g.tcgGive(p, id, 5); assert.ok(p.tcg.gr[id] >= before[id], 'keeps the best copy');
  g.handle(p, { type: 'tcgFav', id }); assert.equal(p.tcg.fav[id], 1); assert.equal(p.tcg.shown[id], undefined, 'Favorite does not change the shown art'); g.handle(p, { type: 'tcgFav', id }); assert.equal(p.tcg.fav[id], undefined);
  g.handle(p, { type: 'tcgFav', id: cat.cards[6].id }); assert.equal(p.tcg.fav[cat.cards[6].id], undefined, 'cannot favorite a card you do not own');
  g.handle(p, { type: 'tcgShow', id, v: 'f' }); assert.equal(p.tcg.shown[id], 'f'); g.handle(p, { type: 'tcgShow', id: cat.cards[6].id, v: 'a' }); assert.equal(p.tcg.shown[cat.cards[6].id], undefined, 'cannot show art you do not own');
  const old = g.normalizeTcg({ col: { [id]: 1, [id + '*']: 1 }, fav: { [id]: 'f' } }); assert.equal(old.shown[id], 'f'); assert.equal(old.fav[id], 1, 'saves from before 0.85 keep their star and their shown art');
  assert.deepEqual(g.tcgRow(p).gr, p.tcg.gr); assert.equal(g.tcgRow(p).sleeve, 'none');
});
test('admin gifts: coins and packs to online players; given packs open for free', () => {
  const { g, p } = mk(); g.tcgGift(p, 500, 'pets', 2); assert.equal(p.tcg.credits, START_CREDITS + 500); assert.equal(p.tcg.packs.pets, 2);
  g.handle(p, { type: 'tcgOpenOwned', cat: 'pets', n: 5 }); assert.equal(p.tcg.packs.pets, undefined); assert.equal(Object.values(p.tcg.col).reduce((a, b) => a + b, 0), 14); assert.equal(p.tcg.credits, START_CREDITS + 500);
  const raw = { name: 'x' }; g.tcgGift(raw, 10, 'items', 3); assert.equal(raw.tcg.packs.items, 3); assert.equal(raw.dirtySave, undefined);
});

test('guild cards: one per guild house and one per guild room, each room is in a set with its house', () => {
  const houses = cat.cards.filter((c) => c.k === 'guild'), rooms = cat.cards.filter((c) => c.k === 'room'); assert.equal(houses.length, 4); assert.equal(rooms.length, 12);
  for (const n of ['Woodcutting Guild', 'Firemaking Guild', 'Slayers\' Lounge', 'Adventurers\' Hall', 'Mining Guild', 'Hall of Capes']) assert.ok(rooms.some((r) => r.n === n), n);
  for (const c of houses) assert.deepEqual(c.ic.length, 3); for (const r of rooms) assert.equal(r.ic.length, 1);
  assert.ok(cat.sets.find((s) => s.id === 'guild:gatherers').cards.length === 4 && cat.sets.find((s) => s.id === 'rooms').cards.length === 12);
  const info = infoOf(cat); assert.deepEqual(info.cards.find((r) => r[0] === 'room:woodcutting')[9], ['woodcutting']); assert.equal(info.gradeMult.length, 7);
});
test('selling: rarity first, then the grade; an S card sells for more than an E card of the same rarity', () => {
  const c = cat.cards.find((x) => x.r === 2), S = 9800, E = 7100; assert.ok(sellValue(c, '', S) > sellValue(c, '', E)); assert.equal(sellValue(c, '', S), Math.round(SELL[2] * 2)); assert.equal(sellValue(c, '', E), Math.round(SELL[2] * 0.75));
  assert.ok(sellValue(cat.cards.find((x) => x.r === 3), '', E) > sellValue(c, '', S) * 0.9, 'rarity still matters most'); assert.ok(sellValue(c, 'f', E) > sellValue(c, '', E));
  const { g, p } = mk(); const a = cat.cards.filter((x) => x.r === 2)[0].id, b = cat.cards.filter((x) => x.r === 2)[1].id, d = cat.cards.filter((x) => x.r === 1)[0].id;
  Object.assign(p.tcg.col, { [a]: 3, [b]: 3, [d]: 1 }); Object.assign(p.tcg.gr, { [a]: S, [b]: E, [d]: 8000 }); const c0 = p.tcg.credits;
  g.handle(p, { type: 'tcgSellMany', list: [[a, 1], [b, 1], [d, 1]] }); assert.equal(p.tcg.col[a], 2); assert.equal(p.tcg.col[b], 2); assert.equal(p.tcg.col[d], 1, 'never sells the last copy');
  assert.equal(p.tcg.credits - c0, sellValue(cat.cards.find((x) => x.id === a), '', S) + sellValue(cat.cards.find((x) => x.id === b), '', E));
  const c1 = p.tcg.credits; g.handle(p, { type: 'tcgSellMany', list: [[a, 99], [b, 99]] }); assert.equal(p.tcg.col[a], 1); assert.equal(p.tcg.col[b], 1); assert.ok(p.tcg.credits > c1);
  g.handle(p, { type: 'tcgSellMany', list: [[a, 5]] }); assert.equal(p.tcg.col[a], 1); Object.assign(p.tcg.col, { [a]: 4, [b]: 2 }); g.handle(p, { type: 'tcgSellDupes' }); assert.equal(p.tcg.col[a], 1); assert.equal(p.tcg.col[b], 1);
});
