// Quest helper: tracks your quests and shows the next task. Read-only: it only shows what the server already sends (me.quests).
//  - Dock panel: one row per quest (just the title). Click a row to open the quest: its steps, with a tick box "Show info box".
//  - Opening a quest turns its floating info box on; the tick box switches it on or off. The box ignores the mouse (click-through).
import { registerPlugin } from './plugins.js?v=11';

let A = null; // the plugin api, handed over by the framework (the box list below must stay the SAME array every time)
const BOXES = [{
  id: 'quest', label: 'Quest box',
  show: () => !!A && quests(A).some((q) => q.state !== 2 && tracked(A, q.id)),
  render(el, api) { const q = quests(api).find((x) => x.state !== 2 && tracked(api, x.id)), modal = [...document.querySelectorAll('.modal')].some((m) => m.style.display === 'block'); if (!q || modal) { el.style.display = 'none'; return; } el.style.display = ''; put(el, boxHtml(api, q)); },
}];
const open = new Set(); // quest groups the player opened
let sel = null, sig = ''; // the quest open in the dock panel

// one entry per quest, in order. Each needs the one before it.
const stepsOf = (cfg, npcs, q) => (cfg.kind === 'story' ? cfg.stages.map((x) => ({ id: x.id, text: x.text })) : cfg.kind === 'bring' ? cfg.steps.map((x) => ({ id: x.npc, text: x.text })) : cfg.npcs.map((id) => ({ id, text: 'Meet ' + ((npcs.find((n) => n.id === id) || {}).name || id) })));
function quests(api) {
  const views = api.S.me.quests, defs = api.S.info && api.S.info.quests; if (!views || !defs) return [];
  const list = Object.values(defs), npcs = api.S.info.npcs;
  return list.map((cfg) => {
    const q = views.find((v) => v.id === cfg.id); if (!q) return null; const met = new Set(q.met), steps = stepsOf(cfg, npcs, q).map((x) => ({ ...x, done: met.has(x.id) }));
    const pre = cfg.requires && list.find((x) => x.id === cfg.requires), first = cfg.giver.split(' ')[0];
    const next = q.locked ? `Finish ${pre ? pre.name : 'the quest before'} first.` : q.state === 0 ? `Talk to ${cfg.giver} to start.` : q.state === 2 ? 'Done!' : cfg.kind === 'story' ? q.step + where(api, q) : q.ready ? `Go back to ${first}.` : (steps.find((n) => !n.done) || {}).text;
    return { id: cfg.id, name: cfg.name, giver: cfg.giver, color: cfg.color, state: q.state, locked: q.locked, next, steps, got: q.met.length, total: q.total, reward: cfg.reward.replace('{gold}', cfg.gold).replace('{points}', cfg.points), what: cfg.kind === 'bring' ? 'Done' : 'Met' };
  }).filter(Boolean);
}
// for a find step: which way to walk and how far (read from where you stand now)
function where(api, q) {
  const sp = api.S.questSpots && api.S.questSpots().find((s) => s.id === q.id), me = api.S.myId && api.S.players && api.S.players.get(api.S.myId); if (!sp || !me) return '';
  const dx = sp.x - me.mesh.position.x, dz = sp.y - me.mesh.position.z, d = Math.round(Math.hypot(dx, dz)); if (d < 4) return ' You are close!';
  const a = Math.atan2(-dz, dx) * 180 / Math.PI, names = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];
  return ` Go ${names[Math.round(((a + 360) % 360) / 45) % 8]}, about ${d} steps${sp.round || sp.sq ? ' to ' + sp.label : ''}.`;
}
const label = (q) => (q.locked ? 'Locked' : q.state === 0 ? 'Not started' : q.state === 1 ? 'In progress' : 'Complete');
const tracked = (api, id) => !!(api.data.get('track', {}) || {})[id];
const setTracked = (api, id, on) => { api.data.set('track', { ...(api.data.get('track', {}) || {}), [id]: !!on }); };
function boxHtml(api, q) {
  const esc = api.host.esc, list = q.state === 1 ? q.steps.map((n) => `<div class="ijob ${n.done ? 'done' : ''}">${n.done ? '☑' : '☐'} ${esc(n.text)}</div>`).join('') : '';
  return `<div class="ovh">📜 ${esc(q.name)} <small>${label(q)}</small></div><div class="ovr"><span>Next</span><b>${esc(q.next)}</b></div>${q.state === 1 ? `<div class="ovr"><span>${q.what}</span><b>${q.got} / ${q.total}</b></div>` : ''}${list}`;
}
const put = (el, h, fn) => { if (el._h === h) return; el._h = h; el.innerHTML = h; if (fn) fn(el); };

