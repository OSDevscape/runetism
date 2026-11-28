import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server.js';
import { mulberry32 } from '../src/world.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osd-int-'));
const start = () => createServer({ port: 0, saveDir: tmp, tickMs: 30, rng: mulberry32(11) });

function bot(port) {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const b = { ws, msgs: [], last: null, me: {}, welcome: null, closed: false };
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString()); b.msgs.push(m);
    if (m.type === 'welcome') b.welcome = m;
    if (m.type === 'tick') { b.last = m; Object.assign(b.me, m.me); }
  });
  ws.on('close', (code) => { b.closed = code || true; });
  b.open = new Promise((r) => ws.on('open', r));
  b.send = (o) => ws.send(JSON.stringify(o));
  b.until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn(b)) return true; await new Promise((r) => setTimeout(r, 15)); } throw new Error('timeout waiting for condition'); };
  b.login = async (name, password, create) => { await b.open; b.send({ type: 'login', name, password, create }); };
  return b;
}
const invCount = (b, id) => (b.me.inv || []).filter((s) => s && s.id === id).reduce((a, s) => a + s.qty, 0);

test('accounts: bad credentials rejected, duplicate names rejected, passwords never stored in plaintext', async () => {
  const s = await start();
  const a = bot(s.port); await a.login('Alice', 'secret123', true);
  await a.until(() => a.welcome);
  const dup = bot(s.port); await dup.login('alice', 'whatever1', true);
  await dup.until(() => dup.msgs.some((m) => m.type === 'loginError'));
  const bad = bot(s.port); await bad.login('Alice', 'wrongpass', false);
  await bad.until(() => bad.msgs.some((m) => m.type === 'loginError'));
  const weak = bot(s.port); await weak.login('Carl', '123', true);
  await weak.until(() => weak.msgs.some((m) => m.type === 'loginError'));
  const raw = fs.readFileSync(path.join(tmp, 'accounts.json'), 'utf8');
  assert.ok(!raw.includes('secret123'));
  // gameplay before login is ignored
  const anon = bot(s.port); await anon.open; anon.send({ type: 'move', x: 5, y: 5 }); await new Promise((r) => setTimeout(r, 100));
  assert.equal(anon.msgs.length, 0);
  [a, dup, bad, weak, anon].forEach((x) => x.ws.close());
  await s.close();
});

test('two simultaneous players: see each other, chat, gather, persist across server restart', async () => {
  let s = await start();
  const a = bot(s.port), b = bot(s.port);
  await a.login('Alice', 'secret123', false);
  await b.login('Bobby', 'hunter22', true);
  await a.until(() => a.welcome); await b.until(() => b.welcome);
  await a.until(() => a.last && a.last.players.length === 2);
  await b.until(() => b.last && b.last.players.length === 2);
  assert.equal(a.welcome.info.N, 512); assert.ok(a.welcome.info.nodes.length > 50);

  // chat reaches both
  a.send({ type: 'chat', text: 'hello Bobby' });
  await b.until(() => b.msgs.some((m) => m.type === 'tick' && m.events.some((e) => e.type === 'chat' && e.text === 'hello Bobby')));

  // Bob chops a tree via the real protocol (walks there, chops, gets logs + XP)
  const tree = b.welcome.info.nodes.filter((n) => n.def === 'thorn_tree').sort((p, q) => Math.hypot(p.x - 128, p.y - 128) - Math.hypot(q.x - 128, q.y - 128))[0]; // the grove nearest the town
  const hatchet = b.me.inv.findIndex((x) => x && x.id === 'bronze_hatchet'); b.send({ type: 'equip', slot: hatchet }); // tools are held in the hand
  await b.until(() => b.me.equip && b.me.equip.mainhand === 'bronze_hatchet');
  b.send({ type: 'gather', id: tree.id });
  await b.until(() => invCount(b, 'logs') >= 1, 20000);
  await b.until(() => (b.me.skills?.woodcutting || 0) > 0);
  const logs = invCount(b, 'logs'); const wc = b.me.skills.woodcutting;

  // Alice sees Bob moving (he walked to the wood)
  const bobSeen = a.last.players.find((p) => p.name === 'Bobby');
  assert.ok(Math.abs(bobSeen.x - tree.x) <= 3 && Math.abs(bobSeen.y - tree.y) <= 3, 'Bob is at the grove from Alice\'s view');

  // second login of the same character takes over the session
  const b2 = bot(s.port); await b2.login('Bobby', 'hunter22', false);
  await b2.until(() => b2.welcome);
  await b.until(() => b.closed);
  assert.equal(b.closed, 4000);
  await b2.until(() => b2.last && b2.last.me.inv);

  // restart the server: character state must survive
  [a, b2].forEach((x) => x.ws.close());
  await new Promise((r) => setTimeout(r, 100));
  await s.close();
  s = await start();
  const b3 = bot(s.port); await b3.login('Bobby', 'hunter22', false);
  await b3.until(() => b3.last && b3.last.me.inv);
  assert.equal(invCount(b3, 'logs'), logs);
  assert.equal(b3.me.skills.woodcutting, wc);
  const me = b3.last.players.find((p) => p.name === 'Bobby');
  assert.ok(Math.abs(me.x - tree.x) <= 3 && Math.abs(me.y - tree.y) <= 3);
  b3.ws.close(); await s.close();
});

test('malicious / malformed client input does not crash the server or grant anything', async () => {
  const s = await start();
  const a = bot(s.port); await a.login('Mallory', 'passw0rd', true); await a.until(() => a.last?.me.inv);
  const marks0 = invCount(a, 'gold');
  for (const m of [
    { type: 'shopBuy', item: 'wardens_edge', qty: 1 }, { type: 'shopBuy', item: 'hammer', qty: -5 }, { type: 'equip', slot: 999 },
    { type: 'craft', recipe: 'smith_iron_body', count: 99999 }, { type: 'move', x: -1, y: 1e9 }, { type: 'attack', id: { $ne: 1 } },
    { type: 'stance', value: '__proto__' }, { type: 'drop', slot: 'x' }, { type: 'pickup', id: 'g99999' }, { type: 'gather', id: 'n-1' },
  ]) a.send(m);
  a.ws.send('not json'); a.ws.send(JSON.stringify([1, 2, 3])); a.ws.send(JSON.stringify({ type: 5 }));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(invCount(a, 'wardens_edge'), 0); assert.equal(invCount(a, 'iron_body'), 0); assert.equal(invCount(a, 'gold'), marks0);
  // still alive and ticking
  const t0 = a.last.t; await a.until(() => a.last.t > t0 + 2);
  a.ws.close(); await s.close();
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
