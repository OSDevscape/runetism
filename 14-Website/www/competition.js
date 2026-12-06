// Skill of the Week: which skill is "the" skill for each week, and when a week starts and ends.
// Pure functions with no outside parts, so the game server, the website and the tests all work the same way.
// (The website gets a copy of this file from 14-Website/build.mjs.)
//
// The rules:
//  - A week runs Monday 00:00 to Sunday 11:59 pm in the configured time zone.
//  - Every skill gets one week. When every skill has had a turn, all of them go back in and a new random order is drawn.
//  - The last skill of one round is never the first skill of the next round, so a skill never comes twice in a row.
//  - Nothing is stored: the same date always gives the same skill, anywhere.

const DAY = 86400000;
const fmts = new Map();
function parts(ms, tz) {
  let f = fmts.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); fmts.set(tz, f); }
  const o = {}; for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = +p.value;
  return o;
}
const offsetAt = (ms, tz) => { const o = parts(ms, tz); return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(ms / 1000) * 1000; }; // local clock minus real clock
const dayNum = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);

// week number counted from Monday 1970-01-05 (Monday-based, so week n starts on a Monday in the given time zone)
export function weekOf(ms, tz) { const o = parts(ms, tz); return Math.floor((dayNum(o.year, o.month, o.day) + 3) / 7); }
// the real moment Monday 00:00 (local) of week n begins
export function weekStart(n, tz) {
  const guess = (n * 7 - 3) * DAY; let t = guess - offsetAt(guess, tz); t = guess - offsetAt(t, tz); return guess - offsetAt(t, tz);
}
export const weekEnd = (n, tz) => weekStart(n + 1, tz); // = the moment after Sunday 11:59:59 pm

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// the order of one round: a seeded shuffle; never starts with the skill the last round ended on
export function roundOrder(ids, round) {
  const base = [...ids].sort(); let prevLast = null, order = base;
  for (let r = 0; r <= round; r++) {
    const rnd = mulberry32(0x5eed + r * 7919), a = [...base];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (a.length > 1 && a[0] === prevLast) [a[0], a[1]] = [a[1], a[0]];
    order = a; prevLast = a[a.length - 1];
  }
  return order;
}
export function startWeek(cfg) { const [y, m, d] = String(cfg.startDate).split('-').map(Number); return Math.floor((dayNum(y, m, d) + 3) / 7); }
// everything about the week that contains `ms`
export function weekInfo(ms, cfg, ids) {
  const tz = cfg.timezone, week = weekOf(ms, tz), first = startWeek(cfg), n = ids.length, endsAt = weekEnd(week, tz), startsAt = weekStart(week, tz);
  if (week < first) return { on: false, week, startsAt, endsAt, opensAt: weekStart(first, tz), skill: null, played: [], left: n };
  const idx = week - first, round = Math.floor(idx / n), pos = idx % n, order = roundOrder(ids, round);
  return { on: true, week, startsAt, endsAt, skill: order[pos], round: round + 1, number: pos + 1, of: n, played: order.slice(0, pos), left: n - pos - 1 };
}
