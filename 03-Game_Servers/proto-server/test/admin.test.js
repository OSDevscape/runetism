import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server.js';
import { Moderation } from '../src/moderation.js';
import { mulberry32 } from '../src/world.js';

function bot(port) {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const b = { ws, msgs: [], welcome: null, closed: null, me: {} };
  ws.on('message', (raw) => { const m = JSON.parse(raw.toString()); b.msgs.push(m); if (m.type === 'welcome') b.welcome = m; if (m.type === 'tick') Object.assign(b.me, m.me); });
  ws.on('close', (code, reason) => { b.closed = { code, reason: reason.toString() }; });
  b.open = new Promise((r) => ws.on('open', r));
  b.send = (o) => ws.send(JSON.stringify(o));
  b.until = async (fn, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn(b)) return true; await new Promise((r) => setTimeout(r, 15)); } throw new Error('timeout'); };
  b.login = async (name, pw = 'password1', create = true) => { await b.open; b.send({ type: 'login', name, password: pw, create }); };
  b.cmd = async (line) => { const n = b.msgs.filter((m) => m.type === 'adminResult').length; b.send({ type: 'admin', line }); await b.until(() => b.msgs.filter((m) => m.type === 'adminResult').length > n); return b.msgs.filter((m) => m.type === 'adminResult').at(-1).lines.join('\n'); };
  return b;
}
const fresh = (opts = {}) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'osd-adm-')); return createServer({ port: 0, saveDir: dir, tickMs: 30, rng: mulberry32(5), ...opts }).then((s) => ({ s, dir })); };
const join = async (s, name) => { const b = bot(s.port); await b.login(name, 'password1', !s.store.accounts[name.toLowerCase()]); await b.until(() => b.welcome && b.me.inv); return b; };
const lv = (s, n, sk) => s.game.xpTable.findLastIndex((x) => x <= (s.sessions.get(n.toLowerCase())?.p.skills[sk] ?? 0));

test('reserved admin name: refused remotely, allowed locally, role is admin', async () => {
  const r = await fresh({ treatAllAsRemote: true }); const b = bot(r.s.port); await b.login('Bender');
  await b.until(() => b.msgs.some((m) => m.type === 'loginError')); assert.match(b.msgs[0].error, /reserved/); b.ws.close(); await r.s.close();
  const l = await fresh(); const a = await join(l.s, 'Bender'); assert.equal(a.welcome.role, 'admin'); a.ws.close(); await l.s.close();
});

test('players are denied and audited; admin commands work end to end', async () => {
  const { s, dir } = await fresh(); const adm = await join(s, 'Bender'); const vic = await join(s, 'Victim');
  assert.match(await vic.cmd('setxp Victim blade 99999'), /permission/);
  assert.match(await vic.cmd('give Victim gold 5'), /permission/);
  assert.equal(vic.welcome.role, 'player');
  // setlevel / addxp / resetskill
  assert.match(await adm.cmd('setlevel Victim blade 50'), /lvl 50/); assert.equal(lv(s, 'Victim', 'blade'), 50);
  assert.match(await adm.cmd('addxp victim might 1000'), /Might/i);
  assert.match(await adm.cmd('resetskill Victim blade'), /->/);
  assert.match(await adm.cmd('setall Victim 10'), /level 10/);
  assert.match(await adm.cmd('resetall Victim'), /reset/);
  assert.match(await adm.cmd('setlevel Victim blade 500'), /must be/);
  assert.match(await adm.cmd('setxp Victim nope 5'), /Unknown skill/);
  // items
  const coinsBefore = (vic.me.inv || []).filter((x) => x && x.id === 'gold').reduce((a, x) => a + x.qty, 0);
  assert.match(await adm.cmd('give Victim gold 500'), /Gave/);
  await vic.until(() => vic.me.inv.filter((x) => x && x.id === 'gold').reduce((a, x) => a + x.qty, 0) === coinsBefore + 500);
  assert.match(await adm.cmd('take Victim gold 200'), /Removed 200/);
  assert.match(await adm.cmd('clearinv Victim'), /cleared/);
  await vic.until(() => vic.me.inv.every((x) => !x));
  assert.match(await adm.cmd('give Victim nonsense'), /Unknown item/);
  assert.match(await adm.cmd('bogus'), /Unknown command/);
  assert.match(await adm.cmd('who'), /2 online/); assert.match(await adm.cmd('inspect Victim'), /Levels/);
  assert.match(await adm.cmd('god'), /ON/); assert.match(await adm.cmd('tele Victim 33 33'), /teleported/);
  assert.match(await adm.cmd('tele Victim 0 0'), /walkable/);
  assert.match(await adm.cmd('announce hello all'), /sent/); await vic.until(() => vic.msgs.some((m) => m.type === 'tick' && m.events?.some((e) => e.type === 'announce')));
  const audit = fs.readFileSync(path.join(dir, 'audit.log'), 'utf8');
  assert.match(audit, /"actor":"Victim".*"result":"denied"/); assert.match(audit, /"actor":"Bender".*setlevel/);
  adm.ws.close(); vic.ws.close(); await s.close();
});

