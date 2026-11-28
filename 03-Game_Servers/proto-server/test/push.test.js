import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { levelNews, passedNews, FcmSender, PushWorker } from '../src/push.js';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = { client_email: 'svc@proj.iam.gserviceaccount.com', project_id: 'runetism-test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const lvl = (xp) => Math.floor(xp / 100) + 1;

test('news rules: level-ups of followed players, and being passed on the leaderboard', () => {
  assert.deepEqual(levelNews({ blade: 10 }, { blade: 11, mining: 4 }, 'Rex', (s) => s.toUpperCase()), ['Rex reached level 11 BLADE!']);
  assert.deepEqual(levelNews(undefined, { blade: 11 }, 'Rex', (s) => s), [], 'first look only remembers');
  assert.deepEqual(levelNews({ blade: 10 }, { blade: 10 }, 'Rex', (s) => s), []);
  assert.deepEqual(passedNews(['me', 'x', 'y'], ['x', 'me', 'y'], 'me', (s) => s.toUpperCase()), ['X passed you on the leaderboard (you are now #2)!']);
  assert.deepEqual(passedNews(['x', 'me', 'y'], ['x', 'me', 'y'], 'me', (s) => s), []);
  assert.deepEqual(passedNews(['x', 'me', 'y'], ['me', 'x', 'y'], 'me', (s) => s), [], 'you passing someone is not news');
  assert.deepEqual(passedNews(null, ['me'], 'me', (s) => s), []);
  assert.deepEqual(passedNews(['x', 'me'], ['x', 'y'], 'me', (s) => s), [], 'nobody was below you, so nobody passed you')
});

function world() {
  const calls = { fcm: [], tokenReq: 0, patch: [], del: [] };
  const db = { devices: [{ token: 'T1'.padEnd(30, 'a'), slug: 'me', follows: ['rex'], state: {} }, { token: 'T2'.padEnd(30, 'b'), slug: null, follows: ['rex', 'zed'], state: {} }],
    skills: [{ player: 'rex', skill: 'blade', xp: 1000 }, { player: 'zed', skill: 'mining', xp: 200 }], board: [{ slug: 'me', name: 'Me', total_xp: 9 }, { slug: 'rex', name: 'Rex', total_xp: 5 }, { slug: 'zed', name: 'Zed', total_xp: 1 }], gone: new Set() };
  const f = async (url, o = {}) => {
    const u = String(url), json = (b, ok = true, status = 200) => ({ ok, status, json: async () => b, text: async () => JSON.stringify(b) });
    if (u === 'https://oauth2.googleapis.com/token') {
      calls.tokenReq++; const jwt = new URLSearchParams(o.body).get('assertion'), [h, c, s] = jwt.split('.');
      assert.ok(crypto.createVerify('RSA-SHA256').update(h + '.' + c).verify(publicKey, s, 'base64url'), 'the Google sign-in token is signed with the service key');
      const claim = JSON.parse(Buffer.from(c, 'base64url')); assert.equal(claim.iss, account.client_email); assert.equal(claim.scope, 'https://www.googleapis.com/auth/firebase.messaging');
      return json({ access_token: 'AT', expires_in: 3600 });
    }
    if (u.startsWith('https://fcm.googleapis.com/v1/projects/runetism-test/messages:send')) {
      const b = JSON.parse(o.body).message; assert.equal(o.headers.Authorization, 'Bearer AT');
      if (db.gone.has(b.token)) return json({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }, false, 404);
      calls.fcm.push({ token: b.token, body: b.notification.body }); return json({ name: 'ok' });
    }
    if (u.includes('/rest/v1/push_devices') && !o.method) return json(db.devices);
    if (u.includes('/rest/v1/players?public=eq.true&slug=in.')) return json([{ slug: 'rex', name: 'Rex' }, { slug: 'zed', name: 'Zed' }]);
    if (u.includes('/rest/v1/player_skills')) return json(db.skills);
    if (u.includes('/rest/v1/players?public=eq.true&select=slug,name,total_xp')) return json(db.board);
    if (o.method === 'PATCH') { calls.patch.push({ u, body: JSON.parse(o.body) }); const t = decodeURIComponent(u.split('token=eq.')[1]); Object.assign(db.devices.find((d) => d.token === t), JSON.parse(o.body)); return { ok: true, status: 204, text: async () => '' }; }
    if (o.method === 'DELETE') { calls.del.push(u); return { ok: true, status: 204, text: async () => '' }; }
    throw new Error('unexpected ' + u);
  };
  const w = new PushWorker({ url: 'https://x.supabase.co/', key: 'eyJK', fcm: new FcmSender({ account, fetchFn: f }), levelOf: lvl, skillName: (s) => s[0].toUpperCase() + s.slice(1), fetchFn: f, log: { warn: (m) => calls.fcm.push({ warn: m }) } });
  return { w, db, calls };
}

test('push worker: first pass only remembers; later level-ups and leaderboard passes are sent; sign-in token is reused', async () => {
  const { w, db, calls } = world(); assert.equal(w.enabled, true);
  assert.equal(await w.tick(), 0, 'first pass seeds'); assert.equal(calls.fcm.length, 0); assert.equal(calls.patch.length, 2);
  assert.deepEqual(db.devices[0].state.lv.rex, { blade: 11 }); assert.deepEqual(db.devices[0].state.board, ['me', 'rex', 'zed']); assert.equal(db.devices[1].state.board, undefined, 'no account name, no leaderboard alerts');
  assert.equal(await w.tick(), 0, 'nothing changed');
  db.skills[0].xp = 1200;                                          // Rex: level 11 -> 13
  db.board = [db.board[1], db.board[0], db.board[2]];              // Rex passes Me
  assert.equal(await w.tick(), 3);
  const to = (t) => calls.fcm.filter((x) => x.token === t).map((x) => x.body);
  assert.deepEqual(to(db.devices[0].token), ['Rex reached level 13 Blade!', 'Rex passed you on the leaderboard (you are now #2)!']);
  assert.deepEqual(to(db.devices[1].token), ['Rex reached level 13 Blade!']);
  assert.equal(await w.tick(), 0, 'told once only'); assert.equal(calls.tokenReq, 1, 'access token cached');
});

test('push worker: a removed app (UNREGISTERED) is forgotten; too many news are merged; no setup = off', async () => {
  const { w, db, calls } = world(); await w.tick();
  db.gone.add(db.devices[1].token); db.skills[0].xp = 1200; await w.tick();
  assert.equal(calls.del.length, 1); assert.ok(calls.del[0].includes(encodeURIComponent(db.devices[1].token)));
  const { w: w2, db: db2, calls: c2 } = world(); w2.maxPerDevice = 2; db2.skills.push({ player: 'rex', skill: 'mining', xp: 500 }); await w2.tick(); db2.skills[0].xp = 1200; db2.skills[2].xp = 700; db2.skills[1].xp = 400; await w2.tick();
  assert.ok(c2.fcm.some((x) => x.body && /more\.$/.test(x.body)), 'extra news merged into one line');
  assert.equal(new PushWorker({}).enabled, false); assert.equal(PushWorker.fromEnv({ SUPABASE_URL: 'https://x', SUPABASE_SERVICE_KEY: 'k' }, { log: { warn() {} } }).enabled, false, 'no Firebase key = off');
  const j = PushWorker.fromEnv({ SUPABASE_URL: 'https://x', SUPABASE_SERVICE_KEY: 'k', FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(account) }, { log: { warn() {} } }); assert.equal(j.enabled, true);
  assert.equal(await new PushWorker({ url: 'https://x', key: 'k', fcm: {}, fetchFn: async () => { throw new Error('offline'); }, log: { warn() {} }, levelOf: lvl }).tick(), 0, 'network trouble never throws');
});
