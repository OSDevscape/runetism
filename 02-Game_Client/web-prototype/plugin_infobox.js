// Infoboxes (inspired by RuneLite's info boxes): small floating boxes you can drag anywhere.
//  - Skill box: shows the skill you are training right now: Gained, Per hour, Actions left,
//    
//  - Action timer box: its own box with the ticks (1 tick = 0.6 s) until the current action finishes (chopping, mining, fishing, cooking, smithing, fletching...).
//  - Slayer box: your monster, the starting amount and how many are left.
//  - Adventurers' Guild box: daily / weekly / monthly jobs in tabs, with progress and time left.
// Everything is read from what the server already sends; nothing here can change the game.
import { registerPlugin } from './plugins.js?v=11';
import { SK, resetSkills, track, activeSkill, skillHtml, bar } from './skillbox.js?v=1';

let G = null, gAt = 0, tab = 'daily'; // guild data from the server (message `guildInfo`)
const nf = (n) => Math.round(n).toLocaleString('en-US');
const left = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
// the box follows the skill you are training, unless that skill is pinned (then its own box already shows it)
const autoHtml = (api) => { const st = api.settings.all(), id = activeSkill(api, st.skills, true); return id ? skillHtml(api, id, st) : ''; };
// the action timer: its own box, ticks (1 tick = 0.6 s) until the current action finishes
function timerHtml(api) {
  const st = api.settings.all(), tk = api.S.me.tk; if (!tk) return '';
  // making things in a batch: count the whole batch (every item still to make), not one item at a time
  const batch = tk.k === 'craft' && tk.n > 0, t = tk.left + 1 + (batch ? (tk.n - 1) * ((tk.of || 2) + 1) : 0), sk = tk.skill && api.S.info.defs.skills[tk.skill];
  const rows = [[batch ? 'All done in' : 'Next action', st.tickUnit === 'sec' ? `${(t * 0.6).toFixed(1)} s` : `${t} tick${t === 1 ? '' : 's'}`]];
  if (tk.k === 'craft') rows.push(['Left to make', nf(tk.n)]);
  return `<div class="ovh">⏱ Action timer${sk ? ` <small>${api.host.esc(sk.name)}</small>` : ''}</div>${rows.map(([a, b]) => `<div class="ovr"><span>${a}</span><b>${b}</b></div>`).join('')}`;
}
const skillPanelHtml = (api) => { const st = api.settings.all(), id = activeSkill(api, st.skills, false); return id ? skillHtml(api, id, st) : ''; };

function slayerHtml(api) {
  const sl = api.S.me.slayer, t = sl && sl.task, esc = api.host.esc;
  if (!t) return '<div class="pmute">No Slayer job right now. Ask the Slayer master for one.</div>';
  const done = t.total - t.left, fs = t.floors || [], fl = fs.length ? fs.join(', ') : 'Outside';
  return `<div class="ovh">⚔ Slayer</div><div class="ovr"><span>Monster</span><b>${esc(t.name)}</b></div><div class="ovr"><span>Started with</span><b>${nf(t.total)}</b></div><div class="ovr"><span>Left</span><b>${nf(t.left)}</b></div><div class="ovr"><span>Dungeon floor</span><b>${fl}</b></div><div class="ovr"><span>You are on</span><b>${api.S.myFloor ? 'Floor ' + api.S.myFloor : 'Outside'}</b></div>${bar((done / t.total) * 100, '#b58cff')}<div class="ovr"><small>Streak ${sl.streak || 0}</small><small>Points ${nf(sl.points || 0)}</small></div>`;
}
function guildHtml(api, ovl) {
  const esc = api.host.esc;
  if (!G) return '<div class="pmute">Loading your jobs…</div>';
  const now = Date.now() + (G.off || 0), P = G.periods.find((x) => x.id === tab) || G.periods[0];
  const tabs = G.periods.map((x) => { const d = x.tasks.filter((t) => t.done).length; return `<button class="ibtn ${x.id === P.id ? 'on' : ''}" data-tab="${x.id}">${x.id[0].toUpperCase() + x.id.slice(1)} ${d}/${x.tasks.length}</button>`; }).join('');
  const jobs = P.tasks.length ? P.tasks.map((t) => { const have = Math.min(t.need, t.have || 0); return `<div class="ijob ${t.done ? 'done' : ''}"><div class="ovr"><span>${t.done ? '✔ ' : ''}${esc(t.name)}</span><b>${have}/${t.need}</b></div>${bar((have / t.need) * 100, t.done ? '#4cd04c' : '#4aa3ff')}</div>`; }).join('') : '<div class="pmute">No jobs yet.</div>';
  return `<div class="ovh">🧭 Adventurers' Guild</div><div class="itabs">${tabs}</div>${jobs}<div class="ovr"><small>Resets in ${left(P.ends - now)}</small><small>Fame ${nf(G.xp)}</small></div>`;
}
const ask = (api) => { if (Date.now() - gAt > 8000) { gAt = Date.now(); api.send({ type: 'guildInfo' }); } };
function bind(el, api) { el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; api.refresh(); })); }
const put = (el, html, api) => { if (el._h === html) return; el._h = html; el.innerHTML = html; bind(el, api); };

