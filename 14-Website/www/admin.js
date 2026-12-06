// Admin Dashboard (0.84): the in-game Admin panel on the website and in the Android app, plus a Console, a Log console and a
// Communications log. Staff only. Everything goes through the game server (via Supabase), so the server must be running.
import { ADM, fillTemplate } from './admin_actions.js?v=1';
const C = window.RUNETISM || {}, base = String(C.supabaseUrl || '').replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const hdr = { apikey: C.anonKey, ...(String(C.anonKey).startsWith('eyJ') ? { Authorization: 'Bearer ' + C.anonKey } : {}), 'content-type': 'application/json' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const call = async (fn, body) => { const r = await fetch(base + '/rest/v1/rpc/' + fn, { method: 'POST', headers: hdr, body: JSON.stringify(body) }); const t = await r.text(); if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch { /* plain text */ } throw new Error(m); } return t ? JSON.parse(t) : null; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* private mode */ } } };

// send a request and wait for the game server's answer (it answers within a couple of seconds)
async function request(kind, extra, waitMs = 25000) {
  const id = uid(); await call('admin_submit', { p_id: id, p_kind: kind, ...extra }); const t0 = Date.now();
  while (Date.now() - t0 < waitMs) { await sleep(Date.now() - t0 < 4000 ? 700 : 1500); const r = await call('admin_poll', { p_id: id }); if (r && r.status === 'done') return r.result; if (!r) throw new Error('The request was lost. Try again.'); }
  throw new Error('The game server did not answer. Is it running with the online database turned on?');
}

const S = { token: store.get('adm.token'), name: store.get('adm.name'), role: store.get('adm.role'), commands: [], online: [], tab: 'panel', out: [], hist: [], hi: 0, feeds: { log: { rows: [], last: 0 }, chat: { rows: [], last: 0 } }, timer: null, busy: false, filter: { log: '', chat: '' } };
let root = null, meta = null;

export async function adminPage(app) {
  root = app; clearInterval(S.timer); S.timer = null;
  if (!base || !C.anonKey || /PASTE/.test(C.anonKey)) { app.innerHTML = '<div class="card">Website not set up yet (needs the Supabase anon key in config.js).</div>'; return; }
  if (!meta) { try { const g = async (f) => (await fetch('data/' + f + '.json')).json(); const [skills, items, monsters, tcg] = await Promise.all([g('skills'), g('items'), g('monsters'), g('tcg')]); meta = { skills, items, monsters, packs: tcg.packs || [] }; } catch { meta = { skills: [], items: [], monsters: [], packs: [] }; } }
  if (!S.token) return loginView();
  dash();
}

function loginView(msg) {
  root.innerHTML = `<div class="card adm-login"><h2>Admin login</h2><p class="muted">For game staff only. Use your in-game name and password. The game server checks them.</p>
    <form id="adl"><input id="adn" placeholder="Staff name" autocomplete="username" maxlength="20" value="${esc(S.name || '')}"><input id="adp" type="password" placeholder="Password" autocomplete="current-password" maxlength="100"><button class="adm-go" type="submit">Sign in</button></form><div id="ade" class="adm-err">${esc(msg || '')}</div></div>`;
  const f = root.querySelector('#adl'), err = root.querySelector('#ade');
  f.onsubmit = async (e) => {
    e.preventDefault(); const name = f.adn.value.trim(), pw = f.adp.value; if (!name || !pw) return; f.querySelector('button').disabled = true; err.textContent = 'Checking with the game server…';
    try { const r = await request('login', { p_name: name, p_secret: pw }); f.adp.value = ''; if (!r.ok) { err.textContent = r.error || 'Login failed.'; f.querySelector('button').disabled = false; return; }
      Object.assign(S, { token: r.token, name: r.name, role: r.role, commands: r.commands || [], online: r.online || [], out: [], feeds: { log: { rows: [], last: 0 }, chat: { rows: [], last: 0 } } }); store.set('adm.token', r.token); store.set('adm.name', r.name); store.set('adm.role', r.role); store.set('adm.cmds', JSON.stringify(S.commands)); dash();
    } catch (x) { err.textContent = x.message; f.querySelector('button').disabled = false; }
  };
}
async function logout() { clearInterval(S.timer); try { await call('admin_logout', { p_token: S.token }); } catch { /* the session expires by itself */ } Object.assign(S, { token: null, role: null }); for (const k of ['token', 'role', 'cmds']) store.set('adm.' + k, null); loginView(); }

