import * as THREE from 'three';
import { skillIcon } from './skillicons.js?v=1';
import { rankIcon } from './rankicons.js?v=1';
import { lineChart } from './chart.js?v=1';
import * as soc from './social.js?v=3';
import * as al from './alerts.js?v=2';
import * as push from './push.js?v=1';
import { homeTabs, calendarPage, friendsPage, accountPage } from './pages.js?v=6';
import { statsPage } from './stats.js?v=1';
import { sotwCard, sotwBanner } from './sotw.js?v=3';
import { comparePage } from './compare.js?v=1';
import { makeHuman, makePet, iconUrl, resolveLook, lookFor, artSettled, preloadHuman } from './gltf_art.js?v=3';
const C = window.RUNETISM || {}, $ = (s) => document.querySelector(s) || {}, app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => Number(n || 0).toLocaleString();
const base = String(C.supabaseUrl || '').replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const hdr = { apikey: C.anonKey, ...(String(C.anonKey).startsWith('eyJ') ? { Authorization: 'Bearer ' + C.anonKey } : {}) };
async function api(path, body) {
  const r = await fetch(base + '/rest/v1/' + path, body ? { method: 'POST', headers: { ...hdr, 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers: hdr });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 120));
  return r.json();
}
async function rpc(name, body) { const r = await fetch(base + '/rest/v1/rpc/' + name, { method: 'POST', headers: { ...hdr, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 100)); }
const data = {}; const loadData = async () => { for (const f of ['skills', 'monsters', 'achievements', 'appearance', 'items', 'pets', 'ranks', 'xptable', 'competition']) data[f] = await (await fetch('data/' + f + '.json')).json(); };
const rankOf = (n) => data.ranks.ranks[Math.max(1, Math.min(50, n || 1)) - 1], tierOf = (r) => data.ranks.tiers.find((t) => t.id === r.tier);
const rankBadge = (n, size = 28) => { const r = rankOf(n); return `<span class="rkb"><img src="${rankIcon(r.n)}" width="${size}" height="${size}" alt=""><span><b>${esc(r.title)}</b><small>Rank ${r.n} · ${esc(tierOf(r).name)}</small></span></span>`; };
const sicon = (id) => `<span class="sico sm" title="${esc(sname(id))}" style="background-image:url(${skillIcon(id)})"></span>`;
const sname = (id) => (data.skills.find((s) => s.id === id) || {}).name || id;
const iname = (id) => (data.items.find((i) => i.id === id) || {}).name || id;
const mname = (id) => (data.monsters.find((m) => m.id === id) || {}).name || id;
const since = (d) => new Date(Date.now() - d * 864e5).toISOString();
const ago = (t) => { if (!t) return 'never'; const s = (Date.now() - new Date(t)) / 1000; return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 172800 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' days ago'; };
const dur = (ms) => { const h = ms / 36e5; return h >= 1 ? h.toFixed(1) + ' h' : Math.round(ms / 6e4) + ' min'; };
const day = (t) => (t ? new Date(t).toLocaleDateString() : '');
$('#sf').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) location.hash = '#/search/' + encodeURIComponent(q); };

// ---- portrait: redraw the character from saved look + equipment ----
let R, scene, cam, shown = null;
function portrait(p) {
  if (!R) {
    R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(220, 290, false); scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x55603f, 1.3)); const d = new THREE.DirectionalLight(0xfff0d0, 1); d.position.set(2, 4, 3); scene.add(d);
    cam = new THREE.PerspectiveCamera(36, 220 / 290, 0.1, 50); cam.position.set(0, 1.0, 4.1); cam.lookAt(0, 0.88, 0);
  }
  if (shown) scene.remove(shown); // a newer portrait replaces one that was still waiting for its models
  let look; try { look = p.look ? resolveLook(p.look, data.appearance) : lookFor(p.name); } catch { look = lookFor(p.name); }
  const grp = new THREE.Group(); shown = grp; scene.add(grp);
  const fill = () => { // the hero and the pet, built from what has loaded so far (the drawn ones until the models arrive)
    const m = makeHuman(p.equip || {}, look); m.rotation.y = 0.35; grp.add(m);
    const pid = p.equip && p.equip.pet; if (pid) { try { const pd = data.pets.find((x) => x.id === pid); const pm = pd && pd.monster ? makePet(null, pd.monster) : makePet(pid); pm.position.set(0.62, 0, 0.5); pm.rotation.y = -0.5; grp.add(pm); m.position.x = -0.35; } catch {} }
  };
  const c = document.createElement('canvas'); c.width = 220; c.height = 290; const cx = c.getContext('2d');
  const draw = () => { R.render(scene, cam); cx.clearRect(0, 0, 220, 290); cx.drawImage(R.domElement, 0, 0); };
  const done = () => { if (shown === grp) { scene.remove(grp); shown = null; } };
  fill(); draw(); // the drawn hero and pet show at once; the 3D models replace them as soon as they have loaded
  preloadHuman(p.equip).then(() => { if (shown !== grp) return; grp.clear(); fill(); return artSettled(); }).then(() => { if (shown === grp) draw(); done(); }, done);
  return c;
}

