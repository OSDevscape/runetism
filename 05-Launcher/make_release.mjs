#!/usr/bin/env node
// Builds a release: Runetism-vX.Y.Z.zip (with the "ws" library bundled, so players only need Node) + latest.json (the update manifest).
//   node make_release.mjs [--out ./release] [--base-url https://example.com/runetism/]
// Upload BOTH files to the same web folder, then put the address of latest.json in launcher.config.json -> manifestUrl.
import { readdirSync, readFileSync, writeFileSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateRawSync, crc32 } from 'node:zlib';
import { join, relative, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIR = new Set(['.git', 'saves', '_update', 'release', 'android', '__pycache__', '.venv']);
const SKIP_FILE = new Set(['.env']);

export function walk(dir, base = dir, out = []) {
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n), st = statSync(p), rel = relative(base, p).split(sep).join('/');
    if (st.isDirectory()) { if (SKIP_DIR.has(n)) continue; if (n === 'node_modules' && !/proto-server[\\/]node_modules$/.test(p)) continue; walk(p, base, out); }
    else if (!SKIP_FILE.has(n) && !n.endsWith('.zip')) out.push({ rel, path: p });
  }
  return out;
}
const dosTime = (d) => ({ t: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), d: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() });
// minimal zip writer: [{ name, data: Buffer }] -> Buffer
export function makeZip(files, date = new Date()) {
  const parts = [], central = []; let off = 0; const { t, d } = dosTime(date);
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8'), raw = f.data, comp = raw.length > 64 ? deflateRawSync(raw, { level: 9 }) : raw, method = comp === raw ? 0 : 8, crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(method, 8); h.writeUInt16LE(t, 10); h.writeUInt16LE(d, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    parts.push(h, name, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(method, 10); c.writeUInt16LE(t, 12); c.writeUInt16LE(d, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, name); off += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
export function buildRelease({ root = ROOT, outDir = join(root, 'release'), baseUrl = '' } = {}) {
  const ver = JSON.parse(readFileSync(join(root, '03-Game_Servers/proto-server/package.json'), 'utf8')).version;
  const server = join(root, '03-Game_Servers/proto-server'), ws = join(server, 'node_modules/ws');
  if (!existsSync(join(ws, 'package.json'))) throw new Error('Run "npm install" in 03-Game_Servers/proto-server first (the "ws" library gets bundled).');
  const files = []; for (const f of walk(root)) {
    if (f.rel.startsWith('14-Website/node_modules/') || f.rel.startsWith('release/')) continue;
    if (f.rel.startsWith('03-Game_Servers/proto-server/node_modules/') && !f.rel.startsWith('03-Game_Servers/proto-server/node_modules/ws/')) continue;
    files.push({ name: 'Runetism/' + f.rel, data: readFileSync(f.path) });
  }
  const zip = makeZip(files), name = `Runetism-v${ver}.zip`; mkdirSync(outDir, { recursive: true }); writeFileSync(join(outDir, name), zip);
  let notes = ''; const fp = join(root, `01-Documentation/FEATURES_${ver}.md`), f2 = join(root, `01-Documentation/FEATURES_${ver.replace(/\.0$/, '')}.md`);
  for (const f of [fp, f2]) if (existsSync(f)) { notes = readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).slice(0, 3).join(' ').replace(/[*`]/g, '').slice(0, 400); break; }
  const manifest = { version: ver, url: (baseUrl && !baseUrl.endsWith('/') ? baseUrl + '/' : baseUrl) + name, sha256: createHash('sha256').update(zip).digest('hex'), size: zip.length, date: new Date().toISOString().slice(0, 10), notes };
  writeFileSync(join(outDir, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n'); return { name, manifest, outDir, files: files.length };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const r = buildRelease({ outDir: resolve(arg('--out', join(ROOT, 'release'))), baseUrl: arg('--base-url', '') });
  console.log(`Built ${r.name} (${r.files} files, ${(r.manifest.size / 1048576).toFixed(1)} MB) and latest.json in ${r.outDir}\nsha256 ${r.manifest.sha256}`);
  if (!arg('--base-url')) console.log('Tip: pass --base-url https://your-host/folder/ so latest.json holds the full download address (a relative one also works if latest.json sits next to the zip).');
}
