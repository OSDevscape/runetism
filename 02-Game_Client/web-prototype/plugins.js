// Runetism plugin system (RuneLite-inspired). Client-side framework: a vertical icon sidebar, expandable/collapsible
// panels, optional floating overlays, per-plugin settings and an enable/disable manager.
//
// A plugin is a plain object passed to registerPlugin(). Only `id`, `name` and `icon` are required:
//
//   registerPlugin({
//     id: 'mytool', name: 'My Tool', tagline: 'One line for the manager',
//     icon: (c, w) => { /* draw a 24x24 pixel-art icon on the 2D context c (see the helpers below) */ },
//     settings: [{ key: 'foo', label: 'Show foo', type: 'bool', default: true }],   // bool | select | skills
//     panel:   { live: true, render(el, api) { el.innerHTML = '...'; } },            // live = redraw once a second
//     overlay: { setting: 'overlay', render(el, api) { ... } },                       // optional floating box
//     onWelcome(api), onEvent(ev, api), onMessage(m, api), onState(api),               // all optional
//   });
//
// `api` gives a plugin everything it may use: api.S (game state, read it, do not change it), api.send(msg) (talk to the
// server), api.settings.get/set, api.data.get/set (small saved data), api.refresh(), api.host (item defs, icons, xp table...).
// Plugins never touch the framework's DOM or each other, so adding one means adding one file + one registerPlugin() call.
//
// Persistence goes through a `store` adapter ({ load(user), save(user, state) }). Today it is localStorage; when the
// Supabase backend exists, swap in an adapter that reads/writes a `plugin_settings` row per player. Nothing else changes.

const PLUGINS = new Map();
let fromUi = false, host = null, state = null, store = null, user = '', barEl, panelsEl, overlayEl, floatEl;

export const registerPlugin = (def) => { if (!def || !def.id || !def.name || !def.icon) throw new Error('plugin needs id, name, icon'); PLUGINS.set(def.id, { order: PLUGINS.size, defaultEnabled: true, settings: [], ...def }); };

// ---- storage adapter (replace with a Supabase-backed one later) ----
export const localStore = {
  load(u) { try { return JSON.parse(localStorage.getItem('osd.plugins.v1.' + u) || 'null'); } catch { return null; } },
  save(u, s) { try { localStorage.setItem('osd.plugins.v1.' + u, JSON.stringify(s)); } catch { /* storage can be unavailable; plugins still work for this session */ } },
};
const blank = () => ({ enabled: {}, open: {}, collapsed: {}, wide: {}, showSettings: {}, settings: {}, data: {}, overlayPos: {}, panelPos: {}, snap: {}, bar: {}, boxes: {} });
const persist = () => { if (store && user) store.save(user, state); };

// ---- tiny pixel-art helpers so plugin icons share the game's look ----
const OUT = '#16100a', BRONZE = '#b8773a', GOLD = '#e3b341', STONE = '#7d7870', WOOD = '#8a5a2b';
export const art = {
  OUT, BRONZE, GOLD, STONE, WOOD,
  poly(c, pts, fill) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 1; c.strokeStyle = OUT; c.stroke(); },
  circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); c.lineWidth = 1; c.strokeStyle = OUT; c.stroke(); },
};
const iconCache = {};
export function pluginIcon(def) {
  if (iconCache[def.id]) return iconCache[def.id];
  const cv = document.createElement('canvas'); cv.width = cv.height = 24; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
  try { def.icon(c, art); } catch { /* a broken icon must never break the sidebar */ }
  return (iconCache[def.id] = cv.toDataURL());
}

// ---- settings access ----
const flatSettings = (list) => list.flatMap((s) => (s.type === 'group' ? flatSettings(s.settings) : [s]));
const defaultsOf = (def) => Object.fromEntries(flatSettings(def.settings).map((s) => [s.key, s.default]));
const settingsOf = (id) => ({ ...defaultsOf(PLUGINS.get(id)), ...(state.settings[id] || {}) });
function makeApi(def) {
  const api = {
    id: def.id, host, get S() { return host.S(); }, send: (m) => host.send(m),
    settings: {
      get: (k) => settingsOf(def.id)[k],
      all: () => settingsOf(def.id),
      set: (k, v) => { (state.settings[def.id] ||= {})[k] = v; persist(); const s = flatSettings(def.settings).find((x) => x.key === k); if (s && s.onChange) s.onChange(v, api); if (def.id === 'snapboxes') renderSnap(); renderOverlay(def); const pe = panelEls.get(def.id); if (pe && !fromUi) delete pe.dataset.setDone; renderPanel(def); },
    },
    data: { get: (k, d) => ((state.data[def.id] || {})[k] ?? d), set: (k, v) => { (state.data[def.id] ||= {})[k] = v; persist(); } },
    refresh: () => { renderPanel(def); renderOverlay(def); },
    toast: (t) => host.toast(t),
  };
  return api;
}
const apis = new Map(); const apiOf = (def) => { let a = apis.get(def.id); if (!a) apis.set(def.id, (a = makeApi(def))); return a; };
const isOn = (def) => (def.core ? true : state.enabled[def.id] ?? def.defaultEnabled);

