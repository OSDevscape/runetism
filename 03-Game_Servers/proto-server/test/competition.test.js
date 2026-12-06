import test from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, weekStart, weekEnd, roundOrder, weekInfo, startWeek } from '../src/competition.js';
import { loadData } from '../src/data.js';
const data = loadData(), cfg = data.config.competition, ids = Object.keys(data.skills), TZ = cfg.timezone;

test('the competition runs on UTC: a week is Monday 00:00 UTC to Sunday 23:59 UTC', () => {
  assert.equal(TZ, 'UTC'); const mon = Date.parse('2026-12-07T00:00:00Z');
  assert.equal(weekStart(weekOf(mon, TZ), TZ), mon); assert.equal(weekOf(mon - 1, TZ), weekOf(mon, TZ) - 1); assert.equal(weekEnd(weekOf(mon, TZ), TZ), Date.parse('2026-12-14T00:00:00Z'));
  assert.equal(weekOf(Date.parse('2026-12-13T23:59:59Z'), TZ), weekOf(mon, TZ), 'Sunday 11:59 pm is still the old week');
  assert.equal(new Date(weekStart(startWeek(cfg), TZ)).toISOString(), '2026-11-30T00:00:00.000Z');
  for (let w = weekOf(mon, TZ); w < weekOf(mon, TZ) + 80; w++) assert.equal(new Date(weekStart(w, TZ)).getUTCDay(), 1);
});
test('other time zones still work (clock changes handled)', () => {
  const TZ = 'America/Los_Angeles', mon = Date.parse('2026-12-07T08:00:00Z'); // Monday 00:00 in Los Angeles (winter, UTC-8)
  assert.equal(weekStart(weekOf(mon, TZ), TZ), mon); assert.equal(weekOf(mon - 1, TZ), weekOf(mon, TZ) - 1);
  assert.equal(weekEnd(weekOf(mon, TZ), TZ), Date.parse('2026-12-14T08:00:00Z'));
  assert.equal(new Date(weekStart(weekOf(Date.parse('2026-12-02T12:00:00Z'), TZ), TZ)).toISOString(), '2026-11-30T08:00:00.000Z');
  const mar = Date.parse('2027-03-15T07:00:00Z'); assert.equal(weekStart(weekOf(mar, TZ), TZ), mar); // Monday after the spring change: UTC-7
  for (let w = weekOf(mon, TZ); w < weekOf(mon, TZ) + 80; w++) assert.equal(weekOf(weekStart(w, TZ), TZ), w); // every start is inside its own week
  assert.equal(new Date(weekStart(weekOf(Date.parse('2027-03-10T12:00:00Z'), TZ), TZ)).getUTCDay(), 1, 'a Monday');
});
test('every skill gets exactly one week per round and a skill never repeats back to back', () => {
  assert.equal(ids.length, 18);
  let prevLast = null; const orders = [];
  for (let r = 0; r < 40; r++) { const o = roundOrder(ids, r); orders.push(o); assert.equal(new Set(o).size, ids.length); assert.deepEqual([...o].sort(), [...ids].sort()); assert.notEqual(o[0], prevLast, 'round ' + r); prevLast = o.at(-1); }
  assert.notDeepEqual(orders[0], orders[1], 'a new random order each round'); assert.deepEqual(roundOrder(ids, 5), orders[5], 'same answer every time');
});
test('weekInfo: this week, the rest of the round, and the time before the start', () => {
  const t0 = weekStart(startWeek(cfg), TZ), a = weekInfo(t0 + 1000, cfg, ids), b = weekInfo(t0 + 7 * 86400000 + 1000, cfg, ids);
  assert.ok(a.on && a.number === 1 && a.of === 18 && a.left === 17 && a.played.length === 0); assert.equal(b.number, 2); assert.deepEqual(b.played, [a.skill]); assert.notEqual(a.skill, b.skill);
  assert.ok(ids.includes(a.skill)); assert.equal(a.endsAt - a.startsAt, 7 * 86400000);
  const last = weekInfo(t0 + 17 * 7 * 86400000 + 1000, cfg, ids), next = weekInfo(t0 + 18 * 7 * 86400000 + 1000, cfg, ids);
  assert.equal(last.left, 0); assert.equal(last.played.length, 17); assert.equal(next.round, 2); assert.equal(next.number, 1); assert.notEqual(next.skill, last.skill);
  const seen = new Set(); for (let i = 0; i < 18; i++) seen.add(weekInfo(t0 + i * 7 * 86400000 + 1000, cfg, ids).skill); assert.equal(seen.size, 18);
  const before = weekInfo(t0 - 1000, cfg, ids); assert.equal(before.on, false); assert.equal(before.opensAt, t0);
});

