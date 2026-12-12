import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { loadData } from './data.js';
import { CloudSync } from './sync.js';
import { PushWorker } from './push.js';
import { levelForXp } from './xp.js';
import { buildWorld } from './world.js';
import { Game } from './game.js';
import { FileStore } from './store.js';
import { Moderation } from './moderation.js';
import { Admin } from './admin.js';
import { Logger } from './logger.js';
import { AdminBridge } from './admin_bridge.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.resolve(HERE, '../../../02-Game_Client/web-prototype');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// adminNames: accounts that are admins (default "Bender", or ADMIN_NAMES=Name1,Name2). Their accounts can only be
// CREATED from the host machine (loopback), so nobody else can claim the name on a shared server.
export function createServer({ port = 8080, dataDir, saveDir = path.resolve(HERE, '../saves'), rng, tickMs, adminNames, treatAllAsRemote = false, clock, cloudSync, logDir, bridgeMs } = {}) {
  const data = loadData(dataDir);
  const world = buildWorld(data);
  const store = new FileStore(saveDir);
  const game = new Game(data, world, {
    rng, clock,
    community: store.loadDoc('community'),
    directory: { get: (n) => store.loadChar(n), search: (q, limit) => store.searchNames(q, limit) }, // player lookup reads saved characters here
    onCommunity: (comm, entry) => { store.saveDoc('community', { v: 2, items: comm.items }); store.appendLog('community', entry); }, // shared chest: persisted on every change + audit trail
  });
  const mod = new Moderation(saveDir, adminNames || (process.env.ADMIN_NAMES ? process.env.ADMIN_NAMES.split(',').map((s) => s.trim()).filter(Boolean) : ['Bender']));
  const logger = new Logger({ dir: logDir || null }); // log files are only written when a folder is given (the real server passes ./logs)
  const sessions = new Map(); // lower-case name -> { ws, p }
  const info = game.staticInfo();

  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    let rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
    const file = path.resolve(CLIENT_DIR, rel);
    if (!file.startsWith(CLIENT_DIR + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ server, maxPayload: 4096 });

  const cloud = cloudSync || CloudSync.fromEnv(); // online database mirror; does nothing unless SUPABASE_URL + SUPABASE_SERVICE_KEY are set
  const saveNow = (key, final = false) => {
    const s = sessions.get(key);
    if (s) { const data = game.serialize(s.p); store.saveChar(s.p.name, data); s.p.dirtySave = false; cloud.player(game, s.p, data, final); }
  };
  // Disconnect a player (saves first). The close code/reason is shown to them by the client.
  const kickKey = (key, code, reason) => {
    const s = sessions.get(key); if (!s) return false;
    saveNow(key, true); game.removePlayer(s.p); sessions.delete(key);
    try { s.ws.close(code, String(reason).slice(0, 100)); } catch { /* already closing */ }
    return true;
  };
  const admin = new Admin({ game, store, mod, sessions, kickKey, dir: saveDir, logger });
  game.onEvent = (e) => logger.chat(e); // public chat + announcements go to chat-DATE.log and the dashboard
  const bridge = new AdminBridge({ cloud, admin, store, mod, logger, sessions, ...(bridgeMs ? { pollMs: bridgeMs, flushMs: bridgeMs } : {}) });

  wss.on('connection', (ws, req) => {
    const isLocal = !treatAllAsRemote && LOOPBACK.has(req.socket.remoteAddress);
    let session = null, key = null, viaToken = null;
    let budget = 30, lastRefill = Date.now(); // simple per-connection message rate limit
    const send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };

    ws.on('message', (raw) => {
      const now = Date.now();
      budget = Math.min(30, budget + ((now - lastRefill) / 1000) * 20); lastRefill = now;
      if (--budget < 0) return; // drop excess
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (!m || typeof m.type !== 'string') return;

      if (!session) {
        if (m.type !== 'login') return;
        let name;
        if (m.create) {
          if (mod.isAdminName(String(m.name)) && !isLocal) return send({ type: 'loginError', error: 'That name is reserved.' });
          const r = store.register(m.name, m.password);
          if (!r.ok) return send({ type: 'loginError', error: r.error });
          name = r.name;
        } else if (typeof m.token === 'string' && m.password === undefined) { // saved login ("Remember me")
          name = store.verifyToken(m.name, m.token);
          if (!name) return send({ type: 'loginError', error: 'Your saved login has expired. Please enter your password.', forget: true });
          viaToken = m.token;
        } else {
          name = store.verify(m.name, m.password);
          if (!name) return send({ type: 'loginError', error: 'Wrong name or password.' });
        }
        const block = mod.loginBlock(name);
        if (block) return send({ type: 'loginError', error: block });
        key = name.toLowerCase();
        const existing = sessions.get(key);
        if (existing) { // session lease: one live session per character
          saveNow(key, true); game.removePlayer(existing.p); existing.ws.close(4000, 'Logged in elsewhere'); sessions.delete(key);
        }
        const saved = store.loadChar(name) || game.newCharacter(name, true);
        const p = game.addPlayer(saved, send); logger.info(`Login: ${name}${m.create ? ' (new account)' : ''}${existing ? ' (replaced an older session)' : ''}`);
        p.role = mod.roleOf(name); p.mutedUntil = mod.muteUntil(name); p.god = mod.isGod(name);
        session = { ws, p }; sessions.set(key, session);
        store.saveChar(name, game.serialize(p));
        send({ type: 'welcome', you: p.id, info, role: p.role, needsLook: p.look === null, token: m.remember === true && !viaToken ? store.issueToken(name) : undefined });
        session.token = viaToken || null;
        return;
      }
      if (m.type === 'forget') { // "Log out": revoke the saved login this device used
        if (typeof m.token === 'string') store.revokeToken(session.p.name, m.token);
        return;
      }
      if (m.type === 'admin') { // staff commands: permission comes from the server-side role, never from the message
        if (typeof m.line !== 'string') return;
        send({ type: 'adminResult', lines: admin.exec(session.p, m.line) });
        return;
      }
      game.handle(session.p, m);
    });

    ws.on('close', () => {
      if (session && sessions.get(key) === session) {
        saveNow(key, true); game.removePlayer(session.p); sessions.delete(key); logger.info(`Logout: ${session.p.name}`);
      }
    });
  });

  const tickTimer = setInterval(() => game.tick(), tickMs ?? data.config.tickMs);
  const saveTimer = setInterval(() => { for (const [k, s] of sessions) if (s.p.dirtySave) saveNow(k); }, data.config.autosaveSeconds * 1000);

  return new Promise((resolve) => {
    server.listen(port, () => {
      const actual = server.address().port; bridge.start(); logger.info(`Server started on port ${actual}`);
      resolve({
        port: actual, game, store, sessions, mod, admin, cloud, logger, bridge,
        close: () => new Promise((r) => {
          clearInterval(tickTimer); clearInterval(saveTimer); bridge.stop();
          for (const k of [...sessions.keys()]) saveNow(k, true);
          for (const c of wss.clients) c.terminate();
          wss.close(() => server.close(() => r()));
        }),
      });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of [path.resolve(HERE, '../.env'), path.resolve(process.cwd(), '.env')]) { try { process.loadEnvFile(f); console.log('Loaded settings from ' + f); break; } catch { /* no .env here */ } } // plain "npm start" now finds .env too (values already set win)
  const port = Number(process.env.PORT) || 8080;
  process.on('uncaughtException', (e) => { console.error('CRASH (uncaught):', e); }); process.on('unhandledRejection', (e) => { console.error('Unhandled promise problem:', e); });
  const logDir = process.env.LOG_DIR || path.resolve(HERE, '../logs');
  const s = await createServer({ port, saveDir: process.env.SAVE_DIR || undefined, logDir }); s.logger.captureConsole(); // everything printed here is also kept in logs/server-DATE.log
  console.log('Log files are kept in: ' + logDir);
  console.log(`Runetism server running: http://localhost:${s.port}`);
  console.log(s.cloud.enabled ? 'Online database (Supabase) sync: ON' : 'Online database (Supabase) sync: off (local save files only)');
  const push = PushWorker.fromEnv(process.env, { levelOf: (xp) => levelForXp(s.game.xpTable, xp), skillName: (id) => (s.game.data.skills[id] || {}).name || id });
  if (push.enabled) { push.start(Number(process.env.PUSH_EVERY_MS) || 300000); console.log('Phone push notifications (Firebase): ON'); } else console.log('Phone push notifications: off (needs the online database AND FCM_SERVICE_ACCOUNT_FILE; see 14-Website/README.md)');
  s.cloud.selfTest().then((r) => console.log('Online database check: ' + (r.ok ? 'OK, ' : 'PROBLEM: ') + r.msg));
  for (const n of s.mod.admins) {
    if (!s.store.accounts[n]) console.log(`Admin account "${n}" does not exist yet: open http://localhost:${s.port} ON THIS COMPUTER and click "Create account" with that name.`);
  }
  const stop = async () => { await s.close(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  process.on('message', (m) => { if (m === 'shutdown') stop(); }); // the launcher asks politely (works on Windows, where signals do not)
}