const table = (head, rows) => `<table><tr>${head.map((h, i) => `<th class="${i && h !== 'Player' && h !== 'Monster' ? 'n' : ''}">${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${i && head[i] !== 'Player' && head[i] !== 'Monster' ? 'n' : ''}">${c}</td>`).join('')}</tr>`).join('')}</table>`;

async function home() {
  const [top, recent] = await Promise.all([api('players?select=slug,name,combat,total_level,total_xp,online&order=total_xp.desc&limit=25'), api('players?select=slug,name,online,last_seen&order=last_seen.desc.nullslast&limit=8')]);
  app.innerHTML = '<div id="sotwban"></div>' + homeTabs('hi') + '<div id="sotw"></div>' + `<div class="card"><h2>Top players</h2>${top.length ? table(['#', 'Player', 'Combat', 'Total level', 'Total XP'], top.map((p, i) => [i + 1, `<a href="#/p/${p.slug}"><span class="dot ${p.online ? 'on' : ''}"></span>${esc(p.name)}</a>`, p.combat, nf(p.total_level), nf(p.total_xp)])) : '<p class="muted">No public players yet.</p>'}</div>
  <div class="card"><h2>Biggest XP gains</h2><div class="pills" id="gp"></div><div id="gt"></div></div>
  <div class="card"><h2>Pet collectors</h2><div id="pc"><span class="muted">Loading…</span></div></div>
  <div class="card"><h2>Top adventurers</h2><div id="ga"><span class="muted">Loading…</span></div></div>
  <div class="card"><h2>Recently seen</h2>${recent.map((p) => `<div><a href="#/p/${p.slug}"><span class="dot ${p.online ? 'on' : ''}"></span>${esc(p.name)}</a> <span class="muted">${p.online ? 'online now' : ago(p.last_seen)}</span></div>`).join('') || '<span class="muted">Nobody yet.</span>'}</div>`;
  sotwBanner($('#sotwban'), ctx); sotwCard($('#sotw'), ctx);
  api('players?public=eq.true&pet_count=gt.0&select=slug,name,online,pets,pet_count&order=pet_count.desc,name.asc&limit=10').then((r) => {
    $('#pc').innerHTML = r.length ? table(['#', 'Player', 'Pets'], r.map((p, i) => [i + 1, `<a href="#/p/${p.slug}"><span class="dot ${p.online ? 'on' : ''}"></span>${esc(p.name)}</a>`, `${p.pet_count}/${data.pets.length}`])) : '<p class="muted">Nobody has found a pet yet.</p>';
  }).catch(() => { $('#pc').innerHTML = '<p class="muted">Pet list not available yet.</p>'; });
  api('players?public=eq.true&guild_xp=gt.0&select=slug,name,online,guild_rank,guild_xp&order=guild_xp.desc,name.asc&limit=10').then((r) => {
    $('#ga').innerHTML = r.length ? table(['#', 'Player', 'Rank', 'Fame'], r.map((p, i) => [i + 1, `<a href="#/p/${p.slug}"><span class="dot ${p.online ? 'on' : ''}"></span>${esc(p.name)}</a>`, rankBadge(p.guild_rank, 24), nf(p.guild_xp)])) : '<p class="muted">Nobody has earned Fame yet.</p>';
  }).catch(() => { $('#ga').innerHTML = '<p class="muted">Adventurer list not available yet.</p>'; });
  const st = { skill: 'total', days: 7 };
  const draw = async () => {
    $('#gp').innerHTML = `<select id="gs"><option value="total">All skills</option>${data.skills.map((s) => `<option value="${s.id}" ${s.id === st.skill ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` + [[1, 'Day'], [7, 'Week'], [30, 'Month']].map(([d, l]) => `<button data-d="${d}" class="${d === st.days ? 'on' : ''}">${l}</button>`).join('');
    $('#gs').onchange = (e) => { st.skill = e.target.value; draw(); }; $('#gp').querySelectorAll('button').forEach((b) => (b.onclick = () => { st.days = +b.dataset.d; draw(); }));
    try { const g = await api('rpc/top_gains', { p_skill: st.skill, p_since: since(st.days), p_limit: 10 }); $('#gt').innerHTML = g.length ? table(['Player', 'XP gained'], g.map((r) => [esc(r.name), '+' + nf(r.gained)])) : '<p class="muted">No gains yet.</p>'; } catch (e) { $('#gt').innerHTML = '<p class="muted">Could not load gains.</p>'; }
  };
  draw();
}

const SLOTS = [['mainhand', 'Weapon'], ['offhand', 'Off-hand'], ['head', 'Head'], ['body', 'Body'], ['legs', 'Legs'], ['hands', 'Hands'], ['feet', 'Feet'], ['back', 'Cape'], ['neck', 'Amulet'], ['ring', 'Ring'], ['ammo', 'Ammo']];
const STATS = [['atk', 'Attack'], ['str', 'Strength'], ['def', 'Defence'], ['ratk', 'Ranged attack'], ['rstr', 'Ranged strength'], ['matk', 'Magic']];
function statsHtml(it) {
  const rows = STATS.filter(([k]) => it[k]).map(([k, l]) => `<div class="sr"><span>${l}</span><b>${it[k] > 0 ? '+' : ''}${it[k]}</b></div>`);
  if (it.speed) rows.push(`<div class="sr"><span>Attack speed</span><b>${it.speed} ticks</b></div>`); if (it.range) rows.push(`<div class="sr"><span>Range</span><b>${it.range} tiles</b></div>`);
  if (it.reqLevel && it.reqSkill) rows.push(`<div class="sr"><span>Needs</span><b>${sicon(it.reqSkill)} ${it.reqLevel}</b></div>`);
  if (it.capeAll) rows.push('<div class="sr"><span>Maxed cape</span><b>Level 99 in every skill</b></div>'); else if (it.cape) rows.push('<div class="sr"><span>Skill cape</span><b>Level 99 master</b></div>');
  return `<b class="gold">${esc(it.name)}</b>${rows.join('') || '<div class="muted">No stat bonuses.</div>'}<div class="muted">${esc(it.examine || '')}</div>`;
}

const rarityName = (v) => (v >= 800 ? 'Legendary' : v >= 300 ? 'Epic' : v >= 100 ? 'Rare' : v >= 30 ? 'Uncommon' : 'Common');
function itemSheet(id, slotLabel, pl) {
  const it = data.items.find((i) => i.id === id); if (!it) return;
  const sell = Math.max(1, Math.floor(it.value * 0.6)), eqs = (pl && pl.equip) || {}, worn = it.ammo ? 0 : SLOTS.filter(([k]) => eqs[k] === id).length; // picked arrows stay in the pack, so they are counted there
  const known = !!(pl && pl.inv && typeof pl.inv === 'object'), pack = known ? Number(pl.inv[id]) || 0 : 0, vault = !!(pl && pl.bank && typeof pl.bank === 'object' && pl.slug && pl.slug === mySlug()), stored = vault ? Number(pl.bank[id]) || 0 : 0, n = worn + pack + stored;
  const stats = STATS.filter(([k]) => it[k]).map(([k, l]) => [l, `${it[k] > 0 ? '+' : ''}${it[k]}`]);
  if (it.speed) stats.push(['Attack speed', `${it.speed} ticks`]); if (it.range) stats.push(['Range', `${it.range} tiles`]);
  if (it.infinite) stats.push(['Free runes', it.infinite]);
  if (it.quiver) stats.push(['Arrows saved', `${it.quiver}%`]); if (it.bait) { stats.push(['Double catch', `+${it.bait.double}%`]); stats.push(['Better fish', `${it.bait.next}%`]); }
  const sr = (a, b, c = '') => `<div class="shr"><span>${a}</span><b ${c}>${b}</b></div>`;
  const need = it.reqLevel && it.reqSkill ? `${sicon(it.reqSkill)} ${esc((data.skills.find((s) => s.id === it.reqSkill) || { name: it.reqSkill }).name)} level ${it.reqLevel}` : 'None';
  const extra = it.capeAll ? 'Maxed cape: level 99 in every skill' : it.cape ? 'Skill cape: level 99 master' : '';
  const el = document.createElement('div'); el.className = 'sheetbg';
  el.innerHTML = `<div class="sheet"><div class="shgrab"></div><div class="shhead"><img src="${iconUrl(id)}" width="56" height="56" alt="" style="image-rendering:pixelated"><div><h3>${esc(it.name)}</h3><div class="muted">${esc(slotLabel || '')}${slotLabel ? ' · ' : ''}${rarityName(it.value)}</div></div><button class="shx" aria-label="Close">✕</button></div>
  <h4>DESCRIPTION</h4><div>${esc(it.examine || 'Nothing special to see.')}</div>${extra ? `<div class="muted" style="margin-top:4px">${esc(extra)}</div>` : ''}
  <h4>STATS</h4>${stats.length ? stats.map(([a, b]) => sr(a, b)).join('') : '<div class="muted">No stat bonuses.</div>'}
  <h4>LEVEL REQUIREMENT</h4>${sr('Needs', need)}
  <h4>SELL PRICES</h4>${sr('Marla pays', nf(sell) + ' Gold')}${sr('High Alchemy', nf(it.alch) + ' Gold')}${it.guild ? sr('Guild shops', nf(it.guild) + ' Gold', 'class="ok"') : '<div class="muted">No guild helper buys this.</div>'}${it.guild ? `<div class="muted">${esc(it.guildBy.join(', '))}</div>` : ''}
  <h4>OWNED</h4>${sr('Worn', nf(worn))}${known ? sr('In pack', nf(pack)) : ''}${vault ? sr('In storage', nf(stored)) : ''}${sr(known ? 'Total owned' : 'Owned (worn only)', nf(n))}${sr('Total (Marla)', nf(sell * n) + ' Gold')}${sr('Total (High Alchemy)', nf(it.alch * n) + ' Gold')}${it.guild ? sr('Total (Guild shops)', nf(it.guild * n) + ' Gold', 'class="ok"') : ''}</div>`;
  showSheet(el);
}
function drawEquip(pl) {
  const eq = pl.equip || {}, box = $('#eqg'); if (!box) return;
  const pet = eq.pet && (data.pets.find((x) => x.id === eq.pet) || { name: eq.pet });
  box.innerHTML = SLOTS.map(([k, l]) => { const id = eq[k], it = id && data.items.find((i) => i.id === id); return `<button class="eqs ${it ? '' : 'empty'}" data-k="${k}" ${it ? '' : 'disabled'} title="${l}">${it ? `<img src="${iconUrl(id)}" width="36" height="36" alt="">` : ''}<span>${l}</span></button>`; }).join('') + (pet ? `<div class="muted" style="grid-column:1/-1">Pet with them: <b>${esc(pet.name)}</b></div>` : '');
  box.querySelectorAll('.eqs:not(.empty)').forEach((b) => (b.onclick = () => { box.querySelectorAll('.eqs').forEach((x) => x.classList.remove('on')); itemSheet(eq[b.dataset.k], (SLOTS.find(([k]) => k === b.dataset.k) || [])[1], pl); }));
  if (!SLOTS.some(([k]) => eq[k])) box.insertAdjacentHTML('beforeend', '<div class="muted" style="grid-column:1/-1">Nothing equipped.</div>');
}
function drawBank(pl) {
  const box = $('#bkg'); if (!box) return;
  const rows = Object.entries(pl.bank || {}).map(([id, q]) => [data.items.find((i) => i.id === id), Number(q) || 0]).filter(([it, q]) => it && q > 0).sort((a, b) => a[0].name.localeCompare(b[0].name));
  $('#bkn').textContent = rows.length ? `${rows.length} ${rows.length === 1 ? "item" : "items"}` : 'empty';
  if (!rows.length) { box.innerHTML = '<div class="muted">Nothing in the chest yet. It updates when the game next syncs.</div>'; return; }
  box.innerHTML = '<div class="bkgrid">' + rows.map(([it, q]) => `<button class="eqs" data-i="${it.id}" title="${esc(it.name)}"><img src="${iconUrl(it.id)}" width="36" height="36" alt=""><span>${esc(it.name)}</span><b class="bkq">${nf(q)}</b></button>`).join('') + '</div><div class="muted" style="margin-top:6px">Storage chest only. Tap an item to see its details.</div>';
  box.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => itemSheet(b.dataset.i, 'Bank', pl)));
}
// ---- skill tiles + pop-up (like the OSTS app): colour per skill, rank, bar to 99, "Road to 99" sheet
const SKCOL = { blade: '#e74c3c', guard: '#3498db', might: '#a0551a', vigor: '#e04a2a', ranged: '#2ecc71', prayer: '#f39c12', magic: '#9b59b6', cooking: '#e67e22', woodcutting: '#2ecc71', fletching: '#1abc9c', fishing: '#2e86c1', firemaking: '#e74c3c', crafting: '#9b59b6', smithing: '#95a5a6', mining: '#7f8c8d', farming: '#27ae60', slayer: '#e74c3c', runecrafting: '#f1a31c' };
const XT = new Proxy([], { get: (_, k) => data.xptable[k], has: (_, k) => k in data.xptable });
const lvlOfXp = (xp) => { let L = 1; for (let i = 1; i < data.xptable.length; i++) if (XT[i] <= xp) L = i; return L; };
// ---- pop-up panels: close on the ✕, on a tap outside, on Esc, and on the Back button (phone or browser) ----
let sheetEl = null, sheetState = false;
// panels only ever slide DOWN to close
function slideOut(el) {
  const sh = el.querySelector('.sheet'); el.style.pointerEvents = 'none'; if (!sh) { el.remove(); return; }
  sh.style.animation = 'none'; sh.style.transition = 'transform .2s ease-in'; el.style.transition = 'background .2s'; el.style.background = 'transparent';
  requestAnimationFrame(() => { sh.style.transform = 'translateY(115%)'; }); setTimeout(() => el.remove(), 240);
}
function closeSheet(fromPop, instant) {
  if (!sheetEl) return false;
  const el = sheetEl; sheetEl = null; if (instant) el.remove(); else slideOut(el);
  if (sheetState) { sheetState = false; if (!fromPop) { try { history.back(); } catch {} } }
  return true;
}
// pull the pill at the top of a panel down to close it
function dragToClose(el) {
  const g = el.querySelector('.shgrab'), sh = el.querySelector('.sheet'); if (!g || !sh) return;
  let y0 = null, dy = 0, t0 = 0;
  g.onpointerdown = (e) => { y0 = e.clientY; dy = 0; t0 = performance.now(); sh.style.animation = 'none'; sh.style.transition = 'none'; try { g.setPointerCapture(e.pointerId); } catch {} };
  g.onpointermove = (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; el.style.background = `rgba(0,0,0,${0.6 * Math.max(0.1, 1 - dy / 500)})`; };
  const end = () => { if (y0 === null) return; const fast = dy / Math.max(1, performance.now() - t0) > 0.6; y0 = null;
    if (dy > 90 || (fast && dy > 25)) { closeSheet(); } else { sh.style.transition = 'transform .18s ease-out'; sh.style.transform = 'none'; el.style.background = ''; } };
  g.onpointerup = end; g.onpointercancel = end;
}
function showSheet(el) {
  closeSheet(false, true); sheetEl = el; el.onclick = (e) => { if (e.target === el || e.target.closest('.shx')) closeSheet(); };
  document.body.appendChild(el); dragToClose(el);
  try { history.pushState({ sheet: 1 }, ''); sheetState = true; } catch { sheetState = false; }
}
// the More tab: a pop-up panel to choose a page from
function moreSheet() {
  const el = document.createElement('div'); el.className = 'sheetbg';
  const I = { competition: '<path d="M7 3h10v3h3v2a4 4 0 0 1-4 4 5 5 0 0 1-3 2.6V17h3v2H8v-2h3v-2.4A5 5 0 0 1 8 12a4 4 0 0 1-4-4V6h3zM6 8a2 2 0 0 0 1 1.7V8zm12 0h-1v1.7A2 2 0 0 0 18 8z"/>', compare: '<path d="M8 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm8 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM2 19c0-3 2.7-5 6-5s6 2 6 5zm13 0c0-1.800-.7-3.200-1.800-4.200.9-.5 1.800-.8 2.800-.8 2.800 0 5 1.700 5 5z"/>', map: '<path d="M9 3 3 5.500v15L9 18l6 3 6-2.500v-15L15 6zm1 2.500 4 2v11l-4-2zM5 7l3-1.200v11L5 19zm14 10-3 1.200v-11L19 6z"/>' };
  const row = (href, ic, name, sub) => `<a class="moreitem" href="${href}"><svg viewBox="0 0 24 24">${I[ic]}</svg><span><b>${name}</b><small>${sub}</small></span></a>`;
  el.innerHTML = `<div class="sheet"><div class="shgrab"></div><div class="shhead"><div><h3>More</h3><div class="muted">Pick a page</div></div><button class="shx" aria-label="Close">✕</button></div>` +
    row('#/competition', 'competition', 'Competition', 'Events and XP contests') + row('#/compare', 'compare', 'Compare Players', 'Put two heroes side by side') + row('#/maps', 'map', 'Map', 'See the world') + `</div>`;
  el.addEventListener('click', (e) => { const a = e.target.closest('a.moreitem'); if (!a) return; e.preventDefault(); sheetState = false; closeSheet(); location.hash = a.getAttribute('href'); });
  showSheet(el);
}
$('#tabmore').onclick = () => { if (sheetEl) closeSheet(); else moreSheet(); };
addEventListener('popstate', () => { if (sheetEl) { sheetState = false; closeSheet(true); } });
// progress through the CURRENT level, 0..100
const lvlPct = (L, xp) => (L >= 99 ? 100 : Math.max(0, Math.min(100, ((Number(xp) - XT[L]) / (XT[L + 1] - XT[L])) * 100)));
const snapCache = {};
async function snapshotsOf(slug) { if (!snapCache[slug]) snapCache[slug] = api('xp_snapshots?player=eq.' + encodeURIComponent(slug) + '&select=taken_at,skills&order=taken_at.asc&limit=2000').catch(() => []); return snapCache[slug]; }
function skillSheet(id, r, ranks, gains, days, slug) {
  const sk = data.skills.find((x) => x.id === id), col = SKCOL[id] || '#c9a04a', xp = Number(r.xp), L = r.level, to99 = Math.max(0, XT[99] - xp), pct = lvlPct(L, xp), p99 = Math.min(100, (xp / XT[99]) * 100), next = L >= 99 ? 0 : XT[L + 1] - xp, rk = ranks[id] ? ranks[id](xp) : 0;
  const g = gains && gains[id] > 0 ? gains[id] : 0, per = ['day', 'week', 'month'][[1, 7, 30].indexOf(days)] || 'week';
  const row = (a, b, c = '') => `<div class="shr"><span>${a}</span><b ${c}>${b}</b></div>`;
  const el = document.createElement('div'); el.className = 'sheetbg';
  el.innerHTML = `<div class="sheet" style="--c:${col}"><div class="shgrab"></div><div class="shhead"><span class="sico big" style="background-image:url(${skillIcon(id)})"></span><div><h3>${esc(sk.name)}</h3><div class="muted">Level ${L} · ${nf(xp)} XP</div></div><button class="shx" aria-label="Close">✕</button></div>
  <h4>STATS</h4><div class="shst"><div><b style="color:${col}">${L}</b><small>Level</small></div><div><b>${nf(xp)}</b><small>Total XP</small></div><div><b>${rk ? '#' + nf(rk) : '–'}</b><small>Rank</small></div><div><b>${L >= 99 ? '–' : nf(next)}</b><small>To next lvl</small></div></div>
  <div class="shroad" style="margin-top:14px"><div class="ring" style="--p:${pct};--c:${col}"><span>${Math.floor(pct)}%</span></div><div class="shrows">${row('Current XP', nf(xp))}${row('XP to next level', L >= 99 ? '–' : nf(next))}${row('XP to 99', nf(to99))}${row('Level progress', pct.toFixed(1) + '%', `style="color:${col}"`)}${row('Status', L >= 99 ? 'Maxed!' : 'Level ' + L, 'class="ok"')}${g ? row('Gained this ' + per, '+' + nf(g), 'class="ok"') : ''}</div></div>
  <div class="shbar"><i style="width:${p99}%;background:${col}"></i></div><div class="shbl"><span>${p99.toFixed(1)}% to 99</span><span>${nf(XT[99])} XP needed</span></div>
  <h4>XP OVER TIME</h4><div class="pills chp">${[[1, '24h'], [7, '7 days'], [30, '30 days'], [0, 'All']].map(([d, l]) => `<button data-d="${d}">${l}</button>`).join('')}</div><div class="chbox"><span class="muted">Loading…</span></div></div>`;
  if (slug) (async () => {
    const snaps = await snapshotsOf(slug), all = snaps.filter((q) => q.skills && q.skills[id] != null).map((q) => ({ t: new Date(q.taken_at).getTime(), v: Number(q.skills[id]) }));
    if (xp > 0 && (!all.length || all[all.length - 1].v !== xp)) all.push({ t: Date.now(), v: xp });
    const pick = (d) => (d ? all.filter((p) => p.t >= Date.now() - d * 864e5) : all), box = el.querySelector('.chbox');
    const show = (d) => { el.querySelectorAll('.chp button').forEach((b) => b.classList.toggle('on', +b.dataset.d === d)); const pts = pick(d); box.innerHTML = lineChart(pts, { color: col, label: sk.name + ' XP' }); };
    el.querySelectorAll('.chp button').forEach((b) => (b.onclick = () => show(+b.dataset.d)));
    show([1, 7, 30, 0].find((d) => pick(d).length >= 2) ?? 0);
  })();
  showSheet(el);
}

async function player(slug) {
  const [pl] = await api('players?slug=eq.' + encodeURIComponent(slug) + '&select=*');
  if (!pl) { app.innerHTML = '<div class="card">That player was not found, or keeps their profile private.</div>'; return; }
  const [sk, mo, ac, bo] = await Promise.all([api('player_skills?player=eq.' + encodeURIComponent(slug) + '&select=*'), api('player_monsters?player=eq.' + encodeURIComponent(slug) + '&select=*&order=kc.desc'), api('player_achievements?player=eq.' + encodeURIComponent(slug) + '&select=*'), api('player_bones?player=eq.' + encodeURIComponent(slug) + '&select=*&order=xp_each.desc').catch(() => [])]);
  app.innerHTML = `<div class="card top"><div id="pt"></div><div><h1 style="margin:0">${esc(pl.name)} <button id="fol" class="folb"></button> ${pl.tcg && pl.tcg.col && Object.keys(pl.tcg.col).length ? '<button id="tcgb" class="tcgb" title="Trading cards" aria-label="Trading cards"><i></i><i></i><i></i></button>' : ''}</h1><div class="muted"><span class="dot ${pl.online ? 'on' : ''}"></span>${pl.online ? 'Online now' : 'Last seen ' + ago(pl.last_seen)}</div></div>
  <div class="stats"><div class="stat"><b>${pl.combat}</b><span>Combat level</span></div><div class="stat"><b>${nf(pl.total_level)}</b><span>Total level</span></div><div class="stat"><b>${nf(pl.total_xp)}</b><span>Total XP</span></div><div class="stat"><b>${dur(pl.play_ms)}</b><span>Time played</span></div><div class="stat"><b>${nf(pl.bones_buried)}</b><span>Bones buried</span></div><div class="stat"><b>${pl.sessions}</b><span>Sessions</span></div><div class="stat"><b>${day(pl.created_at)}</b><span>Joined</span></div></div></div>
  <div class="card"><h2>Skills</h2><div class="pills" id="gp"></div><div class="skgrid" id="sg"></div></div>
  <div class="card"><details><summary>Equipped items</summary><div id="eqg"></div><div class="muted" style="margin-top:6px">Tap an item to see its details.</div></details></div>
  ${pl.slug && pl.slug === mySlug() ? '<div class="card"><details><summary>Bank <span class="muted" id="bkn"></span></summary><div id="bkg"></div></details></div>' : ''}
  <div class="card"><details><summary>Adventurers' Guild <span class="muted" id="gsn"></span></summary><div id="gld"></div></details></div>
  <div class="card"><details><summary>Pets <span class="muted" id="pcn"></span></summary><div id="pets"></div></details></div>
  <div class="card"><details><summary>Monsters</summary>${mo.filter((m) => m.kc > 0).length ? table(['Monster', 'Kills', 'Best kill', 'Last kill'], mo.filter((m) => m.kc > 0).map((m) => [esc(mname(m.monster)), nf(m.kc), m.pb != null ? Number(m.pb).toFixed(1) + ' s' : '–', day(m.last_kill)])) : '<p class="muted">No kills recorded.</p>'}</details></div>
  <div class="card"><details><summary>Accomplishments</summary><div class="pills" id="acp"><button data-at="ach" class="on">Achievements</button><button data-at="q">Quests</button></div><div id="al"></div></details></div>`;
  $('#pt').appendChild(portrait(pl));
  { const fb = $('#fol'), paint = () => { const on = soc.isFollowing(pl.slug); fb.textContent = on ? '★ Following' : '☆ Follow'; fb.classList.toggle('on', on); }; paint(); fb.onclick = () => { soc.toggleFollow(pl.slug, pl.name); paint(); }; }
  { const G = pl.guild || {}, nm = [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']], r = rankOf(pl.guild_rank);
    $('#gsn').textContent = `${rankOf(pl.guild_rank).title} · rank ${pl.guild_rank || 1}`;
    $('#gld').innerHTML = `<div class="rkrow">${rankBadge(pl.guild_rank, 56)}<span class="muted">Fame ${nf(pl.guild_xp)} · ${esc(tierOf(r).name)} tier</span></div>` + table(['Jobs', 'Streak', 'Best streak', 'Completed'], nm.map(([k, n]) => { const x = G[k] || {}; return [n, nf(x.streak || 0), nf(x.best || 0), nf(x.done || 0)]; })); }
  { const have = new Set(pl.pets || []); $('#pcn').textContent = `${have.size} / ${data.pets.length}`;
    const card = (d) => `<div class="pet ${have.has(d.id) ? '' : 'off'}" data-pid="${d.id}" title="${esc(d.name)}${have.has(d.id) ? '' : ' (not found yet)'}"><div class="pp"></div><b>${esc(d.name)}</b><small>${d.kind === 'monster' ? esc(mname(d.monster)) : esc(sname(d.skill))}</small></div>`;
    $('#pets').innerHTML = [['skilling', 'Skilling pets'], ['monster', 'Monster pets']].map(([k, n]) => { const l = data.pets.filter((d) => d.kind === k); const all = have.size >= data.pets.length, show = all ? l : l.filter((d) => have.has(d.id)); return `<h3 class="pcat">${n} <span class="muted">${l.filter((d) => have.has(d.id)).length} / ${l.length}</span></h3>${show.length ? `<div class="petg">${show.map(card).join('')}</div>` : '<p class="muted">None yet.</p>'}`; }).join('');
    import('./wiki.js?v=26').then(({ petPic }) => { for (const el of $('#pets').querySelectorAll('.pet')) { const d = data.pets.find((x) => x.id === el.dataset.pid), u = petPic(d); if (u) el.querySelector('.pp').innerHTML = `<img src="${u}" width="56" height="56" alt="">`; } }).catch(() => {}); }
  { const tb = $('#tcgb'), mine = !!soc.getAccount() && soc.slugOf(soc.getAccount()) === pl.slug; if (tb && tb.addEventListener) tb.onclick = async () => {
    const [{ mountCollection }, { cardArt }, info] = await Promise.all([import('./tcg_ui.js?v=3'), import('./wiki.js?v=26'), fetch('data/tcg.json').then((r) => r.json())]);
    const art = await cardArt(), ov = document.createElement('div'); ov.className = 'tcgv open'; ov.innerHTML = '<div class="tcgw"><button class="tcg-x" data-x="1">✕</button><div id="tcgSite"></div></div>'; document.body.appendChild(ov);
    const shut = () => ov.remove(); ov.querySelector('[data-x]').onclick = shut; ov.onmousedown = (e) => { if (e.target === ov) shut(); };
    mountCollection(ov.querySelector('#tcgSite'), { info, col: pl.tcg.col, sleeve: pl.tcg.sleeve, binder: pl.tcg.binder, gr: pl.tcg.gr || {}, fav: pl.tcg.fav || {}, shown: pl.tcg.shown || {}, art, interactive: false, owner: pl.name, setsDone: pl.tcg.sets || [], cog: mine ? (await import('./tcg_account.js?v=1')).tcgOwner(pl.name) : null }); }; }
  drawEquip(pl); drawBank(pl);
  const got = Object.fromEntries(ac.map((a) => [a.achievement, a.unlocked_at]));
  const achHtml = `<p class="muted">Achievements ${ac.length} / ${data.achievements.length}</p>` + [...data.achievements].sort((a, b) => (got[b.id] ? 1 : 0) - (got[a.id] ? 1 : 0)).map((a) => `<div class="ach ${got[a.id] ? '' : 'lock'}"><span><b>${esc(a.name)}</b> <span class="muted">${esc(a.desc)}</span></span><span class="muted">${got[a.id] ? day(got[a.id]) : ''}</span></div>`).join('');
  const QL = (pl.quests && Array.isArray(pl.quests.list)) ? pl.quests.list : [], qHtml = `<p class="muted">Quests ${QL.filter((q) => q.state === 2).length} / ${QL.length} · ${nf((pl.quests && pl.quests.points) || 0)} Quest point${((pl.quests && pl.quests.points) || 0) === 1 ? '' : 's'}</p>` + (QL.length ? QL.map((q) => `<div class="qrow"><b>${esc(q.name)}</b> <span class="muted">${q.state === 2 ? '✔ Complete' : q.state === 1 ? 'In progress' : 'Not started'}</span>${q.state === 1 ? `<div class="muted">Met ${q.met} of ${q.total}: ${esc((q.who || []).map((n) => n.split(' ')[0]).join(', ') || 'nobody yet')}</div>` : ''}</div>`).join('') : '<p class="muted">No quests in the game yet.</p>');
  { const paintA = (t) => { $('#al').innerHTML = t === 'q' ? qHtml : achHtml; $('#acp').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.at === t)); }; $('#acp').querySelectorAll('button').forEach((b) => (b.onclick = () => paintA(b.dataset.at))); paintA('ach'); }
  const st = { days: 7 }, ranks = {};
  const drawSk = async () => {
    $('#gp').innerHTML = '<span class="muted" style="align-self:center">Gains over:</span>' + [[1, 'Day'], [7, 'Week'], [30, 'Month']].map(([d, l]) => `<button data-d="${d}" class="${d === st.days ? 'on' : ''}">${l}</button>`).join('');
    $('#gp').querySelectorAll('button').forEach((b) => (b.onclick = () => { st.days = +b.dataset.d; drawSk(); }));
    let gains = {}; try { for (const g of await api('rpc/player_gains', { p_slug: slug, p_since: since(st.days) })) gains[g.skill] = Number(g.gained); } catch {}
    const by = Object.fromEntries(sk.map((s) => [s.skill, s]));
    if (!ranks.loaded) { ranks.loaded = 1; try { const all = await api('player_skills?select=skill,xp&limit=20000'), g = {}; for (const x of all) (g[x.skill] ||= []).push(Number(x.xp)); for (const k in g) ranks[k] = (xp) => 1 + g[k].filter((v) => v > xp).length; } catch {} }
    $('#sg').innerHTML = data.skills.map((s) => { const r = by[s.id] || { level: 1, xp: 0 }, col = SKCOL[s.id] || '#c9a04a', pct = lvlPct(r.level, r.xp), rk = ranks[s.id] ? ranks[s.id](r.xp) : 0; return `<button class="skt" data-s="${s.id}" style="--c:${col}"><span class="sico" style="background-image:url(${skillIcon(s.id)})"></span><small>${esc(s.name)}</small><b>${r.level}</b><em>${rk ? '#' + nf(rk) : ''}</em><i style="width:${pct}%"></i></button>`; }).join('');
    $('#sg').querySelectorAll('.skt').forEach((b) => (b.onclick = () => skillSheet(b.dataset.s, by[b.dataset.s] || { level: 1, xp: 0 }, ranks, gains, st.days, slug)));
  };
  drawSk();
}

async function search(q) {
  const rows = await api('players?name=ilike.' + encodeURIComponent('*' + q + '*') + '&select=slug,name,combat,total_level&limit=30');
  app.innerHTML = `<div class="card"><h2>Results for “${esc(q)}”</h2>${rows.length ? table(['Player', 'Combat', 'Total level'], rows.map((p) => [`<a href="#/p/${p.slug}">${esc(p.name)}</a>`, p.combat, nf(p.total_level)])) : '<p class="muted">No players found.</p>'}</div>`;
}

const ctx = { app, api, rpc, push, esc, nf, data, since, ago, table, sicon, sname, lvlOfXp, base, anonKey: C.anonKey, alertDeps: null };
ctx.alertDeps = { api, lvlOfXp, sname };
// ---- hamburger menu: every page button lives here
const menuEl = $('#menu'), burger = $('#burger');
const closeMenu = () => { menuEl.hidden = true; burger.setAttribute('aria-expanded', 'false'); };
const menuOpen = () => !menuEl.hidden;
burger.onclick = (e) => { e.stopPropagation(); menuEl.hidden = !menuEl.hidden; burger.setAttribute('aria-expanded', String(!menuEl.hidden)); };
menuEl.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
document.addEventListener('click', (e) => { if (!menuEl.hidden && !e.target.closest('#menu')) closeMenu(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!closeSheet()) closeMenu(); } });
// bottom bar: Home, Profile (your account character, or the Account page until you set one), Wiki, More (a pop-up with Competition, Compare Players and Map)
const mySlug = () => soc.slugOf(soc.getAccount());
// the wiki's quest page asks for pop-up panels and for the signed-in hero's quest progress
window.__wikiHook = { showSheet, closeSheet, mine: async () => { const sl = mySlug(); if (!sl) return null; try { const [r] = await api('players?slug=eq.' + encodeURIComponent(sl) + '&select=quests'); return (r && r.quests && r.quests.list) || null; } catch { return null; } } };
const tabKey = () => { const [, k, a] = location.hash.split('/'); if (k === 'wiki') return 'wiki'; if (['calendar', 'competition', 'compare', 'maps'].includes(k)) return 'more'; if (k === 'account' || k === 'friends' || k === 'stats') return null; if (k === 'p') return decodeURIComponent(a || '').toLowerCase() === mySlug() && mySlug() ? 'profile' : ''; return ['', undefined, 'search'].includes(k) ? '' : null; };
const paintTabs = () => { const tp = document.getElementById('tabprofile'); if (tp) tp.setAttribute('href', mySlug() ? '#/p/' + encodeURIComponent(mySlug()) : '#/account'); document.querySelectorAll('#tabbar a, #tabbar button').forEach((a) => a.classList.toggle('on', a.dataset.k === tabKey())); };
soc.onChange(paintTabs);
const markMenu = () => { const k = location.hash.split('/')[1] || ''; paintTabs(); menuEl.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.getAttribute('href').split('/')[1] === k)); };
async function route() {
  closeMenu(); markMenu(); { const wb = document.getElementById('wikibar'); if (wb) { wb.hidden = location.hash.split('/')[1] !== 'wiki'; const wm = document.getElementById('wikimenu'); if (wm) wm.hidden = true; } }
  const [, kind, arg] = location.hash.split('/'); app.innerHTML = '<p class="muted">Loading…</p>';
  try {
    if (kind === 'wiki') { const { wikiPage } = await import('./wiki.js?v=26'); await wikiPage(app, location.hash.split('/').slice(2)); return; }
    if (kind === 'calendar' || kind === 'competition') { calendarPage(ctx); return; }
    if (kind === 'account') { await accountPage(ctx); return; }
    if (kind === 'admin') { const { adminPage } = await import('./admin.js?v=1'); await adminPage(app); return; } // staff login; talks to the game server through the database
    if (kind === 'maps') { const { mapsPage } = await import('./maps.js?v=1'); await mapsPage(app); return; } // needs no database
    if (!base || !C.anonKey || /PASTE/.test(C.anonKey)) { app.innerHTML = '<div class="card">Website not set up yet: open <code>www/config.js</code> and paste your Supabase <b>anon</b> (public) key.</div>'; return; }
    if (kind === 'friends') await friendsPage(ctx); else if (kind === 'stats') await statsPage(ctx); else if (kind === 'compare') await comparePage(ctx, decodeURIComponent(arg || ''), decodeURIComponent(location.hash.split('/')[3] || ''));
    else if (kind === 'p') await player(decodeURIComponent(arg || '').toLowerCase()); else if (kind === 'search') await search(decodeURIComponent(arg || '')); else await home();
  } catch (e) { app.innerHTML = `<div class="card">Could not reach the database. <span class="muted">${esc(e.message)}</span></div>`; }
}
await loadData(); soc.setSkillMeta(data.skills.map((s) => ({ id: s.id, name: s.name, color: SKCOL[s.id] || '#c9a04a', icon: skillIcon(s.id) })));
addEventListener('hashchange', route); route();
soc.syncWidget(base, C.anonKey); push.init(ctx);
if (soc.alertSettings().on && base && C.anonKey && !/PASTE/.test(C.anonKey)) al.start(ctx.alertDeps);

// Native Android back button (Capacitor): go back through pages, and only exit from the home page.
// In a normal browser the built-in Back button already works through the hash history.
try {
  const cap = window.Capacitor, App = cap && cap.Plugins && cap.Plugins.App;
  if (App && App.addListener) App.addListener('backButton', () => {
    if (closeSheet()) return; // a pop-up panel closes first
    if (menuOpen()) { closeMenu(); return; }
    const atHome = !location.hash || location.hash === '#' || location.hash === '#/';
    if (atHome) App.exitApp(); else history.back();
  });
} catch {}