// ---- the dashboard ----
function dash() {
  if (!S.commands.length) { try { S.commands = JSON.parse(store.get('adm.cmds') || '[]'); } catch { S.commands = []; } }
  root.innerHTML = `<div class="adm"><div class="adm-top"><div><h2>Admin Dashboard</h2><div class="muted">${esc(S.name)} · ${S.role === 'admin' ? 'Administrator' : 'Moderator'}</div></div>
    <div class="adm-btns"><button id="adhelp" class="adm-ic" title="All commands and how to type them" aria-label="Commands help"><svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .9-1 1.700" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17" r="1.200" fill="currentColor"/></svg></button><button id="adout" class="adm-out">Log out</button></div></div>
    <div class="adm-tabs">${[['panel', 'Panel'], ['console', 'Console'], ['log', 'Logs'], ['chat', 'Communications']].map(([k, n]) => `<button data-t="${k}" class="${S.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="adbody"></div></div>`;
  root.querySelector('#adout').onclick = logout; root.querySelector('#adhelp').onclick = helpPopup;
  root.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { S.tab = b.dataset.t; dash(); }));
  clearInterval(S.timer); S.timer = null;
  if (S.tab === 'panel') panel(); else if (S.tab === 'console') consoleTab(); else feedTab(S.tab);
}