test('offline edits persist; kick/ban/timeout/mute behave and persist across restart', async () => {
  const { s, dir } = await fresh(); const adm = await join(s, 'Bender'); const vic = await join(s, 'Victim'); vic.ws.close(); await vic.until(() => vic.closed);
  await adm.until(() => !s.sessions.has('victim'));
  assert.match(await adm.cmd('setlevel Victim blade 40'), /offline - saved/);
  assert.equal(s.store.loadChar('Victim').skills.blade, s.game.xpTable[40]);
  assert.match(await adm.cmd('give Victim gold 7'), /offline/);
  assert.match(await adm.cmd('kick Victim'), /not online/);
  // kick online
  let v = await join(s, 'Victim'); assert.match(await adm.cmd('kick Victim being rude'), /Kicked/);
  await v.until(() => v.closed); assert.equal(v.closed.code, 4001); assert.match(v.closed.reason, /being rude/);
  // login again fine (kick is not a lockout)
  v = await join(s, 'Victim');
  // mute
  assert.match(await adm.cmd('mute Victim 5 spam'), /muted/); v.send({ type: 'chat', text: 'hi' });
  await v.until(() => v.msgs.some((m) => m.type === 'tick' && m.events?.some((e) => e.type === 'msg' && /muted/.test(e.text))));
  assert.match(await adm.cmd('unmute Victim'), /unmuted/);
  // timeout
  assert.match(await adm.cmd('timeout Victim 30 cooldown'), /30 minutes/); await v.until(() => v.closed?.code === 4003);
  let t = bot(s.port); await t.login('Victim', 'password1', false); await t.until(() => t.msgs.some((m) => m.type === 'loginError')); assert.match(t.msgs[0].error, /timed out/);
  // ban + restart persistence
  assert.match(await adm.cmd('ban Victim cheating'), /Banned/); adm.ws.close(); await s.close();
  const s2 = await createServer({ port: 0, saveDir: dir, tickMs: 30 }); t = bot(s2.port); await t.login('Victim', 'password1', false);
  await t.until(() => t.msgs.some((m) => m.type === 'loginError')); assert.match(t.msgs[0].error, /banned: cheating/);
  const a2 = await join(s2, 'Bender'); assert.match(await a2.cmd('unban Victim'), /Unbanned/);
  const ok = await join(s2, 'Victim'); assert.ok(ok.welcome); ok.ws.close(); a2.ws.close(); await s2.close();
});

test('moderators: can kick/mute, cannot use admin commands or touch admins; admin cannot be demoted', async () => {
  const { s } = await fresh(); const adm = await join(s, 'Bender'); const m = await join(s, 'Helper'); const v = await join(s, 'Victim');
  assert.match(await adm.cmd('setrole Helper mod'), /moderator/); assert.match(await adm.cmd('setrole Bender player'), /admin account/);
  assert.match(await m.cmd('help'), /kick/); assert.doesNotMatch(await m.cmd('help'), /setxp/);
  assert.match(await m.cmd('setxp Victim blade 5'), /permission/); assert.match(await m.cmd('ban Victim'), /permission/);
  assert.match(await m.cmd('kick Bender'), /can't/); assert.match(await m.cmd('mute Bender 5'), /can't/);
  assert.match(await m.cmd('timeout Victim 5 x'), /timed out/); await v.until(() => v.closed?.code === 4003);
  assert.match(await m.cmd('kick Nobody'), /No account/);
  await m.cmd('mute Victim 1'); // fine
  adm.send = adm.send; [adm, m].forEach((x) => x.ws.close()); await s.close();
});

test('spawn creates a temporary monster; malformed admin payloads are ignored', async () => {
  const { s } = await fresh(); const adm = await join(s, 'Bender'); const n = s.game.monsters.length;
  adm.send({ type: 'admin', line: 123 }); adm.send({ type: 'admin' });
  const p = s.sessions.get('bender').p; s.game.setIntent(p, null); p.x = 20; p.y = 20; // outside town
  assert.match(await adm.cmd('spawn marsh_skitter 2'), /Spawned 2/); assert.equal(s.game.monsters.length, n + 2);
  assert.match(await adm.cmd('spawn dragon'), /Unknown monster/);
  adm.ws.close(); await s.close();
});

