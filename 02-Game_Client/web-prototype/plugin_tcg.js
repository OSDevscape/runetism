// Trading cards (0.82), inspired by RuneLite's OSRS TCG plugin. XP you gain turns into card coins; coins buy packs of 7 cards.
// This file is the game side: the dock panel, the card hub (Packs / Binder / Shop / Sets), the pack reveal. The cards themselves are drawn by tcg_ui.js.
import { registerPlugin } from './plugins.js?v=11';
import { cardArt } from './bestiary.js?v=7';
import { cardArtUrl } from './gltf_art.js?v=2';
import { mountCollection, cardHtml, coverHtml, backHtml, cardOf, parseKey, RARN, setSleeves, openSell, updateSell, closeSell, tierOf, gradeText } from './tcg_ui.js?v=3';

let A = null, ov = null, tab = 'packs', coll = null, reveal = null; const sig = { v: '' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = () => A && A.S.info && A.S.info.tcg, T = () => A && A.S.me && A.S.me.tcg;
const art = (c, v) => { try { return cardArtUrl(c, v) || cardArt(c, A.S); } catch { return ''; } }; // rendered portrait first (v 'a' = alt art)
const total = (t) => Object.keys(t.col).filter((k) => !/[*+]$/.test(k)).length;

function ensure() {
  if (ov) return ov; ov = document.createElement('div'); ov.className = 'tcgv'; document.body.appendChild(ov);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); }); return ov;
}
function close() { if (ov) ov.classList.remove('open'); coll = null; reveal = null; closeSell(); }
function open(t) { if (!I() || !T()) return; if (t) tab = t; ensure().classList.add('open'); render(); }

function render() {
  if (!ov || !ov.classList.contains('open')) return; const info = I(), t = T(); if (!info || !t) return; setSleeves(info.sleeves);
  const tabs = [['packs', 'Packs'], ['binder', 'Binder'], ['shop', 'Shop'], ['sets', 'Sets']];
  let body = '';
  if (reveal) body = revealHtml(); else if (tab === 'packs') body = packsHtml(info, t); else if (tab === 'shop') body = shopHtml(info, t); else if (tab === 'sets') body = setsHtml(info, t); else body = '<div id="tcgBind"></div>';
  ov.innerHTML = `<div class="tcgw"><button class="tcg-x" data-x="1">✕</button><span class="tcg-coins">🪙 ${t.credits.toLocaleString()} card coins</span><h3>Trading cards</h3>
    <div class="tcg-tabs">${tabs.map(([k, n]) => `<button data-t="${k}" class="${!reveal && tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}</div>`;
  ov.querySelector('[data-x]').onclick = close; ov.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { reveal = null; tab = b.dataset.t; coll = null; render(); }));
  if (!reveal && tab === 'binder') { coll = mountCollection(ov.querySelector('#tcgBind'), binderOpts(info, t)); }
  wire(info, t);
}
const binderOpts = (info, t) => ({ info, col: t.col, sleeve: t.sleeve, binder: t.binder, art, interactive: true, act: (m) => A.send(m), setsDone: Object.keys(t.sets || {}), gr: t.gr, fav: t.fav, shown: t.shown || {}, credits: t.credits });