registerPlugin({
  id: 'quests', name: 'Quest helper', tagline: 'Tracks your quests and shows the next task', order: 4, defaultEnabled: true,
  icon: (c, a) => { a.poly(c, [[5, 3], [19, 3], [19, 21], [5, 21]], '#d9c9a0'); c.fillStyle = '#6a4a22'; for (const y of [7, 11, 15]) c.fillRect(8, y, 8, 2); },
  settings: [],
  onWelcome() { sel = null; },
  onMessage(m, api) { if (m.type === 'quest') api.refresh(); },
  onState(api) { const now = (api.S.me.quests || []).map((q) => q.state + ':' + q.met.length + ':' + ((q.stage && q.stage.kills) || 0) + (q.locked ? 'L' : '') + (q.state === 1 && q.stage ? where(api, q).replace(/about \d+/, m => 'about ' + Math.round(+m.slice(6) / 10) * 10) : '')).join('|'); if (now !== sig) { sig = now; api.refresh(); } },
  panel: {
    live: true,
    render(el, api) {
      const esc = api.host.esc, l = quests(api); if (!l.length) { put(el, '<div class="pmute">Loading your quests…</div>'); return; }
      const q = sel && l.find((x) => x.id === sel);
      if (!q) { // the list: a single row per quest, just the title
        const groups = []; for (const x of l) { let g = groups.find((y) => y.who === x.giver); if (!g) groups.push((g = { who: x.giver, list: [] })); g.list.push(x); }
        put(el, `<div class="qlist">${groups.map((g, gi) => { const done = g.list.filter((x) => x.state === 2).length, live = g.list.some((x) => x.state === 1), key = g.who; return `<details class="qgrp" data-g="${esc(key)}" ${gi === 0 || live || open.has(key) ? 'open' : ''}><summary>${g.list[0].color ? `<i class="qdot" style="background:${g.list[0].color}"></i>` : ''}${esc(g.who)} <small>${done}/${g.list.length}${live ? ' ●' : ''}</small></summary>${g.list.map((x) => `<button class="qrow2" data-q="${x.id}">${esc(x.name)}${x.state === 2 ? ' ✔' : x.locked ? ' 🔒' : ''}</button>`).join('')}</details>`; }).join('')}</div>`, (e) => { e.querySelectorAll('details').forEach((d) => (d.ontoggle = () => { if (d.open) open.add(d.dataset.g); else open.delete(d.dataset.g); })); e.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { sel = b.dataset.q; setTracked(api, sel, true); api.refresh(); })); });
        return;
      }
      const steps = q.steps.map((n) => `<div class="ijob ${n.done ? 'done' : ''}">${n.done ? '☑' : '☐'} ${esc(n.text)}</div>`).join('');
      put(el, `<button class="pbtn" data-back="1">◀ Quests</button><div class="card ibox"><div class="ovh">📜 ${esc(q.name)} <small>${label(q)}</small></div>
        <div class="ovr"><span>Next</span><b>${esc(q.next)}</b></div>${steps}<div class="pmute">Reward: ${esc(q.reward)}</div>
        <label class="prow"><input type="checkbox" data-track="1" ${tracked(api, q.id) ? 'checked' : ''}> <span>Show info box on screen</span></label></div>`, (e) => {
        e.querySelector('[data-back]').onclick = () => { sel = null; api.refresh(); };
        e.querySelector('[data-track]').onchange = (ev) => { setTracked(api, q.id, ev.target.checked); api.refresh(); };
      });
    },
  },
  // the floating box: shown for a tracked quest that is not finished; hidden while a game window is open so it never covers a close button
  overlay: (api) => { A = api; return BOXES; },
});