registerPlugin({
  id: 'infobox', name: 'Infoboxes', tagline: 'Floating boxes for skills, Slayer and guild jobs', order: 5, defaultEnabled: true,
  icon: (c, a) => { a.poly(c, [[3, 4], [21, 4], [21, 16], [12, 16], [8, 21], [8, 16], [3, 16]], '#3a6ea8'); c.fillStyle = '#fff'; c.fillRect(11, 7, 2, 2); c.fillRect(11, 10, 2, 4); },
  settings: [
    { key: 'ovSkill', label: 'Show the current-skill box (follows what you train)', type: 'bool', default: true },
    { key: 'ovTimer', label: 'Show the action timer box (ticks until cooking, smithing, chopping... finishes)', type: 'bool', default: true },
    { key: 'tickUnit', label: 'Show the timer as', type: 'select', default: 'ticks', options: [['ticks', 'Ticks (0.6 s each)'], ['sec', 'Seconds']] },
    { key: 'ovSlayer', label: 'Show the Slayer box (while on a job)', type: 'bool', default: true },
    { key: 'ovGuild', label: 'Show the Guild jobs box (while on a job)', type: 'bool', default: true },
    { type: 'group', label: 'Skill box settings', settings: [
      { key: 'skills', label: 'Skills to show', type: 'skills', default: null },
      { key: 'showXp', label: 'Gained', type: 'bool', default: true },
      { key: 'showRate', label: 'Per hour', type: 'bool', default: true },
      { key: 'showActions', label: 'Actions left', type: 'bool', default: true }] },
  ],
  onWelcome(api) { resetSkills(); G = null; gAt = 0; ask(api); },
  onMessage(m, api) { if (m.type === 'guildInfo') { G = { ...m, off: (m.now || Date.now()) - Date.now() }; api.refresh(); } },
  onEvent(ev, api) {
    track(ev, api);
    if (ev.to && ev.to !== api.S.myId) return;
    if (ev.type === 'kill' || ev.type === 'guildJob') { gAt = 0; if (api.settings.get('ovGuild')) ask(api); }
  },
  onState(api) {
    const st = api.settings.all(), tk = api.S.me.tk;
    if (st.ovGuild) ask(api);
    if (tk && st.ovTimer) api.refresh(); // the counter moves every 0.6 s
  },
  panel: {
    live: true,
    render(el, api) {
      const st = api.settings.all();
      const box = (title, html) => `<div class="card ibox"><div class="pmute">${title}</div>${html}</div>`;
      const sk = skillPanelHtml(api) || '<div class="pmute">Train a skill and its numbers show up here.</div>';
      put(el, `<div class="pmute">Switch the floating boxes on in ⚙. Drag a box to move it.</div>${box('Skill', sk)}${box('Slayer', slayerHtml(api))}${box("Adventurers' Guild", guildHtml(api))}`, api);
      ask(api);
    },
  },
  overlay: [
    { id: 'skill', label: 'Current skill box', setting: 'ovSkill', render(el, api) { const h = autoHtml(api); if (!h) { el.style.display = 'none'; return; } el.style.display = ''; put(el, h, api); } },
    { id: 'timer', label: 'Action timer box', setting: 'ovTimer', render(el, api) { const h = timerHtml(api); if (!h) { el.style.display = 'none'; return; } el.style.display = ''; put(el, h, api); } },
    { id: 'slayer', label: 'Slayer box', setting: 'ovSlayer', render(el, api) { const on = !!(api.S.me.slayer && api.S.me.slayer.task); el.style.display = on ? '' : 'none'; if (on) put(el, slayerHtml(api), api); } },
    { id: 'guild', label: 'Guild jobs box', setting: 'ovGuild', render(el, api) { const on = !!(G && G.periods.some((x) => x.tasks.some((t) => !t.done))); el.style.display = on ? '' : 'none'; if (on) put(el, guildHtml(api, true), api); } },
  ],
});