function packsHtml(info, t) {
  const sel = (c) => t.covers[c] || 0;
  return `<div class="tcg-packs">${info.packs.map((p) => `<div class="tcg-pk" data-pk="${p.id}">${coverHtml(p.id, sel(p.id), { name: p.name.replace(' Pack', ''), style: info.covers[p.id][sel(p.id)], w: 96 })}
    <b>${esc(p.name)}</b><div>${esc(p.blurb)}</div><div class="tcg-dots">${info.covers[p.id].map((n, i) => `<button title="${esc(n)}" data-cv="${p.id}:${i}" class="${sel(p.id) === i ? 'on' : ''}" style="background:${['#c8902a', '#7a828c', '#3a7bd8', '#d04a3a', '#8a4ad8'][i]}"></button>`).join('')}</div>
    ${(t.packs && t.packs[p.id]) ? `<div><b>Free packs: ${t.packs[p.id]}</b> <button class="tcg-btn gold" data-free="${p.id}">Open free pack</button></div>` : ''}
    <button class="tcg-btn gold" data-buy="${p.id}:1" ${t.credits < p.price ? 'disabled' : ''}>Open 1 · ${p.price}</button> <button class="tcg-btn" data-buy="${p.id}:5" ${t.credits < p.price * 5 ? 'disabled' : ''}>Open 5 · ${p.price * 5}</button></div>`).join('')}</div>
    <p class="tcg-back-note">Each pack has ${info.packSize} cards. You earn 1 coin for every ${info.xpPerCredit} XP you gain. Cards can be foil (about 1 in 8). Every card has a grade from F to S. Spare cards sell for coins.</p>
    <div class="tcg-row"><button class="tcg-btn" data-dupes="1">Sell spare cards…</button></div>`;
}
function shopHtml(info, t) {
  const row = (kind, list, own, cur) => `<h4>${kind === 'sleeve' ? 'Sleeves (a trim round each card)' : 'Binders (the colour of your collection)'}</h4><div class="tcg-shop">${list.map((x) => `<div class="tcg-it"><div class="tcg-sw" style="background:${x.id === 'rainbow' ? 'linear-gradient(90deg,#f33,#fb3,#3d6,#3bf,#a5f)' : x.color || '#444'}"></div>${esc(x.name)}<br>${own.includes(x.id) ? `<button class="tcg-btn ${cur === x.id ? 'gold' : ''}" data-shop="${kind}:${x.id}">${cur === x.id ? 'In use' : 'Use'}</button>` : `<button class="tcg-btn" data-shop="${kind}:${x.id}" ${t.credits < x.price ? 'disabled' : ''}>Buy · ${x.price}</button>`}</div>`).join('')}</div>`;
  return row('sleeve', info.sleeves, t.own.sleeves, t.sleeve) + row('binder', info.binders, t.own.binders, t.binder) + `<h4>Alt art cards</h4><p class="tcg-back-note">Open any card in your Binder and press "Buy alt art".</p>`;
}
function setsHtml(info, t) {
  const have = (id) => (t.col[id] || 0) + (t.col[id + '*'] || 0) + (t.col[id + '+'] || 0);
  return `<p class="tcg-back-note">Collect every card in a set for a coin reward (once).</p>` + info.sets.map((s) => { const n = s.cards.filter((id) => have(id) > 0).length, done = !!t.sets[s.id]; return `<div class="tcg-setrow ${done ? 'done' : ''}"><b>${esc(s.name)}</b><span>${n}/${s.cards.length} · ${done ? 'Done!' : 'Reward ' + s.reward}</span></div>`; }).join('');
}
function revealHtml() {
  const r = reveal, info = I(), t = T(), keys = r.packs[r.i], by = Object.fromEntries(info.cards.map((x) => [x[0], cardOf(x)]));
  const rolled = (r.rolls && r.rolls[r.i]) || [], cells = keys.map((k, n) => { const { id, v } = parseKey(k), c = by[id], up = r.up.has(n), fresh = r.fresh.has(k); return `<div class="tcg-slot" data-flip="${n}">${up ? cardHtml(c, { v, art, sleeve: t.sleeve, grade: Number.isInteger(rolled[n]) ? rolled[n] : (t.gr || {})[k] }) + (fresh ? '<span class="tcg-new">NEW</span>' : '') : backHtml(t.sleeve)}</div>`; }).join('');
  const all = r.up.size >= keys.length, flipped = keys.map((k, n) => (r.up.has(n) ? rolled[n] : null)).filter(Number.isInteger), best = flipped.length ? Math.max(...flipped) : null;
  return `<div class="tcg-reveal"><b>Pack ${r.i + 1} of ${r.packs.length}</b><div class="tcg-row">${cells}</div>${best !== null && keys.length > 1 ? `<div class="tcg-best">Best grade in this pack: <b>${gradeText(best)}%</b> <em class="tier t${tierOf(best)}">${tierOf(best)}</em></div>` : ''}${all ? (r.i < r.packs.length - 1 ? '<button class="tcg-btn gold" data-next="1">Next pack</button>' : '<button class="tcg-btn gold" data-done="1">Done</button>') : '<button class="tcg-btn" data-all="1">Reveal all</button>'}</div>`;
}
function wire(info, t) {
  const on = (q, fn) => ov.querySelectorAll(q).forEach((e) => (e.onclick = (ev) => { ev.stopPropagation(); fn(e); }));
  on('[data-cv]', (e) => { const [c, i] = e.dataset.cv.split(':'); A.send({ type: 'tcgCover', cat: c, style: +i }); });
  on('[data-buy]', (e) => { const [c, n] = e.dataset.buy.split(':'); A.send({ type: 'tcgOpen', cat: c, n: +n }); });
  on('[data-free]', (e) => A.send({ type: 'tcgOpenOwned', cat: e.dataset.free, n: 1 }));
  on('[data-dupes]', () => openSell(binderOpts(info, t)));
  on('[data-shop]', (e) => { const [k, id] = e.dataset.shop.split(':'); A.send({ type: 'tcgShop', kind: k, id }); });
  on('[data-flip]', (e) => { if (reveal) { reveal.up.add(+e.dataset.flip); render(); } });
  on('[data-all]', () => { reveal.packs[reveal.i].forEach((_, n) => reveal.up.add(n)); render(); });
  on('[data-next]', () => { reveal.i++; reveal.up = new Set(); render(); });
  on('[data-done]', () => { reveal = null; tab = 'binder'; render(); });
}

