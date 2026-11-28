import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server.js';
import { mulberry32 } from '../src/world.js';

// A bot plays the whole M1 loop over the real WebSocket protocol:
// mine -> smelt -> smith -> equip -> fight -> loot -> sell -> logout/login (persistence).
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osd-play-'));

function bot(port) {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const b = { ws, last: null, me: {}, info: null, events: [], seenKill: false };
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.type === 'welcome') b.info = m.info;
    if (m.type === 'tick') { b.last = m; Object.assign(b.me, m.me); for (const e of m.events) { b.events.push(e); if (e.type === 'kill') b.seenKill = true; } }
  });
  b.send = (o) => ws.send(JSON.stringify(o));
  b.until = async (fn, ms = 30000, what = '') => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return; await new Promise((r) => setTimeout(r, 15)); } throw new Error('timeout: ' + what); };
  b.count = (id) => (b.me.inv || []).filter((s) => s && s.id === id).reduce((a, s) => a + s.qty, 0);
  b.opened = (type) => b.events.some((e) => e.type === type);
  b.login = async (name, pw, create) => { await new Promise((r) => ws.on('open', r)); b.send({ type: 'login', name, password: pw, create }); await b.until(() => b.last && b.me.inv, 8000, 'login'); };
  return b;
}

test('full M1 gameplay loop over the network, then persistence across relogin', async () => {
  const s = await createServer({ port: 0, saveDir: tmp, tickMs: 25, rng: mulberry32(2024) });
  const b = bot(s.port); await b.login('Hero', 'heropass1', true);
  const nodesOf = (def) => b.info.nodes.filter((n) => n.def === def).sort((p, q) => Math.hypot(p.x - 128, p.y - 128) - Math.hypot(q.x - 128, q.y - 128)); // nearest to the town first

  const hold = async (id) => { b.send({ type: 'equip', slot: b.me.inv.findIndex((x) => x && x.id === id) }); await b.until(() => b.me.equip && b.me.equip.mainhand === id, 5000, 'hold ' + id); }; // tools are held in the hand
  // 1. MINE copper + tin
  await hold('bronze_pickaxe'); // try rocks until one yields; success is probabilistic
  for (const [def, ore] of [['copper_rock', 'copper_ore'], ['tin_rock', 'tin_ore']]) {
    for (const n of nodesOf(def)) {
      b.send({ type: 'gather', id: n.id });
      try { await b.until(() => b.count(ore) >= 1, 15000, ore); break; } catch { /* depleted without yield / try next */ }
    }
    assert.ok(b.count(ore) >= 1, ore);
  }
  assert.ok(b.me.skills.mining > 0);

  // 2. SMELT at furnace
  b.events = []; b.send({ type: 'station', station: 'furnace' });
  await b.until(() => b.opened('openStation'), 15000, 'furnace');
  b.send({ type: 'craft', recipe: 'smelt_bronze', count: 1 });
  await b.until(() => b.count('bronze_bar') === 1, 8000, 'bronze bar');

  // 3. SMITH a dagger at anvil
  b.events = []; b.send({ type: 'station', station: 'anvil' });
  await b.until(() => b.opened('openStation'), 15000, 'anvil');
  await hold('hammer'); b.send({ type: 'craft', recipe: 'smith_bronze_dagger', count: 1 });
  await b.until(() => b.count('bronze_dagger') === 2, 8000, 'dagger');
  assert.ok(b.me.skills.smithing > 6.2);

  // 4. EQUIP
  b.send({ type: 'equip', slot: b.me.inv.findIndex((x) => x && x.id === 'bronze_dagger') });
  await b.until(() => b.me.equip && b.me.equip.mainhand === 'bronze_dagger', 5000, 'equip');

  // 5. FIGHT a Marsh Skitter (eat shrimp if hurt)
  const eat = setInterval(() => { if (b.me.hp <= 4) { const i = b.me.inv.findIndex((x) => x && x.id === 'raw_shrimp'); if (i >= 0) b.send({ type: 'eat', slot: i }); } }, 40);
  const skitter = () => b.last.monsters.find((m) => m.def === 'marsh_skitter');
  b.send({ type: 'attack', id: skitter().id });
  await b.until(() => b.seenKill, 60000, 'kill');
  clearInterval(eat);
  assert.ok(b.me.skills.blade > 0 && b.me.skills.vigor > 0);

  // 6. LOOT
  const drop = () => b.last.ground.find((g) => g.item === 'bone');
  await b.until(() => drop(), 5000, 'bone drop');
  b.send({ type: 'pickup', id: drop().id });
  await b.until(() => b.count('bone') === 1, 15000, 'pickup');

  // 7. SELL at shop
  b.events = []; b.send({ type: 'talk' });
  await b.until(() => b.opened('openShop'), 20000, 'shop');
  const marks0 = b.count('gold');
  b.send({ type: 'shopSell', slot: b.me.inv.findIndex((x) => x && x.id === 'bone') });
  await b.until(() => b.count('gold') > marks0 && b.count('bone') === 0, 5000, 'sell');

  const snapshot = { skills: { ...b.me.skills }, gold: b.count('gold'), daggers: b.count('bronze_dagger') };
  console.log('  final skills:', Object.fromEntries(Object.entries(snapshot.skills).map(([k, v]) => [k, Math.round(v)])), 'gold:', snapshot.gold);
  b.ws.close(); await new Promise((r) => setTimeout(r, 150));

  // 8. RELOGIN: everything persisted
  const b2 = bot(s.port); await b2.login('Hero', 'heropass1', false);
  assert.deepEqual(Object.keys(b2.me.skills).sort(), Object.keys(snapshot.skills).sort());
  for (const k of Object.keys(snapshot.skills)) assert.ok(Math.abs(b2.me.skills[k] - snapshot.skills[k]) < 1e-9, k);
  assert.equal(b2.count('gold'), snapshot.gold); assert.equal(b2.me.equip.mainhand, 'bronze_dagger');
  b2.ws.close(); await s.close();
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
