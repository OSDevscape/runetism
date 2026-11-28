#!/usr/bin/env node
// Runetism launcher + updater. Zero dependencies, needs only Node 20+.
//   node launcher.mjs              open the launcher window (a local web page) and manage the game server
//   node launcher.mjs play         start the server and open the game (no launcher window)
//   node launcher.mjs check        is a newer version published?
//   node launcher.mjs update       download + install the newest version from launcher.config.json -> manifestUrl
//   node launcher.mjs update --zip Runetism-m1-v0.24.0.zip     install an update from a zip file you already have
//   node launcher.mjs --version
// Layout when installed:  <home>/app (the game, replaced on update)  <home>/data (saves, .env: NEVER touched by updates)  <home>/launcher
// Layout in the source tree (development): <home> is the repo itself; saves stay where `npm start` keeps them.
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, renameSync, cpSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';

export const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_REL = join('03-Game_Servers', 'proto-server');

// ---------------------------------------------------------------- small helpers
export const parseVersion = (v) => String(v || '0').split('.').map((n) => parseInt(n, 10) || 0);
export function compareVersions(a, b) { const x = parseVersion(a), y = parseVersion(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; } return 0; }
export function parseEnv(text) {
  const o = {}; for (const raw of String(text).split(/\r?\n/)) { const l = raw.trim(); if (!l || l[0] === '#') continue; const i = l.indexOf('='); if (i < 1) continue; let v = l.slice(i + 1).trim(); if (/^(".*"|'.*')$/.test(v)) v = v.slice(1, -1); o[l.slice(0, i).trim()] = v; }
  return o;
}
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- zip reading (stored + deflate, no zip64)
export function listZip(buf) {
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('This is not a zip file.');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = [];
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('The zip file is damaged.');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    if (csize === 0xffffffff || usize === 0xffffffff || off === 0xffffffff) throw new Error('Zip64 files are not supported.');
    out.push({ name: buf.toString('utf8', p + 46, p + 46 + nl).replace(/\\/g, '/'), method, csize, usize, off }); p += 46 + nl + el + cl;
  }
  return out;
}
export function zipData(buf, ent) {
  if (buf.readUInt32LE(ent.off) !== 0x04034b50) throw new Error('The zip file is damaged.');
  const s = ent.off + 30 + buf.readUInt16LE(ent.off + 26) + buf.readUInt16LE(ent.off + 28), raw = buf.subarray(s, s + ent.csize);
  if (ent.method === 0) return raw; if (ent.method === 8) return inflateRawSync(raw); throw new Error('Unsupported zip compression.');
}
// Unpack into dest. If everything sits inside one top folder (like "Runetism/"), that folder is stripped.
export function extractZip(buf, dest) {
  const ents = listZip(buf).filter((e) => e.name && !e.name.startsWith('__MACOSX/'));
  const tops = new Set(ents.map((e) => e.name.split('/')[0])); const strip = tops.size === 1 && ents.every((e) => e.name.includes('/')) ? [...tops][0] + '/' : '';
  const root = resolve(dest) + sep; let files = 0;
  for (const e of ents) {
    const rel = e.name.slice(strip.length); if (!rel) continue;
    const target = resolve(dest, rel); if (!(target + sep).startsWith(root) && target !== resolve(dest)) throw new Error('The zip tries to write outside its folder: ' + e.name);
    if (e.name.endsWith('/')) { mkdirSync(target, { recursive: true }); continue; }
    mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, zipData(buf, e)); files++;
  }
  return files;
}

// ---------------------------------------------------------------- where things live
export function resolveHome(env = process.env) { return resolve(env.RUNETISM_HOME || join(HERE, '..')); }
export function layout(home) {
  const installed = existsSync(join(home, 'app', SERVER_REL));
  const app = installed ? join(home, 'app') : home;
  return { home, installed, app, server: join(app, SERVER_REL), data: installed ? join(home, 'data') : null, saves: installed ? join(home, 'data', 'saves') : join(app, SERVER_REL, 'saves'), env: installed ? join(home, 'data', '.env') : join(app, SERVER_REL, '.env'), config: join(home, 'launcher.config.json') };
}
export const installedVersion = (L) => readJson(join(L.server, 'package.json'), {}).version || '0.0.0';
export const loadConfig = (L) => ({ manifestUrl: '', port: 8080, uiPort: 8079, openBrowser: true, ...readJson(L.config, {}) });

