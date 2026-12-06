// Server records (0.84). Everything is written to plain text files inside the project (proto-server/logs/, one file per day)
// and also queued for the Admin Dashboard on the website/app (via admin_bridge.js).
//   server-YYYY-MM-DD.log    what the server did: logins, logouts, errors, warnings, startup, everything printed to the console
//   chat-YYYY-MM-DD.log      every public chat message and every announcement
//   commands-YYYY-MM-DD.log  every staff command (from the game panel or the dashboard) and its result
import fs from 'node:fs';
import path from 'node:path';

const pad = (n) => String(n).padStart(2, '0');
export const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const stamp = (d) => `${dayOf(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const clean = (s, n = 400) => String(s ?? '').replace(/[\u0000-\u001f]+/g, ' ').slice(0, n);

export class Logger {
  constructor({ dir, now = () => new Date(), keepDays = 60, ring = 300 } = {}) {
    this.dir = dir; this.now = now; this.keepDays = keepDays; this.ring = ring; this.queue = []; this.recent = { log: [], chat: [] }; this.enabled = !!dir;
    if (this.enabled) { try { fs.mkdirSync(dir, { recursive: true }); this.prune(); } catch { this.enabled = false; } }
  }
  file(kind) { return path.join(this.dir, `${kind}-${dayOf(this.now())}.log`); }
  write(kind, line) { if (!this.enabled) return; try { fs.appendFileSync(this.file(kind), line + '\n'); } catch { /* a full disk must not stop the game */ } }
  push(kind, level, text, meta) {
    const row = { ts: this.now().toISOString(), kind: kind === 'chat' ? 'chat' : 'log', level, text: clean(text, 600), meta: meta || null };
    this.queue.push(row); if (this.queue.length > 2000) this.queue.splice(0, this.queue.length - 2000);
    const r = this.recent[row.kind]; r.push(row); if (r.length > this.ring) r.shift();
  }
  // ---- what happens ----
  info(msg) { this.server('INFO', msg); } warn(msg) { this.server('WARN', msg); } error(msg) { this.server('ERROR', msg); }
  server(level, msg) { const t = clean(msg, 600); this.write('server', `${stamp(this.now())} [${level}] ${t}`); this.push('log', level, t); }
  chat(e) { // public chat or an announcement
    const text = clean(e.text, 200), who = e.type === 'announce' ? 'ANNOUNCEMENT' : clean(e.from, 20), role = e.role && e.role !== 'player' ? ` [${e.role}]` : '';
    this.write('chat', `${stamp(this.now())} ${who}${role}: ${text}`); this.push('chat', e.type === 'announce' ? 'ANNOUNCE' : 'CHAT', `${who}${role}: ${text}`, { from: e.type === 'announce' ? null : who, role: e.role || null, announce: e.type === 'announce' });
  }
  command(actor, line, result, note) {
    const via = actor.via || 'game', t = `${actor.name} [${actor.role}] via ${via}: /${clean(line, 200)} -> ${result}${note ? ' (' + clean(note, 120) + ')' : ''}`;
    this.write('commands', `${stamp(this.now())} ${t}`); this.push('log', result === 'ok' ? 'ADMIN' : 'WARN', 'Command ' + t);
  }
  // console.log / warn / error also go to the server file (call once at startup)
  captureConsole(c = console) {
    for (const [fn, level] of [['log', 'INFO'], ['warn', 'WARN'], ['error', 'ERROR']]) {
      const orig = c[fn].bind(c); c[fn] = (...a) => { orig(...a); try { this.server(level, a.map((x) => (x instanceof Error ? x.stack || x.message : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); } catch { /* ignore */ } };
    }
  }
  drain(max = 200) { return this.queue.splice(0, max); }
  prune() {
    const cutoff = this.now().getTime() - this.keepDays * 86400000;
    for (const f of fs.readdirSync(this.dir)) { if (!/^(server|chat|commands)-\d{4}-\d\d-\d\d\.log$/.test(f)) continue; const p = path.join(this.dir, f); try { if (fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p); } catch { /* ignore */ } }
  }
}
