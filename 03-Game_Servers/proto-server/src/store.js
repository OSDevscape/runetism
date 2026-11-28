import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const NAME_RE = /^[A-Za-z0-9]{3,12}$/;

// File-backed account + character store (prototype; production uses PostgreSQL per ADR-0003).
// Writes are atomic (tmp + rename). Passwords are scrypt-hashed with a per-account salt; never stored in plaintext.
export class FileStore {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(path.join(dir, 'characters'), { recursive: true });
    this.accountsFile = path.join(dir, 'accounts.json');
    this.accounts = fs.existsSync(this.accountsFile) ? JSON.parse(fs.readFileSync(this.accountsFile, 'utf8')) : {};
  }

  static validName(n) { return typeof n === 'string' && NAME_RE.test(n); }

  atomicWrite(file, obj) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj));
    fs.renameSync(tmp, file);
  }

  hash(pw, salt) { return crypto.scryptSync(pw, salt, 32).toString('hex'); }

  register(name, pw) {
    if (!FileStore.validName(name)) return { ok: false, error: 'Name must be 3-12 letters/numbers.' };
    if (typeof pw !== 'string' || pw.length < 6 || pw.length > 64) return { ok: false, error: 'Password must be 6-64 characters.' };
    const key = name.toLowerCase();
    if (this.accounts[key]) return { ok: false, error: 'That name is taken.' };
    const salt = crypto.randomBytes(16).toString('hex');
    this.accounts[key] = { name, salt, hash: this.hash(pw, salt) };
    this.atomicWrite(this.accountsFile, this.accounts);
    return { ok: true, name };
  }

  verify(name, pw) {
    if (typeof name !== 'string' || typeof pw !== 'string') return null;
    const a = this.accounts[name.toLowerCase()];
    if (!a) return null;
    const h = Buffer.from(this.hash(pw, a.salt), 'hex');
    const exp = Buffer.from(a.hash, 'hex');
    return crypto.timingSafeEqual(h, exp) ? a.name : null;
  }

  // "Remember me": a random token per device. Only its SHA-256 is stored (never the password), it expires after 30 days,
  // at most 5 devices are kept per account, and the client can revoke its own token (log out).
  tokenHash(t) { return crypto.createHash('sha256').update(String(t)).digest('hex'); }
  issueToken(name, now = Date.now()) {
    const a = this.accounts[name.toLowerCase()]; if (!a) return null;
    const token = crypto.randomBytes(32).toString('hex');
    a.tokens = (a.tokens || []).filter((x) => x.exp > now).slice(-4); a.tokens.push({ h: this.tokenHash(token), exp: now + 30 * 86400000 });
    this.atomicWrite(this.accountsFile, this.accounts); return token;
  }
  verifyToken(name, token, now = Date.now()) {
    if (typeof name !== 'string' || typeof token !== 'string' || token.length !== 64) return null;
    const a = this.accounts[name.toLowerCase()]; if (!a || !a.tokens) return null;
    const h = Buffer.from(this.tokenHash(token), 'hex');
    return a.tokens.some((x) => x.exp > now && crypto.timingSafeEqual(h, Buffer.from(x.h, 'hex'))) ? a.name : null;
  }
  revokeToken(name, token) {
    const a = this.accounts[String(name).toLowerCase()]; if (!a || !a.tokens) return;
    const h = this.tokenHash(token); const before = a.tokens.length; a.tokens = a.tokens.filter((x) => x.h !== h);
    if (a.tokens.length !== before) this.atomicWrite(this.accountsFile, this.accounts);
  }

  // Small shared documents (community chest etc.)
  loadDoc(name) { const f = path.join(this.dir, name + '.json'); try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
  saveDoc(name, obj) { this.atomicWrite(path.join(this.dir, name + '.json'), obj); }
  appendLog(name, obj) { try { fs.appendFileSync(path.join(this.dir, name + '.log'), JSON.stringify(obj) + '\n'); } catch { /* logging must never break gameplay */ } }

  // Names starting with a prefix (case-insensitive), for player search.
  searchNames(prefix, limit = 8) { const q = String(prefix).toLowerCase(); return Object.values(this.accounts).map((a) => a.name).filter((n) => n.toLowerCase().startsWith(q)).sort().slice(0, limit); }

  charFile(name) { return path.join(this.dir, 'characters', name.toLowerCase() + '.json'); }
  loadChar(name) { const f = this.charFile(name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }
  saveChar(name, data) { this.atomicWrite(this.charFile(name), data); }
}