// ---- panels ----
const panelEls = new Map();
function ensurePanel(def) {
  let el = panelEls.get(def.id); if (el) return el;
  el = document.createElement('div'); el.className = 'pplug'; el.dataset.plugin = def.id;
  el.innerHTML = `<div class="ph"><img class="pico" src="${pluginIcon(def)}" alt=""><span class="pt"></span><button class="pb-set" title="Settings">⚙</button><button class="pb-wide" title="Wider / narrower">⤢</button><button class="pb-x" title="Close">✕</button></div><div class="pset"></div><div class="pbody"></div>`;
  el.querySelector('.pt').textContent = def.name;
  el.querySelector('.pb-x').onclick = () => setOpen(def.id, false);
  el.querySelector('.pb-wide').onclick = () => { state.wide[def.id] = !state.wide[def.id]; persist(); renderPanel(def); layout(); };
  el.querySelector('.pb-set').onclick = () => { state.showSettings[def.id] = !state.showSettings[def.id]; persist(); renderPanel(def); };
  panelEls.set(def.id, el); return el;
}
function place(def) { const el = panelEls.get(def.id); if (el && el.parentElement !== panelsEl) panelsEl.appendChild(el); layout(); } // panels always live in the dock on the right
function renderSettingsUi(def, box) {
  const cur = settingsOf(def.id), api = apiOf(def);
  if (!def.settings.length) { box.innerHTML = '<div class="pmute">This plugin has no settings.</div>'; return; }
  const was = [...box.querySelectorAll('details')].map((d) => d.open); // keep the groups the player opened
  const one = (s) => {
    if (s.type === 'bool') return `<label class="prow"><span>${host.esc(s.label)}</span><input type="checkbox" data-k="${s.key}" ${cur[s.key] ? 'checked' : ''}></label>`;
    if (s.type === 'select') return `<label class="prow"><span>${host.esc(s.label)}</span><select data-k="${s.key}">${s.options.map(([v, n]) => `<option value="${v}" ${String(cur[s.key]) === String(v) ? 'selected' : ''}>${host.esc(n)}</option>`).join('')}</select></label>`;
    if (s.type === 'skills') { const sel = new Set(cur[s.key] || Object.keys(host.skills())); return `<div class="prow col"><span>${host.esc(s.label)}</span><div class="skgrid">${Object.values(host.skills()).map((k) => `<label><input type="checkbox" data-sk="${s.key}" value="${k.id}" ${sel.has(k.id) ? 'checked' : ''}>${host.esc(k.name)}</label>`).join('')}</div><div class="prow"><button class="pbtn" data-all="${s.key}">All</button><button class="pbtn" data-none="${s.key}">None</button></div></div>`; }
    if (s.type === 'text') return `<label class="prow col"><span>${host.esc(s.label)}</span><input type="text" class="ptxt ${s.secret ? 'secret' : ''}" data-k="${s.key}" value="${host.esc(cur[s.key] ?? '')}" placeholder="${host.esc(s.placeholder || '')}" autocomplete="off" spellcheck="false"></label>`;
    if (s.type === 'textarea') return `<label class="prow col"><span>${host.esc(s.label)}</span><textarea class="ptxt ${s.secret ? 'secret' : ''}" rows="${s.rows || 2}" data-k="${s.key}" placeholder="${host.esc(s.placeholder || '')}" autocomplete="off" spellcheck="false">${host.esc(cur[s.key] ?? '')}</textarea></label>`;
    if (s.type === 'number') return `<label class="prow"><span>${host.esc(s.label)}</span><input type="number" class="pnum" data-k="${s.key}" value="${Number(cur[s.key] ?? 0)}" min="${s.min ?? 0}" ${s.max != null ? `max="${s.max}"` : ''}></label>`;
    if (s.type === 'group') return `<details class="pgrp"><summary>${host.esc(s.label)}</summary>${s.settings.map(one).join('')}</details>`;
    return '';
    };
  box.innerHTML = def.settings.map(one).join(''); box.querySelectorAll('details').forEach((d, i) => { if (was[i]) d.open = true; });
  box.querySelectorAll('[data-k]').forEach((e) => (e.onchange = () => { fromUi = true; try { api.settings.set(e.dataset.k, e.type === 'checkbox' ? e.checked : e.type === 'number' ? Math.max(0, Number(e.value) || 0) : e.value); } finally { fromUi = false; } })); // keep the boxes you are typing in (no rebuild)
  box.querySelectorAll('[data-sk]').forEach((e) => (e.onchange = () => { const k = e.dataset.sk, set = new Set(settingsOf(def.id)[k] || Object.keys(host.skills())); e.checked ? set.add(e.value) : set.delete(e.value); api.settings.set(k, [...set]); }));
  box.querySelectorAll('[data-all]').forEach((e) => (e.onclick = () => api.settings.set(e.dataset.all, Object.keys(host.skills()))));
  box.querySelectorAll('[data-none]').forEach((e) => (e.onclick = () => api.settings.set(e.dataset.none, [])));
}
export function renderPanel(def) {
  const el = panelEls.get(def.id); if (!el || !state.open[def.id]) return;
  el.classList.toggle('wide', !!state.wide[def.id]); 
  const sb = el.querySelector('.pset'); sb.style.display = state.showSettings[def.id] ? 'block' : 'none';
  if (state.showSettings[def.id] && !el.dataset.setDone) { renderSettingsUi(def, sb); el.dataset.setDone = '1'; }
  if (!state.showSettings[def.id]) delete el.dataset.setDone;
  const body = el.querySelector('.pbody');
  const open = [...body.querySelectorAll('details')].map((d) => d.open); // keep sections the player opened
  try { def.panel.render(body, apiOf(def)); body.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; }); } catch (e) { body.innerHTML = '<div class="pmute">This plugin hit a problem.</div>'; console.error('plugin', def.id, e); }
}
function setOpen(id, open) {
  const def = PLUGINS.get(id); if (!def) return;
  if (open) for (const [oid, was] of Object.entries(state.open)) if (was && oid !== id) { state.open[oid] = false; const oe = panelEls.get(oid); if (oe) oe.remove(); } // the dock shows ONE panel at a time
  state.open[id] = open; persist();
  const el = ensurePanel(def);
  if (open) { place(def); delete el.dataset.setDone; renderPanel(def); } else el.remove();
  renderBar(); layout();
}
const toggle = (id) => setOpen(id, !state.open[id]);

