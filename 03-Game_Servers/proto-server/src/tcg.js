// Runetism TCG (0.82) - cards for every item, monster, NPC, guild and pet. Pure logic: the server, the game client (through info.tcg)
// and the website (through data/tcg.json) all use the same catalog.  Inspired by RuneLite's OSRS TCG plugin.
export const RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export const PACK_SIZE = 7, FOIL_CHANCE = 1 / 8, XP_PER_CREDIT = 25, START_CREDITS = 600;
export const PACKS = [
  { id: 'items', name: 'Item Pack', price: 250, blurb: 'Tools, food, ores, runes and other things you find.' },
  { id: 'armor', name: 'Armor Pack', price: 350, blurb: 'Helms, bodies, legs, boots, gloves, rings and amulets.' },
  { id: 'weapons', name: 'Weapon Pack', price: 350, blurb: 'Swords, bows, staffs and more.' },
  { id: 'outfits', name: 'Skilling Outfit Pack', price: 500, blurb: 'Outfit pieces for every skill.' },
  { id: 'capes', name: 'Cape Pack', price: 500, blurb: 'Skill capes and other capes.' },
  { id: 'pets', name: 'Pet Pack', price: 600, blurb: 'Skill pets and monster pets.' },
  { id: 'monsters', name: 'Monster Pack', price: 450, blurb: 'Creatures from the Deep Halls and beyond.' },
  { id: 'npcs', name: 'NPC & Guild Pack', price: 450, blurb: 'The people and guilds of Runetism.' },
];
// five cover art styles for every pack category (drawn by tcg_ui.js)
export const COVERS = {
  items: ['Classic Gold', 'Satchel Brown', 'Lantern Glow', 'Rune Blue', 'Dawn Pink'], armor: ['Bronze Plate', 'Iron Grey', 'Steel Blue', 'Cinder Red', 'Emberite Gold'],
  weapons: ['Steel Edge', 'Ember Blade', 'Frost Edge', 'Venom Green', 'Void Purple'], outfits: ['Woodland', 'Stonework', 'Deep Sea', 'Forge Fire', 'Garden'],
  capes: ['Royal Red', 'Navy Cloak', 'Forest Cloak', 'Dusk Violet', 'Golden Trim'], pets: ['Meadow', 'Ember Den', 'Frost Den', 'Night Den', 'Sky Den'],
  monsters: ['Marsh', 'Cinder', 'Crypt', 'Frost', 'Void'], npcs: ['Town Square', 'Guild Hall', 'Tavern', 'Library', 'Castle'],
};
export const ODDS = { slot: [60, 26, 9, 4, 1], last: [0, 58, 28, 10, 4] };   // chance weights for the first six cards / the seventh (never common)
export const SELL = [6, 15, 40, 120, 400], FOIL_MULT = 5, ALT_MULT = 3, ALT_PRICE = [150, 350, 900, 2500, 7000];
export const SLEEVES = [
  { id: 'none', name: 'No sleeve', price: 0, color: '' }, { id: 'red', name: 'Red sleeve', price: 300, color: '#d04040' }, { id: 'blue', name: 'Blue sleeve', price: 300, color: '#3a7bd8' },
  { id: 'green', name: 'Green sleeve', price: 300, color: '#3fae5a' }, { id: 'purple', name: 'Purple sleeve', price: 300, color: '#9a5ad8' }, { id: 'orange', name: 'Orange sleeve', price: 300, color: '#e8861c' },
  { id: 'pink', name: 'Pink sleeve', price: 400, color: '#f06aa8' }, { id: 'black', name: 'Black sleeve', price: 500, color: '#1c1c22' }, { id: 'white', name: 'White sleeve', price: 500, color: '#f4f4f0' },
  { id: 'silver', name: 'Silver sleeve', price: 900, color: '#c8ced6' }, { id: 'gold', name: 'Gold sleeve', price: 1500, color: '#e8b830' }, { id: 'rainbow', name: 'Rainbow sleeve', price: 3000, color: 'rainbow' },
];
export const BINDERS = [
  { id: 'brown', name: 'Brown binder', price: 0, color: '#6a4a2a' }, { id: 'red', name: 'Red binder', price: 400, color: '#9a2a2a' }, { id: 'blue', name: 'Blue binder', price: 400, color: '#2a4a8a' },
  { id: 'green', name: 'Green binder', price: 400, color: '#2a6a3a' }, { id: 'purple', name: 'Purple binder', price: 400, color: '#5a2a7a' }, { id: 'teal', name: 'Teal binder', price: 500, color: '#1f7a7a' },
  { id: 'black', name: 'Black binder', price: 600, color: '#1e1e24' }, { id: 'white', name: 'White binder', price: 600, color: '#d8d4c8' }, { id: 'gold', name: 'Gold binder', price: 2000, color: '#b8902a' },
];
// ---- card keys: base card "item:bronze_dagger", foil "item:bronze_dagger*", alt art "item:bronze_dagger+"
export const keyOf = (id, v = '') => id + (v === 'f' ? '*' : v === 'a' ? '+' : '');
export const parseKey = (k) => { const s = k.slice(-1); return s === '*' ? { id: k.slice(0, -1), v: 'f' } : s === '+' ? { id: k.slice(0, -1), v: 'a' } : { id: k, v: '' }; };
// what a spare card sells for: rarity first, then the variant (foil/alt), then the grade (an S card sells for four times an F card)
export const GRADE_MULT = [2, 1.7, 1.4, 1.15, 0.95, 0.75, 0.5];   // S, A, B, C, D, E, F
export const gradeMult = (g) => (Number.isInteger(g) ? GRADE_MULT[['S', 'A', 'B', 'C', 'D', 'E', 'F'].indexOf(tierOf(g))] : 1);
export const sellValue = (card, v, g) => Math.max(1, Math.round(SELL[card.r] * (v === 'f' ? FOIL_MULT : v === 'a' ? ALT_MULT : 1) * gradeMult(g)));
export const altPrice = (card) => ALT_PRICE[card.r];

