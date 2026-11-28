// The Adventurers' Guild: daily / weekly / monthly jobs everybody sees the same, Fame (reputation) levels, and the hidden shop perk.
import { mulberry32 } from './world.js';
const DAY = 86400000;
export const PERIODS = ['daily', 'weekly', 'monthly'];
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// Period key and end time (UTC). Weeks start on Monday.
export function periodInfo(period, now) {
  const d = Math.floor(now / DAY);
  if (period === 'daily') return { key: `d${d}`, ends: (d + 1) * DAY };
  if (period === 'weekly') { const w = Math.floor((d + 3) / 7); return { key: `w${w}`, ends: (w * 7 + 7 - 3) * DAY }; }
  const dt = new Date(now); return { key: `m${dt.getUTCFullYear()}-${dt.getUTCMonth() + 1}`, ends: Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1) };
}
// The jobs of a period. Decided by the period key and what the player can do (ok.kill / ok.bring say which targets are fair for them),
// so a beginner is never asked for a monster or a material far above their level.
export function genTasks(cfg, items, monsters, period, key, ok = null) {
  const rng = mulberry32(hash(`${period}:${key}`)), pick = (a) => a[Math.floor(rng() * a.length)], used = new Set(), out = [];
  const fair = (kind, id) => !ok || ok[kind](id);
  cfg.slots[period].forEach(([kind, tier], i) => {
    let pool = cfg[kind][tier].filter((id) => !used.has(id) && fair(kind, id));
    if (!pool.length) for (let t = tier - 1; t >= 1 && !pool.length; t--) pool = cfg[kind][t].filter((id) => !used.has(id) && fair(kind, id)); // too weak for this tier: use an easier one
    if (!pool.length) pool = Object.values(cfg[kind]).flat().filter((id) => !used.has(id) && fair(kind, id));
    if (!pool.length) pool = cfg[kind][1].slice(0, 1);
    const target = pick(pool); used.add(target);
    const [lo, hi] = cfg.count[period][kind][tier], need = lo + Math.floor(rng() * (hi - lo + 1));
    out.push({ id: `${period}${i}`, kind, tier, target, need, marks: Math.round(cfg.marksBase[period] * tier * (0.9 + rng() * 0.2) / 10) * 10, rep: cfg.repBase[period] * tier, name: kind === 'kill' ? monsters[target].name : items[target].name });
  });
  return out;
}
// Start (UTC) of the period before the one that ends at `ends`, as a key: used for streaks.
export function prevKey(period, now) { const pi = periodInfo(period, now); const len = period === 'daily' ? DAY : period === 'weekly' ? 7 * DAY : null; const start = len ? pi.ends - len : Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1); return periodInfo(period, start - 1).key; }
// Ranks: rank = Fame level. Returns { n, title, tier, tierName, design }.
export const rankOf = (R, level) => { const r = R.ranks[Math.max(0, Math.min(R.ranks.length, level) - 1)]; const t = R.tiers.find((x) => x.id === r.tier); return { ...r, tierName: t.name }; };
// Fame level from xp: level L needs xpCoef * (L-1)^2.
export const repLevel = (cfg, xp) => { let L = 1; while (L < cfg.rep.maxLevel && xp >= cfg.rep.xpCoef * L * L) L++; return L; };
export const repNeed = (cfg, L) => (L >= cfg.rep.maxLevel ? null : cfg.rep.xpCoef * L * L);
// The hidden perk: shops sell cheaper and pay more with every Fame level (never touches High Alchemy).
export const perk = (cfg, xp) => { const L = repLevel(cfg, xp), f = (L - 1) * cfg.rep.perLevel; return { buy: 1 - f, sell: 1 + f }; };
