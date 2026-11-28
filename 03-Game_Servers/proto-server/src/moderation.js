import fs from 'node:fs';
import path from 'node:path';

const key = (n) => String(n).toLowerCase();

// Roles, bans/timeouts and mutes. Persisted to <saveDir>/moderation.json (atomic writes).
// Admin accounts come from server config (default: "Bender") - never from the client.
export class Moderation {
  constructor(dir, adminNames = ['Bender']) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'moderation.json');
    this.admins = new Set(adminNames.map(key));
    let d = {};
    try { d = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* first run */ }
    this.bans = d.bans || {}; this.mutes = d.mutes || {}; this.mods = d.mods || {}; this.god = d.god || {};
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ bans: this.bans, mutes: this.mutes, mods: this.mods, god: this.god }));
    fs.renameSync(tmp, this.file);
  }

  isAdminName(n) { return this.admins.has(key(n)); }
  roleOf(n) { return this.isAdminName(n) ? 'admin' : this.mods[key(n)] ? 'mod' : 'player'; }
  // God mode is kept with the account (survives log out, kicks and restarts) - set by an admin, never by the client.
  isGod(n) { return !!this.god[key(n)]; }
  setGod(n, on) { if (on) this.god[key(n)] = true; else delete this.god[key(n)]; this.save(); }
  setMod(n, on) {
    if (this.isAdminName(n)) return false;
    if (on) this.mods[key(n)] = true; else delete this.mods[key(n)];
    this.save(); return true;
  }

  // minutes === null -> permanent ban; otherwise a timeout that expires on its own.
  ban(n, by, reason, minutes = null, now = Date.now()) {
    this.bans[key(n)] = { name: n, by, reason: reason || '', at: now, until: minutes == null ? null : now + minutes * 60000 };
    this.save();
  }
  unban(n) { const had = !!this.bans[key(n)]; delete this.bans[key(n)]; if (had) this.save(); return had; }

  // Returns a human-readable refusal message, or null if the account may log in.
  loginBlock(n, now = Date.now()) {
    const b = this.bans[key(n)]; if (!b) return null;
    if (b.until != null && now >= b.until) { delete this.bans[key(n)]; this.save(); return null; }
    if (b.until == null) return `This account is banned${b.reason ? ': ' + b.reason : '.'}`;
    const mins = Math.max(1, Math.ceil((b.until - now) / 60000));
    return `You are timed out for ${mins} more minute${mins === 1 ? '' : 's'}${b.reason ? ': ' + b.reason : '.'}`;
  }

  mute(n, by, reason, minutes, now = Date.now()) { this.mutes[key(n)] = { until: now + minutes * 60000, by, reason: reason || '' }; this.save(); return this.mutes[key(n)].until; }
  unmute(n) { const had = !!this.mutes[key(n)]; delete this.mutes[key(n)]; if (had) this.save(); return had; }
  muteUntil(n, now = Date.now()) {
    const m = this.mutes[key(n)]; if (!m) return 0;
    if (now >= m.until) { delete this.mutes[key(n)]; this.save(); return 0; }
    return m.until;
  }
}
