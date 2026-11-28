// Phone push notifications. A small job inside the game server: every few minutes it looks at the online database and sends a
// Firebase Cloud Messaging (FCM) notification to phones when
//   - a player they follow gains a level, or
//   - somebody passes them on the total-XP leaderboard.
// Phones register themselves in the `push_devices` table (website/app, Account page). It does nothing unless BOTH the database
// (SUPABASE_URL + SUPABASE_SERVICE_KEY) and Firebase (FCM_SERVICE_ACCOUNT_FILE, the JSON key from your Firebase project) are set up.
// No extra packages: the Google sign-in token is made with Node's own crypto.
import crypto from 'node:crypto';
import fs from 'node:fs';

// ---- what is news? (pure; the website uses the same rules) ----
export function levelNews(prev, now, name, skillName) {
  const out = []; if (!prev) return out;
  for (const [sk, lv] of Object.entries(now)) if (prev[sk] != null && lv > prev[sk]) out.push(`${name} reached level ${lv} ${skillName(sk)}!`);
  return out;
}
export function passedNews(prevBoard, nowBoard, me, nameOf) {
  if (!prevBoard || !me) return [];
  const was = prevBoard.indexOf(me), is = nowBoard.indexOf(me); if (was < 0) return [];
  const below = new Set(prevBoard.slice(was + 1)), out = [], limit = is < 0 ? nowBoard.length : is;
  for (let i = 0; i < limit; i++) if (below.has(nowBoard[i])) out.push(`${nameOf(nowBoard[i])} passed you on the leaderboard${is >= 0 ? ` (you are now #${is + 1})` : ''}!`);
  return out;
}

const b64u = (b) => Buffer.from(b).toString('base64url');
export class FcmSender {
  constructor({ account, fetchFn = globalThis.fetch, now = Date.now, timeoutMs = 10000 }) { this.acct = account; this.fetchFn = fetchFn; this.now = now; this.timeoutMs = timeoutMs; this.tok = null; this.exp = 0; }
  async accessToken() {
    if (this.tok && this.now() < this.exp - 60_000) return this.tok;
    const iat = Math.floor(this.now() / 1000), claim = { iss: this.acct.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 };
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64u(JSON.stringify(claim));
    const sig = crypto.createSign('RSA-SHA256').update(head).sign(this.acct.private_key, 'base64url');
    const r = await this.fetchFn('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(this.timeoutMs), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + sig });
    if (!r.ok) throw new Error('Google sign-in for push failed: HTTP ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 160));
    const j = await r.json(); this.tok = j.access_token; this.exp = this.now() + (Number(j.expires_in) || 3600) * 1000; return this.tok;
  }
  // 'ok', or 'gone' when the phone's token is no longer valid (app removed): the caller then forgets the device
  async send(token, title, body) {
    const at = await this.accessToken();
    const r = await this.fetchFn(`https://fcm.googleapis.com/v1/projects/${this.acct.project_id}/messages:send`, { method: 'POST', signal: AbortSignal.timeout(this.timeoutMs), headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: { token, notification: { title, body }, android: { priority: 'HIGH' } } }) });
    if (r.ok) return 'ok';
    const txt = await r.text().catch(() => '');
    if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(txt)) return 'gone';
    throw new Error('FCM send failed: HTTP ' + r.status + ' ' + txt.slice(0, 160));
  }
}

export class PushWorker {
  constructor({ url, key, fcm, levelOf, skillName = (s) => s, fetchFn = globalThis.fetch, log = console, timeoutMs = 10000, maxPerDevice = 4 } = {}) {
    this.url = String(url || '').replace(/\/+$/, ''); this.key = key; this.fcm = fcm; this.levelOf = levelOf; this.skillName = skillName; this.fetchFn = fetchFn; this.log = log; this.timeoutMs = timeoutMs; this.maxPerDevice = maxPerDevice; this.timer = null; this.running = false; this.lastWarn = 0;
  }
  static fromEnv(env = process.env, deps = {}) {
    let account = null;
    try { const raw = env.FCM_SERVICE_ACCOUNT_JSON || (env.FCM_SERVICE_ACCOUNT_FILE ? fs.readFileSync(env.FCM_SERVICE_ACCOUNT_FILE, 'utf8') : ''); if (raw) account = JSON.parse(raw); } catch (e) { (deps.log || console).warn('[push] could not read the Firebase key: ' + e.message); }
    const ok = account && account.client_email && account.private_key && account.project_id;
    return new PushWorker({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, fcm: ok ? new FcmSender({ account, fetchFn: deps.fetchFn }) : null, ...deps });
  }
  get enabled() { return !!(this.url && this.key && this.fcm); }
  hdr(extra = {}) { return { apikey: this.key, ...(this.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + this.key } : {}), ...extra }; }
  async get(path) { const r = await this.fetchFn(`${this.url}/rest/v1/${path}`, { signal: AbortSignal.timeout(this.timeoutMs), headers: this.hdr() }); if (!r.ok) throw new Error(`${path.split('?')[0]}: HTTP ${r.status}`); return r.json(); }
  async write(method, path, body) { const r = await this.fetchFn(`${this.url}/rest/v1/${path}`, { method, signal: AbortSignal.timeout(this.timeoutMs), headers: this.hdr({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: body ? JSON.stringify(body) : undefined }); if (!r.ok) throw new Error(`${path.split('?')[0]}: HTTP ${r.status}`); }

  // one pass. Returns how many notifications were sent.
  async tick() {
    if (!this.enabled || this.running) return 0; this.running = true; let sent = 0;
    try {
      const devices = await this.get('push_devices?select=token,slug,follows,state&limit=5000'); if (!devices.length) return 0;
      const follows = [...new Set(devices.flatMap((d) => d.follows || []))], wantBoard = devices.some((d) => d.slug);
      const q = (a) => a.map(encodeURIComponent).join(',');
      const people = follows.length ? await this.get(`players?public=eq.true&slug=in.(${q(follows)})&select=slug,name&limit=5000`) : [];
      const pub = new Map(people.map((p) => [p.slug, p.name]));
      const skills = pub.size ? await this.get(`player_skills?player=in.(${q([...pub.keys()])})&select=player,skill,xp&limit=50000`) : [];
      const levels = {}; for (const r of skills) (levels[r.player] ||= {})[r.skill] = this.levelOf(Number(r.xp));
      let board = null, names = {};
      if (wantBoard) { const rows = await this.get('players?public=eq.true&select=slug,name,total_xp&order=total_xp.desc&limit=100'); board = rows.map((r) => r.slug); names = Object.fromEntries(rows.map((r) => [r.slug, r.name])); }
      for (const d of devices) {
        const prev = d.state || {}, state = { lv: {}, board: board && d.slug ? board : undefined }, news = [];
        for (const f of d.follows || []) { if (!levels[f]) { if (prev.lv && prev.lv[f]) state.lv[f] = prev.lv[f]; continue; } state.lv[f] = levels[f]; news.push(...levelNews(prev.lv && prev.lv[f], levels[f], pub.get(f), this.skillName)); }
        if (d.slug && board) news.push(...passedNews(prev.board, board, d.slug, (s) => names[s] || s));
        let gone = false;
        const list = news.length > this.maxPerDevice ? [...news.slice(0, this.maxPerDevice - 1), `...and ${news.length - this.maxPerDevice + 1} more.`] : news;
        for (const text of list) { try { const r = await this.fcm.send(d.token, 'Runetism', text); if (r === 'gone') { gone = true; break; } sent++; } catch (e) { this.warn(e); } }
        try { if (gone) await this.write('DELETE', `push_devices?token=eq.${encodeURIComponent(d.token)}`); else await this.write('PATCH', `push_devices?token=eq.${encodeURIComponent(d.token)}`, { state }); } catch (e) { this.warn(e); }
      }
    } catch (e) { this.warn(e); } finally { this.running = false; }
    return sent;
  }
  start(everyMs = 300_000) { if (!this.enabled || this.timer) return; this.timer = setInterval(() => this.tick(), everyMs); this.timer.unref && this.timer.unref(); setTimeout(() => this.tick(), 5000).unref?.(); }
  stop() { clearInterval(this.timer); this.timer = null; }
  warn(e) { const t = Date.now(); if (t - this.lastWarn > 60_000) { this.lastWarn = t; this.log.warn('[push] ' + (e && e.message ? e.message : e) + ' (will retry later; the game is unaffected)'); } }
}
