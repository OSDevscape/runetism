import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { CloudSync } from '../src/sync.js';

const data = loadData();
const clk = { t: 9_000_000 };
const mk = () => { const g = new Game(data, buildWorld(data), { rng: mulberry32(3), clock: () => clk.t }); const p = g.addPlayer(g.newCharacter('Wiser'), () => {}); return { g, p }; };
const fakeFetch = (log, fail) => async (url, o) => { log.push({ url, o, body: JSON.parse(o.body) }); return fail ? { ok: false, status: 500, text: async () => 'boom' } : { ok: true, status: 201, text: async () => '' }; };

test('monster stats: kills, sessions, kills in last session, fastest kill', () => {
  const { g, p } = mk(); const m = g.monsters.find((x) => x.def.id === 'marsh_skitter');
  const kill = (ticks) => { m.alive = true; m.engaged = { [p.id]: g.t }; g.t += ticks; g.killMonster(m, p); };
  kill(25); kill(10); kill(40);
  let s = p.monsters.marsh_skitter; assert.equal(s.kc, 3); assert.equal(s.sessions, 1); assert.equal(s.kc4lastsession, 3); assert.equal(s.killed, true); assert.equal(s.pb, 6); // 10 ticks = 6.0 s
  // log out and back in: a new session
  const saved = g.serialize(p); assert.equal(saved.ver, 5); assert.equal(saved.monsters.marsh_skitter.kc, 3); g.removePlayer(p); clk.t += 5000;
  const p2 = g.addPlayer(saved, () => {}); assert.equal(p2.sessions, 2);
  m.alive = true; m.engaged = { [p2.id]: g.t }; g.t += 20; g.killMonster(m, p2);
  s = p2.monsters.marsh_skitter; assert.equal(s.kc, 4); assert.equal(s.sessions, 2); assert.equal(s.kc4lastsession, 1); assert.equal(s.pb, 6);
});

test('achievements remember when they were unlocked, and unlock live', () => {
  const { g, p } = mk();
  const before = Object.keys(p.achievements).length; clk.t += 1000; g.out = [];
  p.skills.mining = g.xpTable[49]; g.addXp(p, 'mining', g.xpTable[50] - g.xpTable[49] + 1); // crosses a level boundary -> achievement check
  const after = Object.keys(p.achievements).length; assert.ok(after > before, 'new achievement unlocked by a level');
  const id = Object.keys(p.achievements).find((k) => p.achievements[k] === clk.t); assert.ok(id, 'unlock time recorded');
  assert.ok(g.events.some((e) => e.type === 'achievement' && e.to === p.id));
  const prof = g.profileOf(p, true); assert.ok(prof.achievements.list.find((a) => a.id === id).at); assert.ok(prof.playMs >= 0); assert.equal(prof.sessions, 1);
});

test('cloud sync: sends profile, skills, monsters, achievements, private save, snapshots; throttled; failures never throw', async () => {
  const { g, p } = mk(); const log = []; const c = new CloudSync({ url: 'https://x.supabase.co/', key: 'eyJSECRET', fetchFn: fakeFetch(log), now: () => clk.t, log: { warn() {} } });
  assert.equal(c.enabled, true); assert.equal(new CloudSync({}).enabled, false); assert.equal(new CloudSync({}).player(g, p, {}), null);
  await c.player(g, p, g.serialize(p));
  const tables = log.map((l) => l.url.split('/rest/v1/')[1].split('?')[0]); for (const t of ['players', 'player_skills', 'characters', 'xp_snapshots']) assert.ok(tables.includes(t), t); // empty tables (no kills/achievements yet) are skipped
  assert.ok(log.every((l) => l.o.headers.apikey === 'eyJSECRET' && l.o.headers.Authorization === 'Bearer eyJSECRET'));
  assert.equal(log[0].body[0].slug, 'wiser'); assert.equal(log[0].body[0].online, true); assert.match(log[0].url, /on_conflict=slug/);
  const n = log.length; assert.equal(c.player(g, p, {}), null, 'throttled within the minimum gap'); assert.equal(log.length, n);
  clk.t += 2000; await c.player(g, p, g.serialize(p), true); assert.equal(log.find((l, i) => i >= n).body[0].online, false, 'final save marks offline');
  assert.ok(log.slice(n).some((l) => l.url.includes('xp_snapshots')), 'snapshot on logout');
  const bad = []; const c2 = new CloudSync({ url: 'https://x', key: 'k', fetchFn: fakeFetch(bad, true), now: () => clk.t, log: { warn: (m) => bad.push(m) } });
  await c2.player(g, p, {}, true); assert.ok(bad.some((x) => typeof x === 'string' && x.includes('HTTP 500')));
  const c3 = new CloudSync({ url: 'https://x', key: 'k', fetchFn: async () => { throw new Error('offline'); }, now: () => clk.t, log: { warn() {} } }); await c3.player(g, p, {}, true); // must resolve, not throw
});

