// Server side of the TCG (0.82): credits from XP, packs, selling duplicates, alt art, sleeves and binders. Mixed into Game.
import { rollGrade, infoOf, buildTcg, rollPack, keyOf, parseKey, sellValue, altPrice, PACKS, SLEEVES, BINDERS, COVERS, RAR, PACK_SIZE, FOIL_CHANCE, XP_PER_CREDIT, START_CREDITS, SELL, FOIL_MULT, ALT_MULT, ALT_PRICE } from './tcg.js';

export const tcgMethods = {
  tcgInit() { this.tcgCat = buildTcg({ items: this.data.items, monsters: this.data.monsters, config: this.cfg, guilds: this.data.guilds }); this.tcgById = Object.fromEntries(this.tcgCat.cards.map((c) => [c.id, c])); },
  // what the client needs to draw every card (sent once with the welcome info)
  tcgInfo() { return infoOf(this.tcgCat); },
  normalizeTcg(raw) {
    const t = raw && typeof raw === 'object' ? raw : null, out = { credits: START_CREDITS, acc: 0, col: {}, sleeve: 'none', binder: 'brown', own: { sleeves: ['none'], binders: ['brown'] }, covers: {}, sets: {}, opened: 0, earned: START_CREDITS, gr: {}, fav: {}, shown: {}, packs: {} };
    if (!t) return out;
    if (Number.isFinite(t.credits) && t.credits >= 0) out.credits = Math.floor(t.credits); if (Number.isFinite(t.acc)) out.acc = Math.max(0, Math.min(XP_PER_CREDIT, t.acc)); if (Number.isFinite(t.earned)) out.earned = t.earned; if (Number.isFinite(t.opened)) out.opened = t.opened;
    for (const [k, n] of Object.entries(t.col || {})) { const { id } = parseKey(k); if (this.tcgById[id] && Number.isInteger(n) && n > 0) out.col[k] = Math.min(n, 9999); }
    for (const id of (t.own && t.own.sleeves) || []) if (SLEEVES.some((s) => s.id === id) && !out.own.sleeves.includes(id)) out.own.sleeves.push(id);
    for (const id of (t.own && t.own.binders) || []) if (BINDERS.some((s) => s.id === id) && !out.own.binders.includes(id)) out.own.binders.push(id);
    if (out.own.sleeves.includes(t.sleeve)) out.sleeve = t.sleeve; if (out.own.binders.includes(t.binder)) out.binder = t.binder;
    for (const [c, n] of Object.entries(t.covers || {})) if (COVERS[c] && Number.isInteger(n) && n >= 0 && n < 5) out.covers[c] = n;
    for (const [k, g] of Object.entries(t.gr || {})) if (out.col[k] && Number.isInteger(g) && g >= 0 && g <= 10000) out.gr[k] = g;
    for (const k of Object.keys(out.col)) if (out.gr[k] === undefined) out.gr[k] = rollGrade(this.tcgRng); // cards from before grading get a grade once, then keep it
    // 0.85: "fav" is a list of starred cards ({id: 1}) and "shown" says which art the binder shows ({id: '' | 'f' | 'a'}).
    // Before 0.85 "fav" held the art letter, so those saves become both a star and the shown art.
    const owned = (id) => out.col[id] || out.col[id + '*'] || out.col[id + '+'];
    for (const [id, v] of Object.entries(t.shown || {})) if (['', 'f', 'a'].includes(v) && out.col[keyOf(id, v)]) out.shown[id] = v;
    for (const [id, v] of Object.entries(t.fav || {})) { if (!this.tcgById[id] || !owned(id)) continue; if (typeof v === 'string') { if (['', 'f', 'a'].includes(v) && out.col[keyOf(id, v)] && out.shown[id] === undefined) out.shown[id] = v; out.fav[id] = 1; } else if (v) out.fav[id] = 1; }
    for (const [c, n] of Object.entries(t.packs || {})) if (PACKS.some((x) => x.id === c) && Number.isInteger(n) && n > 0) out.packs[c] = Math.min(n, 9999);
    for (const id of Object.keys(t.sets || {})) if (this.tcgCat.sets.some((s) => s.id === id)) out.sets[id] = true;
    return out;
  },
  // every XP you gain also earns credits (the hiscore gains are the same numbers)
  tcgXp(p, amount) { const t = p.tcg; if (!t || !(amount > 0)) return; t.acc += amount / XP_PER_CREDIT; const whole = Math.floor(t.acc); if (whole > 0) { t.acc -= whole; t.credits += whole; t.earned += whole; p.tcgDirty = true; p.dirtySave = true; } },
  tcgView(p) { const t = p.tcg; return { gr: t.gr, fav: t.fav, shown: t.shown, packs: t.packs, credits: t.credits, col: t.col, sleeve: t.sleeve, binder: t.binder, own: t.own, covers: t.covers, sets: t.sets, opened: t.opened }; },
  tcgRow(p) { if (!p.tcg || p.privacy.profile === false) return {}; const t = p.tcg; return { col: t.col, gr: t.gr, fav: t.fav, shown: t.shown, sleeve: t.sleeve, binder: t.binder, opened: t.opened, sets: Object.keys(t.sets) }; },
  // every copy gets its own roll; the card keeps the best grade of the copies you have
  tcgGive(p, key, n = 1) { const t = p.tcg; t.col[key] = Math.min(9999, (t.col[key] || 0) + n); let first = 0; for (let i = 0; i < Math.min(n, 50); i++) { const g = rollGrade(this.tcgRng); if (!i) first = g; if (!(t.gr[key] >= g)) t.gr[key] = g; } return first; },
  tcgCheckSets(p) { const t = p.tcg; for (const s of this.tcgCat.sets) { if (t.sets[s.id]) continue; if (s.cards.every((id) => t.col[id] > 0)) { t.sets[s.id] = true; t.credits += s.reward; t.earned += s.reward; this.msg(p, `Set complete: ${s.name}! You get ${s.reward} card credits.`); this.event({ type: 'tcgSet', to: p.id, set: s.id, reward: s.reward }); } } },
  tcgOpen(p, catId, n) {
    const pk = PACKS.find((x) => x.id === catId); n = Math.max(1, Math.min(10, n | 0)); if (!pk) return; const t = p.tcg, cost = pk.price * n;
    if (t.credits < cost) { this.msg(p, `You need ${cost} card coins for that. You have ${t.credits}.`); return; }
    t.credits -= cost; this.tcgOpened(p, catId, n);
  },
  // packs that were given to you (by an admin, for a prize) open for free
  tcgOpenOwned(p, catId, n) {
    const t = p.tcg, have = t.packs[catId] || 0; n = Math.min(Math.max(1, n | 0), 10, have); if (!PACKS.some((x) => x.id === catId) || n < 1) { this.msg(p, 'You have no packs of that kind to open.'); return; }
    t.packs[catId] = have - n; if (t.packs[catId] <= 0) delete t.packs[catId]; this.tcgOpened(p, catId, n);
  },
  tcgOpened(p, catId, n) {
    const t = p.tcg; t.opened += n; const packs = [], fresh = [], rolls = [];
    for (let i = 0; i < n; i++) { const keys = rollPack(this.tcgCat, catId, this.tcgRng), gs = []; for (const k of keys) { if (!t.col[k]) fresh.push(k); gs.push(this.tcgGive(p, k)); } packs.push(keys); rolls.push(gs); }
    this.tcgCheckSets(p); p.tcgDirty = true; p.dirtySave = true; this.event({ type: 'tcgPack', to: p.id, cat: catId, packs, rolls, fresh: [...new Set(fresh)] });
  },
  // Favorite: put a card on (or take it off) your Favorites list
  tcgFav(p, id) { const t = p.tcg; if (!this.tcgById[id] || !(t.col[id] || t.col[id + '*'] || t.col[id + '+'])) return; if (t.fav[id]) delete t.fav[id]; else t.fav[id] = 1; p.tcgDirty = true; p.dirtySave = true; },
  // Set: choose which art (normal / foil / alt) the binder shows for this card
  tcgShow(p, id, v) { const t = p.tcg; if (!this.tcgById[id] || !['', 'f', 'a'].includes(v) || !t.col[keyOf(id, v)]) return; t.shown[id] = v; p.tcgDirty = true; p.dirtySave = true; },
  // admin gifts (online or offline characters: c is the player or the saved character)
  tcgGift(c, coins, pack, n) { const t = c.tcg = this.normalizeTcg(c.tcg); if (coins) { t.credits = Math.max(0, t.credits + coins); if (coins > 0) t.earned += coins; } if (pack && n) { t.packs[pack] = Math.max(0, Math.min(9999, (t.packs[pack] || 0) + n)); if (!t.packs[pack]) delete t.packs[pack]; } if (c.id) { c.tcgDirty = true; c.dirtySave = true; } },
  tcgSell(p, key, n) {
    const { id, v } = parseKey(String(key)), c = this.tcgById[id], t = p.tcg; if (!c) return; const have = t.col[key] || 0, can = have - 1; n = Math.min(Math.max(0, n | 0), can); if (n <= 0) { this.msg(p, 'You only sell spare cards. Keep one of each!'); return; }
    t.col[key] = have - n; const gain = n * sellValue(c, v, t.gr[key]); t.credits += gain; t.earned += gain; p.tcgDirty = true; p.dirtySave = true; this.event({ type: 'tcgSold', to: p.id, n, gain });
  },
  // sell spares from a list of [key, how many]; each card always keeps one. Used by Sell Single / Sell Bulk in the sell panel.
  tcgSellMany(p, list) {
    const t = p.tcg; let n = 0, gain = 0; if (!Array.isArray(list)) return;
    for (const it of list.slice(0, 300)) { if (!Array.isArray(it)) continue; const key = String(it[0]), { id, v } = parseKey(key), c = this.tcgById[id], have = t.col[key] || 0, x = Math.min(Math.max(0, it[1] | 0), have - 1); if (!c || x <= 0) continue; t.col[key] = have - x; n += x; gain += x * sellValue(c, v, t.gr[key]); }
    if (!n) { this.msg(p, 'You only sell spare cards. Keep one of each!'); return; } t.credits += gain; t.earned += gain; p.tcgDirty = true; p.dirtySave = true; this.event({ type: 'tcgSold', to: p.id, n, gain });
  },
  tcgSellDupes(p, maxR) {
    const t = p.tcg; let n = 0, gain = 0; maxR = Number.isInteger(maxR) ? maxR : 4;
    for (const [k, have] of Object.entries(t.col)) { if (have < 2) continue; const { id, v } = parseKey(k), c = this.tcgById[id]; if (!c || c.r > maxR) continue; const x = have - 1; t.col[k] = 1; n += x; gain += x * sellValue(c, v, t.gr[k]); }
    if (!n) { this.msg(p, 'You have no spare cards to sell.'); return; } t.credits += gain; t.earned += gain; p.tcgDirty = true; p.dirtySave = true; this.event({ type: 'tcgSold', to: p.id, n, gain });
  },
  // alt art can be bought again and again (same price each); every copy rolls its own grade and the card keeps the best one
  tcgAlt(p, id, n = 1) {
    const c = this.tcgById[id], t = p.tcg; if (!c) return; n = Math.min(10, Math.max(1, n | 0)); const k = keyOf(id, 'a'), price = altPrice(c) * n;
    if (t.credits < price) { this.msg(p, `${n > 1 ? n + ' alt art cards cost' : 'Alt art costs'} ${price} card coins.`); return; }
    const first = !t.col[k]; t.credits -= price; const rolls = []; for (let i = 0; i < n; i++) rolls.push(this.tcgGive(p, k, 1));
    this.tcgCheckSets(p); p.tcgDirty = true; p.dirtySave = true; this.event({ type: 'tcgPack', to: p.id, cat: c.c, packs: [Array(n).fill(k)], rolls: [rolls], fresh: first ? [k] : [], alt: true });
  },
  tcgShop(p, kind, id) {
    const list = kind === 'sleeve' ? SLEEVES : kind === 'binder' ? BINDERS : null, it = list && list.find((x) => x.id === id), t = p.tcg; if (!it) return; const own = kind === 'sleeve' ? t.own.sleeves : t.own.binders;
    if (!own.includes(id)) { if (t.credits < it.price) { this.msg(p, `${it.name} costs ${it.price} card credits.`); return; } t.credits -= it.price; own.push(id); this.msg(p, `You bought the ${it.name}.`); }
    if (kind === 'sleeve') t.sleeve = id; else t.binder = id; p.tcgDirty = true; p.dirtySave = true;
  },
  tcgCover(p, cat, style) { if (COVERS[cat] && Number.isInteger(style) && style >= 0 && style < 5) { p.tcg.covers[cat] = style; p.tcgDirty = true; p.dirtySave = true; } },
};