// ---- sidebar ----
function renderBar() {
  barEl.innerHTML = '';
  const defs = [...PLUGINS.values()].sort((a, b) => a.order - b.order);
  for (const def of defs.filter((d) => !d.core && isOn(d)).concat(defs.filter((d) => d.core))) {
    const b = document.createElement('button'); b.className = 'pbtn-ico' + (state.open[def.id] ? ' on' : '') + (def.core ? ' core' : ''); b.title = def.name + (def.tagline ? ' - ' + def.tagline : '');
    b.dataset.plugin = def.id; b.innerHTML = `<img src="${pluginIcon(def)}" alt="${def.name}">`; b.onclick = () => toggle(def.id); barEl.appendChild(b);
  }
}

// ---- layout: the icon column (far right) + the dock (open panels) push the whole game view to the left ----
const BAR_W = 44;
function layout() {
  if (!state || !barEl) return;
  const hidden = !!state.bar.hidden, open = [...PLUGINS.values()].filter((d) => state.open[d.id] && isOn(d)), wide = open.some((d) => state.wide[d.id]);
  const dockW = hidden || !open.length ? 0 : wide ? 440 : 300, barW = hidden ? 0 : BAR_W;
  const R = document.documentElement.style; R.setProperty('--barw', barW + 'px'); R.setProperty('--dockw', dockW + 'px'); R.setProperty('--dock', barW + dockW + 'px');
  barEl.style.display = hidden ? 'none' : ''; panelsEl.style.display = dockW ? '' : 'none';
  const t = document.getElementById('plugToggle'); if (t) t.classList.toggle('off', hidden);
  dispatchEvent(new Event('resize')); // the 3D view re-measures itself
}
export function toggleBar() { if (!state) return; state.bar.hidden = !state.bar.hidden; persist(); layout(); }