test('Moderation timeouts expire with an injected clock', () => {
  const m = new Moderation(fs.mkdtempSync(path.join(os.tmpdir(), 'osd-mod-')), ['Bender']);
  m.ban('Bob', 'Bender', 'x', 10, 1000); assert.match(m.loginBlock('bob', 1000 + 5 * 60000), /timed out for 5 more minutes/);
  assert.equal(m.loginBlock('bob', 1000 + 10 * 60000), null);
  m.mute('Bob', 'Bender', '', 2, 0); assert.ok(m.muteUntil('bob', 60000)); assert.equal(m.muteUntil('bob', 120001), 0);
});

// ---------------- 0.40.0: god mode fixes + a full permission sweep ----------------
test('god mode: admin can grant it to ANY account (incl. a mod), it survives log out / restart and nothing can kill them', async () => {
  const { s, dir } = await fresh(); const adm = await join(s, 'Bender'); const son = await join(s, 'Son');
  assert.match(await adm.cmd('setrole Son mod'), /moderator/);
  assert.match(await son.cmd('god'), /permission/);                       // a mod can not give itself god mode
  assert.match(await son.cmd('god Son on'), /permission/);
  assert.match(await adm.cmd('god Son'), /ON for Son/);                    // the button used to toggle the ADMIN instead
  assert.equal(s.sessions.get('son').p.god, true); assert.equal(!!s.sessions.get('bender').p.god, false, 'the admin is not changed');
  const p = s.sessions.get('son').p; p.hp = 0; s.game.killPlayer(p, { def: { name: 'Test' } }); assert.equal(p.hp, s.game.maxHp(p), 'killPlayer cannot kill a god');
  assert.match(await adm.cmd('who'), /Son \[mod\] GOD/); assert.match(await adm.cmd('inspect Son'), /GOD MODE/);
  son.ws.close(); await new Promise((r) => setTimeout(r, 200));
  const back = await join(s, 'Son'); assert.equal(s.sessions.get('son').p.god, true, 'god mode is still on after logging back in');
  await s.close(); const s2 = await createServer({ port: 0, saveDir: dir, tickMs: 30, rng: mulberry32(5) });   // server restart
  assert.equal(s2.mod.isGod('Son'), true); const again = await join(s2, 'Son'); assert.equal(s2.sessions.get('son').p.god, true);
  const adm2 = await join(s2, 'Bender'); assert.match(await adm2.cmd('god Son off'), /OFF for Son/); assert.equal(s2.sessions.get('son').p.god, false);
  assert.match(await adm2.cmd('god Son on'), /ON/); assert.match(await adm2.cmd('god Son'), /OFF/, 'no on/off = toggle');
  assert.match(await adm2.cmd('god Nobody'), /No account/); assert.match(await adm2.cmd('god a b'), /Usage/);
  assert.match(await adm2.cmd('god'), /ON for Bender/); assert.match(await adm2.cmd('god off'), /OFF for Bender/);
  again.ws.close(); back.ws.close(); await s2.close();
});

test('god mode really blocks monster damage', async () => {
  const { s } = await fresh(); const p = (await join(s, 'Tank'), s.sessions.get('tank').p);
  const m = s.game.monsters.find((x) => x.alive); m.x = m.sx; m.y = m.sy; p.x = m.sx + 1; p.y = m.sy; m.target = p.id; m.atkCd = 0; p.god = true; p.hp = 5;
  for (let i = 0; i < 40; i++) { m.atkCd = 0; s.game.monsterAi ? s.game.monsterAi(m) : s.game.tickMonster(m); }
  assert.equal(p.hp, 5, 'no damage taken');
  p.god = false; p.hp = 5000; let hurt = false; for (let i = 0; i < 400 && !hurt; i++) { m.atkCd = 0; s.game.tickMonster(m); hurt = p.hp < 5000; } assert.ok(hurt, 'control: without god mode the same monster does hurt');
  await s.close();
});

