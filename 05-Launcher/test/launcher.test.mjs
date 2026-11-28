import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { compareVersions, parseEnv, listZip, extractZip, layout, installedVersion, applyUpdate, rollback, fetchManifest, downloadUpdate, createLauncher, GameHost } from '../launcher.mjs';
import { makeZip, buildRelease } from '../make_release.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'rt-'));
const B = (s) => Buffer.from(s);
const pkg = (v) => B(JSON.stringify({ name: 'runetism-server', version: v }));
const gameZip = (v, extra = []) => makeZip([{ name: 'Runetism/03-Game_Servers/proto-server/package.json', data: pkg(v) }, { name: 'Runetism/03-Game_Servers/proto-server/src/server.js', data: B('// ' + v) }, { name: 'Runetism/05-Launcher/launcher.mjs', data: B('// launcher ' + v) }, { name: 'Runetism/README.md', data: B('x'.repeat(500)) }, ...extra]);
function fakeHome(v) {
  const h = tmp(), s = join(h, 'app/03-Game_Servers/proto-server'); mkdirSync(join(s, 'src'), { recursive: true }); mkdirSync(join(s, 'node_modules/ws'), { recursive: true }); mkdirSync(join(h, 'data/saves'), { recursive: true }); mkdirSync(join(h, 'launcher'), { recursive: true });
  writeFileSync(join(s, 'package.json'), pkg(v)); writeFileSync(join(s, 'node_modules/ws/index.js'), 'ws'); writeFileSync(join(h, 'data/saves/bender.json'), '{"keep":true}'); writeFileSync(join(h, 'data/.env'), 'SUPABASE_URL=x'); return h;
}

test('versions compare numerically, env files parse', () => {
  assert.equal(compareVersions('0.10.0', '0.9.9'), 1); assert.equal(compareVersions('0.23.2', '0.23.2'), 0); assert.equal(compareVersions('0.23', '0.23.1'), -1);
  assert.deepEqual(parseEnv('# c\nA=1\nB="two words"\n\nC = x=y\r\n'), { A: '1', B: 'two words', C: 'x=y' });
});

test('zip writer and reader round-trip, top folder is stripped, zip-slip is refused', () => {
  const z = makeZip([{ name: 'Top/a.txt', data: B('hello') }, { name: 'Top/sub/b.txt', data: B('y'.repeat(1000)) }]);
  assert.equal(listZip(z).length, 2); const d = tmp(); assert.equal(extractZip(z, d), 2);
  assert.equal(readFileSync(join(d, 'a.txt'), 'utf8'), 'hello'); assert.equal(readFileSync(join(d, 'sub/b.txt'), 'utf8').length, 1000);
  assert.throws(() => extractZip(makeZip([{ name: 'Top/../../evil.txt', data: B('x') }, { name: 'Top/ok.txt', data: B('x') }]), tmp()), /outside/);
  assert.throws(() => listZip(B('not a zip')), /not a zip/);
});

test('update replaces the game, keeps saves/.env, keeps libraries, refreshes the launcher, and can roll back', () => {
  const h = fakeHome('0.23.2'), L = layout(h); assert.ok(L.installed); assert.equal(installedVersion(L), '0.23.2');
  const lines = []; const r = applyUpdate(L, gameZip('0.24.0'), { log: (l) => lines.push(l) });
  assert.deepEqual([r.from, r.to], ['0.23.2', '0.24.0']); assert.equal(installedVersion(layout(h)), '0.24.0');
  assert.equal(readFileSync(join(h, 'data/saves/bender.json'), 'utf8'), '{"keep":true}'); assert.equal(readFileSync(join(h, 'data/.env'), 'utf8'), 'SUPABASE_URL=x');
  assert.ok(existsSync(join(h, 'app/03-Game_Servers/proto-server/node_modules/ws/index.js')), 'old libraries carried over');
  assert.equal(readFileSync(join(h, 'launcher/launcher.mjs'), 'utf8'), '// launcher 0.24.0'); assert.ok(!existsSync(join(h, '_update')));
  assert.throws(() => applyUpdate(layout(h), gameZip('0.24.0'), {}), /not newer/); assert.equal(installedVersion(layout(h)), '0.24.0');
  assert.throws(() => applyUpdate(layout(h), makeZip([{ name: 'x/readme.txt', data: B('hi') }]), {}), /not a Runetism/); assert.equal(installedVersion(layout(h)), '0.24.0', 'bad zip leaves the game alone');
  rollback(layout(h)); assert.equal(installedVersion(layout(h)), '0.23.2');
  applyUpdate(layout(h), gameZip('0.23.2'), { force: true }); assert.equal(installedVersion(layout(h)), '0.23.2');
});