registerPlugin({
  id: 'tcg', name: 'Trading cards', tagline: 'Earn coins from XP, open packs, collect every card', order: 6, defaultEnabled: true,
  icon: (c, a) => { a.poly(c, [[6, 4], [18, 4], [18, 21], [6, 21]], '#f1e3bd'); c.fillStyle = '#b02a2a'; c.fillRect(8, 6, 8, 3); c.fillStyle = '#4a8ac8'; c.fillRect(8, 11, 8, 7); },
  settings: [],
  onWelcome(api) { A = api; reveal = null; },
  onEvent(ev, api) {
    A = api; if (ev.to && api.S.myId && ev.to !== api.S.myId) return;
    if (ev.type === 'tcgPack') { const t = T(); reveal = { packs: ev.packs, i: 0, up: new Set(), fresh: new Set(ev.fresh || []) }; ev.packs.length === 1 && ev.alt && (reveal.up = new Set([0])); open(); }
    else if (ev.type === 'tcgSold') api.toast(`Sold ${ev.n} cards for ${ev.gain} card coins`);
    else if (ev.type === 'tcgSet') api.toast('Set complete! +' + ev.reward + ' card coins');
  },
  onState(api) { A = api; const t = T(); if (!t) return; const s = JSON.stringify([t.credits, t.fav, t.shown, t.gr, t.packs, Object.keys(t.col).length, total(t), Object.keys(t.col).length, t.sleeve, t.binder, t.own.sleeves.length, t.own.binders.length, t.covers]); if (s !== sig.v) { sig.v = s; updateSell(binderOpts(I(), t)); if (ov && ov.classList.contains('open') && !reveal) { if (tab === 'binder' && coll) { ov.querySelector('.tcg-coins').textContent = `🪙 ${t.credits.toLocaleString()} card coins`; coll.redraw({ col: t.col, gr: t.gr, fav: t.fav, sleeve: t.sleeve, binder: t.binder, setsDone: Object.keys(t.sets || {}) }); } else render(); } api.refresh(); } },
  panel: {
    live: true,
    render(el, api) {
      A = api; const t = T(), info = I(); const h = !t || !info ? '<div class="pmute">Loading…</div>' : `<div class="prow"><span>Card coins</span><b>${t.credits.toLocaleString()}</b></div><div class="prow"><span>Cards</span><b>${total(t)} / ${info.cards.length}</b></div><div class="prow"><span>Packs opened</span><b>${t.opened}</b></div>
        <button class="pbtn" data-o="packs">Open packs</button> <button class="pbtn" data-o="binder">My collection</button> <button class="pbtn" data-o="shop">Shop</button><div class="pmute">Earn 1 coin for every ${info.xpPerCredit} XP.</div>`;
      if (el._h !== h) { el._h = h; el.innerHTML = h; el.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => open(b.dataset.o))); }
    },
  },
});
window.__tcg = { open, close };