// ---------------------------------------------------------------- updates
export async function fetchManifest(url, timeoutMs = 8000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`Update check failed (HTTP ${res.status}).`);
  const m = await res.json(); if (!m.version || !m.url || !m.sha256) throw new Error('The update file is missing version, url or sha256.'); return m;
}
const allowedUrl = (u) => /^https:\/\//i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(u);
export async function checkForUpdate(L, cfg) {
  const cur = installedVersion(L); if (!cfg.manifestUrl) return { current: cur, configured: false, available: false };
  const m = await fetchManifest(cfg.manifestUrl); return { current: cur, configured: true, latest: m.version, notes: m.notes || '', manifest: m, available: compareVersions(m.version, cur) > 0 };
}
export async function downloadUpdate(manifest, log = () => {}) {
  const base = manifest._base ? new URL(manifest.url, manifest._base).href : manifest.url;
  if (!allowedUrl(base)) throw new Error('Updates must come from an https address.');
  log(`Downloading ${manifest.version}…`); const res = await fetch(base, { signal: AbortSignal.timeout(600000) });
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status}).`); const buf = Buffer.from(await res.arrayBuffer());
  if (sha256(buf) !== String(manifest.sha256).toLowerCase()) throw new Error('The download is damaged or was changed (checksum does not match). Nothing was installed.');
  log('Checksum OK.'); return buf;
}
// Replace <home>/app with the zip contents. data/ is never touched. On any problem the old app is put back.
export function applyUpdate(L, zipBuf, { force = false, log = () => {} } = {}) {
  if (!L.installed) throw new Error('This copy runs from the source folder, so it cannot update itself. Replace the folder instead.');
  const stage = join(L.home, '_update'), fresh = join(stage, 'app'), old = join(L.home, 'app.old');
  rmSync(stage, { recursive: true, force: true }); mkdirSync(fresh, { recursive: true });
  try {
    log('Unpacking…'); const n = extractZip(zipBuf, fresh);
    const pj = readJson(join(fresh, SERVER_REL, 'package.json'), null); if (!pj || !pj.version) throw new Error('This zip is not a Runetism game package.');
    const cur = installedVersion(L); log(`Installed ${cur}, update ${pj.version} (${n} files).`);
    if (!force && compareVersions(pj.version, cur) <= 0) throw new Error(`Version ${pj.version} is not newer than the installed ${cur}.`);
    if (!existsSync(join(fresh, SERVER_REL, 'node_modules', 'ws')) && existsSync(join(L.server, 'node_modules'))) { log('Keeping the installed libraries.'); cpSync(join(L.server, 'node_modules'), join(fresh, SERVER_REL, 'node_modules'), { recursive: true }); }
    rmSync(old, { recursive: true, force: true }); renameSync(L.app, old);
    try { renameSync(fresh, L.app); } catch (e) { renameSync(old, L.app); throw e; }
    log('Updated the game files. Your saves were not touched.');
    try { const nl = join(L.app, '05-Launcher'); if (existsSync(join(nl, 'launcher.mjs'))) { cpSync(nl, join(L.home, 'launcher'), { recursive: true, filter: (s) => !/[\\/]test([\\/]|$)/.test(s) }); log('Launcher refreshed (takes effect next start).'); } } catch (e) { log('Launcher refresh skipped: ' + e.message); }
    return { from: cur, to: pj.version };
  } finally { rmSync(stage, { recursive: true, force: true }); }
}
export function rollback(L) { const old = join(L.home, 'app.old'); if (!existsSync(old)) throw new Error('There is no older version to go back to.'); const bad = join(L.home, 'app.bad'); rmSync(bad, { recursive: true, force: true }); renameSync(L.app, bad); renameSync(old, L.app); rmSync(bad, { recursive: true, force: true }); }

// ---------------------------------------------------------------- the game server process
export class GameHost {
  constructor(L, cfg) { this.L = L; this.cfg = cfg; this.child = null; this.logLines = []; this.starting = false; }
  note(line) { for (const l of String(line).split(/\r?\n/)) if (l.trim()) { this.logLines.push(l); if (this.logLines.length > 300) this.logLines.shift(); } }
  get url() { return `http://localhost:${this.cfg.port}`; }
  async responds() { try { const r = await fetch(this.url, { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } }
  get ours() { return !!(this.child && this.child.exitCode === null); }
  async state() { return this.ours ? 'running' : (await this.responds()) ? 'external' : 'stopped'; }
  async ensureLibs() {
    if (existsSync(join(this.L.server, 'node_modules', 'ws'))) return;
    this.note('Installing the game libraries (one time, needs internet)…');
    const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: this.L.server, encoding: 'utf8', shell: process.platform === 'win32' });
    this.note((r.stdout || '') + (r.stderr || '')); if (r.status !== 0 || !existsSync(join(this.L.server, 'node_modules', 'ws'))) throw new Error('Could not install the game libraries. Check your internet connection.');
  }
  async start() {
    if (this.ours || await this.responds()) return; if (this.starting) return; this.starting = true;
    try {
      await this.ensureLibs();
      const env = { ...process.env, ...(existsSync(this.L.env) ? parseEnv(readFileSync(this.L.env, 'utf8')) : {}), PORT: String(this.cfg.port) };
      if (this.L.data) { mkdirSync(this.L.saves, { recursive: true }); env.SAVE_DIR = this.L.saves; }
      this.note(`Starting server on port ${this.cfg.port}…`);
      this.child = spawn(process.execPath, ['src/server.js'], { cwd: this.L.server, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true });
      this.child.stdout.on('data', (d) => this.note(d)); this.child.stderr.on('data', (d) => this.note(d));
      this.child.on('exit', (c) => this.note(`Server stopped (${c}).`));
      for (let i = 0; i < 60; i++) { if (await this.responds()) return; if (!this.ours) throw new Error('The server stopped right after starting. See the log.'); await sleep(250); }
      throw new Error('The server did not answer in time. See the log.');
    } finally { this.starting = false; }
  }
  async stop() {
    const c = this.child; if (!c || c.exitCode !== null) return;
    try { c.send('shutdown'); } catch { c.kill(); }
    for (let i = 0; i < 40 && c.exitCode === null; i++) await sleep(250);
    if (c.exitCode === null) c.kill();
  }
}
export function openUrl(url) {
  const p = process.platform; const [cmd, args] = p === 'win32' ? ['cmd', ['/c', 'start', '', url]] : p === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref(); } catch {}
}
function openFolder(dir) { const p = process.platform; try { spawn(p === 'win32' ? 'explorer' : p === 'darwin' ? 'open' : 'xdg-open', [dir], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {} }

// ---------------------------------------------------------------- the launcher window (a local web page)
export function createLauncher({ home = resolveHome(), uiPort, openBrowser, host } = {}) {
  let L = layout(home), cfg = loadConfig(L); const gh = host || new GameHost(L, cfg);
  const job = { busy: false, lines: [], error: null }; const say = (l) => { job.lines.push(l); if (job.lines.length > 60) job.lines.shift(); gh.note('[launcher] ' + l); };
  let upd = { checked: false, available: false, latest: null, notes: '', error: null, configured: !!cfg.manifestUrl, manifest: null };
  const refresh = async () => {
    cfg = loadConfig(L); gh.cfg = cfg; upd.configured = !!cfg.manifestUrl; if (!cfg.manifestUrl) return upd;
    try { const r = await checkForUpdate(L, cfg); upd = { ...upd, checked: true, available: r.available, latest: r.latest, notes: r.notes, error: null, manifest: r.manifest }; } catch (e) { upd = { ...upd, checked: true, error: e.message }; }
    return upd;
  };
  const doUpdate = async (zipBuf, force) => {
    if (job.busy) throw new Error('Already working on something.'); job.busy = true; job.error = null; job.lines = [];
    try {
      const wasRunning = gh.ours; if (wasRunning) { say('Stopping the server (saving players)…'); await gh.stop(); }
      if (!zipBuf) { if (!upd.manifest) throw new Error('No update to download.'); zipBuf = await downloadUpdate({ ...upd.manifest, _base: cfg.manifestUrl }, say); }
      const r = applyUpdate(L, zipBuf, { force, log: say }); L = layout(home); gh.L = L; say(`Done: ${r.from} → ${r.to}.`); upd.available = false;
      if (wasRunning) { say('Starting the server again…'); await gh.start(); }
    } catch (e) { job.error = e.message; say('Problem: ' + e.message); throw e; } finally { job.busy = false; }
  };
  const status = async () => ({ version: installedVersion(L), installed: L.installed, server: await gh.state(), url: gh.url, update: { configured: upd.configured, checked: upd.checked, available: upd.available, latest: upd.latest, notes: upd.notes, error: upd.error }, job: { busy: job.busy, lines: job.lines, error: job.error }, log: gh.logLines.slice(-80), canRollback: existsSync(join(L.home, 'app.old')), savesDir: L.saves });
  const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const page = readFileSync(join(HERE, 'ui', 'index.html'), 'utf8');
  const srv = createServer(async (req, res) => {
    try {
      // only this computer's own page may talk to us (blocks other websites and DNS tricks)
      const hostOk = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || ''); if (!hostOk) return json(res, 403, { error: 'forbidden' });
      if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page); }
      if (!req.url.startsWith('/api/')) return json(res, 404, { error: 'not found' });
      if (req.method === 'POST' && req.headers['x-launcher'] !== '1') return json(res, 403, { error: 'forbidden' });
      const route = `${req.method} ${req.url.split('?')[0]}`;
      if (route === 'GET /api/status') return json(res, 200, await status());
      if (route === 'POST /api/check') { await refresh(); return json(res, 200, await status()); }
      if (route === 'POST /api/play') { await gh.start(); if (cfg.openBrowser) openUrl(gh.url); return json(res, 200, await status()); }
      if (route === 'POST /api/stop') { await gh.stop(); return json(res, 200, await status()); }
      if (route === 'POST /api/update') { doUpdate(null, false).catch(() => {}); return json(res, 202, await status()); }
      if (route === 'POST /api/update-file') {
        const chunks = []; let n = 0; for await (const c of req) { n += c.length; if (n > 400e6) return json(res, 413, { error: 'too big' }); chunks.push(c); }
        doUpdate(Buffer.concat(chunks), req.url.includes('force=1')).catch(() => {}); return json(res, 202, await status());
      }
      if (route === 'POST /api/rollback') { if (gh.ours) await gh.stop(); rollback(L); L = layout(home); gh.L = L; say('Went back to the previous version.'); return json(res, 200, await status()); }
      if (route === 'POST /api/open-saves') { mkdirSync(L.saves, { recursive: true }); openFolder(L.saves); return json(res, 200, { ok: true }); }
      if (route === 'POST /api/quit') { json(res, 200, { ok: true }); await gh.stop(); setTimeout(() => process.exit(0), 100); return; }
      return json(res, 404, { error: 'not found' });
    } catch (e) { return json(res, 500, { error: e.message }); }
  });
  const listen = (p) => new Promise((ok, bad) => { srv.once('error', bad); srv.listen(p ?? cfg.uiPort, '127.0.0.1', () => ok(srv.address().port)); });
  return { srv, host: gh, listen, refresh, doUpdate, status, close: async () => { await gh.stop(); await new Promise((r) => srv.close(r)); } };
}