import { Game } from '../src/game.js';
import { buildWorld } from '../src/world.js';
import { mulberry32 } from '../src/world.js';
import { CloudSync } from '../src/sync.js';
const mkg = (now) => { const g = new Game(data, buildWorld(data), { rng: mulberry32(3), clock: () => now.t }); const p = g.addPlayer(g.newCharacter('Racer'), () => {}); return { g, p }; };
test('the game counts XP gained in the week\'s skill, starts a new count on Monday and remembers last week', () => {
  const now = { t: weekStart(startWeek(cfg), TZ) + 3600_000 }, { g, p } = mkg(now); g.compTick(p);
  const ci = g.compInfo(); assert.equal(p.comp.skill, ci.skill); assert.equal(p.comp.gain, 0);
  g.addXp(p, ci.skill, 500); g.compTick(p); assert.equal(p.comp.gain, 500); assert.equal(g.compView(p).gain, 500); assert.equal(g.compView(p).rank, 1);
  const other = ids.find((s) => s !== ci.skill); g.addXp(p, other, 999); g.compTick(p); assert.equal(p.comp.gain, 500, 'other skills do not count');
  const back = g.addPlayer(JSON.parse(JSON.stringify(g.serialize(p))), () => {}); assert.equal(back.comp.gain, 500); assert.equal(back.comp.base, p.comp.base);
  const rows = new CloudSync({ url: 'http://x', key: 'k' }).rows(g, p, g.serialize(p), true).comp; assert.deepEqual(rows.map((r) => [r.slug, r.skill, r.gained]), [['racer', ci.skill, 500]]);
  now.t += 7 * 86400000; g.compTick(p); const ci2 = g.compInfo(); assert.notEqual(ci2.week, ci.week);
  assert.equal(p.compPrev.gain, 500); assert.equal(p.compPrev.skill, ci.skill); assert.equal(p.compBest.gain, 500); assert.equal(p.comp.gain, 0); assert.equal(p.comp.skill, ci2.skill);
  const rows2 = new CloudSync({ url: 'http://x', key: 'k' }).rows(g, p, g.serialize(p), true).comp; assert.equal(rows2.length, 2, 'this week and last week are both sent');
  now.t = weekStart(startWeek(cfg), TZ) - 1000; const early = mkg(now); early.g.compTick(early.p); assert.equal(early.p.comp, null); assert.equal(early.g.compView(early.p).on, false);
});

test('Skill of the Week scores are posted to comp_scores; an older database without the table never blocks the profile sync', async () => {
  const now = { t: weekStart(startWeek(cfg), TZ) + 3600_000 }, { g, p } = mkg(now); g.compTick(p); g.addXp(p, g.compInfo().skill, 321); g.compTick(p);
  const calls = [], warns = []; let missing = false;
  const fetchFn = async (url, o) => { calls.push({ url, body: JSON.parse(o.body) }); if (missing && url.includes('/comp_scores')) return { ok: false, status: 404, text: async () => 'relation "public.comp_scores" does not exist' }; return { ok: true, status: 201, text: async () => '' }; };
  const sync = new CloudSync({ url: 'http://x', key: 'k', fetchFn, log: { warn: (m) => warns.push(m) } });
  await sync.player(g, p, g.serialize(p), true);
  const cs = calls.find((c) => c.url.includes('/comp_scores')); assert.ok(cs && cs.url.includes('on_conflict=week,slug')); assert.equal(cs.body[0].gained, 321); assert.equal(cs.body[0].slug, 'racer'); assert.equal(cs.body[0].week, g.compInfo().week);
  missing = true; calls.length = 0; await sync.player(g, p, g.serialize(p), true); assert.ok(calls.some((c) => c.url.includes('/players')) && calls.some((c) => c.url.includes('/xp_snapshots') || c.url.includes('/player_skills')), 'profile still syncs');
  assert.ok(sync.legacyComp && warns.some((w) => /migrate_v9_to_v10/.test(w))); calls.length = 0; await sync.player(g, p, g.serialize(p), true); assert.ok(!calls.some((c) => c.url.includes('/comp_scores')), 'stops trying');
});
