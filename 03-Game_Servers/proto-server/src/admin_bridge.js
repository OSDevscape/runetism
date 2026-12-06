// Admin Dashboard bridge (0.84). The website / Android app cannot talk to the game server directly, so it talks to Supabase and this
// file (running inside the game server) picks the requests up every couple of seconds:
//   login   the dashboard sends a staff name + password; we check them against the game accounts, then store a session (token hash only)
//   cmd     a staff command typed in the Console or pressed in the Panel; it runs exactly like the in-game panel and the result is sent back
//   feeds   server log lines and chat messages are copied to admin_logs so the Logs / Communications tabs can show them
// Security: only accounts with the admin or mod role can log in; 5 wrong passwords lock that name for 10 minutes; passwords are wiped from
// the database the moment they are read; the browser only ever holds a random session token (valid 12 hours) that the database checks.
import crypto from 'node:crypto';
import { SLEEVES, BINDERS } from './tcg.js';

const PLAYER_MS = 2 * 3600_000, SESSION_MS = 12 * 3600_000, LOCK_FAILS = 5, LOCK_MS = 10 * 60_000, KEEP_ROWS = 3000;
export const hashToken = (t) => crypto.createHash('sha256').update(String(t), 'utf8').digest('hex');

export class AdminBridge {
  constructor({ cloud, admin, store, mod, logger, sessions, now = Date.now, pollMs = 2000, flushMs = 3000 }) {
    Object.assign(this, { cloud, admin, store, mod, logger, sessions, now, pollMs, flushMs }); this.fails = new Map(); this.pendingSessions = []; this.busy = false; this.timers = []; this.lastClean = 0;
  }
  get enabled() { return this.cloud && this.cloud.enabled; }
  start() { if (!this.enabled) return false; this.timers.push(setInterval(() => this.poll(), this.pollMs), setInterval(() => this.flush(), this.flushMs)); return true; }
  stop() { for (const t of this.timers) clearInterval(t); this.timers = []; }

  online() { return [...this.sessions.values()].map((s) => s.p.name).sort((a, b) => a.localeCompare(b)); }
  actorFor(name) { const canon = this.store.accounts[String(name).toLowerCase()]?.name; if (!canon) return null; const role = this.mod.roleOf(canon); return role === 'admin' || role === 'mod' ? { name: canon, role, via: 'dashboard' } : null; }

