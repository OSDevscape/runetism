// 0.84 Admin Dashboard: login, lockout, commands, log and chat feeds, log files. Supabase is replaced by a tiny in-memory fake.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { CloudSync } from '../src/sync.js';
import { hashToken } from '../src/admin_bridge.js';
import { mulberry32 } from '../src/world.js';

function fakeDb() {
  const t = { admin_requests: [], admin_sessions: [], admin_logs: [], players: [] }; let id = 0;
  const fetchFn = async (url, o = {}) => {
    const u = new URL(url), table = u.pathname.split('/').pop(), q = u.searchParams, method = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null; const rows = t[table] || (t[table] = []);
    const ok = (d) => ({ ok: true, status: 200, text: async () => (d === undefined ? '' : JSON.stringify(d)) });
    if (method === 'POST') { for (const r of body) rows.push(table === 'admin_logs' ? { id: ++id, ...r } : r); return ok(); }
    const match = (r) => [...q].every(([k, v]) => { if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) return true; const [op, val] = [v.slice(0, v.indexOf('.')), v.slice(v.indexOf('.') + 1)]; return op === 'eq' ? String(r[k]) === val : op === 'lt' ? String(r[k]) < val : op === 'lte' ? Number(r[k]) <= Number(val) : true; });
    if (method === 'GET') return ok(rows.filter(match).slice(0, Number(q.get('limit')) || 1000));
    if (method === 'PATCH') { for (const r of rows.filter(match)) Object.assign(r, body); return ok(); }
    if (method === 'DELETE') { t[table] = rows.filter((r) => !match(r)); return ok(); }
    return { ok: false, status: 400, text: async () => 'bad' };
  };
  return { t, fetchFn };
}
async function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'osd-br-')), db = fakeDb(), logDir = path.join(dir, 'logs');
  const cloud = new CloudSync({ url: 'http://db.test', key: 'k', fetchFn: db.fetchFn, log: { warn() {}, log() {} } });
  const s = await createServer({ port: 0, saveDir: path.join(dir, 'saves'), tickMs: 30, rng: mulberry32(5), cloudSync: cloud, logDir });
  s.bridge.stop(); for (const [n] of [['Bender'], ['Vic'], ['Mia']]) s.store.register(n, 'password1'); s.mod.setMod('mia', true);
  return { s, db, logDir };
}
const ask = async (r, kind, extra) => { const id = 'r' + Math.random(); r.db.t.admin_requests.push({ id, kind, status: 'pending', created_at: new Date().toISOString(), ...extra }); await r.s.bridge.poll(); const row = r.db.t.admin_requests.find((x) => x.id === id); return row; };