// ---------------------------------------------------------------- command line
async function main(argv) {
  const [cmd = 'ui', ...rest] = argv; const home = resolveHome(), L = layout(home), cfg = loadConfig(L);
  if (cmd === '--version' || cmd === 'version') return console.log(installedVersion(L));
  if (cmd === 'check') { const r = await checkForUpdate(L, cfg); console.log(!r.configured ? `Installed ${r.current}. No update address set in launcher.config.json.` : r.available ? `Update available: ${r.current} -> ${r.latest}\n${r.notes}` : `Up to date (${r.current}).`); return; }
  if (cmd === 'update') {
    const zi = rest.indexOf('--zip'); const force = rest.includes('--force'); let buf, mf;
    if (zi >= 0) buf = readFileSync(rest[zi + 1]); else { const r = await checkForUpdate(L, cfg); if (!r.configured) throw new Error('No update address set. Use: update --zip <file>'); if (!r.available && !force) return console.log(`Up to date (${r.current}).`); buf = await downloadUpdate({ ...r.manifest, _base: cfg.manifestUrl }, console.log); }
    const r = applyUpdate(L, buf, { force, log: console.log }); return console.log(`Updated ${r.from} -> ${r.to}.`);
  }
  if (cmd === 'play') { const gh = new GameHost(L, cfg); await gh.start(); openUrl(gh.url); console.log('Running. Press Ctrl+C to stop.'); process.on('SIGINT', async () => { await gh.stop(); process.exit(0); }); return; }
  // default: the launcher window. If one is already open, just show it.
  const l = createLauncher({ home }); let port;
  try { port = await l.listen(); } catch (e) { if (e.code === 'EADDRINUSE') { openUrl(`http://localhost:${cfg.uiPort}`); return; } throw e; }
  console.log(`Runetism launcher: http://localhost:${port}`); if (cfg.openBrowser) openUrl(`http://localhost:${port}`);
  l.refresh().catch(() => {});
  const bye = async () => { await l.host.stop(); process.exit(0); }; process.on('SIGINT', bye); process.on('SIGTERM', bye);
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2)).catch((e) => { console.error('Error: ' + e.message); process.exit(1); });