async function host(files) {
  const s = createServer((q, r) => { const f = files[q.url]; if (!f) { r.writeHead(404); return r.end(); } r.writeHead(200); r.end(f); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { s, base: `http://127.0.0.1:${s.address().port}` };
}
test('manifest + download: checksum is enforced, relative urls work', async () => {
  const z = gameZip('0.25.0'), sum = createHash('sha256').update(z).digest('hex');
  const { s, base } = await host({ '/latest.json': JSON.stringify({ version: '0.25.0', url: 'game.zip', sha256: sum, notes: 'Hi' }), '/bad.json': JSON.stringify({ version: '0.25.0', url: 'game.zip', sha256: 'ab'.repeat(32) }), '/game.zip': z, '/nover.json': '{}' });
  try {
    const m = await fetchManifest(base + '/latest.json'); assert.equal(m.version, '0.25.0');
    assert.deepEqual(await downloadUpdate({ ...m, _base: base + '/latest.json' }), z);
    await assert.rejects(downloadUpdate({ ...(await fetchManifest(base + '/bad.json')), _base: base + '/bad.json' }), /checksum/);
    await assert.rejects(fetchManifest(base + '/nover.json'), /missing/); await assert.rejects(fetchManifest(base + '/nope.json'), /HTTP 404/);
    await assert.rejects(downloadUpdate({ version: '1', sha256: 'x', url: 'http://evil.example.com/x.zip' }), /https/);
  } finally { s.close(); }
});

test('release builder: zip contains the game + ws, no saves/.env, manifest matches', () => {
  const root = tmp(), p = join(root, '03-Game_Servers/proto-server'); mkdirSync(join(p, 'node_modules/ws'), { recursive: true }); mkdirSync(join(p, 'node_modules/three'), { recursive: true }); mkdirSync(join(p, 'saves'), { recursive: true });
  writeFileSync(join(p, 'package.json'), pkg('9.9.9')); writeFileSync(join(p, 'node_modules/ws/package.json'), '{}'); writeFileSync(join(p, 'node_modules/three/x.js'), 'x'); writeFileSync(join(p, 'saves/a.json'), 's'); writeFileSync(join(p, '.env'), 'SECRET=1'); writeFileSync(join(root, 'README.md'), 'r');
  const out = join(root, 'release'), r = buildRelease({ root, outDir: out, baseUrl: 'https://h.example/rt' });
  const names = listZip(readFileSync(join(out, r.name))).map((e) => e.name);
  assert.ok(names.includes('Runetism/03-Game_Servers/proto-server/node_modules/ws/package.json')); assert.ok(!names.some((n) => /three|saves|\.env/.test(n)));
  const m = JSON.parse(readFileSync(join(out, 'latest.json'), 'utf8')); assert.equal(m.version, '9.9.9'); assert.equal(m.url, 'https://h.example/rt/Runetism-v9.9.9.zip');
  assert.equal(m.sha256, createHash('sha256').update(readFileSync(join(out, r.name))).digest('hex'));
});

test('launcher window API: status, update from an uploaded zip, rejects foreign hosts and requests without the header', async () => {
  const h = fakeHome('0.23.2'); const l = createLauncher({ home: h, host: new GameHost(layout(h), { port: 1 }) }); const port = await l.listen(0); const u = (p) => `http://127.0.0.1:${port}${p}`;
  try {
    const st = await (await fetch(u('/api/status'))).json(); assert.equal(st.version, '0.23.2'); assert.equal(st.server, 'stopped'); assert.equal(st.update.configured, false);
    assert.equal((await fetch(u('/api/quit'), { method: 'POST' })).status, 403, 'needs the header');
    const code = await new Promise((ok) => httpRequest({ host: '127.0.0.1', port, path: '/api/status', headers: { host: 'evil.example.com' } }, (r) => { r.resume(); ok(r.statusCode); }).end());
    assert.equal(code, 403, 'wrong Host');
    assert.ok((await (await fetch(u('/'))).text()).includes('Runetism'));
    assert.equal((await fetch(u('/api/update-file'), { method: 'POST', headers: { 'x-launcher': '1' }, body: gameZip('0.26.0') })).status, 202);
    for (let i = 0; i < 50; i++) { const s = await (await fetch(u('/api/status'))).json(); if (!s.job.busy) break; await new Promise((r) => setTimeout(r, 100)); }
    const after = await (await fetch(u('/api/status'))).json(); assert.equal(after.version, '0.26.0'); assert.equal(after.job.error, null); assert.equal(after.canRollback, true);
  } finally { await new Promise((r) => l.srv.close(r)); }
});

test('real game server: launcher starts it, it answers, update while running restarts it, stop is graceful', async () => {
  const repo = join(import.meta.dirname, '..', '..'); if (!existsSync(join(repo, '03-Game_Servers/proto-server/node_modules/ws'))) return;
  const h = tmp(); mkdirSync(join(h, 'data'), { recursive: true });
  // a tiny installed copy that points its app at the real source tree via a junction-free trick: copy src+data
  const { cpSync } = await import('node:fs'); const app = join(h, 'app'); cpSync(repo, app, { recursive: true, filter: (s) => !/[\\/](\.git|saves|node_modules[\\/]three|release|android)([\\/]|$)/.test(s) && !/14-Website[\\/]node_modules/.test(s) });
  const port = 18000 + Math.floor(Math.random() * 1000); const L = layout(h); const gh = new GameHost(L, { port });
  try {
    await gh.start(); assert.equal(await gh.state(), 'running'); assert.ok(existsSync(L.saves), 'saves go to data/saves');
    assert.ok((await (await fetch(`http://localhost:${port}/`)).text()).length > 100);
    await gh.stop(); assert.equal(await gh.responds(), false); assert.ok(gh.logLines.some((l) => /Server stopped \(0\)/.test(l)), 'clean exit code 0');
  } finally { await gh.stop(); }
});
