import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server.js';
import { FileStore } from '../src/store.js';
import { mulberry32 } from '../src/world.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'osd-rm-'));
function bot(port) {
  const ws = new WebSocket(`ws://localhost:${port}`); const b = { ws, msgs: [], me: {}, welcome: null };
  ws.on('message', (raw) => { const m = JSON.parse(raw.toString()); b.msgs.push(m); if (m.type === 'welcome') b.welcome = m; if (m.type === 'tick') Object.assign(b.me, m.me); });
  b.open = new Promise((r) => ws.on('open', r)); b.send = (o) => ws.send(JSON.stringify(o));
  b.until = async (fn, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await new Promise((r) => setTimeout(r, 15)); } throw new Error('timeout'); };
  b.last = (type) => [...b.msgs].reverse().find((m) => m.type === type);
  return b;
}

test('store tokens: issue/verify/expire/revoke/max 5, never stores the password', () => {
  const dir = tmp(); const st = new FileStore(dir); st.register('Tok', 'password1');
  const t = st.issueToken('Tok', 1000);
  assert.equal(st.verifyToken('tok', t, 2000), 'Tok');
  assert.equal(st.verifyToken('Tok', 'x'.repeat(64), 2000), null);
  assert.equal(st.verifyToken('Nobody', t, 2000), null);
  assert.equal(st.verifyToken('Tok', t, 1000 + 30 * 86400000 + 1), null, 'expires after 30 days');
  const raw = fs.readFileSync(path.join(dir, 'accounts.json'), 'utf8'); assert.ok(!raw.includes(t), 'raw token not stored'); assert.ok(!raw.includes('password1'));
  st.revokeToken('Tok', t); assert.equal(st.verifyToken('Tok', t, 2000), null);
  const ts = Array.from({ length: 7 }, () => st.issueToken('Tok', 5000));
  assert.equal(st.verifyToken('Tok', ts[0], 6000), null, 'oldest device dropped'); assert.equal(st.verifyToken('Tok', ts[6], 6000), 'Tok');
  assert.equal(st.accounts.tok.tokens.length, 5);
});

test('remember-me token login over WebSocket, forget, expiry and bans', async () => {
  const s = await createServer({ port: 0, saveDir: tmp(), tickMs: 30, rng: mulberry32(1) });
  try {
    let b = bot(s.port); await b.open; b.send({ type: 'login', name: 'Rem', password: 'password1', create: true }); await b.until(() => b.welcome);
    assert.equal(b.welcome.token, undefined, 'no token unless asked'); b.ws.close(); await new Promise((r) => setTimeout(r, 80));
    b = bot(s.port); await b.open; b.send({ type: 'login', name: 'Rem', password: 'password1', remember: true }); await b.until(() => b.welcome);
    const tok = b.welcome.token; assert.match(tok, /^[0-9a-f]{64}$/); b.ws.close(); await new Promise((r) => setTimeout(r, 80));
    b = bot(s.port); await b.open; b.send({ type: 'login', name: 'Rem', token: tok, remember: true }); await b.until(() => b.welcome);
    assert.equal(b.welcome.token, undefined, 'token login does not mint another token');
    b.send({ type: 'forget', token: tok }); await new Promise((r) => setTimeout(r, 80)); b.ws.close(); await new Promise((r) => setTimeout(r, 80));
    b = bot(s.port); await b.open; b.send({ type: 'login', name: 'Rem', token: tok }); await b.until(() => b.last('loginError'));
    assert.equal(b.last('loginError').forget, true);
    // banned accounts stay blocked even with a valid token
    const t2 = s.store.issueToken('Rem'); s.mod.ban('Rem', 'x', 'bad'); b = bot(s.port); await b.open; b.send({ type: 'login', name: 'Rem', token: t2 });
    await b.until(() => b.last('loginError')); assert.match(b.last('loginError').error, /banned/);
  } finally { await s.close(); }
});

test('chest deposit/withdraw moves many non-stackable items by amount (personal + community)', async () => {
  const s = await createServer({ port: 0, saveDir: tmp(), tickMs: 30, rng: mulberry32(2) });
  try {
    const adm = bot(s.port); await adm.open; adm.send({ type: 'login', name: 'Bender', password: 'password1', create: true }); await adm.until(() => adm.welcome && adm.me.inv);
    const v = bot(s.port); await v.open; v.send({ type: 'login', name: 'Vic', password: 'password1', create: true }); await v.until(() => v.welcome && v.me.inv);
    let n = 0; const run = async (line) => { n++; adm.send({ type: 'admin', line }); await adm.until(() => adm.msgs.filter((m) => m.type === 'adminResult').length >= n); };
    await run('give Vic raw_shrimp 15'); await run('tele Vic 126 132');
    const cnt = () => v.me.inv.filter((x) => x && x.id === 'raw_shrimp').length;
    await new Promise((r) => setTimeout(r, 300)); const base = cnt(); assert.ok(base >= 15);
    v.send({ type: 'chest', kind: 'personal' }); await v.until(() => v.last('chest')?.mode === 'setpin');
    v.send({ type: 'chestPin', pin: '1357' }); await v.until(() => v.last('chest')?.mode === 'open');
    const chestN = () => v.last('chest').items.filter((x) => x && x.id === 'raw_shrimp').reduce((a, x) => a + x.qty, 0);
    const slot = () => v.me.inv.findIndex((x) => x && x.id === 'raw_shrimp');
    v.send({ type: 'chestMove', dir: 'in', slot: slot(), qty: 10 }); await v.until(() => chestN() === 10); await v.until(() => cnt() === base - 10);
    v.send({ type: 'chestMove', dir: 'in', slot: slot() }); await v.until(() => chestN() === base); await v.until(() => cnt() === 0);
    const cs = () => v.last('chest').items.findIndex((x) => x && x.id === 'raw_shrimp');
    v.send({ type: 'chestMove', dir: 'out', slot: cs(), qty: 7 }); await v.until(() => cnt() === 7); assert.equal(chestN(), base - 7);
    // community chest
    await run('tele Vic 130 132'); v.send({ type: 'chest', kind: 'community' }); await v.until(() => v.last('chest')?.kind === 'community' && v.last('chest').mode === 'open');
    v.send({ type: 'chestMove', dir: 'in', slot: slot(), qty: 4 }); await v.until(() => chestN() === 4); await v.until(() => cnt() === 3);
  } finally { await s.close(); }
});

