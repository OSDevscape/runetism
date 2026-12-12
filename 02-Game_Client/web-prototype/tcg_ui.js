// Runetism TCG screens (0.82), shared by the game and the website. No game code in here: the caller passes the catalog (info.tcg),
// the player's cards, and an art(card) function that returns a picture URL (or '' to use the drawn emblem).
export const RARN = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const parseKey = (k) => { const s = k.slice(-1); return s === '*' ? { id: k.slice(0, -1), v: 'f' } : s === '+' ? { id: k.slice(0, -1), v: 'a' } : { id: k, v: '' }; };
export const TIERS = [['S', 9500], ['A', 9000], ['B', 8500], ['C', 8000], ['D', 7500], ['E', 7000], ['F', 0]];
export const tierOf = (g) => (TIERS.find(([, lo]) => g >= lo) || TIERS[6])[0];
export const gradeText = (g) => (g / 100).toFixed(2);
export const cardOf = (row) => ({ id: row[0], k: row[1], ref: row[2], n: row[3], c: row[4], r: row[5], t: row[6], s: row[7] || [], mp: !!row[8], ic: row[9] || [] });
// what a spare card sells for (same maths as the server): rarity, then foil/alt, then the grade
export const sellPrice = (info, c, v, g) => Math.max(1, Math.round(info.sell[c.r] * (v === 'f' ? info.foilMult : v === 'a' ? info.altMult : 1) * (Number.isInteger(g) && info.gradeMult ? info.gradeMult[TIERS.findIndex(([, lo]) => g >= lo)] : 1)));