// run one staff command; the result lines are returned
async function run(line) {
  S.out.push('> /' + line.replace(/^\//, '')); if (S.out.length > 300) S.out.splice(0, S.out.length - 300);
  try { const r = await request('cmd', { p_token: S.token, p_line: line }, 25000); if (r && Array.isArray(r.lines)) S.out.push(...r.lines); if (r && r.online) S.online = r.online; if (r && r.ok === false && !(r.lines && r.lines.length)) S.out.push('Not allowed.'); }
  catch (x) { S.out.push('! ' + x.message); if (/not logged in/i.test(x.message)) { S.token = null; store.set('adm.token', null); loginView('Your session ended. Please sign in again.'); throw x; } }
  const o = root.querySelector('#adout2'); if (o) { o.innerHTML = S.out.slice(-60).map(esc).join('<br>'); o.scrollTop = o.scrollHeight; }
}

// ---- Panel: the in-game admin panel ----
function panel() {
  const body = root.querySelector('#adbody'), admin = S.role === 'admin', who = S.online;
  const opts = (list) => list.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  body.innerHTML = `<div class="adm-panel"><input id="aT" list="aWho" placeholder="Target player" autocomplete="off" value="${esc(S.target || '')}"><datalist id="aWho">${who.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="arow"><input id="aR" placeholder="Reason" maxlength="60"><input id="aM" placeholder="Min" size="4" value="10"></div>
    ${admin ? `<div class="arow"><select id="aS">${opts(meta.skills)}</select><input id="aV" placeholder="XP/Lvl" size="7" value="99"></div>
    <div class="arow"><select id="aI">${opts([...meta.items].sort((a, b) => a.name.localeCompare(b.name)))}</select><input id="aQ" placeholder="Qty" size="4" value="1"></div>
    <div class="arow"><select id="aMon">${opts(meta.monsters)}</select><input id="aN" size="2" value="1"></div>
    <div class="arow"><select id="aTP">${meta.packs.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><input id="aTN" size="3" title="How many packs" value="1"><input id="aC" size="6" title="Card coins" placeholder="Coins" value="500"></div>
    <input id="aA" placeholder="Announcement text" maxlength="140">` : ''}
    ${ADM.filter(([, min]) => min === 'mod' || admin).map(([t, , bs]) => { const list = bs.filter((b) => (!b[2] || admin) && !/^(goto|bring|tele|spawn)\b/.test(b[1])); return list.length ? `<div class="asec">${esc(t)}</div><div class="abtns">${list.map(([n, tpl]) => `<button data-c="${esc(tpl)}">${esc(n)}</button>`).join('')}</div>` : ''; }).join('')}
    <p class="muted" style="font-size:12px">Go to, Bring, Tele and Spawn need a character standing in the game, so they are only in the in-game panel.</p><div id="adout2" class="adm-out2">${S.out.slice(-60).map(esc).join('<br>')}</div><button id="adwho" class="adm-small">Refresh online players</button></div>`;
  const val = (id) => { const e = body.querySelector('#' + id); return e ? e.value.trim() : ''; }, tg = body.querySelector('#aT'); tg.oninput = () => { S.target = tg.value; };
  body.querySelectorAll('button[data-c]').forEach((b) => (b.onclick = async () => { b.disabled = true; try { await run(fillTemplate(b.dataset.c, val('aT'), val)); } catch { /* shown */ } b.disabled = false; }));
  body.querySelector('#adwho').onclick = () => run('who').catch(() => {});
  const o = body.querySelector('#adout2'); o.scrollTop = o.scrollHeight;
}

// ---- Console ----
function consoleTab() {
  const body = root.querySelector('#adbody');
  body.innerHTML = `<div class="adm-con"><div id="adout2" class="adm-out2 big">${S.out.length ? S.out.slice(-200).map(esc).join('<br>') : '<span class="muted">Type a command like <b>help</b> or <b>tcgcoins Vic 500</b>. Press the ? icon for every command.</span>'}</div>
    <form id="adcf" class="adm-cmdrow"><span>/</span><input id="adc" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="command"><button class="adm-go" type="submit">Run</button></form></div>`;
  const f = body.querySelector('#adcf'), inp = f.adc, o = body.querySelector('#adout2'); o.scrollTop = o.scrollHeight;
  f.onsubmit = async (e) => { e.preventDefault(); const line = inp.value.trim(); if (!line) return; S.hist.push(line); S.hi = S.hist.length; inp.value = ''; inp.disabled = true; try { await run(line); } catch { return; } inp.disabled = false; inp.focus(); };
  inp.onkeydown = (e) => { if (e.key === 'ArrowUp' && S.hi > 0) { inp.value = S.hist[--S.hi]; e.preventDefault(); } else if (e.key === 'ArrowDown') { inp.value = S.hi < S.hist.length - 1 ? S.hist[++S.hi] : ''; S.hi = Math.min(S.hi, S.hist.length); e.preventDefault(); } };
  inp.focus();
}

// ---- Logs and Communications (live, refreshed every few seconds) ----
function feedTab(kind) {
  const body = root.querySelector('#adbody'), F = S.feeds[kind];
  body.innerHTML = `<div class="adm-feed"><div class="adm-fbar"><input id="adq" type="search" placeholder="${kind === 'chat' ? 'Search messages or a player' : 'Search the log'}" value="${esc(S.filter[kind])}"><label><input type="checkbox" id="adlive" checked> Live</label><span id="adst" class="muted"></span></div><div id="adfeed" class="adm-lines"></div></div>`;
  const view = body.querySelector('#adfeed'), st = body.querySelector('#adst'), q = body.querySelector('#adq'), live = body.querySelector('#adlive');
  const paint = () => { const f = S.filter[kind].toLowerCase(), rows = F.rows.filter((r) => !f || r.text.toLowerCase().includes(f)); const stick = view.scrollHeight - view.scrollTop - view.clientHeight < 40 || !view.dataset.on; view.dataset.on = 1;
    view.innerHTML = rows.length ? rows.map((r) => { const d = new Date(r.ts); const lvl = (r.level || '').toLowerCase(); return `<div class="adm-l l-${lvl}"><span class="t">${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>${kind === 'log' ? `<span class="lv">${esc(r.level || '')}</span>` : ''}<span class="tx">${esc(r.text)}</span></div>`; }).join('') : '<div class="muted" style="padding:10px">Nothing here yet.</div>'; if (stick) view.scrollTop = view.scrollHeight; };
  q.oninput = () => { S.filter[kind] = q.value; paint(); };
  const pull = async () => { if (S.busy) return; S.busy = true; try { const rows = await call('admin_feed', { p_token: S.token, p_kind: kind, p_after: F.last, p_limit: F.last ? 200 : 300 }); if (rows.length) { F.rows.push(...rows); F.last = rows[rows.length - 1].id; if (F.rows.length > 1500) F.rows.splice(0, F.rows.length - 1500); paint(); } st.textContent = 'Updated ' + new Date().toLocaleTimeString(); }
    catch (x) { if (/not logged in/i.test(x.message)) { clearInterval(S.timer); S.token = null; store.set('adm.token', null); loginView('Your session ended. Please sign in again.'); } else st.textContent = x.message; } finally { S.busy = false; } };
  paint(); pull(); S.timer = setInterval(() => { if (live.checked && !document.hidden) pull(); }, 3000);
}

// ---- the commands pop-up ----
function helpPopup() {
  const ov = document.createElement('div'); ov.className = 'adm-ov'; const list = S.commands.length ? S.commands : [];
  ov.innerHTML = `<div class="adm-pop"><button class="adm-x" aria-label="Close">✕</button><h3>Commands</h3><p class="muted">Type them in the Console (the / is optional). &lt;needed&gt; [optional]. Player names are not case-sensitive.</p>
    <input id="adhq" type="search" placeholder="Search commands">${list.length ? '' : '<p class="muted">Sign in again to load the list.</p>'}<div id="adhl">${list.map((c) => `<div class="adm-cmd" data-s="${esc((c.name + ' ' + c.help).toLowerCase())}"><code>/${esc(c.usage)}</code>${c.min === 'admin' ? '<em>admin</em>' : ''}<div>${esc(c.help)}</div></div>`).join('')}</div></div>`;
  const shut = () => ov.remove(); ov.onclick = (e) => { if (e.target === ov || e.target.closest('.adm-x')) shut(); };
  ov.querySelector('#adhq').oninput = (e) => { const q = e.target.value.toLowerCase(); ov.querySelectorAll('.adm-cmd').forEach((d) => (d.hidden = q && !d.dataset.s.includes(q))); };
  ov.querySelectorAll('code').forEach((c) => (c.onclick = () => { S.tab = 'console'; shut(); dash(); const i = root.querySelector('#adc'); if (i) { i.value = c.textContent.replace(/^\//, '').replace(/<[^>]*>|\[[^\]]*\]/g, '').trim() + ' '; i.focus(); } }));
  document.body.appendChild(ov);
}