test('permission sweep: no player or unknown role can run any command; mods only run mod commands; mods can not touch admins', async () => {
  const { s } = await fresh(); const A = s.admin; const names = Object.keys(A.commands);
  assert.ok(names.length >= 30, 'commands defined: ' + names.length);
  await join(s, 'Bender'); await join(s, 'Pat');
  for (const role of ['player', undefined, null, '', 'ADMIN', 'root', 'Mod']) {
    for (const n of names) { const out = A.exec({ name: 'Pat', role }, n + ' Bender 1 1 1').join(' '); assert.match(out, /permission/, `${n} must be denied for role ${role}`); }
  }
  for (const n of names) {
    const out = A.exec({ name: 'Pat', role: 'mod' }, n + ' Bender 1 1').join(' ');
    if (A.commands[n].min === 'admin') assert.match(out, /permission/, `${n} is admin only`);
  }
  for (const n of ['kick', 'timeout', 'mute', 'unmute']) assert.match(A.exec({ name: 'Pat', role: 'mod' }, `${n} Bender 5`).join(' '), /can't do that/, `${n} must not work on an admin`);
  const mods = names.filter((n) => A.commands[n].min === 'mod').sort(); assert.deepEqual(mods, ['goto', 'help', 'inspect', 'kick', 'mute', 'timeout', 'unmute', 'who']);
  assert.doesNotMatch(A.exec({ name: 'Pat', role: 'mod' }, 'help').join('\n'), /\/god|\/give|\/ban/);
  assert.match(A.exec({ name: 'Bender', role: 'admin' }, 'help').join('\n'), /\/god \[player\]/);
  assert.match(A.exec({ name: 'Bender', role: 'admin' }, '../../etc constructor').join(' '), /Unknown command/);
  assert.match(A.exec({ name: 'Bender', role: 'admin' }, 'constructor').join(' '), /Unknown command/); assert.match(A.exec({ name: 'Bender', role: 'admin' }, '__proto__').join(' '), /Unknown command/);
  await s.close();
});

test('admin: addfame and resetjobs, plus other commands on offline players', async () => {
  const { s } = await fresh(); const adm = await join(s, 'Bender'); const v = await join(s, 'Vic');
  assert.match(await adm.cmd('addfame Vic 500'), /Fame 500/); assert.equal(s.sessions.get('vic').p.adv.xp, 500);
  assert.match(await adm.cmd('addfame Vic -9999'), /Fame 0/); assert.match(await adm.cmd('addfame Vic x'), /must be/);
  s.game.advTasks(s.sessions.get('vic').p, 'daily'); assert.ok(s.sessions.get('vic').p.adv.per.daily);
  assert.match(await adm.cmd('resetjobs Vic'), /reset/); assert.deepEqual(s.sessions.get('vic').p.adv.per, {});
  s.game.advTasks(s.sessions.get('vic').p, 'daily'); assert.ok(s.sessions.get('vic').p.adv.per.daily, 'fresh jobs are created on demand');
  v.ws.close(); await new Promise((r) => setTimeout(r, 250));
  assert.match(await adm.cmd('addfame Vic 40'), /offline - saved/); assert.match(await adm.cmd('resetjobs Vic'), /offline - saved/);
  assert.match(await adm.cmd('heal Vic'), /healed/); assert.match(await adm.cmd('give Vic gold 5'), /offline - saved/);
  assert.match(await adm.cmd('goto Vic'), /not online/); assert.match(await adm.cmd('bring Vic'), /not online/); assert.match(await adm.cmd('kick Vic'), /not online/);
  assert.match(await adm.cmd('addfame Nobody 5'), /No account/);
  adm.ws.close(); await s.close();
});

test('admin: tcgcoins and tcgpack give card coins and packs (online and offline)', async () => {
  const { s } = await fresh(); const adm = await join(s, 'Bender'); const v = await join(s, 'Vic'); const p = () => s.sessions.get('vic').p;
  assert.match(await adm.cmd('tcgcoins Vic 400'), /now 1000/); assert.equal(p().tcg.credits, 1000); assert.match(await adm.cmd('tcgcoins Vic -50'), /now 950/); assert.match(await adm.cmd('tcgcoins Vic x'), /must be/);
  assert.match(await adm.cmd('tcgpack Vic pets 3'), /gave 3 x Pet Pack/); assert.equal(p().tcg.packs.pets, 3); assert.match(await adm.cmd('tcgpack Vic Weapons'), /gave 1/); assert.equal(p().tcg.packs.weapons, 1);
  assert.match(await adm.cmd('tcgpack Vic zzz'), /Unknown pack/);
  v.ws.close(); await new Promise((r) => setTimeout(r, 250));
  assert.match(await adm.cmd('tcgcoins Vic 10'), /offline - saved/); assert.match(await adm.cmd('tcgpack Vic items 2'), /offline - saved/);
  const ch = s.store.loadChar('vic'); assert.equal(ch.tcg.credits, 960); assert.equal(ch.tcg.packs.items, 2); assert.equal(ch.tcg.packs.pets, 3);
  adm.ws.close(); await s.close();
});
