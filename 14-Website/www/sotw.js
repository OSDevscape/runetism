// Skill of the Week on the website: the home-page card (top 3, tap for top 10), the winner banner, the Competition page.
// The week's skill is worked out from the date (competition.js, the same code the game uses). Scores come from the comp_scores table.
import { weekInfo } from './competition.js?v=1';
import { skillIcon } from './skillicons.js?v=1';

export const thisWeek = (data, ms = Date.now()) => weekInfo(ms, data.competition, data.skills.map((s) => s.id));
export const skillName = (data, id) => (data.skills.find((s) => s.id === id) || {}).name || id;
export function span(ms) { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h ${m}m ${s % 60}s` : `${h}h ${m}m ${s % 60}s`; }
export const scores = (api, week, limit) => api(`comp_scores?week=eq.${week}&gained=gt.0&order=gained.desc,name.asc&limit=${limit}&select=slug,name,gained`);
// the most recent finished week that had a winner (stays up until the next winner is chosen)
export async function lastWinner(api, week) { const r = await api(`comp_scores?week=lt.${week}&gained=gt.0&order=week.desc,gained.desc,name.asc&limit=1&select=week,slug,name,skill,gained`); return r[0] || null; }
export async function winners(api, week, n = 8) { const r = await api(`comp_scores?week=lt.${week}&gained=gt.0&order=week.desc,gained.desc,name.asc&limit=200&select=week,slug,name,skill,gained`); const seen = new Set(), out = []; for (const x of r) if (!seen.has(x.week)) { seen.add(x.week); out.push(x); if (out.length >= n) break; } return out; }

let ticking = false; // counts down every [data-end] on the page; the timer stays idle when there is none
export function startTicker() { if (ticking) return; ticking = true; setInterval(() => { for (const e of document.querySelectorAll('[data-end]')) e.textContent = span(+e.dataset.end - Date.now()); }, 1000); }
const put = (id, h) => { const e = document.getElementById(id); if (e) e.innerHTML = h; }; // the page may have changed while the scores were loading
const MEDAL = ['🥇', '🥈', '🥉'];
const link = (esc, p) => `<a href="#/p/${esc(p.slug)}">${esc(p.name)}</a>`;
const iconOf = (id, n = 36) => `<span class="sico" style="width:${n}px;height:${n}px;background-image:url(${skillIcon(id)})"></span>`;

// the board: rows = [{slug,name,gained}], shown = how many to list
export const board = (c, rows, shown) => rows.length ? `<table class="sotwt">${rows.slice(0, shown).map((p, i) => `<tr><td class="n">${MEDAL[i] || i + 1}</td><td>${link(c.esc, p)}</td><td class="n">+${c.nf(p.gained)} XP</td></tr>`).join('')}</table>` : '<p class="muted">Nobody has gained XP in this skill yet. Be the first!</p>';

// the home-page section: title + top 3; tap it to drop down the top 10
export async function sotwCard(el, c) {
  if (!el) return;
  const wk = thisWeek(c.data);
  if (!wk.on) { el.innerHTML = `<div class="card"><h2>Skill of the Week</h2><p class="muted">The first week starts ${new Date(wk.opensAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}.</p></div>`; return; }
  let rows = [], bad = false, open = false; try { rows = await scores(c.api, wk.week, 10); } catch { bad = true; }
  const draw = () => {
    el.innerHTML = `<div class="card sotw" role="button" tabindex="0" aria-expanded="${open}"><div class="sotwh">${iconOf(wk.skill, 40)}<div><h2>Skill of the Week: ${c.esc(skillName(c.data, wk.skill))}</h2><div class="muted">Ends in <b data-end="${wk.endsAt}">${span(wk.endsAt - Date.now())}</b> · ${open ? 'tap to close' : 'tap for the top 10'}</div></div><span class="chev">${open ? '▴' : '▾'}</span></div>${bad ? '<p class="muted">Scores are not available yet.</p>' : board(c, rows, open ? 10 : 3)}</div>`;
    const card = el.firstElementChild, flip = (e) => { if (e.target.closest('a')) return; open = !open; draw(); };
    card.onclick = flip; card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(e); } };
  };
  draw(); startTicker();
}
// the banner at the very top of the home page: last week's champion
export async function sotwBanner(el, c) {
  if (!el) return;
  const wk = thisWeek(c.data); if (!wk.on) return;
  try { const w = await lastWinner(c.api, wk.week); if (!w) return; el.innerHTML = `<div class="sotwban">🏆 <span><b>Skill of the Week champion:</b> ${link(c.esc, w)} <span class="muted">+${c.nf(w.gained)} ${c.esc(skillName(c.data, w.skill))} XP</span></span></div>`; } catch {}
}
// the Competition page (More > Competition)
export async function sotwPage(c) {
  const wk = thisWeek(c.data);
  if (!wk.on) { c.app.innerHTML = `<div class="card"><h2>Competition</h2><p class="muted">The first Skill of the Week starts ${new Date(wk.opensAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}.</p></div>`; return; }
  c.app.innerHTML = `<div class="card"><div class="sotwh">${iconOf(wk.skill, 48)}<div><h2>Skill of the Week: ${c.esc(skillName(c.data, wk.skill))}</h2><div class="muted">Ends Sunday 11:59 pm UTC · in <b data-end="${wk.endsAt}">${span(wk.endsAt - Date.now())}</b></div></div></div><div id="sotwTop"><span class="muted">Loading…</span></div></div>
  <div class="card"><h2>Past champions</h2><div id="sotwPast"><span class="muted">Loading…</span></div></div>
  <div class="card"><p class="muted">Everyone is in! Train this week's skill in the game. The player who gains the most XP in it wins. <a href="#/wiki">How it works: Wiki › Competitions</a></p></div>`;
  startTicker();
  scores(c.api, wk.week, 10).then((r) => { put('sotwTop', board(c, r, 10)); }).catch(() => { put('sotwTop', '<p class="muted">Scores are not available yet.</p>'); });
  winners(c.api, wk.week).then((r) => { put('sotwPast', r.length ? `<table class="sotwt">${r.map((w) => `<tr><td>${iconOf(w.skill, 22)}</td><td>${c.esc(skillName(c.data, w.skill))}</td><td>${link(c.esc, w)}</td><td class="n">+${c.nf(w.gained)} XP</td></tr>`).join('')}</table>` : '<p class="muted">No champions yet. The first one is chosen when this week ends.</p>'); }).catch(() => { put('sotwPast', '<p class="muted">Not available yet.</p>'); });
}