test('cloud sync: new-style sb_secret_ keys are sent as apikey only', async () => {
  const { g, p } = mk(); const log = []; const c = new CloudSync({ url: 'https://x', key: 'sb_secret_abc', fetchFn: fakeFetch(log), now: () => clk.t, log: { warn() {} } });
  await c.player(g, p, {}, true); assert.ok(log.length && log.every((l) => l.o.headers.apikey === 'sb_secret_abc' && !('Authorization' in l.o.headers)));
});

test('cloud sync: a SUPABASE_URL pasted with /rest/v1/ on the end still works', async () => {
  const { g, p } = mk(); const log = []; const c = new CloudSync({ url: 'https://abc.supabase.co/rest/v1/', key: 'eyJk', fetchFn: fakeFetch(log), now: () => clk.t, log: { warn() {} } });
  await c.player(g, p, {}, true); assert.ok(log.length && log.every((l) => l.url.startsWith('https://abc.supabase.co/rest/v1/') && !l.url.includes('/rest/v1/rest/v1/')));
});

test('bones buried are mirrored: players.bones_buried + player_bones rows (schema v2)', async () => {
  const { g, p } = mk(); g.giveItem(p, 'bone', 2); g.giveItem(p, 'boar_bones', 1);
  for (const id of ['bone', 'boar_bones', 'bone']) { g.t++; g.bury(p, p.inv.findIndex((x) => x && x.id === id)); }
  const log = []; const c = new CloudSync({ url: 'https://x.supabase.co', key: 'eyJK', fetchFn: fakeFetch(log), now: () => clk.t + 1e6, log: { warn() {} } });
  await c.player(g, p, g.serialize(p));
  assert.equal(log.find((l) => l.url.includes('/players?')).body[0].bones_buried, 3);
  const rows = log.find((l) => l.url.includes('player_bones')); assert.match(rows.url, /on_conflict=player,bone/);
  assert.deepEqual(rows.body.map((r) => [r.bone, r.buried, r.xp_each]).sort(), [['boar_bones', 1, 7], ['bone', 2, 4.5]]);
});

test('XP snapshots carry total kills; an older database without the kills column keeps working', async () => {
  const { g, p } = mk(); const m = g.monsters.find((x) => x.def.id === 'marsh_skitter');
  for (let i = 0; i < 4; i++) { m.alive = true; m.engaged = { [p.id]: g.t }; g.t += 5; g.killMonster(m, p); }
  const log = []; const c = new CloudSync({ url: 'https://x.supabase.co', key: 'eyJK', fetchFn: fakeFetch(log), now: () => clk.t, log: { warn() {} } });
  await c.player(g, p, g.serialize(p), true);
  const snap = log.filter((l) => l.url.includes('/xp_snapshots')).pop(); assert.equal(snap.body[0].kills, 4);
  // old database: the first snapshot fails because of the kills column; it is retried without it, and later ones skip it
  const warns = [], seen = []; let first = true;
  const oldDb = async (url, o) => { const body = JSON.parse(o.body); seen.push({ url, body }); if (url.includes('/xp_snapshots') && body[0].kills !== undefined) return { ok: false, status: 400, text: async () => 'column "kills" of relation "xp_snapshots" does not exist' }; return { ok: true, status: 201, text: async () => '' }; };
  const c2 = new CloudSync({ url: 'https://x.supabase.co', key: 'eyJK', fetchFn: oldDb, now: () => clk.t, log: { warn: (m) => warns.push(m) } });
  await c2.player(g, p, g.serialize(p), true);
  const snaps = seen.filter((l) => l.url.includes('/xp_snapshots')); assert.equal(snaps.length, 2); assert.equal(snaps[1].body[0].kills, undefined); assert.equal(c2.legacyKills, true);
  assert.ok(warns.some((w) => /migrate_v4_to_v5/.test(w)), 'tells you which file to run');
  clk.t += 99999; await c2.player(g, p, g.serialize(p), true); assert.equal(seen.filter((l) => l.url.includes('/xp_snapshots')).pop().body[0].kills, undefined);
});