  // ---- one request ----
  login(row) {
    const name = String(row.admin_name || '').slice(0, 20), key = name.toLowerCase(), f = this.fails.get(key), t = this.now();
    if (f && f.until > t) return { ok: false, error: `Too many wrong tries. Wait ${Math.ceil((f.until - t) / 60000)} minute(s).` };
    const fail = (why) => { const n = ((this.fails.get(key) || {}).n || 0) + 1; this.fails.set(key, n >= LOCK_FAILS ? { n: 0, until: t + LOCK_MS } : { n, until: 0 }); this.logger && this.logger.warn(`Dashboard login failed for "${name}" (${why})`); return { ok: false, error: 'Wrong name or password, or that account is not staff.' }; };
    const canon = this.store.verify(name, String(row.secret || ''));
    if (!canon) return fail('bad password'); const actor = this.actorFor(canon); if (!actor) return fail('not staff');
    this.fails.delete(key); const token = crypto.randomBytes(32).toString('hex');
    this.pendingSessions.push({ token_hash: hashToken(token), name: actor.name, role: actor.role, expires_at: new Date(t + SESSION_MS).toISOString() });
    this.logger && this.logger.info(`Dashboard login: ${actor.name} [${actor.role}]`);
    return { ok: true, token, name: actor.name, role: actor.role, commands: this.admin.commandList(actor), online: this.online() };
  }
  // ---- players (0.85): the owner of a character can change their card sleeve and binder colour on the website ----
  tcgOf(canon) { const p = this.admin.live(canon); if (p && p.tcg) return p.tcg; const ch = this.store.loadChar(canon); return this.admin.game.normalizeTcg(ch && ch.tcg); }
  playerLogin(row) {
    const name = String(row.admin_name || '').slice(0, 20), key = 'p:' + name.toLowerCase(), f = this.fails.get(key), t = this.now();
    if (f && f.until > t) return { ok: false, error: `Too many wrong tries. Wait ${Math.ceil((f.until - t) / 60000)} minute(s).` };
    const canon = this.store.verify(name, String(row.secret || ''));
    if (!canon) { const n = ((f || {}).n || 0) + 1; this.fails.set(key, n >= LOCK_FAILS ? { n: 0, until: t + LOCK_MS } : { n, until: 0 }); this.logger && this.logger.warn(`Website card login failed for "${name}"`); return { ok: false, error: 'Wrong name or password.' }; }
    this.fails.delete(key); const token = crypto.randomBytes(32).toString('hex'), tcg = this.tcgOf(canon);
    this.pendingSessions.push({ token_hash: hashToken(token), name: canon, role: 'player', kind: 'player', expires_at: new Date(t + PLAYER_MS).toISOString() });
    return { ok: true, token, name: canon, own: tcg.own, sleeve: tcg.sleeve, binder: tcg.binder };
  }
  async playerSet(row) {
    const canon = this.store.accounts[String(row.admin_name).toLowerCase()]?.name; if (!canon) return { ok: false, error: 'No such account.' };
    const [kind, id] = String(row.line || '').split(':'), list = kind === 'sleeve' ? SLEEVES : kind === 'binder' ? BINDERS : null; if (!list || !list.some((x) => x.id === id)) return { ok: false, error: 'Unknown choice.' };
    let res = null, live = !!this.admin.live(canon);
    try {
      this.admin.editChar(canon, (c) => { const t = live ? c.tcg : (c.tcg = this.admin.game.normalizeTcg(c.tcg)); if (!(kind === 'sleeve' ? t.own.sleeves : t.own.binders).includes(id)) { res = { ok: false, error: 'You do not own that yet. Buy it in the game first.' }; return; } t[kind] = id; if (live) { c.tcgDirty = true; c.dirtySave = true; } res = { ok: true, sleeve: t.sleeve, binder: t.binder }; });
    } catch (e) { return { ok: false, error: e.message || 'Could not save.' }; }
    if (res && res.ok) { // the public website row follows straight away (the game would only refresh it the next time you play)
      try { const slug = canon.toLowerCase(), [pr] = (await this.cloud.rest('GET', `players?slug=eq.${slug}&select=tcg`)) || []; if (pr && pr.tcg) await this.cloud.rest('PATCH', `players?slug=eq.${slug}`, { tcg: { ...pr.tcg, [kind]: id } }); } catch { /* the next sync fixes it */ }
      this.logger && this.logger.info(`Website: ${canon} changed their card ${kind} to ${id}`);
    }
    return res || { ok: false, error: 'Could not save.' };
  }
  command(row) {
    const actor = this.actorFor(row.admin_name); if (!actor) return { ok: false, lines: ['That account is not staff any more.'], online: [] };
    return { ok: true, lines: this.admin.exec(actor, row.line), online: this.online() };
  }

  async poll() {
    if (this.busy) return; this.busy = true;
    try {
      this.pendingSessions = [];
      const rows = await this.cloud.rest('GET', 'admin_requests?status=eq.pending&order=created_at.asc&limit=20') || [];
      const out = []; for (const r of rows) out.push({ id: r.id, result: r.kind === 'login' ? this.login(r) : r.kind === 'cmd' ? this.command(r) : r.kind === 'plogin' ? this.playerLogin(r) : r.kind === 'pset' ? await this.playerSet(r) : { ok: false, error: 'bad request' } });
      if (this.pendingSessions.length) await this.cloud.post('admin_sessions', this.pendingSessions); // the session exists before the browser is told
      for (const o of out) await this.cloud.rest('PATCH', `admin_requests?id=eq.${o.id}`, { status: 'done', result: o.result, secret: null });
      if (this.now() - this.lastClean > 600_000) { this.lastClean = this.now(); await this.clean(); }
    } catch (e) { this.logger && this.logger.warn('Admin dashboard bridge: ' + (e && e.message ? e.message : e)); } finally { this.busy = false; }
  }
  async flush() {
    if (!this.logger) return; const rows = this.logger.drain(200); if (!rows.length) return;
    try { await this.cloud.post('admin_logs', rows); } catch (e) { this.logger.queue.unshift(...rows); if (/admin_logs/.test(String(e.message))) this.logger.queue.length = Math.min(this.logger.queue.length, 500); }
  }
  async clean() { // old requests (a password that was never picked up), dead sessions, very old log rows
    const iso = (ms) => new Date(this.now() - ms).toISOString();
    await this.cloud.rest('DELETE', `admin_requests?created_at=lt.${iso(300_000)}`); await this.cloud.rest('DELETE', `admin_sessions?expires_at=lt.${new Date(this.now()).toISOString()}`);
    for (const kind of ['log', 'chat']) { const top = await this.cloud.rest('GET', `admin_logs?kind=eq.${kind}&select=id&order=id.desc&limit=1&offset=${KEEP_ROWS}`); if (top && top[0]) await this.cloud.rest('DELETE', `admin_logs?kind=eq.${kind}&id=lte.${top[0].id}`); }
  }
}