test('dashboard login: staff only, password wiped, token hash stored, commands list returned', async () => {
  const r = await setup();
  let row = await ask(r, 'login', { admin_name: 'Bender', secret: 'password1' });
  assert.equal(row.result.ok, true); assert.equal(row.result.role, 'admin'); assert.equal(row.secret, null); assert.ok(row.result.commands.some((c) => c.name === 'tcgpack' && c.usage));
  assert.equal(r.db.t.admin_sessions.length, 1); assert.equal(r.db.t.admin_sessions[0].token_hash, hashToken(row.result.token)); assert.ok(!JSON.stringify(r.db.t.admin_sessions).includes(row.result.token));
  row = await ask(r, 'login', { admin_name: 'Mia', secret: 'password1' }); assert.equal(row.result.role, 'mod'); assert.ok(!row.result.commands.some((c) => c.name === 'give'), 'mods only see mod commands');
  row = await ask(r, 'login', { admin_name: 'Vic', secret: 'password1' }); assert.equal(row.result.ok, false, 'a normal player cannot log in');
  row = await ask(r, 'login', { admin_name: 'Bender', secret: 'nope' }); assert.equal(row.result.ok, false); assert.equal(row.secret, null);
  await r.s.close();
});
test('dashboard login: 5 wrong passwords lock the name, even for the right password', async () => {
  const r = await setup(); for (let i = 0; i < 5; i++) await ask(r, 'login', { admin_name: 'Bender', secret: 'bad' + i });
  const row = await ask(r, 'login', { admin_name: 'Bender', secret: 'password1' }); assert.equal(row.result.ok, false); assert.match(row.result.error, /Wait/); await r.s.close();
});
test('dashboard commands run like the game panel: results, online list, audit, permissions, in-world commands refused', async () => {
  const r = await setup(); r.s.game.addPlayer(r.s.game.newCharacter('Vic', true), () => {}); r.s.sessions.set('vic', { ws: { close() {} }, p: [...r.s.game.players.values()][0] });
  let row = await ask(r, 'cmd', { admin_name: 'Bender', line: 'tcgcoins Vic 250' }); assert.equal(row.result.ok, true); assert.match(row.result.lines[0], /card coins now 850/); assert.deepEqual(row.result.online, ['Vic']);
  row = await ask(r, 'cmd', { admin_name: 'Bender', line: 'bring Vic' }); assert.match(row.result.lines[0], /standing in the game world/);
  row = await ask(r, 'cmd', { admin_name: 'Mia', line: 'give Vic bone 1' }); assert.match(row.result.lines[0], /permission/);
  row = await ask(r, 'cmd', { admin_name: 'Vic', line: 'help' }); assert.equal(row.result.ok, false, 'a non-staff name is refused even with a request row');
  const cmdLog = fs.readdirSync(r.logDir).find((f) => f.startsWith('commands-')); const txt = fs.readFileSync(path.join(r.logDir, cmdLog), 'utf8');
  assert.match(txt, /Bender \[admin\] via dashboard: \/tcgcoins Vic 250 -> ok/); await r.s.close();
});
test('log files and feeds: chat, announcements, logins and commands reach files and the admin_logs table', async () => {
  const r = await setup(); const g = r.s.game; g.event({ type: 'chat', from: 'Vic', text: 'hello world', role: 'player' }); g.event({ type: 'announce', text: 'Event tonight' }); r.s.logger.info('Login: Vic');
  await r.s.bridge.flush(); const rows = r.db.t.admin_logs;
  assert.ok(rows.some((x) => x.kind === 'chat' && x.text === 'Vic: hello world')); assert.ok(rows.some((x) => x.kind === 'chat' && x.level === 'ANNOUNCE' && /Event tonight/.test(x.text))); assert.ok(rows.some((x) => x.kind === 'log' && x.text === 'Login: Vic'));
  const files = fs.readdirSync(r.logDir); assert.ok(files.some((f) => /^chat-\d{4}-\d\d-\d\d\.log$/.test(f)) && files.some((f) => /^server-/.test(f)));
  assert.match(fs.readFileSync(path.join(r.logDir, files.find((f) => f.startsWith('chat-'))), 'utf8'), /Vic: hello world[\s\S]*ANNOUNCEMENT: Event tonight/);
  assert.equal(r.s.logger.queue.length, 0, 'sent lines are not sent twice'); await r.s.close();
});

test('website cards: the owner signs in with the game password and can only pick a sleeve or binder they own; a player session is not staff', async () => {
  const r = await setup(); r.db.t.players.push({ slug: 'vic', tcg: { col: {}, sleeve: 'none', binder: 'brown' } });
  const ch = r.s.game.newCharacter('Vic', true); ch.tcg = r.s.game.normalizeTcg(null); ch.tcg.own.sleeves.push('red'); ch.tcg.own.binders.push('blue'); r.s.store.saveChar('Vic', ch); // offline character
  let row = await ask(r, 'plogin', { admin_name: 'vic', secret: 'wrong' }); assert.equal(row.result.ok, false); assert.equal(row.secret, null);
  row = await ask(r, 'plogin', { admin_name: 'vic', secret: 'password1' }); assert.equal(row.result.ok, true); assert.equal(row.secret, null); assert.deepEqual(row.result.own.sleeves, ['none', 'red']); assert.equal(row.result.commands, undefined, 'no staff commands for players');
  const sess = r.db.t.admin_sessions.at(-1); assert.equal(sess.kind, 'player'); assert.equal(sess.token_hash, hashToken(row.result.token));
  row = await ask(r, 'pset', { admin_name: 'Vic', line: 'sleeve:red' }); assert.equal(row.result.ok, true); assert.equal(r.s.store.loadChar('Vic').tcg.sleeve, 'red'); assert.equal(r.db.t.players[0].tcg.sleeve, 'red', 'the public website row follows');
  row = await ask(r, 'pset', { admin_name: 'Vic', line: 'sleeve:gold' }); assert.equal(row.result.ok, false); assert.match(row.result.error, /own/); assert.equal(r.s.store.loadChar('Vic').tcg.sleeve, 'red');
  row = await ask(r, 'pset', { admin_name: 'Vic', line: 'binder:blue' }); assert.equal(row.result.ok, true); assert.equal(r.db.t.players[0].tcg.binder, 'blue');
  row = await ask(r, 'pset', { admin_name: 'Vic', line: 'nonsense' }); assert.equal(row.result.ok, false);
  // online: the live character changes and is marked to save
  const p = r.s.game.addPlayer(r.s.game.newCharacter('Mia', true), () => {}); r.s.sessions.set('mia', { ws: { close() {} }, p }); p.tcg.own.sleeves.push('blue');
  row = await ask(r, 'pset', { admin_name: 'Mia', line: 'sleeve:blue' }); assert.equal(row.result.ok, true); assert.equal(p.tcg.sleeve, 'blue'); assert.equal(p.dirtySave, true);
  await r.s.close();
});