const tier = (n, cuts) => { let r = 0; for (const c of cuts) if (n >= c) r++; return r; };
const SLOTS = { head: 'Helm', body: 'Body armour', legs: 'Legs', hands: 'Gloves', feet: 'Boots', neck: 'Amulet', ring: 'Ring', offhand: 'Shield', back: 'Back', ammo: 'Ammo' };
const SLOT_SET = { head: 'All helms', body: 'All body armour', legs: 'All legs', hands: 'All gloves', feet: 'All boots', neck: 'All amulets', ring: 'All rings', offhand: 'All shields' };
const WTYPES = ['archstaff', 'battlestaff', 'staff', 'wand', 'longsword', 'scimitar', 'sword', 'dagger', 'mace', 'hammer', 'axe', 'spear', 'whip', 'shortbow', 'longbow', 'crossbow', 'bow'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function buildTcg(data) {
  const cards = [], sets = [], byId = {};
  const add = (c) => { c.i = cards.length; cards.push(c); byId[c.id] = c; return c; };
  const items = Array.isArray(data.items) ? data.items : Object.values(data.items);
  for (const it of items) {
    if (!it || it.id.startsWith('note_') || it.quest) continue; const wp = it.slot === 'mainhand' || (it.slot === 'offhand' && it.ratk);
    const cat = it.cape ? 'capes' : it.outfit ? 'outfits' : wp ? 'weapons' : it.slot && it.slot !== 'ammo' && it.slot !== 'back' ? 'armor' : it.slot === 'back' ? 'capes' : 'items';
    let r = tier(it.value || 0, [60, 400, 2500, 9000]); if (cat === 'outfits') r = Math.max(r, 2); if (cat === 'capes') r = Math.max(r, 3);
    add({ id: 'item:' + it.id, k: 'item', ref: it.id, n: it.name, c: cat, r, t: cat === 'weapons' ? 'Weapon' : cat === 'armor' ? SLOTS[it.slot] || 'Armor' : cat === 'capes' ? 'Cape' : cat === 'outfits' ? 'Skilling outfit' : 'Item', s: [] });
  }
  // spread rarity by value rank inside each category, so every pack category has all five tiers
  for (const cn of ['items', 'weapons', 'armor', 'capes']) {
    const L = cards.filter((c) => c.c === cn && c.k === 'item').sort((a, b) => ((data.items.find ? data.items.find((x) => x.id === a.ref) : data.items[a.ref]).value || 0) - ((data.items.find ? data.items.find((x) => x.id === b.ref) : data.items[b.ref]).value || 0));
    const cut = [0.42, 0.70, 0.88, 0.96]; L.forEach((c, i) => { const f = (i + 0.5) / L.length; c.r = cut.filter((x) => f >= x).length; });
  }
  const mons = Object.values(data.monsters);
  for (const m of mons) add({ id: 'monster:' + m.id, k: 'monster', ref: m.id, n: m.name, c: 'monsters', r: ['hollow_warden', 'hollow_king'].includes(m.id) ? 4 : tier(m.level, [20, 45, 70, 90]), t: 'Monster · Lv ' + m.level, s: [] });
  const P = data.config.pets || { defs: [], monsterDefs: [] };
  for (const d of P.defs || []) add({ id: 'pet:' + d.id, k: 'pet', ref: d.id, n: d.name, c: 'pets', r: 2, t: 'Skill pet', s: [] });
  for (const d of P.monsterDefs || []) { const m = data.monsters[d.monster]; add({ id: 'pet:' + d.id, k: 'pet', ref: d.monster, n: d.name, c: 'pets', r: Math.min(4, 1 + tier(m ? m.level : 1, [20, 45, 70, 90])), t: 'Monster pet', s: [], mp: 1 }); }
  const RARE_NPC = new Set(['mage', 'guildmaster', 'capemaster', 'slayer']);
  for (const n of data.config.npcs || []) add({ id: 'npc:' + n.id, k: 'npc', ref: n.id, n: n.name, c: 'npcs', r: n.id === 'guildmaster' || n.id === 'capemaster' ? 4 : RARE_NPC.has(n.id) ? 3 : 1, t: 'NPC', s: [] });
  const ROOM_R = { adventurer: 2, slayer: 2, cape: 3 };   // every other guild room is Uncommon
  const FLOORS = [['ground', 'Ground floor'], ['up', 'Upstairs'], ['basement', 'Basement']];
  for (const b of (data.guilds && data.guilds.buildings) || []) {
    const bc = add({ id: 'guild:' + b.id, k: 'guild', ref: b.id, n: b.name, c: 'npcs', r: 2, t: 'Guild house', s: [], ic: ['up', 'ground', 'basement'].map((f) => b.floors[f].icon) });
    bc.rooms = FLOORS.map(([f, label]) => add({ id: 'room:' + b.floors[f].icon, k: 'room', ref: b.id + ':' + f, n: b.floors[f].name, c: 'npcs', r: ROOM_R[b.floors[f].icon] || 1, t: 'Guild room · ' + label, s: [], ic: [b.floors[f].icon] }));
  }
  // ---- sets (for the "Sets" filter) ----
  const mkSet = (id, name, list) => { const l = list.filter(Boolean); if (l.length < 3) return; const si = sets.length; sets.push({ id, name, cards: l.map((c) => c.id), reward: Math.min(1000, 20 * l.length) }); for (const c of l) c.s.push(si); };
  const itemCards = cards.filter((c) => c.k === 'item');
  const IT = Object.fromEntries(items.map((i) => [i.id, i]));
  for (const s of Object.keys(SLOT_SET)) mkSet('slot:' + s, SLOT_SET[s], itemCards.filter((c) => IT[c.ref].slot === s && (c.c === 'armor')));
  for (const w of WTYPES) mkSet('wt:' + w, 'All ' + w + 's'.replace('ss', 'ses'), itemCards.filter((c) => c.c === 'weapons' && (WTYPES.find((x) => c.n.toLowerCase().includes(x)) === w)));
  const MATS = new Set(['bronze', 'iron', 'steel', 'cinder', 'gloom', 'emberite', 'voidsteel', 'starsteel', 'dawnsteel', 'aether', 'leather', 'studded', 'linen', 'wool', 'cotton', 'spidersilk', 'wraithcloth', 'emberweave', 'frostsilk', 'stormsilk', 'duskweave', 'starweave']);
  const gear = itemCards.filter((c) => c.c === 'armor' || c.c === 'weapons'), mats = {}; for (const c of gear) { const m = c.ref.split('_')[0]; if (MATS.has(m)) (mats[m] = mats[m] || []).push(c); }
  for (const [m, l] of Object.entries(mats)) if (l.length >= 5) mkSet('mat:' + m, cap(m) + ' gear', l);
  const outf = {}; for (const c of itemCards.filter((c) => c.c === 'outfits')) { const m = c.ref.split('_')[0]; (outf[m] = outf[m] || []).push(c); } for (const [m, l] of Object.entries(outf)) mkSet('outfit:' + m, cap(m) + ' outfit', l);
  mkSet('capes', 'All capes', cards.filter((c) => c.c === 'capes'));
  mkSet('pets:skill', 'Skill pets', cards.filter((c) => c.k === 'pet' && !c.mp)); mkSet('pets:monster', 'Monster pets', cards.filter((c) => c.k === 'pet' && c.mp));
  for (const [lo, hi] of [[1, 20], [21, 40], [41, 60], [61, 80], [81, 99]]) mkSet('mon:' + lo, `Monsters Lv ${lo}-${hi}`, cards.filter((c) => c.k === 'monster' && data.monsters[c.ref].level >= lo && data.monsters[c.ref].level <= hi));
  mkSet('npcs', 'Townsfolk', cards.filter((c) => c.k === 'npc')); mkSet('guilds', 'All guilds', cards.filter((c) => c.k === 'guild'));
  mkSet('rooms', 'All guild rooms', cards.filter((c) => c.k === 'room'));
  for (const bc of cards.filter((c) => c.k === 'guild')) mkSet('guild:' + bc.ref, bc.n.replace(/ Guild$/, '') + ' Guild rooms', [bc, ...(bc.rooms || [])]);
  return { cards, sets };
}
// open one pack: PACK_SIZE keys. rng() -> [0,1)
export function rollPack(cat, catId, rng) {
  const pool = cat.cards.filter((c) => c.c === catId), by = RAR.map((_, r) => pool.filter((c) => c.r === r)), out = [];
  for (let n = 0; n < PACK_SIZE; n++) {
    const w = n === PACK_SIZE - 1 ? ODDS.last : ODDS.slot; let r = 0, t = w.reduce((a, b, i) => a + (by[i].length ? b : 0), 0), x = rng() * t;
    for (let i = 0; i < w.length; i++) { if (!by[i].length) continue; x -= w[i]; if (x < 0) { r = i; break; } r = i; }
    let list = by[r]; for (let q = r; !list.length && q >= 0; q--) list = by[q]; if (!list.length) list = pool;
    const c = list[Math.floor(rng() * list.length)]; out.push(keyOf(c.id, rng() < FOIL_CHANCE ? 'f' : ''));
  }
  return out;
}

// everything a screen needs to draw the cards (sent to the game client and written to the website's data/tcg.json)
export function infoOf(cat) {
  return { cards: cat.cards.map((c) => [c.id, c.k, c.ref, c.n, c.c, c.r, c.t, c.s, c.mp ? 1 : 0, c.ic || 0]), sets: cat.sets.map((s) => ({ id: s.id, name: s.name, cards: s.cards, reward: s.reward })), packs: PACKS, covers: COVERS, sleeves: SLEEVES, binders: BINDERS, rar: RAR, packSize: PACK_SIZE, foil: FOIL_CHANCE, xpPerCredit: XP_PER_CREDIT, sell: SELL, foilMult: FOIL_MULT, altMult: ALT_MULT, altPrice: ALT_PRICE, tiers: TIERS, tierOdds: TIER_ODDS, gradeMult: GRADE_MULT };
}

// ---- grading (0.83): every card you own has a grade from 0.00 to 100.00 and a tier S-F, one per variant (normal / foil / alt art) ----
export const TIERS = [['S', 9500, 10000], ['A', 9000, 9499], ['B', 8500, 8999], ['C', 8000, 8499], ['D', 7500, 7999], ['E', 7000, 7499], ['F', 0, 6999]];
export const TIER_ODDS = [5, 15, 25, 25, 15, 10, 5];   // chance (%) that a new card lands in S, A, B, C, D, E, F
export const F_FLOOR = 4000;                           // F is anything under 70.00, but cards are never graded below 40.00
export const tierOf = (g) => (TIERS.find(([, lo, hi]) => g >= lo && g <= hi) || TIERS[6])[0];
export const gradeText = (g) => (g / 100).toFixed(2);  // grades are stored as whole hundredths (9532 = 95.32%)
export function rollGrade(rng) {
  let x = rng() * 100, i = 0; for (; i < TIER_ODDS.length - 1; i++) { x -= TIER_ODDS[i]; if (x < 0) break; }
  const [, lo, hi] = TIERS[i]; const a = i === 6 ? F_FLOOR : lo; return a + Math.floor(rng() * (hi - a + 1));
}
