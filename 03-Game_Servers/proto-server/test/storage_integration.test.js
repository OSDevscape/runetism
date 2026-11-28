import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server.js';
import { mulberry32 } from '../src/world.js';

function bot(port) {
  const ws = new WebSocket(`ws://localhost:${port}`); const b = { ws, msgs: [], me: {}, welcome: null };
  ws.on('message', (raw) => { const m = JSON.parse(raw.toString()); b.msgs.push(m); if (m.type === 'welcome') b.welcome = m; if (m.type === 'tick') Object.assign(b.me, m.me); });
  b.open = new Promise((r) => ws.on('open', r)); b.send = (o) => ws.send(JSON.stringify(o));
  b.until = async (fn, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await new Promise((r) => setTimeout(r, 15)); } throw new Error('timeout'); };
  b.join = async (name, create) => { await b.open; b.send({ type: 'login', name, password: 'password1', create }); await b.until(() => b.welcome && b.me.inv); };
  b.last = (type) => [...b.msgs].reverse().find((m) => m.type === type);
  return b;
}

test('community chest and personal storage survive a server restart; admin can reset a forgotten PIN', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'osd-stor-')); const mk = () => createServer({ port: 0, saveDir: dir, tickMs: 30, rng: mulberry32(3) });
  let s = await mk(); const adm = bot(s.port); await adm.join('Bender', true); const v = bot(s.port); await v.join('Victim', true);
  const tp = async (who, x, y) => { const n = adm.msgs.filter((m) => m.type === 'adminResult').length; adm.send({ type: 'admin', line: `tele ${who} ${x} ${y}` }); await adm.until(() => adm.msgs.filter((m) => m.type === 'adminResult').length > n); };
  await tp('Victim', 126, 132);
  v.send({ type: 'chest', kind: 'personal' }); await v.until(() => v.last('chest')?.mode === 'setpin');
  v.send({ type: 'chestPin', pin: '2468' }); await v.until(() => v.last('chest')?.mode === 'open');
  const slot = v.me.inv.findIndex((x) => x && x.id === 'bronze_dagger'); v.send({ type: 'chestMove', dir: 'in', slot }); await v.until(() => v.last('chest').items.some((x) => x?.id === 'bronze_dagger'));
  await tp('Victim', 130, 132); v.send({ type: 'chest', kind: 'community' }); await v.until(() => v.last('chest')?.kind === 'community' && v.last('chest').mode === 'open');
  const s2 = v.me.inv.findIndex((x) => x && x.id === 'hammer'); v.send({ type: 'chestMove', dir: 'in', slot: s2 }); await v.until(() => v.last('chest').items.some((x) => x?.id === 'hammer'));
  assert.ok(fs.existsSync(path.join(dir, 'community.json'))); assert.match(fs.readFileSync(path.join(dir, 'community.log'), 'utf8'), /"who":"Victim".*"item":"hammer"/);
  adm.ws.close(); v.ws.close(); await s.close();

  s = await mk(); const a2 = bot(s.port); await a2.join('Bender', false); const v2 = bot(s.port); await v2.join('Victim', false);
  const tp2 = async (x, y) => { const n = a2.msgs.filter((m) => m.type === 'adminResult').length; a2.send({ type: 'admin', line: `tele Victim ${x} ${y}` }); await a2.until(() => a2.msgs.filter((m) => m.type === 'adminResult').length > n); };
  await tp2(130, 132); v2.send({ type: 'chest', kind: 'community' }); await v2.until(() => v2.last('chest')?.mode === 'open'); assert.ok(v2.last('chest').items.some((x) => x?.id === 'hammer'), 'community chest persisted');
  await tp2(126, 132); v2.send({ type: 'chest', kind: 'personal' }); await v2.until(() => v2.last('chest')?.mode === 'locked');
  v2.send({ type: 'chestPin', pin: '2468' }); await v2.until(() => v2.last('chest')?.mode === 'open'); assert.ok(v2.last('chest').items.some((x) => x?.id === 'bronze_dagger'), 'personal storage persisted');
  // admin resets PIN -> chest asks for a brand-new PIN
  a2.send({ type: 'admin', line: 'resetpin Victim' }); await a2.until(() => a2.last('adminResult').lines.join().includes('PIN cleared'));
  v2.send({ type: 'chest', kind: 'personal' }); await v2.until(() => v2.last('chest')?.mode === 'setpin');
  // players can't use admin commands (resetpin / commlog)
  v2.send({ type: 'admin', line: 'resetpin Bender' }); await v2.until(() => v2.last('adminResult')); assert.match(v2.last('adminResult').lines.join(), /permission/);
  a2.send({ type: 'admin', line: 'commlog' }); await a2.until(() => a2.msgs.filter((m) => m.type === 'adminResult').at(-1).lines.join().includes('deposited'));
  a2.ws.close(); v2.ws.close(); await s.close();
});