// ---- guild cards use the picture from the guild house sign (a plaque with the guild's skill icons), or the one icon of a guild room ----
// skillIcon(id) gives a 24x24 pixel icon as a data URL (skillicons.js). Returns a data URL for the card art, or '' for any other card.
export function guildArt(c, skillIcon) {
  if ((c.k !== 'guild' && c.k !== 'room') || !c.ic || !c.ic.length) return '';
  const one = c.ic.length === 1, W = 192, H = 130, im = (id, x, y, z) => `<image href="${skillIcon(id)}" x="${x}" y="${y}" width="${z}" height="${z}" image-rendering="pixelated" style="image-rendering:pixelated"/>`;
  const plaque = one ? `<rect x="50" y="22" width="92" height="86" rx="6" fill="#3a2814" stroke="#e3b341" stroke-width="4"/>${im(c.ic[0], 56, 28, 80)}` : `<rect x="8" y="30" width="176" height="70" rx="5" fill="#3a2814" stroke="#e3b341" stroke-width="4"/>${c.ic.map((id, k) => im(id, 14 + k * 56, 36, 54)).join('')}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#d2c4a2"/><rect y="0" width="${W}" height="10" fill="#4e3822"/><rect y="${H - 10}" width="${W}" height="10" fill="#6e6e66"/><rect x="0" y="0" width="8" height="${H}" fill="#4e3822"/><rect x="${W - 8}" width="8" height="${H}" fill="#4e3822"/>${plaque}</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

// ---- the card back: the game logo (gold heptagon, rune R, blue diamond) with the Hiscores podium underneath ----
export const BACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280"><defs><radialGradient id="tb" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#1f5a63"/><stop offset=".55" stop-color="#0f2d36"/><stop offset="1" stop-color="#071318"/></radialGradient><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a0"/><stop offset=".5" stop-color="#e0a93a"/><stop offset="1" stop-color="#8a5a14"/></linearGradient></defs>
<rect width="200" height="280" rx="14" fill="url(#tb)"/><rect x="7" y="7" width="186" height="266" rx="10" fill="none" stroke="url(#tg)" stroke-width="3"/><rect x="14" y="14" width="172" height="252" rx="7" fill="none" stroke="#e0a93a" stroke-opacity=".45" stroke-width="1" stroke-dasharray="3 4"/>
<g fill="none" stroke="#e0a93a" stroke-opacity=".18" stroke-width="1">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M100 120 L${100 + 120 * Math.cos(i * Math.PI / 4)} ${120 + 120 * Math.sin(i * Math.PI / 4)}"/>`).join('')}</g>
<polygon points="${[0, 1, 2, 3, 4, 5, 6].map((i) => `${(100 + 62 * Math.sin(i * 2 * Math.PI / 7)).toFixed(1)},${(112 - 62 * Math.cos(i * 2 * Math.PI / 7)).toFixed(1)}`).join(' ')}" fill="#0b2128" stroke="url(#tg)" stroke-width="7" stroke-linejoin="round"/>
<polygon points="${[0, 1, 2, 3, 4, 5, 6].map((i) => `${(100 + 48 * Math.sin(i * 2 * Math.PI / 7)).toFixed(1)},${(112 - 48 * Math.cos(i * 2 * Math.PI / 7)).toFixed(1)}`).join(' ')}" fill="none" stroke="#5fe0e8" stroke-opacity=".5" stroke-width="1.5"/>
<path d="M82 140 V86 H108 Q124 86 124 101 Q124 114 110 117 L126 140 H113 L99 119 H93 V140 Z M93 96 V109 H106 Q113 109 113 102.500 Q113 96 106 96 Z" fill="url(#tg)" fill-rule="evenodd"/>
<polygon points="128,128 138,140 128,152 118,140" fill="#4aa8ff" stroke="#bfe4ff" stroke-width="1.5"/>
<text x="100" y="205" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="25" letter-spacing="4" fill="url(#tg)" stroke="#3a2406" stroke-width=".6">RUNETISM</text>
<text x="100" y="222" text-anchor="middle" font-family="Georgia,serif" font-size="9" letter-spacing="5" fill="#9fd8dc">TRADING CARDS</text>
<g transform="translate(100 246)"><rect x="-27" y="-2" width="16" height="12" fill="#c0c8d0" stroke="#3a2406"/><rect x="-9" y="-9" width="18" height="19" fill="#e0a93a" stroke="#3a2406"/><rect x="11" y="1" width="16" height="9" fill="#b07a3a" stroke="#3a2406"/><text x="-19" y="7" font-size="8" text-anchor="middle" font-family="Georgia" font-weight="bold" fill="#222">2</text><text x="0" y="5" font-size="10" text-anchor="middle" font-family="Georgia" font-weight="bold" fill="#222">1</text><text x="19" y="8" font-size="7" text-anchor="middle" font-family="Georgia" font-weight="bold" fill="#222">3</text></g></svg>`;
export const BACK_URL = 'data:image/svg+xml;utf8,' + encodeURIComponent(BACK_SVG);
export const backHtml = (sleeve) => `<div class="tc back" style="${sleeveStyle(sleeve)}"><div class="tc-in"><img src="${BACK_URL}" alt="Card back"></div></div>`;

// ---- sleeves put a trim round the card ----
let SL = {}; export const setSleeves = (list) => { SL = Object.fromEntries((list || []).map((s) => [s.id, s])); };
function sleeveStyle(id) { const s = SL[id]; if (!s || !s.color) return ''; return s.id === 'rainbow' ? '--sl:linear-gradient(135deg,#f33,#fb3,#3d6,#3bf,#a5f,#f3a)' : `--sl:${s.color}`; }

// ---- one card ----
// o: { v:'' | 'f' | 'a', owned:true, count, sleeve, art, size:'s'|'m'|'l' }
export function cardHtml(c, o = {}) {
  const v = o.v || '', owned = o.owned !== false, show = owned || o.peek, img = show && o.art ? o.art(c, v) : '', glyph = (c.n || '?').trim().charAt(0).toUpperCase();
  const art = !show ? '<div class="tc-q">?</div>' : img ? `<img src="${img}" alt="">` : `<div class="tc-g">${esc(glyph)}</div>`;
  return `<div class="tc r${c.r} k-${c.c} ${v === 'f' ? 'foil' : ''} ${v === 'a' ? 'alt' : ''} ${owned ? '' : 'locked'} ${o.size || ''} ${o.sleeve && o.sleeve !== 'none' ? 'sleeved' : ''}" style="${sleeveStyle(o.sleeve)}" data-card="${esc(c.id)}"><div class="tc-in">
    <div class="tc-h"><b>${show ? esc(c.n) : '???'}</b></div><div class="tc-art">${art}${v === 'a' ? '<i class="tc-rays"></i>' : ''}</div>
    <div class="tc-f"><span>${show ? esc(c.t) : ''}</span><em>${RARN[c.r]}</em></div>${v === 'f' ? '<i class="tc-shine"></i><span class="tc-tag">FOIL</span>' : ''}${v === 'a' ? '<span class="tc-tag">ALT ART</span>' : ''}${o.count > 1 ? `<span class="tc-ct">x${o.count}</span>` : ''}${owned && Number.isInteger(o.grade) ? `<span class="tc-gr t${tierOf(o.grade)}" title="Grade ${gradeText(o.grade)}%">${tierOf(o.grade)}</span>` : ''}${owned && o.fav ? '<span class="tc-fav">★</span>' : ''}</div></div>`;
}

// ---- pack covers: 5 styles per category ----
const PAL = { // [dark, light, accent] for the five styles of every category
  items: [['#5a3a0a', '#c8902a', '#ffe9a0'], ['#4a3320', '#9a6a3a', '#f0d8a8'], ['#3a2a08', '#e8b830', '#fff4b0'], ['#12306a', '#3a7bd8', '#bfe4ff'], ['#7a2a50', '#f06aa8', '#ffe0f0']],
  armor: [['#5a3418', '#b87a3a', '#f0c890'], ['#2a2e34', '#7a828c', '#e0e6ee'], ['#16305a', '#4a82c8', '#cfe4ff'], ['#601818', '#d04a3a', '#ffd0c0'], ['#5a4208', '#e8b830', '#fff0a8']],
  weapons: [['#2a3038', '#9aa4b0', '#ffffff'], ['#5a1a08', '#e8702a', '#ffd8a0'], ['#103a50', '#58b8e0', '#e0f8ff'], ['#124a1c', '#4ab84a', '#d8ffc8'], ['#321458', '#8a4ad8', '#ecd8ff']],
  outfits: [['#1c4a1c', '#58a838', '#d8f4b0'], ['#40403a', '#8a8a78', '#ece8d0'], ['#103a60', '#3a90c8', '#cdeeff'], ['#5a2008', '#e0602a', '#ffd098'], ['#2a5a18', '#98c838', '#f8ffb0']],
  capes: [['#5a1018', '#c8283a', '#ffc8c8'], ['#101e48', '#3a5ab8', '#c8d8ff'], ['#124018', '#38a048', '#c8f4c0'], ['#321450', '#9a58c8', '#ecd0ff'], ['#4a3408', '#d8a830', '#fff0b0']],
  pets: [['#2a5a20', '#78c050', '#e8ffc8'], ['#5a2410', '#e0702a', '#ffe0b0'], ['#12384a', '#58b0d0', '#e0f8ff'], ['#1c1440', '#5a4ab0', '#d8d0ff'], ['#2a4a70', '#78b0e8', '#f0f8ff']],
  monsters: [['#1a3a2a', '#4a8a5a', '#c8f0d0'], ['#5a2008', '#c8501a', '#ffd0a0'], ['#2a2a38', '#7a7a98', '#e0e0f8'], ['#103a54', '#4ab0d8', '#e0f8ff'], ['#2a0e44', '#8a3ad0', '#f0d0ff']],
  npcs: [['#4a3a20', '#b89858', '#f8ecc8'], ['#3a2a0a', '#c89a30', '#ffeaa0'], ['#4a2010', '#a8602a', '#ffd8a8'], ['#1c2a48', '#4a68a8', '#d0e0ff'], ['#3a1a40', '#9a5aa8', '#f4d8f8']],
};
const GLYPH = { // a simple emblem per category (24x24 box)
  items: '<path d="M6 9h12l-1 11H7z M9 9V6a3 3 0 016 0v3" />', armor: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', weapons: '<path d="M18 3l3 3-9 9-3-3z M8 13l3 3-3 3-3-3z M6 18l-3 3"/>',
  outfits: '<path d="M8 4l4 3 4-3 5 4-3 4-2-1v9H8v-9l-2 1-3-4z"/>', capes: '<path d="M7 3h10l3 17-8-3-8 3z"/>', pets: '<circle cx="8" cy="9" r="2.200"/><circle cx="16" cy="9" r="2.200"/><circle cx="12" cy="6" r="2"/><path d="M12 12c4 0 6 4 6 6s-3 2-6 2-6 0-6-2 2-6 6-6z"/>',
  monsters: '<path d="M5 20c0-8 3-14 7-14s7 6 7 14l-3-2-2 2-2-2-2 2-2-2z"/><circle cx="9.500" cy="12" r="1.300" fill="#000"/><circle cx="14.500" cy="12" r="1.300" fill="#000"/>', npcs: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-6 4-8 8-8s8 2 8 8z"/>',
};
export function coverHtml(cat, style, o = {}) {
  const pal = (PAL[cat] || PAL.items)[style % 5], id = 'cv' + cat + style + (o.uid || ''), w = o.w || 96;
  const pat = [`<path d="M0 0L200 280M200 0L0 280" stroke="${pal[2]}" stroke-opacity=".14" stroke-width="10"/>`, `<circle cx="100" cy="140" r="90" fill="none" stroke="${pal[2]}" stroke-opacity=".2" stroke-width="6"/>`, `<path d="M0 60h200M0 120h200M0 180h200M0 240h200" stroke="${pal[2]}" stroke-opacity=".15" stroke-width="6"/>`, `<path d="M100 10l30 130-30 130-30-130z" fill="${pal[2]}" fill-opacity=".14"/>`, `<g fill="${pal[2]}" fill-opacity=".16">${[20, 70, 130, 180].map((x) => [30, 110, 190].map((y) => `<circle cx="${x}" cy="${y + (x % 20 ? 20 : 0)}" r="9"/>`).join('')).join('')}</g>`][(style + (cat.length)) % 5];
  return `<svg class="tcg-cover" width="${w}" viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${pal[1]}"/><stop offset="1" stop-color="${pal[0]}"/></linearGradient></defs>