// ---- snapboxes: free-floating, invisible boxes that only show while you HOLD ALT. Drag a floating info box onto one (Alt held) and it
// appears there from then on. A snapbox itself can be moved anywhere (Alt + drag its edge). Each snapbox stacks what is in it vertically or horizontally.
let altDown = false, snapLayer = null;
const SB = () => { const b = state.boxes; if (!Array.isArray(b.list)) { b.list = [1, 2, 3].map((n) => ({ id: 'b' + n, n, x: 8 + (n - 1) * 210, y: 44, dir: 'v' })); b.next = 4; } return b; };
const snapOn = () => { const d = PLUGINS.get('snapboxes'); return !!(d && isOn(d)); };
function renderSnap() {
  if (!state) return;
  if (!snapLayer) { snapLayer = Object.assign(document.createElement('div'), { id: 'plugsnap' }); document.body.appendChild(snapLayer); }
  const on = snapOn(); snapLayer.style.display = on ? '' : 'none'; const list = on ? SB().list : [];
  for (const el of [...snapLayer.children]) if (!list.some((b) => b.id === el.dataset.id)) { for (const k of [...el.children]) overlayEl.appendChild(k); el.remove(); } // removed / switched off: contents float again
  for (const b of list) {
    let el = snapLayer.querySelector(`.snapbox[data-id="${b.id}"]`);
    if (!el) { el = document.createElement('div'); el.className = 'snapbox'; el.dataset.id = b.id; snapLayer.appendChild(el); }
    el.dataset.label = 'Box ' + b.n; el.className = 'snapbox ' + (b.dir === 'h' ? 'h' : 'v'); el.style.left = Math.max(0, b.x) + 'px'; el.style.top = Math.max(0, b.y) + 'px';
  }
  for (const [k] of overEls) { const def = PLUGINS.get(k.split(':')[0]); if (def) renderOverlay(def); }
}
// Alt + drag on the edge / empty part of a snapbox moves the whole box
addEventListener('mousedown', (e) => {
  if (!altDown || e.button !== 0) return; const box = e.target.closest && e.target.closest('.snapbox'); if (!box || e.target.closest('.pover')) return;
  const b = SB().list.find((x) => x.id === box.dataset.id); if (!b) return; e.preventDefault();
  const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  const mv = (ev) => { b.x = Math.max(0, Math.min(snapLayer.clientWidth - 40, ev.clientX - dx)); b.y = Math.max(0, Math.min(innerHeight - 30, ev.clientY - dy)); box.style.left = b.x + 'px'; box.style.top = b.y + 'px'; };
  const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); persist(); };
  addEventListener('mousemove', mv); addEventListener('mouseup', up);
}, true);
addEventListener('keydown', (e) => { if (e.key === 'Alt') { e.preventDefault(); if (!altDown) { altDown = true; document.body.classList.add('snapedit'); } } });
addEventListener('keyup', (e) => { if (e.key === 'Alt') { altDown = false; document.body.classList.remove('snapedit'); } });
addEventListener('blur', () => { altDown = false; document.body.classList.remove('snapedit'); });
export function listBoxes() { const out = []; for (const def of PLUGINS.values()) for (const ov of ovList(def)) out.push({ key: ovKey(def, ov), name: ov.label || def.name, snap: state && state.snap[ovKey(def, ov)] }); return out; }
export function listSnapBoxes() { return snapOn() ? SB().list.map((b) => ({ id: b.id, n: b.n, dir: b.dir })) : []; }
export function addSnapBox() { const B = SB(); let n = 1; while (B.list.some((b) => b.n === n)) n++; const i = B.list.length; B.list.push({ id: 'b' + n, n, x: 8 + (i % 4) * 210, y: 44 + Math.floor(i / 4) * 150, dir: 'v' }); persist(); renderSnap(); }
export function removeSnapBox(id) { const B = SB(); B.list = B.list.filter((b) => b.id !== id); for (const k of Object.keys(state.snap)) if (state.snap[k] === id) delete state.snap[k]; persist(); renderSnap(); }
export function setSnapDir(id, dir) { const b = SB().list.find((x) => x.id === id); if (b) { b.dir = dir === 'h' ? 'h' : 'v'; persist(); renderSnap(); } }
export function snapTo(key, id) { if (!id) delete state.snap[key]; else state.snap[key] = id; persist(); const def = PLUGINS.get(key.split(':')[0]); if (def) renderOverlay(def); }
export function snapChanged() { renderSnap(); }