test('chest drag & drop: item lands in the dropped slot, swap inside chest, and back to a chosen pack slot', async () => {
  const s = await createServer({ port: 0, saveDir: tmp(), tickMs: 30, rng: mulberry32(3) });
  try {
    const adm = bot(s.port); await adm.open; adm.send({ type: 'login', name: 'Bender', password: 'password1', create: true }); await adm.until(() => adm.welcome && adm.me.inv);
    const v = bot(s.port); await v.open; v.send({ type: 'login', name: 'Vic', password: 'password1', create: true }); await v.until(() => v.welcome && v.me.inv);
    let n = 0; const run = async (line) => { n++; adm.send({ type: 'admin', line }); await adm.until(() => adm.msgs.filter((m) => m.type === 'adminResult').length >= n); };
    await run('give Vic raw_shrimp 1'); await run('tele Vic 126 132'); await new Promise((r) => setTimeout(r, 300));
    v.send({ type: 'chest', kind: 'personal' }); await v.until(() => v.last('chest')?.mode === 'setpin');
    v.send({ type: 'chestPin', pin: '2468' }); await v.until(() => v.last('chest')?.mode === 'open');
    const ch = () => v.last('chest').items; const si = v.me.inv.findIndex((x) => x && x.id === 'raw_shrimp');
    v.send({ type: 'chestMove', dir: 'in', slot: si, to: 9 }); await v.until(() => ch()[9] && ch()[9].id === 'raw_shrimp');
    v.send({ type: 'chestSwap', from: 9, to: 2 }); await v.until(() => ch()[2] && ch()[2].id === 'raw_shrimp' && !ch()[9]);
    v.send({ type: 'chestMove', dir: 'out', slot: 2, to: 25 }); await v.until(() => v.me.inv[25] && v.me.inv[25].id === 'raw_shrimp'); assert.ok(!ch()[2]);
  } finally { await s.close(); }
});

test('chest stacks every item (even gear) to 9,999 per slot, withdraw respects pack space', async () => {
  const { boxAdd, moveToBox, moveFromBox, CHEST_STACK } = await import('../src/storage.js');
  const defs = { sword: { id: 'sword', stack: false }, coin: { id: 'coin', stack: true } };
  const box = Array(4).fill(null); assert.equal(CHEST_STACK, 9999);
  assert.equal(boxAdd(box, 'sword', 10000 + 5), 0); assert.deepEqual(box.map((s) => s && s.qty), [9999, 6, null, null]);
  assert.equal(boxAdd(box, 'coin', 30000), 10002, 'only 2 slots left');
  const inv = Array(3).fill(null); assert.equal(moveFromBox(box, 0, inv, defs, 50), 3, 'only 3 free pack slots');
  assert.equal(box[0].qty, 9996);
  const inv2 = [{ id: 'sword', qty: 1 }, { id: 'sword', qty: 1 }, null]; const b2 = Array(2).fill(null);
  assert.equal(moveToBox(inv2, 0, b2, defs), 2); assert.equal(b2[0].qty, 2); assert.ok(!inv2[0] && !inv2[1]);
});

test('storage PIN is asked once per session: reopening stays unlocked, logging out locks it again', async () => {
  const s = await createServer({ port: 0, saveDir: tmp(), tickMs: 30, rng: mulberry32(4) });
  try {
    const adm = bot(s.port); await adm.open; adm.send({ type: 'login', name: 'Bender', password: 'password1', create: true }); await adm.until(() => adm.welcome && adm.me.inv);
    let v = bot(s.port); await v.open; v.send({ type: 'login', name: 'Vic', password: 'password1', create: true }); await v.until(() => v.welcome && v.me.inv);
    let n = 0; const run = async (line) => { n++; adm.send({ type: 'admin', line }); await adm.until(() => adm.msgs.filter((m) => m.type === 'adminResult').length >= n); };
    await run('tele Vic 126 132'); await new Promise((r) => setTimeout(r, 300));
    v.send({ type: 'chest', kind: 'personal' }); await v.until(() => v.last('chest')?.mode === 'setpin'); v.send({ type: 'chestPin', pin: '1357' }); await v.until(() => v.last('chest')?.mode === 'open');
    v.send({ type: 'chestClose' }); await v.until(() => v.last('chest')?.mode === 'closed'); const k = v.msgs.length;
    v.send({ type: 'chest', kind: 'personal' }); await v.until(() => v.msgs.slice(k).some((m) => m.type === 'chest' && m.mode === 'open'));
    assert.ok(!v.msgs.slice(k).some((m) => m.type === 'chest' && m.mode === 'locked'), 'no PIN prompt the second time');
    v.ws.close(); await new Promise((r) => setTimeout(r, 150));
    v = bot(s.port); await v.open; v.send({ type: 'login', name: 'Vic', password: 'password1' }); await v.until(() => v.welcome && v.me.inv); await run('tele Vic 126 132'); await new Promise((r) => setTimeout(r, 300));
    v.send({ type: 'chest', kind: 'personal' }); await v.until(() => v.last('chest')?.mode === 'locked');
  } finally { await s.close(); }
});