<rect width="200" height="280" rx="14" fill="url(#${id})"/>${pat}<rect x="8" y="8" width="184" height="264" rx="9" fill="none" stroke="${pal[2]}" stroke-width="3"/><rect x="30" y="22" width="140" height="30" rx="5" fill="#000" fill-opacity=".38"/><text x="100" y="43" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="17" letter-spacing="3" fill="${pal[2]}">RUNETISM</text>
<g transform="translate(52 76) scale(4.200)" fill="${pal[2]}" stroke="#000" stroke-opacity=".5" stroke-width=".5" stroke-linejoin="round">${GLYPH[cat] || GLYPH.items}</g><rect x="14" y="214" width="172" height="48" rx="6" fill="#000" fill-opacity=".45"/><text x="100" y="236" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="16" fill="#fff">${esc(o.name || '')}</text><text x="100" y="253" text-anchor="middle" font-family="Georgia,serif" font-size="10" letter-spacing="2" fill="${pal[2]}">${esc((o.style || '').toUpperCase())}</text></svg>`;
}

// ---- the collection binder ----
// o: { info, col, gr, fav, shown, sleeve, binder, credits, art, interactive, act(msg), owner, setsDone, cog }
//   fav   = the Favorites list ({id: 1}; old saves held the art letter instead)    shown = which art the binder shows ({id: '' | 'f' | 'a'})
//   cog   = (website, own profile only) { session():bool, login(pw):Promise, own():{sleeves,binders}, set(kind,id):Promise }  shows a cog that edits sleeve and binder
export function mountCollection(root, o) {
  const info = o.info, cards = info.cards.map(cardOf), byId = Object.fromEntries(cards.map((c) => [c.id, c])), sets = info.sets; setSleeves(info.sleeves);
  const f = { own: 'owned', v: '', cat: 'all', rar: 'all', rank: 'all', set: '', q: '', page: 0 }, PER = 9; let sel = null, dv = null, cogOpen = false, cogMsg = '';
  const SUF = { '': '', f: '*', a: '+' }, grade = (id, v) => (o.gr || {})[id + SUF[v || '']];
  const have = (id, v) => (o.col && o.col[id + (v === 'f' ? '*' : v === 'a' ? '+' : '')]) || 0;
  const anyHave = (id) => have(id, '') + have(id, 'f') + have(id, 'a');
  const isFav = (id) => anyHave(id) > 0 && !!o.fav && o.fav[id] !== undefined;
  const shownOf = (id) => { const s = (o.shown || {})[id]; if (s !== undefined && have(id, s)) return s; const old = (o.fav || {})[id]; if (typeof old === 'string' && have(id, old)) return old; return have(id, 'a') ? 'a' : have(id, 'f') ? 'f' : ''; };
  const visible = () => {
    const sset = f.set && sets.find((s) => s.id === f.set), inSet = sset && new Set(sset.cards), q = f.q.trim().toLowerCase();
    return cards.filter((c) => {
      if (f.cat !== 'all' && c.c !== f.cat) return false; if (f.rar !== 'all' && c.r !== +f.rar) return false; if (inSet && !inSet.has(c.id)) return false; if (q && !c.n.toLowerCase().includes(q)) return false;
      const h = f.v ? have(c.id, f.v) : anyHave(c.id); if (f.own === 'owned' && !h) return false; if (f.own === 'not' && h) return false; if (f.own === 'fav' && !(h && isFav(c.id))) return false;
      if (f.rank !== 'all') { const v = f.v || shownOf(c.id), g = grade(c.id, v); if (!have(c.id, v) || !Number.isInteger(g) || tierOf(g) !== f.rank) return false; }
      return true;
    }).sort((a, b) => b.r - a.r); // highest rarity first (the sort keeps the catalog order inside a rarity)
  };
  const shown = (c) => { const v = f.v || shownOf(c.id), n = have(c.id, v); return { v, n, owned: !!(f.v ? have(c.id, f.v) : anyHave(c.id)) }; };
  const totals = () => { const own = cards.filter((c) => anyHave(c.id)).length; return { own, all: cards.length, foil: cards.filter((c) => have(c.id, 'f')).length, alt: cards.filter((c) => have(c.id, 'a')).length, sets: o.setsDone ? o.setsDone.length : 0 }; };
  function draw() {
    const list = visible(), pages = Math.max(1, Math.ceil(list.length / PER)); f.page = Math.min(f.page, pages - 1); const part = list.slice(f.page * PER, f.page * PER + PER), t = totals();
    const bind = (info.binders.find((b) => b.id === o.binder) || info.binders[0]).color;
    const opt = (v, cur, t2) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(t2)}</option>`;
    root.innerHTML = `<div class="tcg-binder" style="--bind:${bind}"><div class="tcg-bh"><b>${o.owner ? esc(o.owner) + "'s cards" : 'My card collection'}</b><span>${t.own}/${t.all} cards · ${t.foil} foil · ${t.alt} alt art${(info.sleeves.find((x) => x.id === o.sleeve) || {}).price ? ' · ' + esc(info.sleeves.find((x) => x.id === o.sleeve).name) : ''}</span>${o.cog ? '<button class="tcg-cog" data-cog="1" title="Change sleeve and binder colour" aria-label="Change sleeve and binder colour">⚙</button>' : ''}</div>
      <div class="tcg-filters"><div class="tcg-seg">${[['all', 'All'], ['owned', 'Owned'], ['not', 'Not owned'], ['fav', '★ Favorites']].map(([k, n]) => `<button data-own="${k}" class="${f.own === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="tcg-seg">${[['', 'Normal'], ['f', 'Foil'], ['a', 'Alt art']].map(([k, n]) => `<button data-v="${k}" class="${f.v === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <select data-cat>${opt('all', f.cat, 'All cards')}${info.packs.map((p) => opt(p.id, f.cat, p.name.replace(' Pack', ''))).join('')}</select>
      <select data-rar>${opt('all', f.rar, 'Any rarity')}${RARN.map((n, i) => opt(i, f.rar, n)).join('')}</select>
      <select data-rank title="Grade rank">${opt('all', f.rank, 'Any rank')}${TIERS.map(([k]) => opt(k, f.rank, 'Rank ' + k)).join('')}</select>
      <select data-set>${opt('', f.set, 'Sets: none')}${sets.map((s) => opt(s.id, f.set, `${s.name} (${s.cards.filter((id) => anyHave(id)).length}/${s.cards.length})`)).join('')}</select>
      <input data-q type="search" placeholder="Search" value="${esc(f.q)}">${o.interactive ? '<button class="tcg-btn gold" data-sellpanel="1">Sell cards</button>' : ''}</div>
      <div class="tcg-page">${part.length ? part.map((c) => { const s = shown(c); return cardHtml(c, { v: s.v, owned: s.owned, count: s.n, sleeve: o.sleeve, art: o.art, grade: grade(c.id, s.v), fav: isFav(c.id) }); }).join('') : `<div class="tcg-empty">${f.own === 'fav' ? 'No favorites yet. Open a card and press ★ Favorite.' : 'No cards match these filters.'}</div>`}</div>
      <div class="tcg-nav"><button data-pg="-1" ${f.page ? '' : 'disabled'}>◀</button><span>Page ${f.page + 1} of ${pages} · ${list.length} cards</span><button data-pg="1" ${f.page < pages - 1 ? '' : 'disabled'}>▶</button></div></div>${sel ? detail() : ''}${cogOpen ? cogHtml() : ''}`;
    const on = (q, ev, fn) => root.querySelectorAll(q).forEach((e) => (e[ev] = () => fn(e)));
    on('[data-own]', 'onclick', (e) => { f.own = e.dataset.own; f.page = 0; draw(); }); on('[data-v]', 'onclick', (e) => { f.v = e.dataset.v; f.page = 0; draw(); });
    on('[data-cat]', 'onchange', (e) => { f.cat = e.value; f.page = 0; draw(); }); on('[data-rar]', 'onchange', (e) => { f.rar = e.value; f.page = 0; draw(); }); on('[data-rank]', 'onchange', (e) => { f.rank = e.value; f.page = 0; draw(); }); on('[data-set]', 'onchange', (e) => { f.set = e.value; f.page = 0; draw(); });
    const q = root.querySelector('[data-q]'); q.oninput = () => { f.q = q.value; f.page = 0; const at = q.selectionStart; draw(); const n = root.querySelector('[data-q]'); n.focus(); n.setSelectionRange(at, at); };
    on('[data-pg]', 'onclick', (e) => { f.page += +e.dataset.pg; draw(); });
    on('.tcg-page [data-card]', 'onclick', (e) => { sel = e.dataset.card; dv = null; draw(); });
    on('[data-sellpanel]', 'onclick', () => openSell(o)); on('[data-cog]', 'onclick', () => { cogOpen = true; cogMsg = ''; draw(); });
    const d = root.querySelector('.tcg-detail'); if (d) { d.onclick = (e) => { if (e.target === d || e.target.dataset.close) { sel = null; draw(); } }; d.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => { o.act(JSON.parse(b.dataset.act)); })); d.querySelectorAll('[data-dv]').forEach((b) => (b.onclick = () => { dv = b.dataset.dv; draw(); })); d.querySelectorAll('[data-sellcard]').forEach((b) => (b.onclick = () => openSell(o, [b.dataset.sellcard]))); d.querySelectorAll('[data-setgo]').forEach((b) => (b.onclick = () => { f.set = b.dataset.setgo; f.own = 'all'; sel = null; f.page = 0; draw(); })); }
    if (cogOpen) wireCog();
  }
  function detail() {
    const c = byId[sel]; if (!c) return ''; const V = [['', 'Normal'], ['f', 'Foil'], ['a', 'Alt art']], myset = sets.filter((s) => s.cards.includes(c.id)), me = o.interactive;
    const v = dv === null ? shownOf(c.id) : dv, n = have(c.id, v), g = grade(c.id, v), fav = isFav(c.id), isShown = n > 0 && shownOf(c.id) === v, spare = Math.max(0, n - 1), each = sellPrice(info, c, v, g);
    const altPrice = info.altPrice[c.r], afford = (k) => o.credits === undefined || o.credits >= altPrice * k;
    return `<div class="tcg-detail"><div class="tcg-dbox"><button class="tcg-x" data-close="1">✕</button>
      <div class="tcg-wrap">${cardHtml(c, { v, owned: n > 0, peek: anyHave(c.id) > 0, sleeve: o.sleeve, art: o.art, size: 'xl', grade: g, fav })}
        <div class="tcg-bar"><span class="bdup" title="Spare copies">Duplicates <b>${spare}</b></span><span class="bgr" title="Grade">${n > 0 && Number.isInteger(g) ? `<b>${gradeText(g)}%</b> <em class="tier t${tierOf(g)}">${tierOf(g)}</em>` : '<b>—</b>'}</span>
          ${n > 0 ? (me ? `<button class="bset ${isShown ? 'on' : ''}" title="Show this art in your collection" ${isShown ? 'disabled' : `data-act='${JSON.stringify({ type: 'tcgShow', id: c.id, v })}'`}>${isShown ? '✓ Shown' : 'Set'}</button>` : isShown ? '<span class="bset on">✓ Shown</span>' : '') : ''}
          ${anyHave(c.id) > 0 ? (me ? `<button class="bfav ${fav ? 'on' : ''}" title="Add to your Favorites list" data-act='${JSON.stringify({ type: 'tcgFav', id: c.id })}'>★ ${fav ? 'Favorite' : 'Favorite?'}</button>` : fav ? '<span class="bfav on">★ Favorite</span>' : '') : ''}
          ${V.filter(([k]) => k !== v).map(([k, nm]) => `<button class="bv" data-dv="${k}">${nm}</button>`).join('')}</div></div>
      <h4>${anyHave(c.id) ? esc(c.n) : '???'} <small>${V.find(([k]) => k === v)[1]} · ${RARN[c.r]} · ${esc(c.t)}</small></h4>${myset.length ? `<div class="tcg-sets">Sets: ${myset.map((s) => `<button data-setgo="${s.id}">${esc(s.name)}</button>`).join('')}</div>` : ''}
      ${me ? `<div class="tcg-acts">${spare ? `<button data-sellcard="${c.id + SUF[v]}">Sell spares · ${each} coins each</button>` : ''}
      ${v === 'a' ? [1, 5, 10].map((k) => `<button class="${k === 1 ? 'gold' : ''}" ${afford(k) ? `data-act='${JSON.stringify({ type: 'tcgAlt', id: c.id, n: k })}'` : 'disabled'}>${k === 1 ? (n ? 'Buy another alt art' : 'Buy alt art') : 'Buy ' + k} · ${altPrice * k} coins</button>`).join('') : ''}</div>${v === 'a' ? '<p class="tcg-back-note">Every alt art copy rolls its own grade. You keep the best one, so buy more to hunt for an S rank!</p>' : ''}` : ''}</div></div>`;
  }
  // ---- cog (website, your own profile): change the sleeve and binder colour you already own ----
  function cogHtml() {
    const C = o.cog, ok = C.session(), own = ok ? C.own() : { sleeves: [], binders: [] };
    const row = (kind, list, cur) => `<h4>${kind === 'sleeve' ? 'Sleeves' : 'Binder colours'}</h4><div class="tcg-shop">${list.map((x) => { const mine = own[kind === 'sleeve' ? 'sleeves' : 'binders'].includes(x.id); return `<div class="tcg-it"><div class="tcg-sw" style="background:${x.id === 'rainbow' ? 'linear-gradient(90deg,#f33,#fb3,#3d6,#3bf,#a5f)' : x.color || '#444'}"></div>${esc(x.name)}<br>${mine ? `<button class="tcg-btn ${cur === x.id ? 'gold' : ''}" data-pick="${kind}:${x.id}" ${cur === x.id ? 'disabled' : ''}>${cur === x.id ? 'In use' : 'Use'}</button>` : `<span class="tcg-lock">${x.price} coins · buy in the game</span>`}</div>`; }).join('')}</div>`;
    return `<div class="tcg-detail tcg-cogv"><div class="tcg-dbox"><button class="tcg-x" data-cogx="1">✕</button><h4>Sleeves and binder</h4>${ok ? `${row('sleeve', info.sleeves, o.sleeve)}${row('binder', info.binders, o.binder)}`
      : `<form class="tcg-login" data-cogform="1"><p class="tcg-back-note">Only you can change these. Type your game password so the game server knows it is you. It is never saved on this device.</p><input type="password" data-cogpw autocomplete="current-password" placeholder="Game password" maxlength="100"><button class="tcg-btn gold" type="submit">Sign in</button></form>`}<div class="tcg-cogmsg">${esc(cogMsg)}</div></div></div>`;
  }
  function wireCog() {
    const C = o.cog, d = root.querySelector('.tcg-cogv'); if (!d) return; const shut = () => { cogOpen = false; draw(); };
    d.onclick = (e) => { if (e.target === d || e.target.dataset.cogx) shut(); };
    const form = d.querySelector('[data-cogform]'); if (form) form.onsubmit = async (e) => { e.preventDefault(); const pw = d.querySelector('[data-cogpw]'); const v = pw.value; if (!v) return; pw.value = ''; cogMsg = 'Checking with the game server…'; d.querySelector('.tcg-cogmsg').textContent = cogMsg; let r; try { r = await C.login(v); } catch (x) { r = { ok: false, error: x.message }; } cogMsg = r.ok ? '' : r.error || 'Could not sign in.'; draw(); };
    d.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = async () => { const [kind, id] = b.dataset.pick.split(':'); cogMsg = 'Saving…'; d.querySelector('.tcg-cogmsg').textContent = cogMsg; let r; try { r = await C.set(kind, id); } catch (x) { r = { ok: false, error: x.message }; } if (r.ok) { if (kind === 'sleeve') o.sleeve = id; else o.binder = id; cogMsg = 'Saved. It shows for everyone who looks at your cards.'; } else cogMsg = r.error || 'Could not save.'; draw(); }));
  }
  draw();
  return { redraw: (n) => { Object.assign(o, n || {}); if (o.col && sel && !byId[sel]) sel = null; draw(); updateSell(n || {}); }, filters: f };
}

// ---- the sell panel: every spare (duplicate) card, pick some, then Sell Single / Sell Bulk / Sell All (each asks you to confirm) ----
let SP = null;
export const closeSell = () => { if (SP) { SP.el.remove(); SP = null; } };
export function openSell(o, pre = []) { closeSell(); const el = document.createElement('div'); el.className = 'tcg-sell'; document.body.appendChild(el); SP = { el, o, sel: new Set(pre), rar: 'all', ask: null }; paintSell(); }
export function updateSell(n) { if (SP) { Object.assign(SP.o, n); paintSell(); } }
const sellList = (o) => {
  const info = o.info, by = Object.fromEntries(info.cards.map((r) => [r[0], cardOf(r)])), out = [];
  for (const [key, have] of Object.entries(o.col || {})) { if (have < 2) continue; const { id, v } = parseKey(key), c = by[id]; if (!c) continue; const g = (o.gr || {})[key]; out.push({ key, c, v, spare: have - 1, g, each: sellPrice(info, c, v, g) }); }
  return out.sort((a, b) => b.c.r - a.c.r || (b.g || 0) - (a.g || 0) || a.c.n.localeCompare(b.c.n));
};
function paintSell() {
  if (!SP) return; const { el, o } = SP, info = o.info; setSleeves(info.sleeves);
  const all = sellList(o), items = all.filter((x) => SP.rar === 'all' || x.c.r === +SP.rar), have = new Set(all.map((x) => x.key)); for (const k of [...SP.sel]) if (!have.has(k)) SP.sel.delete(k);
  const chosen = items.filter((x) => SP.sel.has(x.key)), sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const one = { n: chosen.length, coins: sum(chosen, (x) => x.each) }, bulk = { n: sum(chosen, (x) => x.spare), coins: sum(chosen, (x) => x.each * x.spare) }, every = { n: sum(items, (x) => x.spare), coins: sum(items, (x) => x.each * x.spare) };
  const ask = SP.ask, coin = (n) => n.toLocaleString() + ' coins';
  const msg = !ask ? '' : ask === 'single' ? `Sell 1 spare copy of each of the ${one.n} selected card${one.n === 1 ? '' : 's'}?<br><b>${one.n} card${one.n === 1 ? '' : 's'} for ${coin(one.coins)}</b>` : ask === 'bulk' ? `Sell every spare copy of the ${chosen.length} selected card${chosen.length === 1 ? '' : 's'}?<br><b>${bulk.n} cards for ${coin(bulk.coins)}</b>` : `Sell ALL ${SP.rar === 'all' ? '' : 'the listed '}spare cards?<br><b>${every.n} cards for ${coin(every.coins)}</b>`;
  el.innerHTML = `<div class="sp-box"><button class="tcg-x" data-spx="1">✕</button><h3>Sell spare cards</h3>
    <p class="tcg-back-note">You always keep one copy of every card. A card sells for more when its rarity is higher, and then when its grade is higher.</p>
    <div class="sp-top"><select data-sprar><option value="all">Any rarity</option>${RARN.map((n, i) => `<option value="${i}" ${String(SP.rar) === String(i) ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="tcg-btn" data-spall="1">Select all shown</button><button class="tcg-btn" data-spnone="1">Clear</button><span>${items.length} card${items.length === 1 ? '' : 's'} · ${every.n} spare</span></div>
    <div class="sp-grid">${items.length ? items.map((x) => `<div class="sp-it ${SP.sel.has(x.key) ? 'on' : ''} ${x.spare > 1 ? 'stk' : ''}" data-spk="${esc(x.key)}">${cardHtml(x.c, { v: x.v, sleeve: o.sleeve, art: o.art, grade: x.g, size: 's' })}<span class="sp-n">x${x.spare}</span><small>${x.each} each</small></div>`).join('') : '<div class="tcg-empty">You have no spare cards to sell.</div>'}</div>
    <div class="sp-foot"><div class="sp-sum">${chosen.length ? `Selected ${chosen.length} card${chosen.length === 1 ? '' : 's'} (${bulk.n} spare copies)` : 'Tap cards to select them'}</div>
      <div class="sp-btns"><button class="tcg-btn" data-spsell="single" ${chosen.length ? '' : 'disabled'} title="Sell one spare copy of each selected card">Sell Single${chosen.length ? ' · ' + one.coins : ''}</button><button class="tcg-btn" data-spsell="bulk" ${chosen.length ? '' : 'disabled'} title="Sell every spare copy of the selected cards">Sell Bulk${chosen.length ? ' · ' + bulk.coins : ''}</button><button class="tcg-btn gold" data-spsell="all" ${items.length ? '' : 'disabled'} title="Sell every spare card in the list">Sell All${items.length ? ' · ' + every.coins : ''}</button></div></div>
    ${ask ? `<div class="sp-ask"><div class="sp-askbox"><b>Are you sure?</b><p>${msg}</p><p class="tcg-back-note">You cannot undo this.</p><div class="sp-btns"><button class="tcg-btn" data-spno="1">Cancel</button><button class="tcg-btn gold" data-spyes="1">Yes, sell</button></div></div></div>` : ''}</div>`;
  const on = (q, fn) => el.querySelectorAll(q).forEach((e) => (e.onclick = (ev) => { ev.stopPropagation(); fn(e); }));
  el.onclick = (e) => { if (e.target === el) closeSell(); }; on('[data-spx]', closeSell);
  el.querySelector('[data-sprar]').onchange = (e) => { SP.rar = e.target.value; paintSell(); };
  on('[data-spk]', (e) => { const k = e.dataset.spk; SP.sel.has(k) ? SP.sel.delete(k) : SP.sel.add(k); paintSell(); });
  on('[data-spall]', () => { items.forEach((x) => SP.sel.add(x.key)); paintSell(); }); on('[data-spnone]', () => { SP.sel.clear(); paintSell(); });
  on('[data-spsell]', (e) => { SP.ask = e.dataset.spsell; paintSell(); }); on('[data-spno]', () => { SP.ask = null; paintSell(); });
  on('[data-spyes]', () => {
    const kind = SP.ask; SP.ask = null; const send = (list) => { for (let i = 0; i < list.length; i += 250) o.act({ type: 'tcgSellMany', list: list.slice(i, i + 250) }); };
    if (kind === 'single') send(chosen.map((x) => [x.key, 1])); else if (kind === 'bulk') send(chosen.map((x) => [x.key, x.spare])); else if (SP.rar === 'all') o.act({ type: 'tcgSellDupes' }); else send(items.map((x) => [x.key, x.spare]));
    paintSell();
  });
}
