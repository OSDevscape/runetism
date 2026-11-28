// Shared by the Skills XP and Infoboxes plugins: what you gained in each skill this session, which skills are pinned to the screen,
// and the one design of "skill box" (a single skill: Gained, Per hour, Actions left).
import { skillIcon } from './skillicons.js?v=3';

export const SK = {}; // per skill, this session: { xp, actions, items, last (xp of the last action), t0, at, item }
export const PIN = new Set(); // skills pinned to the screen (until log out)
export const ALL_ON = { showXp: true, showRate: true, showActions: true };
let lastEv = null;
export const resetSkills = () => { for (const k of Object.keys(SK)) delete SK[k]; PIN.clear(); lastEv = null; };
const nf = (n) => Math.round(n).toLocaleString('en-US');
const nf1 = (n) => (Math.round(n * 10) / 10).toLocaleString('en-US');
export const lvlOf = (t, xp) => { let lo = 1, hi = t.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= xp) lo = m; else hi = m - 1; } return lo; };
export const bar = (p, c = '#c9913f') => `<div class="ibar"><i style="width:${Math.max(0, Math.min(100, p))}%;background:${c}"></i></div>`;

// Both plugins call this with every game event; the same event is only counted once.
export function track(ev, api) {
  if (ev === lastEv) return; lastEv = ev; if (ev.to && ev.to !== api.S.myId) return;
  const mk = (s) => (SK[s] ||= { xp: 0, actions: 0, items: 0, last: 0, t0: Date.now(), at: 0, item: '' });
  if (ev.type === 'xp') { const r = mk(ev.skill); r.xp += ev.amount; r.actions++; r.last = ev.amount; r.at = Date.now(); }
  else if ((ev.type === 'gathered' || ev.type === 'crafted') && ev.skill) { const r = mk(ev.skill); r.items += ev.qty || 1; r.item = ((api.S.info.defs.items[ev.item] || {}).name) || ''; }
}
// The skill you are training right now (XP in the last 45 s, or being crafted). Pinned skills are skipped: they already have their own box.
export function activeSkill(api, want, skipPinned) {
  const tk = api.S.me.tk, now = Date.now(); let best = null;
  for (const [id, r] of Object.entries(SK)) { if (want && !want.includes(id)) continue; if (skipPinned && PIN.has(id)) continue; if (now - r.at < 45000 && (!best || r.at > SK[best].at)) best = id; }
  if (tk && tk.skill && SK[tk.skill] && (!want || want.includes(tk.skill)) && !(skipPinned && PIN.has(tk.skill))) best = tk.skill;
  return best;
}
export function skillHtml(api, id, st) {
  if (!id) return ''; const S = api.S, info = S.info, r = SK[id] || { xp: 0, actions: 0, items: 0, last: 0, t0: Date.now(), item: '' };
  const def = info.defs.skills[id] || { name: id }, xp = S.me.skills[id] || 0, L = lvlOf(info.xpTable, xp), esc = api.host.esc;
  const hrs = Math.max(60000, Date.now() - r.t0) / 3600000, next = L >= 99 ? 0 : info.xpTable[L + 1] - xp;
  const acts = L >= 99 || !r.last ? '–' : nf(Math.ceil(next / r.last));
  const pct = L >= 99 ? 100 : ((xp - info.xpTable[L]) / (info.xpTable[L + 1] - info.xpTable[L])) * 100;
  const rows = [];
  if (st.showXp) rows.push(['Gained', nf1(r.xp)]);
  if (st.showRate) rows.push(['Per hour', nf(r.xp / hrs)]);
  if (st.showActions) rows.push(['Actions left', acts]);
  return `<div class="ovh"><img src="${skillIcon(id)}" width="16" height="16" style="image-rendering:pixelated;vertical-align:-3px"> ${esc(def.name)} <small>Lv ${L}</small></div>${rows.map(([a, b]) => `<div class="ovr"><span>${a}</span><b>${b}</b></div>`).join('')}${bar(pct)}`;
}
