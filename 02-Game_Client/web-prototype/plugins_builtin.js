// The three built-in Runetism plugins. Each one is only a registerPlugin() call that reads existing game state
// (the player's `me` data, the item/skill definitions, and server profile replies); none of them owns any game rules.
// To add another plugin: copy one of these, change the id/icon/render, and import it from client.js. See 01-Documentation/PLUGINS.md.
import { registerPlugin } from './plugins.js?v=11';
import { rankIcon } from './rankicons.js?v=1';
import { PIN, ALL_ON, resetSkills, track, skillHtml } from './skillbox.js?v=1';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const dur = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const ago = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); if (s < 90) return 'just now'; if (s < 5400) return Math.round(s / 60) + ' min ago'; if (s < 129600) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' days ago'; };

// ---------------------------------------------------------------------------------------------------- Player Lookup
registerPlugin({
  id: 'lookup', name: 'Player Lookup', tagline: 'Find players and see how they are doing', order: 1,
  icon: (c, a) => { a.circ(c, 10, 10, 6.5, '#3a3326'); a.circ(c, 10, 10, 4.2, '#9fd6ff'); c.save(); c.translate(15, 15); c.rotate(Math.PI / 4); c.fillStyle = a.WOOD; c.fillRect(0, -1.5, 9, 3); c.strokeStyle = a.OUT; c.strokeRect(0, -1.5, 9, 3); c.restore(); a.circ(c, 10, 10, 6.5, 'rgba(0,0,0,0)'); },
  settings: [{ key: 'public', label: 'Let others see my profile', type: 'bool', default: true, onChange: (v, api) => api.send({ type: 'privacy', profile: !!v }) }],
  onWelcome(api) { api.send({ type: 'privacy', profile: !!api.settings.get('public') }); LK.res = null; LK.names = []; },
  onMessage(m, api) {
    if (m.type === 'lookup') { LK.res = m; api.refresh(); } else if (m.type === 'lookupNames') { LK.names = m.names; paintNames(api); }
  },
  panel: {
    render(el, api) {
      const me = api.S.name;
      if (!el.querySelector('.lk')) {
        el.innerHTML = `<div class="lk"><div class="prow"><input class="pin" placeholder="Player name" maxlength="12" autocomplete="off"><button class="pbtn go">Look up</button></div><div class="pmute">Type a name, or tap a suggestion.</div><div class="lknames"></div><button class="pbtn mine">View my own profile</button><div class="lkres"></div></div>`;
        const inp = el.querySelector('.pin'); const go = (n) => { n = (n || inp.value).trim(); if (!n) return; api.send({ type: 'lookup', name: n }); };
        el.querySelector('.go').onclick = () => go(); el.querySelector('.mine').onclick = () => go(me);
        inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }; inp.onkeyup = (e) => e.stopPropagation();
        let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { const q = inp.value.trim(); if (/^[A-Za-z0-9]{1,12}$/.test(q)) api.send({ type: 'lookupSearch', q }); else { LK.names = []; paintNames(api); } }, 250); };
        el.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) { el.querySelector('.pin').value = b.dataset.pick; go(b.dataset.pick); } });
      }
      paintNames(api); paintResult(el, api);
    },
  },
});
const LK = { names: [], res: null, tab: 'ach', open: {} };
function paintNames(api) {
  const el = document.querySelector('.pplug[data-plugin="lookup"] .lknames'); if (!el) return;
  const esc = api.host.esc; const names = (LK.names = LK.names || []);
  el.innerHTML = names.map((n) => `<button class="pchip" data-pick="${esc(n.name)}"><i class="dot ${n.online ? 'on' : ''}"></i>${esc(n.name)}</button>`).join('');
}
function paintResult(el, api) {
  const box = el.querySelector('.lkres'), res = LK.res, esc = api.host.esc; if (!box) return;
  if (!res) { box.innerHTML = ''; return; }
  if (!res.found) { box.innerHTML = `<div class="pmute">No player called "${esc(res.q)}" was found.</div>`; return; }
  if (res.hidden) { box.innerHTML = `<div class="card"><b>${esc(res.name)}</b> <span class="st ${res.online ? 'on' : ''}">${res.online ? 'Online' : 'Offline'}</span><div class="pmute">This player keeps their profile private.</div></div>`; return; }
  const p = res.profile, av = api.host.drawAvatar(p);
  const sk = p.skills.map((s) => `<div class="lksk"><span>${esc(s.name)}</span><b>${s.level}</b><small>${fmt(s.xp)} xp</small></div>`).join('');
  const ach = p.achievements.list.map((a) => `<li class="${a.done ? 'done' : ''}" title="${esc(a.desc)}">${a.done ? '★' : '☆'} ${esc(a.name)}${a.at ? ` <small>${new Date(a.at).toLocaleDateString()}</small>` : ''}</li>`).join('');
  const hrs = p.playMs / 3600000, since = p.created ? new Date(p.created).toLocaleDateString() : '?';
  const mon = p.monsters.map((m) => `<div class="lkm"><span>${esc(m.name)}</span><b>${fmt(m.kc)}</b><small>${m.pb ? m.pb + 's' : '-'}</small><small>${m.last_kill ? ago(Date.now() - m.last_kill) : '-'}</small></div>`).join('');
  const R = api.S.info.ranks, gd = p.guild, rk = R && gd ? R.ranks[Math.min(R.ranks.length, Math.max(1, gd.rank)) - 1] : null, tn = rk ? R.tiers.find((t) => t.id === rk.tier).name : '';
  const gst = gd ? ['daily', 'weekly', 'monthly'].map((k) => { const x = gd.stats[k] || { done: 0, streak: 0 }; return `<div class="lkm"><span>${k[0].toUpperCase() + k.slice(1)} jobs</span><b>${x.done}</b><small>streak ${x.streak}</small><small></small></div>`; }).join('') : '';
  const guildBox = rk ? `<div class="lkrank"><img src="${rankIcon(rk.n)}" width="44" height="44" alt=""><div><b>${esc(rk.title)}</b><div><small>Rank ${rk.n} · ${esc(tn)} tier · Fame ${fmt(gd.xp)}</small></div></div></div>` : '';
  const q = p.quests.total ? `${p.quests.done} / ${p.quests.total}` : 'No quests in the game yet';
  const allPets = [...(api.S.info.pets || []), ...(api.S.info.monsterPets || [])], petIds = p.pets || [];
  const qs = p.quests.list || [], qbody = `<div class="pmute">Quests ${p.quests.done} / ${p.quests.total}${p.quests.points != null ? ' · ' + p.quests.points + ' Quest points' : ''}</div>` + (qs.length ? qs.map((x) => `<div class="lkm"><span>${esc(x.name)}</span><b>${x.state === 2 ? '✔' : '✗'}</b><small>${x.state === 2 ? 'Complete' : x.state === 1 ? 'In progress' : 'Not started'}</small><small></small></div>`).join('') : '<div class="pmute">No quests in the game yet.</div>');
  const abody = `<div class="lkm"><span>Name</span><b>${esc(p.name)}</b><small></small><small></small></div><div class="lkm"><span>Playing since</span><b>${since}</b><small></small><small></small></div><div class="lkm"><span>Time played</span><b>${hrs < 1 ? Math.round(p.playMs / 60000) + ' min' : hrs.toFixed(1) + ' h'}</b><small></small><small></small></div><div class="lkm"><span>Sessions</span><b>${p.sessions || 1}</b><small></small><small></small></div><div class="lkm"><span>Total level</span><b>${p.totalLevel}</b><small></small><small></small></div><div class="lkm"><span>Total XP</span><b>${fmt(p.totalXp)}</b><small></small><small></small></div><div class="lkm"><span>Monsters discovered</span><b>${p.monsters.length}</b><small></small><small></small></div>`;
  box.innerHTML = `<div class="card"><div class="lkhead"><img class="avatar" src="${av}" alt=""><div><b class="nm">${esc(p.name)}</b>${rk ? `<div class="lkrk"><img src="${rankIcon(rk.n)}" width="20" height="20" alt=""> <b>${esc(rk.title)}</b> <small>${esc(tn)}</small></div>` : ''}<div><span class="st ${p.online ? 'on' : ''}">${p.online ? 'Online' : 'Offline'}</span>${!p.online && p.lastSeen ? `<small> seen ${ago(Date.now() - p.lastSeen)}</small>` : ''}</div></div></div>
    <div class="lkstats"><div><small>Combat level</small><b>${p.combat}</b></div><div><small>Total level</small><b>${p.totalLevel}</b></div><div><small>Total XP</small><b>${fmt(p.totalXp)}</b></div></div>
    <div class="lkmore"><div><small>Slayer tasks done</small> <b>${p.slayer.done}</b> <small>streak</small> <b>${p.slayer.streak}</b></div><div><small>Quests</small> <b>${q}</b></div><div><small>Bones buried</small> <b>${p.bonesBuried || 0}</b></div><div><small>Playing since</small> <b>${since}</b> <small>time played</small> <b>${hrs < 1 ? Math.round(p.playMs / 60000) + ' min' : hrs.toFixed(1) + ' h'}</b> <small>sessions</small> <b>${p.sessions}</b></div><div><small>Guild</small> <b>${p.guild && p.guild.name ? esc(p.guild.name) : 'None (guilds are not in the game yet)'}</b></div></div>
    <details><summary>Skills</summary><div class="lksk head"><span></span><b>Lvl</b><small>XP</small></div>${sk}</details>
    ${rk ? `<details><summary>Adventurers' Guild</summary>${guildBox}<div class="lkm head"><span></span><b>Done</b><small>Streak</small><small></small></div>${gst}</details>` : ''}
    <details><summary>Pets (${petIds.length} / ${allPets.length})</summary>${petIds.length ? petIds.map((id) => `<div class="lkm"><span>${esc((allPets.find((d) => d.id === id) || { name: id }).name)}</span><b></b><small></small><small></small></div>`).join('') : '<div class="pmute">No pets yet.</div>'}</details>
    <details><summary>Monsters (${p.monsters.length})</summary><div class="lkm head"><span></span><b>Kills</b><small>Best</small><small>Last</small></div>${mon || '<div class="pmute">No kills yet.</div>'}</details>
    <details><summary>Accomplishments</summary><div class="jt lktabs"><button data-lt="ach" class="${LK.tab === 'ach' ? 'on' : ''}">Achievements</button><button data-lt="quests" class="${LK.tab === 'quests' ? 'on' : ''}">Quests</button><button data-lt="acct" class="${LK.tab === 'acct' ? 'on' : ''}">Account</button></div>${LK.tab === 'quests' ? qbody : LK.tab === 'acct' ? abody : `<div class="pmute">Achievements ${p.achievements.done} / ${p.achievements.total}</div><ul class="lkach">${ach}</ul>`}</details></div>`;
  box.querySelectorAll('details').forEach((d) => { const k = d.querySelector('summary').textContent.replace(/[ (].*$/, ''); if (LK.open[k]) d.open = true; d.ontoggle = () => { LK.open[k] = d.open; }; });
  box.querySelectorAll('[data-lt]').forEach((b) => (b.onclick = () => { LK.tab = b.dataset.lt; paintResult(el, api); }));
}

// ---------------------------------------------------------------------------------------------------- Loot Tracker
// Tracks every kill and everything it dropped (whether or not you pick it up), per monster, with the loot's value.
// Items can be hidden from the tracker (they stop counting toward value). Each monster can be collapsed.
const rarityOf = (api, value) => { let r = api.S.info.rarity[0]; for (const x of api.S.info.rarity) if (value >= x.min) r = x; return r; };
registerPlugin({
  id: 'lootbag', name: 'Loot Tracker', tagline: 'Kills, loot and loot value per monster', order: 2,
  icon: (c, a) => { a.poly(c, [[6, 9], [18, 9], [20, 20], [4, 20]], a.WOOD); a.poly(c, [[8, 9], [9, 4], [15, 4], [16, 9]], '#a87a3f'); c.fillStyle = a.GOLD; c.fillRect(10, 11, 4, 4); c.strokeStyle = a.OUT; c.strokeRect(10.5, 11.5, 3, 3); },
  settings: [],
  onEvent(ev, api) {
    if (ev.type !== 'lootdrop') return;
    const all = api.data.get('kills', {}), k = (all[ev.monster] ||= { kills: 0, loot: {} }); k.kills++;
    for (const d of ev.drops) k.loot[d.id] = (k.loot[d.id] || 0) + d.qty;
    api.data.set('kills', all); api.refresh();
  },
  panel: {
    render(el, api) {
      const h = lootHtml(api); if (el._html === h) return; el._html = h; el.innerHTML = h; bindLoot(el, api); // only touch the DOM when something changed, so clicks are never lost
    },
  },
});

// ---------------------------------------------------------------------------------------------------- Current Skills XP
const XP = { start: 0, gain: {}, base: {}, lvlBase: {} };
// Right-click a skill in the Skills XP panel -> "Add to screen": a small box for that skill stays on screen until you log out.
function showMenu(x, y, items) {
  document.getElementById('pctx')?.remove(); const m = Object.assign(document.createElement('div'), { id: 'pctx', className: 'pctx' });
  for (const [label, fn] of items) { const d = document.createElement('div'); d.textContent = label; d.onmousedown = (e) => { e.stopPropagation(); }; d.onclick = () => { m.remove(); fn(); }; m.appendChild(d); }
  m.style.left = Math.min(x, innerWidth - 170) + 'px'; m.style.top = Math.min(y, innerHeight - 40) + 'px'; document.body.appendChild(m);
  const close = (e) => { if (e && e.target && m.contains(e.target)) return; m.remove(); removeEventListener('mousedown', close, true); removeEventListener('keydown', close, true); }; setTimeout(() => { addEventListener('mousedown', close, true); addEventListener('keydown', close, true); }, 0);
}
const pinToggle = (id, api) => { PIN.has(id) ? PIN.delete(id) : PIN.add(id); api.refresh(); };
function pinBox(id, api) { // the same box design as the Infoboxes "current skill" box, kept on screen for one skill
  const nm = ((api.S.info.defs.skills[id] || {}).name) || id;
  return { id: 'sk_' + id, label: nm + ' box', show: () => PIN.has(id), render(el, api) {
    el.title = 'Hold Alt and right-click to remove from the screen'; el.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [['Remove from screen', () => pinToggle(id, api)]]); };
    const h = skillHtml(api, id, ALL_ON); if (el._h !== h) { el._h = h; el.innerHTML = h; }
  } };
}
registerPlugin({
  id: 'xptracker', name: 'Skills XP', tagline: 'XP, levels and XP per hour this session', order: 3,
  icon: (c, a) => { a.poly(c, [[3, 20], [3, 14], [8, 14], [8, 20]], a.BRONZE); a.poly(c, [[9, 20], [9, 9], [14, 9], [14, 20]], '#c9913f'); a.poly(c, [[15, 20], [15, 4], [20, 4], [20, 20]], a.GOLD); },
  settings: [
    { key: 'tracked', label: 'Skills to track', type: 'skills', default: null },
    { key: 'overlay', label: 'Show the all-skills box (drag to move)', type: 'bool', default: false },
    { key: 'hide99', label: 'Hide skills that are level 99', type: 'bool', default: false },
  ],
  onWelcome(api) { reset(api); resetSkills(); },
  onEvent(ev, api) { track(ev, api); if (ev.type === 'xp') { XP.gain[ev.skill] = (XP.gain[ev.skill] || 0) + ev.amount; } },
  panel: {
    live: true,
    render(el, api) {
      const rows = trackedRows(api), esc = api.host.esc, hrs = Math.max(1, Date.now() - XP.start) / 3600000;
      const tot = rows.reduce((t, r) => t + r.gain, 0), lv = rows.reduce((t, r) => t + r.lvGain, 0);
      const show = rows.filter((r) => r.gain > 0 && !(api.settings.get('hide99') && r.level >= 99)); // a skill only appears once it has made gains
      if (!el.querySelector('.xps')) { el.innerHTML = '<div class="xps"></div><div class="xpl"></div><div class="prow"><button class="pbtn rst">Reset session</button></div>'; el.querySelector('.rst').onclick = () => { reset(api); api.refresh(); };
        el.querySelector('.xpl').oncontextmenu = (e) => { const row = e.target.closest('.xprow'); if (!row) return; e.preventDefault(); const id = row.dataset.sk; showMenu(e.clientX, e.clientY, [[PIN.has(id) ? 'Remove from screen' : 'Add to screen', () => pinToggle(id, api)]]); }; }
      el.querySelector('.xps').innerHTML = `<div class="lbsum"><div><small>Session</small><b>${dur(Date.now() - XP.start)}</b></div><div><small>XP gained</small><b class="gold">${fmt(tot)}</b></div><div><small>XP / hour</small><b>${fmt(tot / hrs)}</b></div><div><small>Levels gained</small><b>${lv}</b></div></div>`;
      const xl = el.querySelector('.xpl'), sig = show.map((r) => r.id + (PIN.has(r.id) ? '*' : '')).join(',');
      const lvT = (r) => `Lv ${r.level}${r.lvGain ? ` (+${r.lvGain})` : ''}`, a1 = (r) => `+${fmt(r.gain)} xp · ${fmt(r.gain / hrs)}/h`, a2 = (r) => (r.level >= r.max ? 'Max level' : fmt(r.left) + ' to next · ' + Math.round(r.pct) + '%');
      if (xl._sig !== sig) { // the list of skills changed: rebuild it
        xl._sig = sig;
        xl.innerHTML = show.length ? show.map((r) => `<div class="xprow ${PIN.has(r.id) ? 'pinned' : ''}" data-sk="${r.id}" title="Right-click: add to / remove from the screen"><div class="xph"><b>${esc(r.name)}</b><span class="lv"></span></div><div class="pbar"><i></i></div><div class="xpd"><span class="a1"></span><span class="a2"></span></div></div>`).join('') : '<div class="pmute">Skills show up here once you gain XP in them. Use ⚙ to choose which skills to track.</div>';
      }
      for (const r of show) { const row = xl.querySelector(`.xprow[data-sk="${r.id}"]`); if (!row) continue; const set = (q, t) => { const n = row.querySelector(q); if (n.textContent !== t) n.textContent = t; }; set('.lv', lvT(r)); set('.a1', a1(r)); set('.a2', a2(r)); row.querySelector('.pbar i').style.width = r.pct + '%'; } // numbers change in place, so a right-click is never lost
    },
  },
  overlay: (api) => [{
    id: 'main', label: 'All skills box', setting: 'overlay',
    render(el, api) {
      const hrs = Math.max(1, Date.now() - XP.start) / 3600000, hide = api.settings.get('hide99');
      const rows = trackedRows(api).filter((r) => r.gain > 0 && !(hide && r.level >= 99)), esc = api.host.esc;
      el.innerHTML = `<div class="ovh">Skills XP · ${dur(Date.now() - XP.start)}</div>` + (rows.length ? rows.map((r) => `<div class="ovr"><span>${esc(r.name)} ${r.level}</span><b>+${fmt(r.gain)}</b><small>${fmt(r.gain / hrs)}/h</small></div>`).join('') : '<div class="ovr"><small>No gains yet</small></div>');
    },
  }, ...[...PIN].map((id) => pinBox(id, api))],
});
function reset(api) { XP.start = Date.now(); XP.gain = {}; XP.lvlBase = {}; for (const k of Object.keys(api.S.info.defs.skills)) XP.lvlBase[k] = api.host.levelOf(k); }
function trackedRows(api, all) {
  const S = api.S, t = S.info.xpTable, max = t.length - 1, sel = all ? null : api.settings.get('tracked'), set = sel ? new Set(sel) : null;
  return Object.values(S.info.defs.skills).filter((k) => !set || set.has(k.id)).map((k) => {
    const xp = S.me.skills[k.id] || 0, level = api.host.levelOf(k.id), lo = t[level], hi = t[Math.min(max, level + 1)];
    return { id: k.id, name: k.name, level, max, gain: XP.gain[k.id] || 0, lvGain: Math.max(0, level - (XP.lvlBase[k.id] ?? level)), left: Math.max(0, hi - xp), pct: level >= max ? 100 : Math.max(0, Math.min(100, ((xp - lo) / (hi - lo)) * 100)) };
  });
}

// ---- Lootbag rendering ----
function lootHtml(api) {
  const S = api.S, esc = api.host.esc, items = S.info.defs.items, mons = S.info.defs.monsters, all = api.data.get('kills', {}), hidden = new Set(api.data.get('hidden', [])), shut = new Set(api.data.get('collapsed', []));
  const ids = Object.keys(all).filter((id) => mons[id]).sort((a, b) => all[b].kills - all[a].kills);
  const val = (k) => Object.entries(k.loot).reduce((t, [id, q]) => t + (hidden.has(id) || !items[id] ? 0 : items[id].value * q), 0);
  const grand = ids.reduce((t, id) => t + val(all[id]), 0), kills = ids.reduce((t, id) => t + all[id].kills, 0), allShut = ids.length > 0 && ids.every((i) => shut.has(i));
  const cards = ids.map((id) => {
    const k = all[id], closed = shut.has(id), loot = Object.entries(k.loot).filter(([i]) => items[i]).sort((a, b) => items[b[0]].value * b[1] - items[a[0]].value * a[1]);
    return `<div class="card kc"><div class="prow kh" data-fold="${id}"><b>${closed ? '▸' : '▾'} ${esc(mons[id].name)}</b><span>x${fmt(k.kills)} kills · <span class="gold">${fmt(val(k))} gp</span></span></div>` + (closed ? '' :
      (loot.filter(([i]) => !hidden.has(i)).map(([i, q]) => `<div class="kl"><span class="ico" style="background-image:url(${api.host.iconUrl(i)})"></span><span style="color:${rarityOf(api, items[i].value).color}">${esc(items[i].name)}</span><b>x${fmt(q)}</b><small>${fmt(items[i].value * q)} gp</small><button class="pbtn" data-hide="${i}" title="Hide this item from the tracker">Hide</button></div>`).join('') || '<div class="pmute">No visible loot.</div>')) + '</div>';
  }).join('');
  const hid = [...hidden].filter((i) => items[i]);
  return `<div class="lbsum"><div><small>Kills</small><b>${fmt(kills)}</b></div><div><small>Monsters</small><b>${ids.length}</b></div><div><small>Loot value</small><b class="gold">${fmt(grand)} gp</b></div></div>` +
    (ids.length ? `<div class="prow"><button class="pbtn" data-foldall="${allShut ? 'open' : 'shut'}">${allShut ? 'Expand all' : 'Collapse all'}</button></div>` : '') +
    (cards || '<div class="pmute">Kill something and it shows up here, with everything it dropped (even loot you leave on the ground).</div>') +
    (hid.length ? `<details><summary>Hidden items (${hid.length})</summary>${hid.map((i) => `<div class="kl"><span>${esc(items[i].name)}</span><button class="pbtn" data-show="${i}">Show</button></div>`).join('')}</details>` : '') +
    `<div class="prow"><button class="pbtn" data-resetkills="1">Reset tracker</button></div>`;
}
function bindLoot(el, api) {
  const redo = () => { el._html = null; api.refresh(); }, set = (k, f) => { const s = new Set(api.data.get(k, [])); f(s); api.data.set(k, [...s]); redo(); };
  el.querySelectorAll('[data-hide]').forEach((b) => (b.onclick = () => set('hidden', (s) => s.add(b.dataset.hide))));
  el.querySelectorAll('[data-show]').forEach((b) => (b.onclick = () => set('hidden', (s) => s.delete(b.dataset.show))));
  el.querySelectorAll('[data-fold]').forEach((b) => (b.onclick = () => set('collapsed', (s) => (s.has(b.dataset.fold) ? s.delete(b.dataset.fold) : s.add(b.dataset.fold)))));
  el.querySelectorAll('[data-foldall]').forEach((b) => (b.onclick = () => set('collapsed', (s) => { s.clear(); if (b.dataset.foldall === 'shut') for (const id of Object.keys(api.data.get('kills', {}))) s.add(id); })));
  el.querySelectorAll('[data-resetkills]').forEach((b) => (b.onclick = () => { if (b.dataset.sure) { api.data.set('kills', {}); api.data.set('collapsed', []); redo(); } else { b.dataset.sure = '1'; b.textContent = 'Tap again to reset'; } }));
}