// ---- overlays (small floating boxes for HUD-style plugins) ----
const overEls = new Map();
// A plugin's `overlay` can be one box or a list of boxes: [{ id, setting, render(el, api) }]. Each box is draggable and remembers its spot.
const ovList = (def) => { const o = typeof def.overlay === 'function' ? def.overlay(apiOf(def)) : def.overlay; return !o ? [] : Array.isArray(o) ? o : [o]; }; // may be one box, a list, or a function (boxes that come and go)
const ovKey = (def, ov) => def.id + (ov.id && ov.id !== 'main' ? ':' + ov.id : '');
function overlayShown(def, ov) { return !!ov && isOn(def) && (ov.show ? !!ov.show() : !!settingsOf(def.id)[ov.setting || 'overlay']); }
function anyOverlay(def) { return ovList(def).some((ov) => overlayShown(def, ov)); }
function renderOverlay(def) {
  const list = ovList(def), live = new Set(list.map((ov) => ovKey(def, ov)));
  for (const [k, e] of [...overEls]) if (k.split(':')[0] === def.id && !live.has(k)) { e.remove(); overEls.delete(k); } // boxes that no longer exist
  list.forEach((ov, n) => {
    const key = ovKey(def, ov); let el = overEls.get(key);
    if (!overlayShown(def, ov)) { if (el) { el.remove(); overEls.delete(key); } return; }
    if (!el) {
      el = document.createElement('div'); el.className = 'pover'; el.dataset.plugin = key; overlayEl.appendChild(el); overEls.set(key, el);
      const pos = state.overlayPos[key] || { x: Math.max(8, (overlayEl.clientWidth || innerWidth) - 580), y: 70 + n * 170 }; el.style.left = pos.x + 'px'; el.style.top = pos.y + 'px';
      let drag = null; // free boxes drag any time; a snapped box only while Alt is held (drop it outside the slots to set it free again)
      const slotAt = (x, y) => [...document.querySelectorAll('#plugsnap .snapbox')].find((s) => { const r = s.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
      el.onmousedown = (e) => {
        if (e.target.closest('button,input,select,a')) return; const snapped = el.classList.contains('snapped'); if (snapped && !altDown) return;
        const r = el.getBoundingClientRect(); if (snapped) { overlayEl.appendChild(el); el.classList.remove('snapped'); el.style.left = r.left + 'px'; el.style.top = r.top + 'px'; delete state.snap[key]; }
        drag = { dx: e.clientX - r.left, dy: e.clientY - r.top }; e.preventDefault();
      };
      addEventListener('mousemove', (e) => { if (!drag) return; el.style.left = Math.max(0, Math.min(overlayEl.clientWidth - 40, e.clientX - drag.dx)) + 'px'; el.style.top = Math.max(0, Math.min(innerHeight - 24, e.clientY - drag.dy)) + 'px'; document.querySelectorAll('#plugsnap .snapbox').forEach((s) => s.classList.toggle('hot', altDown && s === slotAt(e.clientX, e.clientY))); });
      addEventListener('mouseup', (e) => {
        if (!drag) return; drag = null; const s = altDown ? slotAt(e.clientX, e.clientY) : null; document.querySelectorAll('#plugsnap .snapbox.hot').forEach((x) => x.classList.remove('hot'));
        if (s) { state.snap[key] = s.dataset.id; renderOverlay(def); } else { delete state.snap[key]; state.overlayPos[key] = { x: el.offsetLeft, y: el.offsetTop }; }
        persist();
      });
    }
    const slot = state.snap[key] ? document.querySelector(`#plugsnap .snapbox[data-id="${state.snap[key]}"]`) : null;
    if (slot) { if (el.parentElement !== slot) slot.appendChild(el); el.classList.add('snapped'); el.style.left = el.style.top = ''; }
    else if (el.parentElement !== overlayEl) { overlayEl.appendChild(el); el.classList.remove('snapped'); const p = state.overlayPos[key] || { x: 40, y: 80 }; el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; }
    try { ov.render(el, apiOf(def)); } catch (e) { console.error('overlay', key, e); }
  });
}

// ---- the manager (always available; lists every plugin so players can switch them on/off and configure them) ----
registerPlugin({
  id: 'manager', name: 'Plugins', tagline: 'Turn plugins on or off', core: true, order: 999,
  icon: (c, a) => { a.circ(c, 12, 12, 8, a.BRONZE); a.circ(c, 12, 12, 3.2, '#3a2a1a'); for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4; c.fillStyle = a.GOLD; c.fillRect(Math.round(12 + Math.cos(t) * 9.5 - 1.5), Math.round(12 + Math.sin(t) * 9.5 - 1.5), 3, 3); } },
  panel: {
    render(el, api) {
      const list = [...PLUGINS.values()].filter((d) => !d.core).sort((a, b) => a.order - b.order);
      el.innerHTML = '<div class="pmute">Switch plugins on or off. Use ⚙ on a plugin panel to change its settings.</div>' + list.map((d) => `<div class="mgr"><img src="${pluginIcon(d)}" alt=""><div><b>${host.esc(d.name)}</b><small>${host.esc(d.tagline || '')}</small></div><div class="mgrbtns"><button class="pbtn" data-open="${d.id}" ${isOn(d) ? '' : 'disabled'}>Open</button><label class="sw"><input type="checkbox" data-en="${d.id}" ${isOn(d) ? 'checked' : ''}><i></i></label></div></div>`).join('');
      el.querySelectorAll('[data-en]').forEach((e) => (e.onchange = () => setEnabled(e.dataset.en, e.checked)));
      el.querySelectorAll('[data-open]').forEach((e) => (e.onclick = () => { setOpen(e.dataset.open, true); }));
    },
  },
});
export function setEnabled(id, on) {
  const def = PLUGINS.get(id); if (!def || def.core) return;
  state.enabled[id] = on; persist();
  if (!on) { state.open[id] = false; const el = panelEls.get(id); if (el) el.remove(); }
  renderBar(); renderOverlay(def); if (id === 'snapboxes') renderSnap(); layout(); const m = PLUGINS.get('manager'); renderPanel(m);
  if (on && def.onEnable) def.onEnable(apiOf(def));
}

// ---- lifecycle: client.js calls these ----
export const Plugins = {
  // Called once per login. `h` = the host API: { S(), send(msg), esc(s), iconUrl(id), toast(t), items(), skills(), xpTable(), drawAvatar(profile) }
  start(h, userName, adapter = localStore) {
    host = h; user = userName; store = adapter; state = { ...blank(), ...(store.load(user) || {}) };
    for (const k of Object.keys(blank())) state[k] ||= {};
    if (!barEl) {
      barEl = Object.assign(document.createElement('div'), { id: 'plugbar' }); panelsEl = Object.assign(document.createElement('div'), { id: 'plugpanels' }); overlayEl = Object.assign(document.createElement('div'), { id: 'plugover' }); floatEl = Object.assign(document.createElement('div'), { id: 'plugfloat' });
      document.body.append(barEl, panelsEl, floatEl, overlayEl);
    }
    panelsEl.innerHTML = ''; floatEl.innerHTML = ''; panelEls.clear(); overEls.forEach((e) => e.remove()); overEls.clear();
    renderBar(); renderSnap(); layout();
    { const t = document.getElementById('plugToggle'); if (t) t.onclick = toggleBar; }
    for (const def of PLUGINS.values()) { if (def.onWelcome && isOn(def)) def.onWelcome(apiOf(def)); renderOverlay(def); }
    for (const [id, open] of Object.entries(state.open)) if (open && PLUGINS.has(id) && isOn(PLUGINS.get(id))) setOpen(id, true);
    if (!this._timer) this._timer = setInterval(() => { for (const def of PLUGINS.values()) { if (!isOn(def)) continue; if (def.panel && def.panel.live && state.open[def.id]) renderPanel(def); if (anyOverlay(def)) renderOverlay(def); } }, 1000);
  },
  event(ev) { if (!state) return; for (const def of PLUGINS.values()) if (def.onEvent && isOn(def)) { try { def.onEvent(ev, apiOf(def)); } catch (e) { console.error('plugin', def.id, e); } } },
  message(m) { if (!state) return; for (const def of PLUGINS.values()) if (def.onMessage && isOn(def)) { try { def.onMessage(m, apiOf(def)); } catch (e) { console.error('plugin', def.id, e); } } },
  state() { // the game state changed (inventory, skills, ...): let plugins react, then redraw the open non-live panels
    if (!state) return; const t = performance.now(); if (t - (this._last || 0) < 250) return; this._last = t;
    for (const def of PLUGINS.values()) { if (!isOn(def)) continue; if (def.onState) { try { def.onState(apiOf(def)); } catch (e) { console.error('plugin', def.id, e); } } if (def.panel && def.panel.watch && state.open[def.id]) renderPanel(def); }
  },
  list: () => [...PLUGINS.values()], open: (id) => setOpen(id, true), setEnabled,
};
