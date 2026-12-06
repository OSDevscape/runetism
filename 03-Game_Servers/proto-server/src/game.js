import { makeXpTable, levelForXp } from './xp.js';
import { tcgMethods } from './tcg_game.js';
import { storyMethods } from './story.js';
import { attackRoll, resolveAttack, maxHit, stanceLevelBonus, STANCES } from './combat.js';
import { addItem, removeItem, count, freeSlots, makeInventory } from './inventory.js';
import { findPath, cheb } from './pathfind.js';
import { isSafe, zoneName, SAFE, FLOOR_ORIGIN, FLOOR_MONSTERS, MAZE, UNDER_Y, mulberry32 } from './world.js';
import { PERIODS, prevKey, rankOf, periodInfo, genTasks, repLevel, repNeed, perk } from './adventurers.js';
import { weekInfo } from './competition.js';
import { newStorage, normalizeStorage, setPin, checkPin, upgradeCost, applyUpgrade, moveToBox, moveFromBox, boxAdd, CHEST_STACK, PIN_RE } from './storage.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SLOTS = ['head', 'neck', 'back', 'body', 'legs', 'hands', 'feet', 'mainhand', 'offhand', 'ring'];

// The authoritative simulation. Transport-agnostic: players have a send(obj) function.
export class Game {
  // clock(): wall-clock ms used by farming so crops keep growing while players are offline (injectable for tests).
  // community: saved community chest { items }; onCommunity(community, logEntry) is called after every change (server persists it).
  constructor(data, world, { rng = Math.random, clock = Date.now, community = null, onCommunity = null, directory = null, questGate = !process.env.NODE_TEST_CONTEXT && !process.env.RUNETISM_NO_QUEST_GATE } = {}) {
    this.questGate = questGate; // shops stay closed until Friendly Faces is done (off by default inside `node --test`, so older tests keep working)
    this.directory = directory; // { get(name) -> saved character | null, search(prefix, limit) -> [names] } (file store now, a database later)
    this._petRng = mulberry32(20261119); // its own stream, so pet rolls never change combat or loot rolls
    this.data = data; this.world = world; this.rng = rng; this.clock = clock; this.onCommunity = onCommunity;
    this.fires = []; this.pinLocks = new Map();
    this.npcs = Object.fromEntries(data.config.npcs.map((n) => [n.id, n]));
    this.cfg = data.config;
    this.xpTable = makeXpTable(this.cfg.xpCurve, this.cfg.maxLevel);
    this.t = 0; this.seq = 1;
    this.tcgInit(); this.tcgRng = mulberry32(20261202); // cards have their own random stream
    this.modIndex = {}; for (const [list, kind] of [[data.slayerShop.upgrades.buffs, 'buff'], [data.slayerShop.upgrades.debuffs, 'debuff']]) for (const m of list) this.modIndex[m.id] = { ...m, kind };
    this.gModIndex = {}; for (const [list, kind] of [[data.guildShop.upgrades.buffs, 'buff'], [data.guildShop.upgrades.debuffs, 'debuff']]) for (const m of list) this.gModIndex[m.id] = { ...m, kind };
    this.players = new Map();
    this.ground = []; this.events = [];
    this.monsters = world.monsterSpawns.map((s) => {
      const def = data.monsters[s.def];
      return { id: 'm' + this.seq++, def, x: s.x, y: s.y, sx: s.x, sy: s.y, hp: def.hp, alive: true, respawnAt: 0, target: null, atkCd: 0 };
    });
    this.nodes = world.nodes.map((n, i) => ({ id: 'n' + i, def: data.nodes[n.def], x: n.x, y: n.y, depleted: false, respawnAt: 0 }));
    this.stationTiles = world.props.filter((p) => p.kind === 'furnace' || p.kind === 'anvil' || p.kind === 'range' || p.kind === 'workbench');
    this.shop = world.props.find((p) => p.kind === 'shop');
    this.cropBySeed = Object.fromEntries(Object.values(data.crops).map((c) => [c.seed, c]));
    const cs = this.cfg.storage.communitySlots;
    this.community = { slots: cs, items: Array(cs).fill(null) };
    if (community && Array.isArray(community.items)) community.items.slice(0, cs).forEach((s0, i) => { const s = s0 && s0.id === 'marks' && !community.v ? { ...s0, id: 'gold' } : s0; if (s && data.items[s.id] && Number.isInteger(s.qty) && s.qty > 0) this.community.items[i] = { id: s.id, qty: s.qty }; });
  }

  // Admin-spawned monster: behaves normally but never respawns once killed.
  spawnTemp(defId, x, y) {
    const def = this.data.monsters[defId];
    const m = { id: 'm' + this.seq++, def, x, y, sx: x, sy: y, hp: def.hp, alive: true, respawnAt: 0, target: null, atkCd: 0, temp: true };
    this.monsters.push(m); return m;
  }

  // ---------- players ----------
  newCharacter(name, needsLook = false) {
    const inv = makeInventory(this.cfg.inventorySlots);
    for (const id of this.cfg.startKit) addItem(inv, this.data.items[id], 1);
    const skills = {};
    for (const [s, lvl] of Object.entries(this.cfg.startingSkills)) skills[s] = this.xpTable[lvl];
    return { adv: this.normalizeAdv(), name, ver: 5, layout: 2, x: this.cfg.spawn.x, y: this.cfg.spawn.y, skills, inv, equip: {}, hp: 10, energy: this.cfg.run.energyMax, stance: 'accurate', run: true, storage: newStorage(this.cfg.storage), farm: this.newFarm(), npcStore: {}, slayer: this.newSlayer(), spell: null, guides: {}, comp: null, compPrev: null, compBest: null, quests: {}, qp: 0, ...(needsLook ? { look: null } : {}) };
  }

  // Appearance is stored as palette indices only (never raw colours), so a client can't send anything odd.
  static LOOK_KEYS = { hs: 'hairStyles', hc: 'hairColors', eye: 'eyes', skin: 'skin', shirt: 'shirt', pants: 'pants', shoes: 'shoes' };
  normalizeLook(raw) {
    if (!raw || typeof raw !== 'object') return undefined; const o = {};
    for (const [k, list] of Object.entries(Game.LOOK_KEYS)) { const v = raw[k]; if (!Number.isInteger(v) || v < 0 || v >= this.data.appearance[list].length) return undefined; o[k] = v; }
    return o;
  }
  setLook(p, raw) {
    const look = this.normalizeLook(raw); if (!look) return this.msg(p, 'That look does not work.');
    if (p.look !== null && !this.nearNpc(p, 'stylist')) return this.msg(p, 'Walk closer to Poppy.');
    p.look = look; this.touch(p); this.msg(p, p.fresh ? 'Looking good!' : 'You look great!'); p.fresh = false;
  }
  // ---------- quests: a chain in config order; each one needs the one before it. 'meet' quests = say hello to NPCs; 'bring' quests = hand each NPC one item (or show them you trained a skill) ----------
  questDefs() { return Object.values(this.cfg.quests); }
  questDef(id) { return this.questDefs().find((d) => d.id === id) || null; }
  questNeeds(d) { return d.kind === 'story' ? d.stages.map((x) => x.id) : d.kind === 'bring' ? d.steps.map((x) => x.npc) : d.npcs; }
  questLocked(p, d) { const r = d.requires && p.quests[d.requires]; return !!d.requires && !(r && r.state === 2); }
  // the quest Marla is on now: the first one that is not finished
  questCurrent(p) { return this.questDefs().find((d) => d.kind !== 'story' && p.quests[d.id].state !== 2) || null; }
  questPoints(quests) { return this.questDefs().reduce((a, d) => a + (quests[d.id] && quests[d.id].state === 2 ? d.points : 0), 0); }
  normalizeQuests(raw) {
    const out = {};
    for (const d of this.questDefs()) {
      const q = raw && raw[d.id], met = {};
      if (q && q.met && typeof q.met === 'object') for (const id of this.questNeeds(d)) if (q.met[id] === true) met[id] = true;
      const state = q && [1, 2].includes(q.state) ? q.state : 0;
      const sd = d.kind === 'story';
      out[d.id] = { state, met, ...(sd ? { prog: state === 2 ? d.stages.length : state === 1 && q && Number.isInteger(q.prog) ? clamp(q.prog, 0, d.stages.length - 1) : 0, kills: state === 1 && q && Number.isInteger(q.kills) && q.kills > 0 ? q.kills : 0 } : {}), ...(state === 2 && q && typeof q.at === 'string' && !isNaN(Date.parse(q.at)) ? { at: q.at } : {}) };
    }
    return out;
  }
  questView(p, d = this.questDefs()[0]) {
    if (typeof d === 'string') d = this.questDef(d);
    const q = p.quests[d.id], need = this.questNeeds(d), met = d.kind === 'story' ? need.slice(0, q.state === 2 ? need.length : q.prog) : need.filter((id) => q.met[id]);
    if (d.kind === 'story') return { id: d.id, state: q.state, ready: false, locked: this.questLocked(p, d), met, total: need.length, qp: p.qp || 0, gate: this.questGate, story: true, ...this.storyView(p, d) };
    return { id: d.id, state: q.state, ready: q.state === 1 && met.length === need.length, locked: this.questLocked(p, d), met, total: need.length, qp: p.qp || 0, gate: this.questGate };
  }
  questViews(p) { return this.questDefs().map((d) => this.questView(p, d)); }
  questOpen(p, d = this.questCurrent(p) || this.questDefs()[0]) { p.send({ type: 'quest', ...this.questView(p, d) }); }
  questStart(p, id) {
    const d = (id && this.questDef(id)) || this.questCurrent(p); if (!d || d.kind === 'story') return; const q = p.quests[d.id];
    if (q.state !== 0 || !this.nearShop(p)) return;
    if (this.questLocked(p, d)) { this.msg(p, `First finish the quest ${this.questDef(d.requires).name}.`); return; }
    q.state = 1; if (d.kind !== 'bring') for (const n of d.npcs) if (p.guides[n]) q.met[n] = true; // already said hello in the past
    this.touch(p); this.msg(p, `Quest started: ${d.name}. ${d.start}`); this.questOpen(p, d);
  }
  // called each time you talk to an NPC
  questMeet(p, npcId) {
    for (const d of this.questDefs()) {
      if (d.kind === 'story') continue; const q = p.quests[d.id]; if (q.state !== 1 || q.met[npcId] || !this.questNeeds(d).includes(npcId)) continue;
      const n = this.npcs[npcId], first = n.name.split(' ')[0];
      if (d.kind === 'bring') {
        const st = d.steps.find((x) => x.npc === npcId);
        if (st.item) { const n = st.qty || 1, nm = this.data.items[st.item].name; if (count(p.inv, st.item) < n) { this.msg(p, `${d.name}: ${first} wants ${st.show ? 'to see' : ''} ${n} ${nm}${st.show ? '' : '. Bring it back'}.`.replace('  ', ' ')); continue; } if (!st.show) { removeItem(p.inv, st.item, n); p.syncFull = true; } }
        else if (!((p.skills[st.skill] || 0) > 0)) { this.msg(p, `${d.name}: ${first} wants to see you train ${this.data.skills[st.skill].name} first.`); continue; }
      }
      q.met[npcId] = true; this.touch(p); const v = this.questView(p, d);
      this.msg(p, v.ready ? `${d.name}: all done! Go back to ${d.giver.split(' ')[0]}.` : `${d.name}: ${first} is happy. (${v.met.length}/${v.total})`);
      p.syncFull = true; // refreshes the quest list on screen without popping the window open
    }
  }
  questFinish(p, id) {
    const d = (id && this.questDef(id)) || this.questCurrent(p); if (!d || d.kind === 'story' || !this.nearShop(p) || !this.questView(p, d).ready) return;
    const q = p.quests[d.id]; q.state = 2; q.at = new Date(this.clock()).toISOString(); p.qp = this.questPoints(p.quests); this.giveItem(p, 'gold', d.gold); this.touch(p);
    this.msg(p, `Quest done: ${d.name}! You won ${d.gold} Gold and ${d.points} Quest points.${d.finish ? ' ' + d.finish : ''}`); this.questOpen(p, d);
  }
  // ---------- Skill of the Week (see competition.js). Your XP gained in the week's skill is counted from when the week begins. ----------
  compInfo() {
    const now = this.clock(), c = this._ci; if (c && now >= c.startsAt && now < c.endsAt) return c;
    return (this._ci = weekInfo(now, this.cfg.competition, Object.keys(this.data.skills)));
  }
  normalizeComp(raw) {
    if (!raw || typeof raw !== 'object' || !Number.isInteger(raw.w) || !this.data.skills[raw.skill]) return null;
    return { w: raw.w, skill: raw.skill, base: Number.isFinite(raw.base) && raw.base >= 0 ? raw.base : 0, gain: Number.isFinite(raw.gain) && raw.gain >= 0 ? Math.floor(raw.gain) : 0 };
  }
  normalizeCompBest(raw) { return raw && this.data.skills[raw.skill] && Number.isFinite(raw.gain) && raw.gain > 0 && Number.isInteger(raw.w) ? { w: raw.w, skill: raw.skill, gain: Math.floor(raw.gain) } : null; }
  compTick(p) {
    const ci = this.compInfo(); if (!ci.on) return;
    if (!p.comp || p.comp.w !== ci.week) { // a new week: file away last week's result and start counting from the XP you have now
      if (p.comp) { p.compPrev = { w: p.comp.w, skill: p.comp.skill, gain: p.comp.gain }; if (p.comp.gain > ((p.compBest || {}).gain || 0)) p.compBest = { ...p.compPrev }; }
      p.comp = { w: ci.week, skill: ci.skill, base: p.skills[ci.skill] || 0, gain: 0 }; p.dirtySave = true; return;
    }
    const gain = Math.max(0, Math.floor((p.skills[p.comp.skill] || 0) - p.comp.base));
    if (gain !== p.comp.gain) { p.comp.gain = gain; p.dirtySave = true; }
  }
  compView(p) {
    const ci = this.compInfo(), now = this.clock(); if (!ci.on) return { on: false, opensIn: Math.max(0, ci.opensAt - now) };
    const c = p.comp && p.comp.w === ci.week ? p.comp : { skill: ci.skill, gain: 0 }; let ahead = 0, n = 0;
    for (const q of this.players.values()) if (q.comp && q.comp.w === ci.week) { n++; if (q.comp.gain > c.gain) ahead++; }
    return { on: true, w: ci.week, skill: ci.skill, gain: c.gain, endsIn: Math.max(0, ci.endsAt - now), rank: ahead + 1, online: Math.max(1, n), number: ci.number, of: ci.of, round: ci.round, prev: p.compPrev || null, best: p.compBest || null };
  }
  shopsOpen(p) { if (!this.questGate || p.quests.friendly_faces.state === 2) return true; this.msg(p, 'Shops open when you finish the quest Friendly Faces. Talk to Marla.'); return false; }
  normalizeGuides(raw) { const o = {}; if (raw && typeof raw === 'object') for (const k of Object.keys(this.data.guides)) if (raw[k] === true) o[k] = true; return o; }
  newSlayer() { return { task: null, points: 0, streak: 0, done: 0, ration: 0, boons: [], unlocks: {}, mods: {}, pending: null }; }
  normalizeSlayer(raw) {
    const s = this.newSlayer(); if (!raw || typeof raw !== 'object') return s;
    for (const k of ['points', 'streak', 'done']) if (Number.isInteger(raw[k]) && raw[k] >= 0) s[k] = raw[k];
    const t = raw.task;
    if (t && this.data.monsters[t.monster] && Number.isInteger(t.left) && t.left > 0 && Number.isInteger(t.total)) s.task = { monster: t.monster, left: t.left, total: t.total, tier: Number.isInteger(t.tier) && t.tier > 0 ? Math.min(t.tier, this.data.slayerShop.unlocks.maxTier) : 0 };
    const sh = this.data.slayerShop;
    if (Number.isInteger(raw.ration)) s.ration = Math.max(0, Math.min(sh.rations.maxTier, raw.ration));
    if (Array.isArray(raw.boons) && s.task) s.boons = [...new Set(raw.boons)].filter((b) => sh.boons.list.some((x) => x.id === b)).slice(0, sh.boons.maxActive);
    if (raw.unlocks && typeof raw.unlocks === 'object') for (const [mid, t] of Object.entries(raw.unlocks)) if (this.data.slayer.tasks.some((x) => x.monster === mid) && Number.isInteger(t) && t > 0) s.unlocks[mid] = Math.min(t, sh.unlocks.maxTier);
    const modOk = (slot, id) => sh.slots[slot] && this.modIndex[id] && this.modIndex[id].cats.includes(sh.slots[slot]);
    if (raw.mods && typeof raw.mods === 'object') for (const [slot, m] of Object.entries(raw.mods)) if (m && modOk(slot, m.id)) s.mods[slot] = { id: m.id };
    if (raw.pending && modOk(raw.pending.slot, raw.pending.id)) s.pending = { slot: raw.pending.slot, id: raw.pending.id };
    return s;
  }
  // ---- Slayer shop effects (upgrade mods on equipment slots, per-job boons) ----
  modFx(p) {
    const o = {}, st = p.slayer;
    if (st && st.mods) for (const m of Object.values(st.mods)) { const d = this.modIndex[m.id]; if (d) for (const [k, v] of Object.entries(d.fx)) o[k] = (o[k] || 0) + v; }
    if (p.adv && p.adv.mods) for (const m of Object.values(p.adv.mods)) { const d = this.gModIndex[m.id]; if (d) for (const [k, v] of Object.entries(d.fx)) o[k] = (o[k] || 0) + v; }
    return o;
  }
  boonFx(p, monsterId) {
    const o = {}, st = p.slayer;
    if (st && st.task && st.task.monster === monsterId) for (const id of st.boons) { const b = this.data.slayerShop.boons.list.find((x) => x.id === id); if (b) for (const [k, v] of Object.entries(b.fx)) o[k] = (o[k] || 0) + v; }
    for (const id of this.activeCharms(p)) { const b = this.data.guildShop.boons.list.find((x) => x.id === id); if (b) for (const [k, v] of Object.entries(b.fx)) o[k] = (o[k] || 0) + v; } // guild charms: every monster, until the daily reset
    return o;
  }
  // Per-NPC item banks: { npcId: { itemId: qty } }. Only items that NPC is allowed to store are kept.
  normalizeNpcStore(raw) {
    const out = {}; if (!raw || typeof raw !== 'object') return out;
    for (const [nid, bank] of Object.entries(raw)) {
      const npc = this.npcs[nid]; if (!npc || npc.role !== 'supply' || !bank || typeof bank !== 'object') continue;
      for (const [id, q] of Object.entries(bank)) if (npc.stores.includes(id) && Number.isInteger(q) && q > 0) (out[nid] ||= {})[id] = q;
    }
    return out;
  }
  newFarm() { return { unlocked: this.cfg.farming.startPlots, patches: Array(this.cfg.farming.maxPlots).fill(null) }; }
  normalizeFarm(raw) {
    const f = this.newFarm(); if (!raw || typeof raw !== 'object') return f;
    if (Number.isInteger(raw.unlocked)) f.unlocked = clamp(raw.unlocked, this.cfg.farming.startPlots, this.cfg.farming.maxPlots);
    if (Array.isArray(raw.patches)) raw.patches.slice(0, f.patches.length).forEach((pt, i) => { if (pt && this.data.crops[pt.crop] && Number.isFinite(pt.at) && i < f.unlocked) f.patches[i] = { crop: pt.crop, at: pt.at, watered: !!pt.watered }; });
    return f;
  }

  // 0.37: the old coin 'marks' was renamed Gold; 'marks' is now the Adventurers' Guild coin. Saves older than ver 5 swap the id once.
  migrateGold(c) {
    const sw = (a) => { if (Array.isArray(a)) for (const s of a) if (s && s.id === 'marks') s.id = 'gold'; };
    sw(c.inv); if (c.storage) sw(c.storage.items); if (c.npcStore) for (const b of Object.values(c.npcStore)) if (b && b.marks) { b.gold = (b.gold || 0) + b.marks; delete b.marks; }
  }
  addPlayer(saved, send) {
    const c = saved; if (!c.ver || c.ver < 5) this.migrateGold(c); let qs;
    const p = {
      id: 'p' + this.seq++, name: c.name, x: c.x, y: c.y, skills: c.skills || {}, inv: c.inv, equip: c.equip || {},
      hp: c.hp, energy: c.energy ?? this.cfg.run.energyMax, stance: STANCES[c.stance] ? c.stance : 'accurate', run: c.run !== false, locks: this.normalizeLocks(c.locks), bags: this.normalizeBags(c.bags), ebag: Number.isInteger(c.ebag) && c.ebag > 0 ? Math.min(c.ebag, 28) : 0,
      adv: this.normalizeAdv(c.adv), storage: normalizeStorage(c.storage, this.cfg.storage), farm: this.normalizeFarm(c.farm), chest: null, comp: this.normalizeComp(c.comp), tcg: this.normalizeTcg(c.tcg), compPrev: this.normalizeCompBest(c.compPrev), compBest: this.normalizeCompBest(c.compBest), quests: (qs = this.normalizeQuests(c.quests)), qp: this.questPoints(qs), npcStore: this.normalizeNpcStore(c.npcStore), slayer: this.normalizeSlayer(c.slayer), look: c.look === null ? null : this.normalizeLook(c.look), lootbag: this.normalizeLootbag(c.lootbag), monsters: this.normalizeMonsters(c.monsters), achievements: this.normalizeAchievements(c.achievements), buried: this.normalizeBuried(c.buried), pets: this.normalizePets(c.pets), visited: this.normalizeVisited(c.visited), pet: (typeof c.pet === 'string' && this.normalizePets(c.pets).includes(c.pet)) ? c.pet : null, sessions: (Number.isInteger(c.sessions) ? c.sessions : 0) + 1, playMsBase: Number.isFinite(c.playMs) ? c.playMs : 0, sessionStart: this.clock(), sid: this.clock(), created: Number.isFinite(c.created) ? c.created : this.clock(), privacy: { profile: !c.privacy || c.privacy.profile !== false }, lastLookup: 0, guides: this.normalizeGuides(c.guides), spell: this.data.spells[c.spell] && this.data.spells[c.spell].type === 'combat' ? c.spell : null,
      send, intent: null, path: null, pathKey: '', atkCd: 0, gather: null, crafting: null,
      fresh: c.look === null, lastHpTick: 0, moved: false, syncFull: true, dirtySave: false, lastChat: -10, lastTarget: null,
    };
    if (!c.layout || c.layout < 2) { p.x = this.cfg.spawn.x; p.y = this.cfg.spawn.y; p.dirtySave = true; } // 0.26: the map was rebuilt in two layers, so older saves wake up in the new town
    if (isSafe(p.x, p.y) === false && !this.world.walkable(p.x, p.y)) { p.x = this.cfg.spawn.x; p.y = this.cfg.spawn.y; }
    p.hp = clamp(p.hp, 1, this.maxHp(p));
    if (!c.ver || c.ver < 3) { // migrate older saves: everyone gets the starter tools added since (tinderbox, knife, needle, chisel)
      for (const id of ['tinderbox', 'knife', 'needle', 'chisel']) if (!p.inv.some((s) => s && s.id === id)) addItem(p.inv, this.data.items[id], 1);
      p.dirtySave = true;
    }
    this.players.set(p.id, p); this.checkAchievements(p, true); p.dirtySave = true; // first login after this update backfills achievements quietly
    this.event({ type: 'msg', to: p.id, text: 'Welcome to Runetism, ' + p.name + '.' });
    if (Object.keys(p.guides).length === 0) for (const t of ['Welcome, hero! Four big guild houses ring the town square.', 'Walk in the door. Use the stairs to go up or down.', 'Each floor has a helper. Click a helper to talk.']) this.event({ type: 'msg', to: p.id, text: t });
    return p;
  }

  removePlayer(p) {
    this.players.delete(p.id); p.chest = null;
    for (const m of this.monsters) if (m.target === p.id) m.target = null;
  }

  // Slot locks: { slotNumber: itemId }. A lock only counts while that same item still sits in that slot.
  normalizeLocks(raw) { const out = {}; if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) if (Number.isInteger(+k) && +k >= 0 && +k < this.cfg.inventorySlots && typeof v === 'string') out[k] = v; return out; }
  isLocked(p, slot) { if (p.inv[slot] && this.isQuestItem(p.inv[slot].id)) return true; const id = p.locks && p.locks[slot]; return !!id && !!p.inv[slot] && p.inv[slot].id === id; }
  lockSlot(p, slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.cfg.inventorySlots || !p.inv[slot]) return;
    const name = this.data.items[p.inv[slot].id]?.name || 'item';
    if (this.isQuestItem(p.inv[slot].id)) return this.msg(p, 'Quest items stay with you until the quest is done.');
    if (this.isLocked(p, slot)) { delete p.locks[slot]; this.msg(p, `${name} unlocked. It can be deposited again.`); }
    else { p.locks[slot] = p.inv[slot].id; this.msg(p, `${name} locked to this slot. It cannot be deposited.`); }
    this.touch(p);
  }
  serialize(p) {
    return { tcg: p.tcg, comp: p.comp, compPrev: p.compPrev, compBest: p.compBest, adv: p.adv, name: p.name, ver: 5, layout: 2, x: p.x, y: p.y, skills: p.skills, inv: p.inv, equip: p.equip, hp: p.hp, energy: p.energy, stance: p.stance, run: p.run, locks: p.locks, storage: p.storage, bags: p.bags, ebag: p.ebag, farm: p.farm, npcStore: p.npcStore, slayer: p.slayer, spell: p.spell, guides: p.guides, quests: p.quests, qp: p.qp || 0, look: p.look, lootbag: p.lootbag, privacy: p.privacy, lastSeen: this.clock(),
      total_hp: this.maxHp(p), monsters: p.monsters, achievements: p.achievements, buried: p.buried, sessions: p.sessions, playMs: this.playMsOf(p), created: p.created, pets: p.pets, pet: p.pet, visited: p.visited };
  }

  // ---------- lootbag: a portable, always-safe bag with its own slots (plugin panel shows it) ----------
  newLootbag() { const n = this.cfg.lootbag.slots; return { slots: n, items: Array(n).fill(null), history: [], deposited: 0 }; }
  normalizeLootbag(raw) {
    const b = this.newLootbag(); if (!raw || typeof raw !== 'object') return b;
    if (Array.isArray(raw.items)) raw.items.slice(0, b.slots).forEach((s, i) => { if (s && this.data.items[s.id] && Number.isInteger(s.qty) && s.qty > 0) b.items[i] = { id: s.id, qty: s.qty }; });
    if (Array.isArray(raw.history)) b.history = raw.history.filter((h) => h && (h.dir === 'in' || h.dir === 'out') && this.data.items[h.id] && Number.isInteger(h.qty) && h.qty > 0 && Number.isFinite(h.t)).slice(-this.cfg.lootbag.historyMax).map((h) => ({ t: h.t, dir: h.dir, id: h.id, qty: h.qty, value: this.data.items[h.id].value }));
    if (Number.isFinite(raw.deposited) && raw.deposited >= 0) b.deposited = Math.floor(raw.deposited);
    return b;
  }
  rarityOf(id) { const d = this.data.items[id]; let r = this.cfg.rarity[0].id; for (const x of this.cfg.rarity) if ((d ? d.value : 0) >= x.min) r = x.id; return r; }
  bagMove(p, m) {
    // The lootbag stacks everything (it is a bag), the pack stacks only stackable items.
    const bag = p.lootbag, slot = m.slot; if (!Number.isInteger(slot) || slot < 0) return;
    const into = m.dir === 'in'; if (!into && m.dir !== 'out') return;
    const src = into ? p.inv : bag.items; if (slot >= src.length || !src[slot]) return;
    const id = src[slot].id, def = this.data.items[id];
    if (into && this.isQuestItem(id)) return this.msg(p, 'Quest items stay in your pack.');
    const have = into ? count(p.inv, id) : src[slot].qty;
    const want = m.all === true ? have : Number.isInteger(m.qty) && m.qty > 0 ? m.qty : into ? (def.stack ? src[slot].qty : 1) : have;
    let n = Math.min(want, have), moved = 0;
    if (into) {
      let at = bag.items.findIndex((x) => x && x.id === id); if (at < 0) at = bag.items.indexOf(null);
      if (at < 0) return this.msg(p, 'Your lootbag is full.');
      removeItem(p.inv, id, n); if (bag.items[at]) bag.items[at].qty += n; else bag.items[at] = { id, qty: n }; moved = n; bag.deposited += def.value * n;
    } else {
      const left = addItem(p.inv, def, n); moved = n - left; if (moved <= 0) return this.msg(p, 'Your pack is full.');
      bag.items[slot].qty -= moved; if (bag.items[slot].qty <= 0) bag.items[slot] = null;
    }
    bag.history.push({ t: this.clock(), dir: m.dir, id, qty: moved, value: def.value }); if (bag.history.length > this.cfg.lootbag.historyMax) bag.history.splice(0, bag.history.length - this.cfg.lootbag.historyMax);
    this.touch(p);
  }

  // ---------- player lookup (public profile). Works for online players and saved characters via the directory ----------
  achievementDone(a, c, total, combat, levels) {
    const k = a.check;
    if (k.skill) return k.skill === 'any' ? Object.values(levels).some((l) => l >= k.level) : (levels[k.skill] || 1) >= k.level;
    if (k.tasks) return (c.slayer.done || 0) >= k.tasks;
    if (k.combat) return combat >= k.combat;
    if (k.total) return total >= k.total;
    if (k.skillsAt) return Object.values(levels).filter((l) => l >= k.skillsAt).length >= k.count;
    const mons = c.monsters || {}, vis = c.visited || {};
    if (k.monster) return ((mons[k.monster] || {}).kc || 0) >= k.kc;
    if (k.kills) return Object.values(mons).reduce((n, m) => n + (m.kc || 0), 0) >= k.kills;
    if (k.kinds) return Object.values(mons).filter((m) => m.kc > 0).length >= k.kinds;
    if (k.bones) return Object.values(c.buried || {}).reduce((n, v) => n + v, 0) >= k.bones;
    if (k.pets) return (c.pets || []).length >= k.pets;
    if (k.visit) return !!vis[k.visit];
    if (k.regions) return this.regionNames().filter((n) => vis[n]).length >= k.regions;
    if (k.streak) return ((c.slayer || {}).streak || 0) >= k.streak;
    if (k.cape) { const b = (c.equip || {}).back; return !!(b && this.data.items[b] && this.data.items[b].cape); }
    if (k.maxedCape) return (c.equip || {}).back === 'maxed_cape';
    return false;
  }
  regionNames() { return this._rn ||= ((this.data.regions && this.data.regions.regions) || []).map((r) => r.name); }
  normalizeVisited(raw) { const o = {}; if (raw && typeof raw === 'object') for (const n of this.regionNames()) if (raw[n] === true) o[n] = true; return o; }
  // ---------- player statistics (feed the profile page and the online database) ----------
  // monsters[id] = { killed, kc (kill count), pb (fastest kill, seconds), kc4lastsession (kills in the latest session that killed it),
  //                  sessions (sessions it was killed in), last_kill (ms), sid (session id of the latest kill) }
  normalizeMonsters(raw) {
    const out = {}; if (!raw || typeof raw !== 'object') return out;
    for (const [id, s] of Object.entries(raw)) {
      if (!this.data.monsters[id] || !s || typeof s !== 'object') continue; const int = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
      out[id] = { killed: int(s.kc) > 0, kc: int(s.kc), pb: Number.isFinite(s.pb) && s.pb > 0 ? Math.round(s.pb * 10) / 10 : null, kc4lastsession: int(s.kc4lastsession), sessions: int(s.sessions), last_kill: Number.isFinite(s.last_kill) ? s.last_kill : null, sid: Number.isFinite(s.sid) ? s.sid : 0 };
    }
    return out;
  }
  normalizePets(raw) { const ok = new Set(this.allPetDefs().map((d) => d.id)); return Array.isArray(raw) ? [...new Set(raw.filter((x) => ok.has(x)))] : []; }
  allPetDefs() { const P = this.cfg.pets || {}; return [...(P.defs || []), ...(P.monsterDefs || [])]; }
  petByMonster(id) { if (!this._pbm) { this._pbm = {}; for (const d of (this.cfg.pets && this.cfg.pets.monsterDefs) || []) this._pbm[d.monster] = d; } return this._pbm[id]; }
  givePet(p, def) {
    if (p.pets.includes(def.id)) return false;
    p.pets.push(def.id); if (!p.pet) p.pet = def.id; p.syncFull = true;
    this.msg(p, `You feel something following you! You found a pet: ${def.name}!`);
    this.event({ type: 'petFound', id: p.id, pet: def.id }); this.touch(p); return true;
  }
  normalizeBuried(raw) {
    const out = {}; if (!raw || typeof raw !== 'object') return out;
    for (const [id, q] of Object.entries(raw)) if (this.data.items[id] && this.data.items[id].bury && Number.isInteger(q) && q > 0) out[id] = q;
    return out;
  }
  normalizeAchievements(raw) {
    const out = {}; if (!raw || typeof raw !== 'object') return out;
    for (const a of this.data.achievements) if (Number.isFinite(raw[a.id])) out[a.id] = raw[a.id];
    return out;
  }
  playMsOf(c) { return c.sessionStart !== undefined ? c.playMsBase + Math.max(0, this.clock() - c.sessionStart) : (c.playMs || 0); }
  recordKill(p, m) {
    const s = (p.monsters[m.def.id] ||= { killed: false, kc: 0, pb: null, kc4lastsession: 0, sessions: 0, last_kill: null, sid: 0 }), now = this.clock();
    if (s.sid !== p.sid) { s.sid = p.sid; s.sessions++; s.kc4lastsession = 0; }
    s.killed = true; s.kc++; s.kc4lastsession++; s.last_kill = now; p.syncFull = true;
    const t0 = m.engaged && m.engaged[p.id];
    if (t0 !== undefined) { const secs = Math.max(0.6, Math.round((this.t - t0) * (this.cfg.tickMs / 1000) * 10) / 10); if (s.pb === null || secs < s.pb) s.pb = secs; }
    this.touch(p);
  }
  levelsOf(c) { const levels = {}; let total = 0; for (const sk of Object.values(this.data.skills)) { levels[sk.id] = this.level(c, sk.id); total += levels[sk.id]; } return { levels, total }; }
  // Unlock any newly earned achievements and remember WHEN (silent = quiet backfill at login).
  checkAchievements(p, silent = false) {
    const { levels, total } = this.levelsOf(p), combat = this.combatLevel(p);
    for (const a of this.data.achievements) {
      if (p.achievements[a.id] || !this.achievementDone(a, p, total, combat, levels)) continue;
      p.achievements[a.id] = this.clock(); this.touch(p); p.syncFull = true;
      if (!silent) { this.msg(p, `Achievement unlocked: ${a.name}!`); this.event({ type: 'achievement', to: p.id, id: a.id, name: a.name }); }
    }
  }

  profileOf(c, online) {
    const levels = {}, skills = []; let total = 0, txp = 0;
    for (const sk of Object.values(this.data.skills)) { const xp = c.skills[sk.id] || 0, level = this.level(c, sk.id); levels[sk.id] = level; total += level; txp += xp; skills.push({ id: sk.id, name: sk.name, xp: Math.floor(xp), level }); }
    const combat = this.combatLevel(c);
    const list = this.data.achievements.map((a) => { const at = (c.achievements || {})[a.id] || null; return { id: a.id, name: a.name, desc: a.desc, done: !!at || this.achievementDone(a, c, total, combat, levels), at }; });
    const monsters = Object.entries(c.monsters || {}).map(([id, s]) => ({ id, name: this.data.monsters[id].name, level: this.data.monsters[id].level, kc: s.kc, pb: s.pb, kc4lastsession: s.kc4lastsession, sessions: s.sessions, last_kill: s.last_kill })).sort((a, b) => b.kc - a.kc);
    return {
      name: c.name, online, lastSeen: online ? null : (c.lastSeen || null), combat, totalLevel: total, totalXp: Math.floor(txp), skills,
      sessions: c.sessions || 0, playMs: this.playMsOf(c), created: c.created || null, monsters, look: c.look || undefined, equip: c.equip || {}, slayer: { done: c.slayer.done, streak: c.slayer.streak },
      achievements: { done: list.filter((x) => x.done).length, total: list.length, list },
      bones: Object.entries(c.buried || {}).map(([id, n]) => ({ id, name: this.data.items[id].name, xp: this.data.items[id].bury, buried: n })).sort((a, b) => b.xp - a.xp),
      bonesBuried: Object.values(c.buried || {}).reduce((a, b) => a + b, 0),
      quests: { done: this.questDefs().filter((d) => ((c.quests || {})[d.id] || {}).state === 2).length, total: this.questDefs().length, points: c.qp || 0, list: this.questDefs().map((d) => ({ id: d.id, name: d.name, state: ((c.quests || {})[d.id] || {}).state || 0 })) },
      pets: c.pets || [], guild: c.adv ? this.guildProfile(c) : null,
    };
  }
  lookup(p, name) {
    if (this.clock() - p.lastLookup < 300) return; p.lastLookup = this.clock();
    if (typeof name !== 'string' || !/^[A-Za-z0-9]{1,12}$/.test(name)) return p.send({ type: 'lookup', q: String(name).slice(0, 12), found: false });
    const live = [...this.players.values()].find((x) => x.name.toLowerCase() === name.toLowerCase());
    let c = live || null, online = !!live;
    if (!c && this.directory) { const raw = this.directory.get(name); if (raw) c = { name: raw.name, skills: raw.skills || {}, equip: raw.equip || {}, look: raw.look ? this.normalizeLook(raw.look) : undefined, slayer: this.normalizeSlayer(raw.slayer), adv: this.normalizeAdv(raw.adv), pets: Array.isArray(raw.pets) ? raw.pets.filter((x) => typeof x === 'string').slice(0, 80) : [], privacy: { profile: !raw.privacy || raw.privacy.profile !== false }, lastSeen: raw.lastSeen, monsters: this.normalizeMonsters(raw.monsters), achievements: this.normalizeAchievements(raw.achievements), sessions: raw.sessions || 0, playMs: raw.playMs || 0, created: raw.created }; }
    if (!c) return p.send({ type: 'lookup', q: name, found: false });
    if (c.privacy.profile === false && c !== p) return p.send({ type: 'lookup', q: name, found: true, hidden: true, name: c.name, online });
    p.send({ type: 'lookup', q: name, found: true, profile: this.profileOf(c, online) });
  }
  lookupSearch(p, q) {
    if (typeof q !== 'string' || !/^[A-Za-z0-9]{1,12}$/.test(q)) return p.send({ type: 'lookupNames', q: '', names: [] });
    const lc = q.toLowerCase(), seen = new Map();
    for (const x of this.players.values()) if (x.name.toLowerCase().startsWith(lc)) seen.set(x.name, true);
    if (this.directory) for (const n of this.directory.search(q, 8)) if (!seen.has(n)) seen.set(n, false);
    p.send({ type: 'lookupNames', q, names: [...seen].slice(0, 8).map(([name, online]) => ({ name, online })) });
  }

  // ---------- helpers ----------
  event(e) { this.events.push(e); if (this.onEvent && (e.type === 'chat' || e.type === 'announce')) { try { this.onEvent(e); } catch { /* logging must never break the game */ } } }
  msg(p, text) { this.event({ type: 'msg', to: p.id, text }); }
  touch(p) { p.syncFull = true; p.dirtySave = true; }
  level(p, skill) { return levelForXp(this.xpTable, p.skills[skill] || 0); }
  // Run stamina: Might and Guard make your energy last longer and come back faster. 1.0 at level 1 / 1, about 2.0 at 20 + 20, about 6 at 99 + 99.
  stamina(p) { const r = this.cfg.run; return 1 + Math.max(0, this.level(p, 'might') + this.level(p, 'guard') - 2) / (r.levelsPerDouble || 40); }
  maxHp(p) { return Math.max(1, this.level(p, 'vigor') + (this.modFx(p).hp || 0)); }
  equipSum(p, key) { let s = 0; for (const slot of SLOTS) { const id = p.equip[slot]; if (id) s += this.data.items[id][key] || 0; } return s; }
  weapon(p) { return p.equip.mainhand ? this.data.items[p.equip.mainhand] : null; }
  // Tools work like weapons: the tool must be EQUIPPED (held in the main hand) to gather or craft. A tool in the pack does nothing.
  toolDef(p, tool) { const id = p.equip.mainhand; const d = id ? this.data.items[id] : null; return d && d.tool === tool ? d : null; }
  toolTier(p, tool) { const d = this.toolDef(p, tool); return d ? d.tier || 1 : 0; }
  hasTool(p, tool) { return !!this.toolDef(p, tool); }
  toolItem(p, tool) { const d = this.toolDef(p, tool); return d ? d.id : null; }
  // Checks the tool and tells the player what to do when it is missing (equip it, or get one).
  needTool(p, tool, label = ({ wcan: 'watering can', rod: 'fishing rod' })[tool] || tool.replace('_', ' ')) {
    if (this.hasTool(p, tool)) return true;
    const inPack = p.inv.some((s) => s && this.data.items[s.id] && this.data.items[s.id].tool === tool);
    this.msg(p, inPack ? `Equip your ${label} first. Click it in your pack.` : `You need a ${label}. Equip it to use it.`);
    return false;
  }
  holdFor(p, tool, ticks = 5) { /* the equipped tool is always in hand, nothing extra to show */ }
  heldTool(p) { const d = p.equip.mainhand ? this.data.items[p.equip.mainhand] : null; return d && d.tool ? d.id : null; } // an equipped tool is drawn in the hand like a weapon
  stored(p, id) { let q = 0; for (const bank of Object.values(p.npcStore || {})) q += bank[id] || 0; return q; }
  // Take one of an item from the pack, or failing that from a leprechaun's storage (used for seeds).
  takeAny(p, id) {
    if (removeItem(p.inv, id, 1)) return true;
    for (const bank of Object.values(p.npcStore || {})) if (bank[id] > 0) { bank[id]--; if (bank[id] === 0) delete bank[id]; return true; }
    return false;
  }
  now() { return this.clock(); }

  petBySkill() { if (!this._pbs) { this._pbs = {}; for (const d of (this.cfg.pets && this.cfg.pets.defs) || []) this._pbs[d.skill] = d; } return this._pbs; }
  outfitPct(p, skill) { let t = 0; for (const id of Object.values(p.equip || {})) { const d = id && this.data.items[id]; if (d && d.outfit === skill) t += d.outfitPct || 0; } return t; }
  addXp(p, skill, amount) {
    if (amount <= 0) return;
    const COMBAT = skill === 'blade' || skill === 'might' || skill === 'guard' || skill === 'ranged' || skill === 'magic' || skill === 'vigor';
    if (COMBAT || skill === 'slayer') { const fx = this.modFx(p); const pct = COMBAT ? (fx.xp || 0) + (this._boostXp || 0) : (fx.sxp || 0) + (this._boostSxp || 0); if (pct) amount = Math.max(0, amount * (1 + pct / 100)); if (amount <= 0) return; }
    if (!COMBAT) { const o = this.outfitPct(p, skill); if (o) amount *= 1 + o / 100; } // skilling outfit pieces: each adds its % more XP
    const before = this.level(p, skill);
    const pd = this.petBySkill()[skill]; if (pd && !p.pets.includes(pd.id) && this._petRng() < amount / (pd.xp || this.cfg.pets.xpPerChance)) this.givePet(p, pd);
    p.skills[skill] = (p.skills[skill] || 0) + amount; this.tcgXp(p, amount);
    const after = this.level(p, skill);
    this.event({ type: 'xp', to: p.id, skill, amount: Math.round(amount * 10) / 10 });
    if (after > before) {
      this.event({ type: 'levelup', to: p.id, skill, level: after, from: before });
      this.event({ type: 'fireworks', id: p.id, skill, level: after, big: after >= 99 }); // public: everyone nearby sees the show
      this.msg(p, `Congratulations! Your ${this.data.skills[skill].name} level is now ${after}.`);
      this.checkAchievements(p);
    }
    this.touch(p);
  }


  // ---------- skilling bags: Ore and gem sack, Log bag, Fish barrel. Each is a legendary extra 28-slot pack ----------
  bagDefs() { return (this.cfg.skillBags && this.cfg.skillBags.list) || []; }
  normalizeBags(raw) {
    const out = {}, n = (this.cfg.skillBags && this.cfg.skillBags.slots) || 28;
    for (const b of this.bagDefs()) {
      const src = raw && Array.isArray(raw[b.id]) ? raw[b.id] : [], arr = Array(n).fill(null);
      for (let i = 0; i < n; i++) { const s = src[i]; if (s && typeof s.id === 'string' && this.data.items[s.id] && !this.data.items[s.id].bag && Number.isInteger(s.qty) && s.qty > 0) arr[i] = { id: s.id, qty: this.data.items[s.id].stack ? s.qty : 1 }; }
      out[b.id] = arr;
    }
    return out;
  }
  // what each bag will hold: ore sack = mined ore, gem sack = gems (uncut and cut), log bag = logs, fish barrel = raw fish. Nothing else.
  bagAccepts(b) {
    if (!this._bagAcc) this._bagAcc = {};
    if (this._bagAcc[b.id]) return this._bagAcc[b.id];
    const set = new Set(), it = this.data.items, yields = (sk) => Object.values(this.data.nodes).filter((n) => n.skill === sk).map((n) => n.yield);
    if (b.kind === 'log') yields('woodcutting').forEach((y) => set.add(y));
    else if (b.kind === 'fish') yields('fishing').forEach((y) => set.add(y));
    else if (b.kind === 'ore') yields('mining').filter((y) => !y.startsWith('uncut_')).forEach((y) => set.add(y));
    else if (b.kind === 'gem') for (const y of yields('mining').filter((y) => y.startsWith('uncut_'))) { set.add(y); const cut = y.slice(6); if (it[cut]) set.add(cut); }
    return (this._bagAcc[b.id] = set);
  }
  bagTakes(id, itemId) { const b = this.bagDefs().find((x) => x.id === id); return !!b && this.bagAccepts(b).has(itemId); }
  bagForItem(itemId) { return this.bagDefs().find((b) => this.bagAccepts(b).has(itemId)) || null; }
  hasSBag(p, id) { return count(p.inv, id) > 0; }
  bagOwned(p, id) { return count(p.inv, id) > 0 || (p.storage && p.storage.items && p.storage.items.some((s) => s && s.id === id)) || (p.chest && false); }
  sendSBag(p, id) { if (p.bags && p.bags[id]) p.send({ type: 'skillBag', id, slots: p.bags[id] }); }
  sbagOpen(p, id) { if (typeof id !== 'string' || !p.bags[id]) return; if (!this.hasSBag(p, id)) return this.msg(p, 'Keep the bag in your pack to open it.'); this.sendSBag(p, id); }
  // dir 'in': pack slot -> bag; 'out': bag slot -> pack. A stack moves whole; other things move one at a time (all = every matching one).
  sbagMove(p, m) {
    const id = m.id; if (typeof id !== 'string' || !p.bags[id] || !this.hasSBag(p, id)) return;
    const bag = p.bags[id], n = bag.length;
    if (!Number.isInteger(m.slot) || m.slot < 0 || m.slot >= (m.dir === 'in' ? p.inv.length : n)) return;
    const from = m.dir === 'in' ? p.inv : bag, to = m.dir === 'in' ? bag : p.inv, s = from[m.slot]; if (!s) return;
    const def = this.data.items[s.id]; if (def.bag) return this.msg(p, 'A bag cannot go inside a bag.');
    if (m.dir === 'in' && !this.bagTakes(id, s.id)) return this.msg(p, `That does not go in the ${this.data.items[id].name.toLowerCase()}.`);
    if (m.dir === 'in' && p.locks && p.locks[m.slot] === s.id && false) return;
    const want = def.stack ? s.qty : (m.all ? from.reduce((a, x) => a + (x && x.id === s.id ? 1 : 0), 0) : 1);
    let moved = 0;
    if (def.stack) { const left = addItem(to, def, s.qty); moved = s.qty - left; s.qty -= moved; if (s.qty <= 0) from[m.slot] = null; }
    else for (let i = 0; i < from.length && moved < want; i++) { if (from[i] && from[i].id === s.id) { if (addItem(to, def, 1) > 0) break; from[i] = null; moved++; } }
    if (!moved) return this.msg(p, m.dir === 'in' ? 'The bag is full.' : 'Your pack is full.');
    this.touch(p); p.syncFull = true; this.sendSBag(p, id);
  }
  sbagAll(p, id, dir) {
    if (typeof id !== 'string' || !p.bags[id] || !this.hasSBag(p, id) || (dir !== 'in' && dir !== 'out')) return;
    const bag = p.bags[id], from = dir === 'in' ? p.inv : bag, to = dir === 'in' ? bag : p.inv; let any = false, full = false;
    for (let i = 0; i < from.length; i++) { const s = from[i]; if (!s) continue; const def = this.data.items[s.id]; if (def.bag || (dir === 'in' && (!this.bagTakes(id, s.id) || (p.locks && p.locks[i] === s.id)))) continue;
      const left = addItem(to, def, s.qty); if (left < s.qty) any = true; if (left > 0) { s.qty = left; full = true; } else from[i] = null; }
    if (full) this.msg(p, dir === 'in' ? 'The bag is full.' : 'Your pack is full.');
    if (any) { this.touch(p); p.syncFull = true; } this.sendSBag(p, id);
  }
  bagFor(skill) { return this.bagDefs().find((b) => b.skill === skill) || null; }
  // gathered things: pack first, then the matching bag, else nothing fits
  gatherRoom(p, d) { if (d.yield === 'rune_essence' && this.ebagRoom(p) > 0) return true; const def = this.data.items[d.yield]; if (def.stack ? (p.inv.some((s) => s && s.id === d.yield) || freeSlots(p.inv) > 0) : freeSlots(p.inv) > 0) return true; const b = this.bagForItem(d.yield); return !!(b && this.hasSBag(p, b.id) && (def.stack ? (p.bags[b.id].some((s) => s && s.id === d.yield) || freeSlots(p.bags[b.id]) > 0) : freeSlots(p.bags[b.id]) > 0)); }
  giveGathered(p, d) {
    const def = this.data.items[d.yield];
    if (addItem(p.inv, def, 1) === 0) return this.touch(p);
    if (d.yield === 'rune_essence' && this.ebagRoom(p) > 0) { p.ebag++; return this.touch(p); }
    const b = this.bagForItem(d.yield); if (b && this.hasSBag(p, b.id) && addItem(p.bags[b.id], def, 1) === 0) { this.touch(p); this.sendSBag(p, b.id); }
  }
  // fishing bait (Ammo slot): one bait is used per catch. It slightly raises the chance of a double catch, and very rarely lands the NEXT fish up the ladder (any tier, level or tool)
  fishLadder() { if (!this._ladder) this._ladder = Object.values(this.data.nodes).filter((n) => n.skill === 'fishing').sort((a, b) => a.reqLevel - b.reqLevel).map((n) => n.yield); return this._ladder; }
  baitCatch(p, d) {
    const bd = p.equip.ammo && this.data.items[p.equip.ammo]; if (!bd || !bd.bait) return null;
    if (!removeItem(p.inv, bd.id, 1)) { delete p.equip.ammo; p.syncFull = true; this.msg(p, 'You ran out of bait.'); return null; }
    this.touch(p); let y = d.yield, extra = false;
    if (this.rng() * 100 < bd.bait.next) { const L = this.fishLadder(), i = L.indexOf(y); if (i >= 0 && L[i + 1]) { y = L[i + 1]; this.event({ type: 'baitNext', to: p.id }); } }
    if (this.rng() * 100 < bd.bait.double) extra = true;
    if (count(p.inv, bd.id) < 1) { delete p.equip.ammo; p.syncFull = true; this.msg(p, 'That was your last bait.'); }
    return { yield: y, extra };
  }
  // the legendary part: a tiny chance, every time you gather, to find your skill's bag
  rollBag(p, itemId) {
    const b = typeof itemId === 'string' && this.data.items[itemId] ? this.bagForItem(itemId) : this.bagFor(itemId); if (!b || this.bagOwned(p, b.id) || this.rng() >= 1 / b.odds) return;
    const def = this.data.items[b.id]; if (addItem(p.inv, def, 1) > 0) { this.dropGround(b.id, 1, p.x, p.y, p.id); this.msg(p, `You found a ${def.name}! Your pack is full, so it is on the ground.`); } else { this.touch(p); p.syncFull = true; this.msg(p, `You found a ${def.name}! It is Legendary!`); }
    this.event({ type: 'bagFound', to: p.id, id: b.id, name: def.name, by: p.name });
  }
  buyBag(p, id) {
    const b = this.bagDefs().find((x) => x.id === id); if (!b) return;
    if (this.bagOwned(p, id)) return this.msg(p, 'You already have that bag.');
    if (count(p.inv, 'gold') < b.price) return this.msg(p, `You need ${b.price.toLocaleString('en-US')} Gold.`);
    const trial = p.inv.map((s) => (s ? { ...s } : null)); removeItem(trial, 'gold', b.price); if (addItem(trial, this.data.items[id], 1) > 0) return this.msg(p, 'Your inventory is full.');
    p.inv = trial; this.msg(p, `You buy the ${this.data.items[id].name}. What a treasure!`);
  }

  // ---------- rune essence bags: Small .. Colossal. One per hero. Hold only rune essence; the altars use it too ----------
  ebagTiers() { return (this.cfg.essenceBags && this.cfg.essenceBags.tiers) || []; }
  ebagIn(p) { const t = this.ebagTiers().find((x) => count(p.inv, x.id) > 0); return t || null; } // the bag in your pack
  ebagAny(p, except = []) { return this.ebagTiers().some((t) => !except.includes(t.id) && (count(p.inv, t.id) > 0 || (p.storage && p.storage.items && p.storage.items.some((s) => s && s.id === t.id)))); }
  // quivers: one per hero (in the pack, worn or kept in storage)
  quiverAny(p, except = []) { const ids = ((this.cfg.quiver && this.cfg.quiver.tiers) || []).map((t) => t.id).filter((id) => !except.includes(id)); return ids.some((id) => count(p.inv, id) > 0 || p.equip.ammo === id || (p.storage && p.storage.items && p.storage.items.some((s) => s && s.id === id))); }
  sendEBag(p) { const t = this.ebagIn(p); if (t) p.send({ type: 'essenceBag', id: t.id, n: Math.min(p.ebag, t.cap), cap: t.cap }); }
  ebagOpen(p) { if (!this.ebagIn(p)) return this.msg(p, 'Keep the bag in your pack to use it.'); this.sendEBag(p); }
  ebagFill(p) {
    const t = this.ebagIn(p); if (!t) return; const room = t.cap - p.ebag; if (room <= 0) return this.msg(p, 'The bag is full.');
    const take = Math.min(room, count(p.inv, 'rune_essence')); if (!take) return this.msg(p, 'You have no rune essence.');
    removeItem(p.inv, 'rune_essence', take); p.ebag += take; this.touch(p); p.syncFull = true; this.sendEBag(p);
  }
  ebagEmpty(p) {
    const t = this.ebagIn(p); if (!t || p.ebag <= 0) return this.sendEBag(p); const def = this.data.items.rune_essence;
    let moved = 0; while (p.ebag > 0 && addItem(p.inv, def, 1) === 0) { p.ebag--; moved++; }
    if (!moved) this.msg(p, 'Your pack is full.'); else { this.touch(p); p.syncFull = true; } this.sendEBag(p);
  }
  ebagRoom(p) { const t = this.ebagIn(p); return t ? t.cap - p.ebag : 0; }
  // the rare drop while binding runes
  rollCloth(p) {
    const E = this.cfg.essenceBags; if (!E || this.level(p, 'runecrafting') < E.minLevel || this.rng() >= 1 / E.odds) return;
    if (addItem(p.inv, this.data.items[E.cloth], 1) > 0) { this.dropGround(E.cloth, 1, p.x, p.y, p.id); this.msg(p, 'You found Runic cloth! Your pack is full, so it is on the ground.'); } else { this.touch(p); this.msg(p, 'You found some Runic cloth! Sew it into an essence bag.'); }
    this.event({ type: 'clothFound', to: p.id });
  }
  giveItem(p, id, qty) {
    const left = addItem(p.inv, this.data.items[id], qty);
    if (left < qty) this.touch(p);
    return left;
  }

  dropGround(id, qty, x, y, ownerId) {
    this.ground.push({ id: 'g' + this.seq++, item: id, qty, x, y, ownerId: ownerId || null, publicAt: this.t + (ownerId ? this.cfg.loot.ownerOnlyTicks : 0), despawnAt: this.t + this.cfg.loot.despawnTicks });
  }

  // ---------- client messages (all validated here) ----------
  handle(p, m) {
    if (!m || typeof m.type !== 'string') return;
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    const slotOk = (v) => int(v, 0, this.cfg.inventorySlots - 1);
    switch (m.type) {
      case 'move':
        if (!int(m.x, 0, this.world.N - 1) || !int(m.y, 0, this.world.N - 1)) return;
        this.setIntent(p, { type: 'walk', x: m.x, y: m.y }); break;
      case 'stairsGo': { const pr = typeof m.id === 'string' ? this.world.props.find((x) => x.id === m.id && x.opts) : null, d = pr && (m.dir === 'up' || m.dir === 'down') ? pr.opts[m.dir] : null; if (d && cheb(p.x, p.y, pr.x, pr.y) <= 2) { p.x = d.x; p.y = d.y; p.moved = true; p.path = null; p.intent = null; for (const mo of this.monsters) if (mo.target === p.id) mo.target = null; this.msg(p, m.dir === 'up' ? 'You climb the spiral stairs.' : 'You go down the spiral stairs.'); this.touch(p); } break; }
      case 'stairs': { const pr = this.world.props.find((x) => (x.kind === 'stairs' || x.kind === 'rope' || x.kind === 'portal' || x.kind === 'door') && x.id === m.id); if (pr) this.setIntent(p, { type: 'stairs', id: pr.id }); break; }
      case 'attack': { const mon = this.monsters.find((x) => x.id === m.id); if (mon) this.setIntent(p, { type: 'attack', id: mon.id }); break; }
      case 'gather': { const n = this.nodes.find((x) => x.id === m.id); if (n) this.setIntent(p, { type: 'gather', id: n.id }); break; }
      case 'station': {
        const st = this.stationTiles.find((s) => s.kind === m.station);
        if (st) this.setIntent(p, { type: 'station', station: st.kind, x: st.x, y: st.y });
        break;
      }
      case 'chest': if (m.kind === 'personal' || m.kind === 'community') this.setIntent(p, { type: 'chest', kind: m.kind }); break;
      case 'chestPin': if (typeof m.pin === 'string') this.chestPin(p, m.pin); break;
      case 'chestMove': this.chestMove(p, m); break;
      case 'chestSwap': this.chestSwap(p, m); break;
      case 'lockSlot': if (p.chest && p.chest.unlocked && this.nearChest(p, p.chest.kind)) this.lockSlot(p, m.slot); else this.msg(p, 'You can only lock or unlock items while a chest is open.'); break;
      case 'chestDepositAll': this.chestDepositAll(p, m.what); break;
      case 'chestBuy': this.chestBuy(p); break;
      case 'chestClose': this.closeChest(p); break;
      case 'guildClaim': this.guildClaim(p, m.id); break;
      case 'ebagOpen': this.ebagOpen(p); break;
      case 'ebagFill': this.ebagFill(p); break;
      case 'ebagEmpty': this.ebagEmpty(p); break;
      case 'sbagOpen': this.sbagOpen(p, m.id); break;
      case 'sbagMove': this.sbagMove(p, m); break;
      case 'sbagAll': this.sbagAll(p, m.id, m.dir); break;
      case 'guildInfo': if (this.data.guildTasks) p.send({ type: 'guildInfo', ...this.advView(p) }); break;
      case 'guildShop': if (typeof m.action === 'string') this.guildShopAction(p, m.action); break;
      case 'plot': if (int(m.i, 0, this.cfg.farming.maxPlots - 1)) this.setIntent(p, { type: 'plot', i: m.i }); break;
      case 'plant': if (int(m.i, 0, this.cfg.farming.maxPlots - 1) && typeof m.seed === 'string') this.plant(p, m.i, m.seed); break;
      case 'water': if (int(m.i, 0, this.cfg.farming.maxPlots - 1)) this.water(p, m.i); break;
      case 'harvest': if (int(m.i, 0, this.cfg.farming.maxPlots - 1)) this.harvest(p, m.i); break;
      case 'clearPlot': if (int(m.i, 0, this.cfg.farming.maxPlots - 1)) this.clearPlot(p, m.i); break;
      case 'plotBuy': this.plotBuy(p); break;
      case 'light': if (slotOk(m.slot)) this.startLight(p, m.slot); break;
      case 'useFire': if (typeof m.id === 'string') { const f = this.fires.find((x) => x.id === m.id); if (f) this.setIntent(p, { type: 'fire', id: f.id }); } break;
      case 'questStart': this.questStart(p, typeof m.id === 'string' ? m.id : null); break;
      case 'questFinish': this.questFinish(p, typeof m.id === 'string' ? m.id : null); break;
      case 'npc': if (typeof m.id === 'string' && this.npcs[m.id]) this.setIntent(p, { type: 'npc', id: m.id }); break;
      case 'npcBuy': if (typeof m.npc === 'string' && typeof m.item === 'string' && int(m.qty, 1, 100)) this.npcBuy(p, m.npc, m.item, m.qty); break;
      case 'npcSell': if (typeof m.npc === 'string' && slotOk(m.slot)) this.npcSell(p, m.npc, m.slot); break;
      case 'npcStore': this.npcStoreMove(p, m); break;
      case 'slayer': if (typeof m.action === 'string') this.slayerAction(p, m.action); break;
      case 'tcgOpen': if (typeof m.cat === 'string') this.tcgOpen(p, m.cat, m.n || 1); break;
      case 'tcgOpenOwned': if (typeof m.cat === 'string') this.tcgOpenOwned(p, m.cat, m.n || 1); break;
      case 'tcgFav': if (typeof m.id === 'string') this.tcgFav(p, m.id); break;
      case 'tcgShow': if (typeof m.id === 'string') this.tcgShow(p, m.id, m.v || ''); break;
      case 'tcgSellMany': this.tcgSellMany(p, m.list); break;
      case 'tcgSell': if (typeof m.key === 'string') this.tcgSell(p, m.key, m.n || 1); break;
      case 'tcgSellDupes': this.tcgSellDupes(p, m.max); break;
      case 'tcgAlt': if (typeof m.id === 'string') this.tcgAlt(p, m.id, m.n || 1); break;
      case 'tcgShop': if (typeof m.id === 'string') this.tcgShop(p, m.kind, m.id); break;
      case 'tcgCover': if (typeof m.cat === 'string') this.tcgCover(p, m.cat, m.style); break;
      case 'questOpen': if (this.nearShop(p)) this.questOpen(p); break; // the shop window's "Quests" button
      case 'shopNow': if (this.nearShop(p) && this.shopsOpen(p)) this.event({ type: 'openShop', to: p.id }); break; // the quest window's "Open shop" button
      case 'talk': if (this.shop) this.setIntent(p, { type: 'talk' }); break;
      case 'pickup': { const g = this.ground.find((x) => x.id === m.id); if (g) this.setIntent(p, { type: 'pickup', id: g.id }); break; }
      case 'stop': this.setIntent(p, null); break;
      case 'run': p.run = !!m.value; break;
      case 'look': this.setLook(p, m.look); break;
      case 'spell': if (m.id === null) { p.spell = null; this.touch(p); } else if (typeof m.id === 'string') this.selectSpell(p, m.id); break;
      case 'cast': if (typeof m.spell === 'string' && slotOk(m.slot)) this.castItemSpell(p, m.spell, m.slot); break;
      case 'altar': if (typeof m.id === 'string' && this.world.props.some((q) => q.kind === 'altar' && q.altar === m.id)) this.setIntent(p, { type: 'altar', id: m.id, combo: typeof m.combo === 'string' && (this.cfg.combos || []).some((c) => c.id === m.combo && c.altars.includes(m.id)) ? m.combo : null }); break;
      case 'stance': if (STANCES[m.value]) { p.stance = m.value; this.touch(p); } break;
      case 'equip': if (slotOk(m.slot)) this.equip(p, m.slot); break;
      case 'unequip': if (SLOTS.includes(m.slot) || m.slot === 'ammo') this.unequip(p, m.slot); break;
      case 'eat': if (slotOk(m.slot)) this.eat(p, m.slot); break;
      case 'bury': if (slotOk(m.slot)) this.bury(p, m.slot); break;
      case 'pet': if (m.id === null || (typeof m.id === 'string' && p.pets.includes(m.id))) { p.pet = m.id; p.syncFull = true; this.touch(p); } break;
      case 'drop': if (slotOk(m.slot)) this.drop(p, m.slot); break;
      case 'invMove': { // rearrange: a pure swap of two slots, so items can never be created or lost
        if (slotOk(m.from) && slotOk(m.to) && m.from !== m.to) { const a = p.inv[m.from]; p.inv[m.from] = p.inv[m.to]; p.inv[m.to] = a; }
        this.touch(p); // always resync so the client's optimistic move is corrected if it was invalid
        break;
      }
      case 'craft': this.startCraft(p, m.recipe, Number.isInteger(m.count) ? clamp(m.count, 1, 28) : 1); break;
      case 'shopBuy': if (typeof m.item === 'string' && int(m.qty, 1, 28)) this.shopBuy(p, m.item, m.qty); break;
      case 'shopSell': if (slotOk(m.slot)) this.shopSell(p, m.slot); break;
      case 'shopSellItem': if (typeof m.item === 'string' && Number.isInteger(m.qty) && m.qty >= 1) this.shopSellItem(p, m.item, m.qty); break;
      case 'bag': this.bagMove(p, m); break;
      case 'privacy': if (typeof m.profile === 'boolean') { p.privacy.profile = m.profile; this.touch(p); } break;
      case 'lookup': this.lookup(p, m.name); break;
      case 'lookupSearch': this.lookupSearch(p, m.q); break;
      case 'chat': {
        if (typeof m.text !== 'string') return;
        const text = m.text.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
        if (!text || this.t - p.lastChat < 1) return;
        if (p.mutedUntil && Date.now() < p.mutedUntil) { const mins = Math.max(1, Math.ceil((p.mutedUntil - Date.now()) / 60000)); return this.msg(p, `You are muted for ${mins} more minute${mins === 1 ? '' : 's'}.`); }
        p.lastChat = this.t;
        this.event({ type: 'chat', from: p.name, id: p.id, text, role: p.role || 'player' });
        break;
      }
    }
  }

  setIntent(p, intent) { p.intent = intent; p.path = null; p.pathKey = ''; p.gather = null; p.crafting = null; }

  // ---------- inventory actions ----------
  equip(p, slot) {
    const s = p.inv[slot]; if (!s) return;
    const def = this.data.items[s.id];
    if (def.ammo === 'arrow' || def.ammo === 'bait') { // arrows and bait stay in the pack; this picks which one the Ammo slot uses first
      if (this.level(p, def.reqSkill) < def.reqLevel) return this.msg(p, `You need level ${def.reqLevel} ${this.data.skills[def.reqSkill].name} to use those.`);
      const cur = p.equip.ammo && this.data.items[p.equip.ammo];
      if (cur && !cur.ammo) { if (this.giveItem(p, cur.id, 1) > 0) return this.msg(p, 'Your pack is full, so your quiver stays on.'); } // a worn quiver goes back in the pack
      p.equip.ammo = def.id; this.msg(p, def.ammo === 'bait' ? `You will fish with ${def.name.toLowerCase()}.` : `You will shoot ${def.name.toLowerCase()} first.`); p.syncFull = true; this.touch(p); return;
    }
    if (!def.slot) return this.msg(p, `You can't equip that.`);
    if (def.reqSkill && this.level(p, def.reqSkill) < def.reqLevel) return this.msg(p, `You need level ${def.reqLevel} ${this.data.skills[def.reqSkill].name} to equip that.`);
    if (def.capeAll && !Object.keys(this.data.skills).every((k) => this.level(p, k) >= 99)) return this.msg(p, 'You need level 99 in every skill to wear that.');
    const old = p.equip[def.slot], oldIsArrow = old && this.data.items[old] && this.data.items[old].ammo; // a picked arrow type never left the pack
    p.inv[slot] = old && !oldIsArrow ? { id: old, qty: 1 } : null;
    p.equip[def.slot] = def.id;
    p.syncFull = true;
    this.touch(p);
  }
  unequip(p, slot) {
    const id = p.equip[slot]; if (!id) return;
    if (this.data.items[id] && this.data.items[id].ammo) { delete p.equip[slot]; p.syncFull = true; this.touch(p); return; } // arrows were only picked, not moved
    if (this.giveItem(p, id, 1) > 0) return this.msg(p, 'Your inventory is full.');
    delete p.equip[slot]; p.syncFull = true; this.touch(p);
  }
  // Bury bones for Prayer XP. Each kind of bone gives its own amount (items.json "bury"). One bone per tick.
  bury(p, slot) {
    const s = p.inv[slot]; if (!s) return;
    const def = this.data.items[s.id]; if (!def.bury) return this.msg(p, `You can't bury that.`);
    if (p.lastBury === this.t) return; p.lastBury = this.t;
    removeItem(p.inv, s.id, 1); p.buried[s.id] = (p.buried[s.id] || 0) + 1;
    this.event({ type: 'buried', to: p.id, item: s.id }); this.msg(p, `You bury the ${def.name.toLowerCase()}.`);
    this.addXp(p, 'prayer', def.bury); this.touch(p);
  }
  eat(p, slot) {
    const s = p.inv[slot]; if (!s) return;
    const def = this.data.items[s.id];
    if (!def.heal) return this.msg(p, `You can't eat that.`);
    removeItem(p.inv, s.id, 1);
    let heal = def.heal + (s.id === 'slayer_ration' ? p.slayer.ration * this.data.slayerShop.rations.healPerTier : s.id === 'guild_ration' ? p.adv.ration * this.data.guildShop.rations.healPerTier : 0);
    heal = Math.max(1, Math.round(heal * (1 + (this.modFx(p).heal || 0) / 100)));
    p.hp = Math.min(this.maxHp(p), p.hp + heal);
    this.msg(p, `You eat the ${def.name.toLowerCase()}.`);
    this.touch(p);
  }
  drop(p, slot) {
    const s = p.inv[slot]; if (!s) return;
    if (this.isQuestItem(s.id)) return this.msg(p, 'You need this for your quest. Keep it safe.');
    if (this.data.items[s.id].bag) return this.msg(p, 'You cannot drop a legendary bag.');
    if (this.data.items[s.id].ebag) return this.msg(p, 'You cannot drop an essence bag.');
    p.inv[slot] = null;
    this.dropGround(s.id, s.qty, p.x, p.y, p.id);
    this.touch(p);
  }

  // ---------- shop ----------
  nearShop(p) { return this.shop && cheb(p.x, p.y, this.shop.x, this.shop.y) <= 3; }
  shopBuy(p, itemId, qty) {
    if (!this.shopsOpen(p)) return;
    if (!this.nearShop(p)) return this.msg(p, 'You are too far from the shop.');
    if (!this.cfg.shop.stock.includes(itemId)) return;
    const def = this.data.items[itemId];
    const cost = this.buyPrice(p, def) * qty;
    if (count(p.inv, 'gold') < cost) return this.msg(p, 'You cannot afford that.');
    const trial = p.inv.map((s) => (s ? { ...s } : null));
    removeItem(trial, 'gold', cost);
    if (addItem(trial, def, qty) > 0) return this.msg(p, 'Your inventory is full.');
    p.inv = trial; this.touch(p);
  }
  // Sell a chosen amount of one kind of item (from every pack slot that holds it, skipping slots you locked).
  shopSellItem(p, itemId, qty) {
    if (!this.shopsOpen(p)) return;
    if (!this.nearShop(p)) return this.msg(p, 'You are too far from the shop.');
    if (itemId === 'gold' || itemId === 'marks' || this.isQuestItem(itemId)) return this.isQuestItem(itemId) ? this.msg(p, 'Quest items cannot be sold.') : undefined;
    const def = this.data.items[itemId]; if (!def || def.bag || def.ebag) return;
    let left = qty, sold = 0;
    for (let i = p.inv.length - 1; i >= 0 && left > 0; i--) {
      const s = p.inv[i]; if (!s || s.id !== itemId || this.isLocked(p, i)) continue;
      const take = Math.min(s.qty, left); s.qty -= take; left -= take; sold += take; if (s.qty <= 0) p.inv[i] = null;
    }
    if (!sold) return this.msg(p, 'Nothing to sell (locked items stay in your pack).');
    const price = this.sellPrice(p, def) * sold;
    this.giveItem(p, 'gold', price);
    this.msg(p, `You sell ${sold > 1 ? sold + ' ' : 'the '}${def.name.toLowerCase()} for ${price} Gold.`);
    this.touch(p);
  }
  shopSell(p, slot) {
    if (!this.shopsOpen(p)) return;
    if (!this.nearShop(p)) return this.msg(p, 'You are too far from the shop.');
    const s = p.inv[slot]; if (!s || s.id === 'gold' || s.id === 'marks') return;
    if (this.isQuestItem(s.id)) return this.msg(p, 'Quest items cannot be sold.');
    const def = this.data.items[s.id];
    const price = this.sellPrice(p, def) * s.qty;
    p.inv[slot] = null;
    this.giveItem(p, 'gold', price);
    this.msg(p, `You sell the ${def.name.toLowerCase()} for ${price} Gold.`);
    this.touch(p);
  }

  // ---------- crafting ----------
  // A lit fire works as a cooking range, so 'range' recipes can be cooked at either.
  nearStation(p, station) {
    if (this.stationTiles.some((s) => s.kind === station && cheb(p.x, p.y, s.x, s.y) <= 2)) return true;
    return station === 'range' && this.fires.some((f) => cheb(p.x, p.y, f.x, f.y) <= 2);
  }
  startCraft(p, recipeId, n) {
    const r = this.data.recipes[recipeId]; if (!r) return;
    if (!this.nearStation(p, r.station)) return this.msg(p, `You need to be next to the ${r.station}.`);
    p.intent = null; p.path = null; p.gather = null;
    p.crafting = { recipe: r.id, left: n, timer: 0 };
  }
  tickCraft(p) {
    const c = p.crafting; if (!c) return;
    const r = this.data.recipes[c.recipe];
    if (!this.nearStation(p, r.station)) { p.crafting = null; return; }
    if (c.timer > 0) { c.timer--; return; }
    if (this.level(p, r.skill) < r.reqLevel) { p.crafting = null; return this.msg(p, `You need level ${r.reqLevel} ${this.data.skills[r.skill].name}.`); }
    if (r.req2 && this.level(p, r.req2.skill) < r.req2.level) { p.crafting = null; return this.msg(p, `You also need level ${r.req2.level} ${this.data.skills[r.req2.skill].name}.`); }
    if (r.tool && !this.needTool(p, r.tool)) { p.crafting = null; return; }
    for (const [id, q] of Object.entries(r.inputs)) if (count(p.inv, id) < q) { p.crafting = null; return this.msg(p, `You are missing ${this.data.items[id].name}.`); }
    if (this.data.items[r.output].ebag && this.ebagAny(p, Object.keys(r.inputs))) { p.crafting = null; return this.msg(p, 'You can only have one essence bag.'); }
    if (this.data.items[r.output].quiver && this.quiverAny(p, Object.keys(r.inputs))) { p.crafting = null; return this.msg(p, 'You can only have one quiver.'); }
    const trial = p.inv.map((s) => (s ? { ...s } : null));
    for (const [id, q] of Object.entries(r.inputs)) removeItem(trial, id, q, true);
    // grilled food can burn; the chance falls as Cooking rises (0% from 13 levels above the requirement)
    const burnt = !!r.grill && this.rng() < clamp(0.4 - (this.level(p, r.skill) - r.reqLevel) * 0.03, 0, 0.4);
    const outDef = this.data.items[burnt ? 'burnt_food' : r.output];
    if (addItem(trial, outDef, r.qty) > 0) { p.crafting = null; return this.msg(p, 'Your inventory is full.'); }
    p.inv = trial;
    if (burnt) this.msg(p, `You accidentally burn the ${this.data.items[r.output].name.toLowerCase()}.`); else { this.addXp(p, r.skill, r.xp); if (r.xp2) for (const [k, v] of Object.entries(r.xp2)) this.addXp(p, k, v); }
    this.event({ type: 'craft', id: p.id, recipe: r.id });
    if (!burnt) this.event({ type: 'crafted', to: p.id, skill: r.skill, item: r.output, qty: r.qty });
    this.touch(p);
    c.left--; c.timer = 2;
    if (c.left <= 0) p.crafting = null;
  }

  // ---------- movement ----------
  // Returns 'arrived' (already in range, no movement), 'moving', or 'blocked'.
  moveToward(p, tx, ty, range) {
    if (cheb(p.x, p.y, tx, ty) <= range) return 'arrived';
    const key = `${tx},${ty},${range}`;
    if (!p.path || p.pathKey !== key || !p.path.length || !this.world.walkable(p.path[0].x, p.path[0].y)) {
      const path = findPath(this.world.N, this.world.walkable, p.x, p.y, (x, y) => cheb(x, y, tx, ty) <= range && this.world.walkable(x, y), 70000);
      if (!path || !path.length) { p.path = null; return 'blocked'; }
      p.path = path; p.pathKey = key;
    }
    const steps = p.run && p.energy >= 1 ? 2 : 1;
    for (let i = 0; i < steps && p.path.length; i++) {
      const nx = p.path.shift();
      p.x = nx.x; p.y = nx.y; p.moved = true;
      if (steps === 2) { p.ran = true; p.energy = Math.max(0, p.energy - this.cfg.run.drainPerStep / this.stamina(p)); }
      if (cheb(p.x, p.y, tx, ty) <= range) break;
    }
    return 'moving';
  }

  // ---------- main tick ----------
  tick() {
    this.t++;
    for (const p of this.players.values()) { this.tickPlayer(p); this.compTick(p); }
    for (const m of this.monsters) this.tickMonster(m);
    if (this.monsters.some((m) => m.temp && !m.alive)) this.monsters = this.monsters.filter((m) => !(m.temp && !m.alive)); // admin-spawned monsters don't respawn
    for (const n of this.nodes) if (n.depleted && this.t >= n.respawnAt) n.depleted = false;
    if (this.fires.some((f) => this.t >= f.expiresAt)) { for (const f of this.fires) if (this.t >= f.expiresAt) this.dropGround('ash', 1, f.x, f.y, f.owner); this.fires = this.fires.filter((f) => this.t < f.expiresAt); } // a burnt-out fire leaves ash for whoever lit it
    this.ground = this.ground.filter((g) => g.despawnAt > this.t);
    this.broadcast();
    this.events = [];
  }

  tickPlayer(p) {
    p.moved = false; p.ran = false;
    if ((this.t + (parseInt(p.id.slice(1), 10) || 0)) % 5 === 0) this.storyTick(p);
    if ((this.t + (parseInt(p.id.slice(1), 10) || 0)) % 5 === 0) { const z = zoneName(p.x, p.y); if (!p.visited[z] && this.regionNames().includes(z)) { p.visited[z] = true; this.touch(p); this.checkAchievements(p); } }
    if ((this.t + (parseInt(p.id.slice(1), 10) || 0)) % 50 === 0) this.checkAchievements(p); // catches things like putting on a cape
    if (p.atkCd > 0) p.atkCd--;
    const it = p.intent;
    if (it) {
      switch (it.type) {
        case 'walk': {
          const r = this.moveToward(p, it.x, it.y, 0);
          if (r === 'arrived') p.intent = null;
          else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'attack': this.playerAttackTick(p, it); break;
        case 'altar': this.altarTick(p, it); break;
        case 'gather': this.gatherTick(p, it); break;
        case 'station': {
          const r = this.moveToward(p, it.x, it.y, 1);
          if (r === 'arrived') { this.event({ type: 'openStation', to: p.id, station: it.station }); p.intent = null; }
          else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'talk': {
          const r = this.moveToward(p, this.shop.x, this.shop.y, 2);
          if (r === 'arrived') { p.intent = null; const cur = this.questCurrent(p), vv = cur && this.questView(p, cur); if (this.questGate && cur && (p.quests.friendly_faces.state !== 2 || (!vv.locked && vv.ready))) this.questOpen(p, cur); else this.event({ type: 'openShop', to: p.id }); }
          else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'chest': {
          const prop = this.world.props.find((q) => q.kind === (it.kind === 'personal' ? 'chest' : 'commchest'));
          const r = this.moveToward(p, prop.x, prop.y, 1);
          if (r === 'arrived') { this.openChest(p, it.kind); p.intent = null; }
          else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'plot': {
          const pl = this.world.farmPlots[it.i];
          const r = this.moveToward(p, pl.x, pl.y, 1);
          if (r === 'arrived') { p.send({ type: 'plotMenu', i: it.i }); p.intent = null; }
          else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'npc': {
          const prop = this.world.props.find((q) => q.kind === 'npc' && q.npcId === it.id);
          const r = this.moveToward(p, prop.x, prop.y, 2);
          if (r === 'arrived') { p.intent = null; const first = !p.guides[it.id]; p.guides[it.id] = true; if (first) p.dirtySave = true; this.questMeet(p, it.id); if (this.storyTalk(p, it.id)) { /* the story window shows instead */ } else if (this.npcs[it.id].role === 'slayer') this.sendSlayer(p, true, first); else if (this.npcs[it.id].role === 'guild') this.sendGuild(p, first); else if (this.npcs[it.id].role === 'stylist') p.send({ type: 'stylistOpen', id: it.id, first }); else p.send({ type: 'npcOpen', id: it.id, first }); }
          else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'fire': {
          const f = this.fires.find((x) => x.id === it.id);
          if (!f) { p.intent = null; break; }
          const r = this.moveToward(p, f.x, f.y, 1);
          if (r === 'arrived') { this.event({ type: 'openStation', to: p.id, station: 'range' }); p.intent = null; }
          else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'light': this.lightTick(p, it); break;
        case 'stairs': {
          const pr = this.world.props.find((x) => x.id === it.id); if (!pr) { p.intent = null; break; }
          const r = this.moveToward(p, pr.x, pr.y, 1);
          if (r === 'arrived') {
            if (pr.opts) { p.intent = null; p.path = null; p.send({ type: 'stairsMenu', id: pr.id, up: pr.opts.up ? pr.opts.up.name : null, down: pr.opts.down ? pr.opts.down.name : null }); break; } // one spiral staircase: ask which way
            p.intent = null; p.path = null; p.x = pr.dest.x; p.y = pr.dest.y; p.moved = true;
            for (const mo of this.monsters) if (mo.target === p.id) mo.target = null;
            this.msg(p, pr.kind === 'door' ? 'You step through the door.' : pr.kind === 'portal' ? 'The portal swirls and carries you away…' : pr.kind === 'rope' ? 'You climb the rope, all the way up and out!' : pr.dir === 'down' ? 'You go down the stairs.' : pr.floor === 1 ? 'You climb up and out of the dungeon.' : 'You go up the stairs.');
            this.touch(p);
          } else if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; }
          break;
        }
        case 'pickup': {
          const g = this.ground.find((x) => x.id === it.id);
          if (!g || (g.ownerId && g.ownerId !== p.id && this.t < g.publicAt)) { p.intent = null; break; }
          const r = this.moveToward(p, g.x, g.y, 0);
          if (r === 'arrived') {
            const left = this.giveItem(p, g.item, g.qty);
            if (left === g.qty) this.msg(p, 'Your inventory is full.');
            else if (left > 0) g.qty = left;
            else this.ground = this.ground.filter((x) => x !== g);
            p.intent = null;
          } else if (r === 'blocked') p.intent = null;
          break;
        }
      }
    }
    this.tickCraft(p);
    if (p.chest && !this.nearChest(p, p.chest.kind)) this.closeChest(p, 'You walk away from the chest.');

    // energy and hp regen
    const fxr = this.modFx(p);
    if (p.hp > this.maxHp(p)) p.hp = this.maxHp(p);
    { // standing still wins energy back fastest; walking (not running) wins it back slowly, so a long walk never leaves you empty for good
      const st = this.stamina(p), rate = Math.max(0.2, 1 + (fxr.energy || 0) / 100) * (1 + (st - 1) * 0.25);
      const every = Math.max(1, Math.round(this.cfg.run.regenEveryTicks * (p.moved ? 2 : 1) / rate));
      if (!(p.moved && p.ran) && this.t % every === 0) p.energy = Math.min(this.cfg.run.energyMax, p.energy + 1);
    }
    const every = isSafe(p.x, p.y) ? this.cfg.combat.safeRegenEveryTicks : this.cfg.combat.hpRegenEveryTicks;
    if (this.t % Math.max(1, Math.round(every / Math.max(0.2, 1 + (fxr.regen || 0) / 100))) === 0 && p.hp < this.maxHp(p)) p.hp++;
  }

  // ---------- gathering ----------
  gatherTick(p, it) {
    const n = this.nodes.find((x) => x.id === it.id);
    if (!n || n.depleted) { p.intent = null; p.gather = null; return; }
    const r = this.moveToward(p, n.x, n.y, 1);
    if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; return; }
    if (r === 'moving') return;
    const d = n.def;
    if (this.level(p, d.skill) < d.reqLevel) { this.msg(p, `You need level ${d.reqLevel} ${this.data.skills[d.skill].name}.`); p.intent = null; return; }
    if (!this.needTool(p, d.tool)) { p.intent = null; p.gather = null; return; }
    if (!this.gatherRoom(p, d)) { this.msg(p, 'Your inventory is full.'); p.intent = null; return; }
    if (!p.gather) { p.gather = { timer: d.attemptTicks, of: d.attemptTicks }; this.event({ type: 'gatherStart', id: p.id, node: n.id, verb: d.verb }); }
    if (--p.gather.timer > 0) return;
    p.gather.timer = d.attemptTicks;
    this.event({ type: 'nodeHit', id: p.id, node: n.id }); // each swing chips the tree / cracks the rock
    const lvl = this.level(p, d.skill);
    const chance = clamp(0.35 + (lvl - d.reqLevel) * 0.02 + (this.toolTier(p, d.tool) - 1) * 0.08, 0.35, 0.95); // better tools catch more
    if (this.rng() >= chance) return;
    const bt = d.skill === 'fishing' ? this.baitCatch(p, d) : null, got = bt ? bt.yield : d.yield;
    this.giveGathered(p, bt ? { ...d, yield: got } : d);
    if (bt && bt.extra && this.gatherRoom(p, { ...d, yield: got })) { this.giveGathered(p, { ...d, yield: got }); this.event({ type: 'baitDouble', to: p.id }); }
    this.addXp(p, d.skill, d.xp);
    this.rollBag(p, d.yield);
    this.event({ type: 'gathered', to: p.id, skill: d.skill, item: got, qty: bt && bt.extra ? 2 : 1 });
    this.msg(p, `You ${d.verb === 'mine' ? 'mine' : d.verb === 'chop' ? 'chop' : 'catch'} ${bt && bt.extra ? 'two' : 'some'} ${this.data.items[got].name.toLowerCase()}${bt && bt.extra ? ' (bait bonus!)' : ''}.`);
    if (this.rng() < d.depleteChance) {
      n.depleted = true; n.respawnAt = this.t + d.respawnTicks;
      p.intent = null; p.gather = null;
    }
  }

  // ---------- combat ----------
  // ---- attack styles: a selected combat spell casts magic; a bow with arrows in the pack fires ranged; otherwise melee ----
  bestArrow(p, wpn) {
    if (!wpn || !wpn.ranged) return null;
    const pick = p.equip.ammo && this.data.items[p.equip.ammo]; // the arrow you picked in the Ammo slot goes first
    if (pick && pick.ammo === 'arrow' && count(p.inv, pick.id) > 0 && this.level(p, pick.reqSkill) >= pick.reqLevel) return pick;
    let best = null;
    for (const s of p.inv) { if (!s) continue; const d = this.data.items[s.id]; if (d.ammo === 'arrow' && this.level(p, d.reqSkill) >= d.reqLevel && (!best || d.rstr > best.rstr)) best = d; }
    return best;
  }
  runesShort(p, spell) {
    const st = this.weapon(p), free = st && st.infinite;
    for (const [r, q] of Object.entries(spell.runes)) if (r !== free && count(p.inv, r + '_rune') < q) return r;
    return null;
  }
  spendRunes(p, spell) { const st = this.weapon(p), free = st && st.infinite; for (const [r, q] of Object.entries(spell.runes)) if (r !== free) removeItem(p.inv, r + '_rune', q); }
  selectSpell(p, id) {
    const sp = this.data.spells[id]; if (!sp || sp.type !== 'combat') return;
    if (this.level(p, 'magic') < sp.level) return this.msg(p, `You need level ${sp.level} Magic to cast ${sp.name}.`);
    p.spell = id; this.touch(p); this.msg(p, `${sp.name} selected. You will cast it at whatever you attack.`);
  }
  castItemSpell(p, id, slot) { const sp = this.data.spells[id]; if (sp && sp.type === 'alch') this.castAlch(p, sp, slot); else if (sp && sp.type === 'charge') this.castCharge(p, sp, slot); else this.castEnchant(p, id, slot); }
  // Charge Orb: an empty glass orb + elemental runes (8 x the orb's tier) -> a powered orb of that element and tier. Needs the Magic level of that tier's staff.
  castCharge(p, sp, slot) {
    const s = p.inv[slot]; if (!s) return; const d = this.data.items[s.id];
    if (!d.orbTier) return this.msg(p, `${sp.name} only works on an empty glass orb.`);
    if (this.level(p, 'magic') < Math.max(sp.level, d.reqLevel || 0)) return this.msg(p, `You need level ${d.reqLevel} Magic to charge that orb.`);
    const t = d.orbTier, cost = { ...sp, runes: Object.fromEntries(Object.entries(sp.runes).map(([r, q]) => [r, q * t])) };
    const miss = this.runesShort(p, cost); if (miss) return this.msg(p, `You need ${cost.runes[miss]} ${miss} runes.`);
    const out = this.data.items[`orb_${sp.element}_${t}`]; this.spendRunes(p, cost); p.inv[slot] = { id: out.id, qty: 1 };
    this.addXp(p, 'magic', sp.xp * t * t); this.msg(p, `You charge the orb. It becomes ${out.name}.`);
    this.event({ type: 'shot', from: { x: p.x, y: p.y }, to: { x: p.x, y: p.y }, kind: 'enchant' }); this.touch(p);
  }
  // High Alchemy: one item -> Gold (a bit more than Marla pays) + Magic XP, for one nature rune and some fire runes
  alchValue(d) { return Math.max(1, Math.floor(d.value * this.cfg.alchemy.payRate)); }
  castAlch(p, sp, slot) {
    const s = p.inv[slot]; if (!s) return; const d = this.data.items[s.id];
    if (this.level(p, 'magic') < sp.level) return this.msg(p, `You need level ${sp.level} Magic to cast ${sp.name}.`);
    if (this.t < (p.alchAt || 0)) return;
    if (d.id === 'gold' || d.id === 'marks' || !(d.value > 0)) return this.msg(p, `${sp.name} cannot turn that into Gold.`);
    const miss = this.runesShort(p, sp); if (miss) return this.msg(p, `You don't have enough ${miss} runes.`);
    const gold = this.alchValue(d), trial = p.inv.map((x) => (x ? { ...x } : null));
    for (const [r, q] of Object.entries(sp.runes)) { const st = this.weapon(p); if (!(st && st.infinite === r)) removeItem(trial, r + '_rune', q); }
    const at = trial[slot]; if (at && at.id === s.id) { at.qty -= 1; if (at.qty <= 0) trial[slot] = null; } else removeItem(trial, s.id, 1);
    if (addItem(trial, this.data.items.gold, gold) > 0) return this.msg(p, 'Your inventory is full.');
    p.inv = trial; p.alchAt = this.t + this.cfg.alchemy.cooldownTicks; this.addXp(p, 'magic', sp.xp);
    this.msg(p, `You turn the ${d.name.toLowerCase()} into ${gold} Gold.`);
    this.event({ type: 'shot', from: { x: p.x, y: p.y }, to: { x: p.x, y: p.y }, kind: 'alch' }); this.touch(p);
  }
  castEnchant(p, id, slot) {
    const sp = this.data.spells[id], s = p.inv[slot];
    if (!sp || sp.type !== 'enchant' || !s) return;
    const d = this.data.items[s.id];
    if (!d.enchantsTo || d.gem !== sp.gem) return this.msg(p, `${sp.name} only works on ${sp.gem} jewellery.`);
    if (this.level(p, 'magic') < sp.level) return this.msg(p, `You need level ${sp.level} Magic to cast ${sp.name}.`);
    const miss = this.runesShort(p, sp); if (miss) return this.msg(p, `You don't have enough ${miss} runes.`);
    this.spendRunes(p, sp); p.inv[slot] = { id: d.enchantsTo, qty: 1 };
    this.addXp(p, 'magic', sp.xp); this.msg(p, `You enchant the ${d.name.toLowerCase()}. It becomes ${this.data.items[d.enchantsTo].name}.`);
    this.event({ type: 'shot', from: { x: p.x, y: p.y }, to: { x: p.x, y: p.y }, kind: 'enchant' }); this.touch(p);
  }
  playerAttackTick(p, it) {
    const m = this.monsters.find((x) => x.id === it.id);
    if (!m || !m.alive) { p.intent = null; return; }
    const wpn = this.weapon(p), cc = this.cfg.combat, bonus = cc.stanceBonus;
    let style = 'melee', spell = null, arrow = null;
    if (p.spell) {
      spell = this.data.spells[p.spell];
      if (this.level(p, 'magic') < spell.level) { p.spell = null; spell = null; this.touch(p); }
      else { const miss = this.runesShort(p, spell); if (miss) { this.msg(p, `You don't have enough ${miss} runes for ${spell.name}.`); p.intent = null; return; } style = 'magic'; }
    }
    if (style === 'melee' && wpn && wpn.ranged) {
      arrow = this.bestArrow(p, wpn);
      if (!arrow) { this.msg(p, 'You have no arrows you can use.'); p.intent = null; return; }
      style = 'ranged';
    }
    const reach = style === 'magic' ? cc.magicRange : style === 'ranged' ? wpn.range : 1;
    const r = this.moveToward(p, m.x, m.y, reach);
    if (r === 'blocked') { p.intent = null; return; }
    if (r === 'moving' || p.atkCd > 0) return;
    const def = (m.def.defence + 9) * (m.def.defBonus + 64);
    let att, mh, speed, skills;
    if (style === 'magic') {
      att = attackRoll(this.level(p, 'magic') + stanceLevelBonus(p.stance, 'blade', bonus) + 8, this.equipSum(p, 'matk'));
      mh = this.magicMaxHit(p, spell); speed = cc.magicSpeed; skills = ['magic'];
    } else if (style === 'ranged') {
      att = attackRoll(this.level(p, 'ranged') + stanceLevelBonus(p.stance, 'blade', bonus) + 8, this.equipSum(p, 'ratk'));
      mh = this.rangedMaxHit(p, arrow, bonus); speed = wpn.speed || cc.rangedBaseSpeed; skills = ['ranged'];
    } else {
      att = attackRoll(this.level(p, 'blade') + stanceLevelBonus(p.stance, 'blade', bonus) + 8, this.equipSum(p, 'atk'));
      mh = this.meleeMaxHit(p, bonus); speed = wpn && wpn.speed ? wpn.speed : cc.playerBaseSpeed;
    }
    const fx = this.modFx(p), bf = this.boonFx(p, m.def.id);
    att = Math.floor(att * Math.max(0.1, 1 + ((fx.acc || 0) + (bf.acc || 0)) / 100));
    const res = resolveAttack(att, def, mh, this.rng);
    if (res.dmg > 0) {
      let d = res.dmg * (1 + ((fx.dmg || 0) + (bf.dmg || 0)) / 100);
      if (fx.crit > 0 && this.rng() < fx.crit / 100) d *= 2; else if (fx.crit < 0 && this.rng() < -fx.crit / 100) d = 0;
      res.dmg = Math.max(0, Math.round(d));
      if (fx.leech > 0) p.hp = Math.min(this.maxHp(p), p.hp + Math.round(res.dmg * fx.leech / 100));
      else if (fx.leech < 0) p.hp = Math.max(1, p.hp - Math.round(res.dmg * -fx.leech / 100));
    }
    this._boostXp = bf.xp || 0;
    speed = Math.max(1, speed + (fx.speed || 0));
    p.atkCd = speed;
    if (style === 'magic') { this.spendRunes(p, spell); this.touch(p); } else if (style === 'ranged') { const qd = p.equip.ammo && this.data.items[p.equip.ammo], saved = !!(qd && qd.quiver && this.rng() * 100 < qd.quiver); if (!saved) removeItem(p.inv, arrow.id, 1); else this.event({ type: 'arrowSaved', to: p.id }); this.touch(p); }
    if (style !== 'melee') this.event({ type: 'shot', from: { x: p.x, y: p.y }, to: { x: m.x, y: m.y }, kind: style === 'ranged' ? 'arrow' : spell.element, ...(style === 'ranged' ? { arrow: arrow.id } : { spell: spell.id }) });
    if (m.target === null) m.target = p.id;
    else if (style !== 'melee' && m.target !== p.id) { const o = this.players.get(m.target); if (!o || cheb(m.x, m.y, o.x, o.y) > 1) m.target = p.id; } // shooting a monster that is not fighting anyone up close draws it toward you
    (m.engaged ||= {})[p.id] ??= this.t; // fight timer for personal-best kill times
    m.hp = Math.max(0, m.hp - res.dmg);
    this.event({ type: 'hit', targetId: m.id, dmg: res.dmg, x: m.x, y: m.y, by: p.id });
    const xpm = m.def.xpMult;
    if (res.dmg > 0 || style === 'magic') {
      const xp = res.dmg * cc.xpPerDamage * xpm;
      if (style === 'melee') { const st = STANCES[p.stance]; for (const sk of ['blade', 'might', 'guard']) if (st[sk]) this.addXp(p, sk, xp * st[sk]); }
      else { const base = style === 'magic' ? spell.xp * xpm + res.dmg * 2 * xpm : xp; if (p.stance === 'defensive') { this.addXp(p, skills[0], base / 2); this.addXp(p, 'guard', base / 2); } else this.addXp(p, skills[0], base); }
      this.addXp(p, 'vigor', res.dmg * cc.vigorXpPerDamage * xpm);
    }
    this._boostSxp = bf.sxp || 0;
    if (m.hp <= 0) this.killMonster(m, p);
    this._boostXp = 0; this._boostSxp = 0;
  }

  // ---------- runecrafting ----------
  altarTick(p, it) {
    const a = this.cfg.altars.find((x) => x.id === it.id), pr = this.world.props.find((q) => q.kind === 'altar' && q.altar === it.id);
    const r = this.moveToward(p, pr.x, pr.y, 1);
    if (r === 'blocked') { this.msg(p, `You can't reach that.`); p.intent = null; return; }
    if (r === 'moving') return;
    p.intent = null;
    if (this.level(p, 'runecrafting') < a.reqLevel) return this.msg(p, `You need level ${a.reqLevel} Runecrafting to use the ${a.name.toLowerCase()}.`);
    const cb = it.combo ? this.cfg.combos.find((c) => c.id === it.combo) : null;
    if (cb && this.level(p, 'runecrafting') < cb.reqLevel) return this.msg(p, `You need level ${cb.reqLevel} Runecrafting to make ${cb.name.toLowerCase()} runes.`);
    const partner = cb ? cb.altars.find((x) => x !== a.id) + '_rune' : null;
    const eb = this.ebagIn(p) ? Math.min(p.ebag, this.ebagIn(p).cap) : 0; // essence waiting in your essence bag is used too
    let n = count(p.inv, 'rune_essence') + eb; if (n === 0) return this.msg(p, 'You have no rune essence to bind.');
    if (cb) { const have = count(p.inv, partner); if (have === 0) return this.msg(p, `You need ${this.data.items[partner].name.toLowerCase()}s too. One for each essence.`); n = Math.min(n, have); }
    const per = 1 + Math.floor(this.level(p, 'runecrafting') / (this.cfg.runecrafting.extraEveryLevels * (cb ? 2 : 1)));
    const outId = cb ? cb.id + '_rune' : a.rune, gain = cb ? cb.xp : a.xp;
    const fromPack = Math.min(n, count(p.inv, 'rune_essence')), fromBag = n - fromPack;
    const trial = p.inv.map((s) => (s ? { ...s } : null)); removeItem(trial, 'rune_essence', fromPack); if (cb) removeItem(trial, partner, n);
    if (addItem(trial, this.data.items[outId], n * per) > 0) return this.msg(p, 'Your inventory is full.');
    p.inv = trial; p.ebag -= fromBag; this.addXp(p, 'runecrafting', gain * n); this.rollCloth(p);
    this.msg(p, `You bind ${n} essence into ${n * per} ${this.data.items[outId].name.toLowerCase()}s.`);
    this.event({ type: 'shot', from: { x: p.x, y: p.y }, to: { x: p.x, y: p.y }, kind: 'altar' }); this.touch(p);
  }

  // Drop table: 1) does the table fire at all?  2) pick a category by its weight  3) pick an item in that category by its weight.
  rollTable(def, rng = this.rng) {
    const T = def.table; if (!T || rng() >= T.chance) return null;
    const pickW = (list) => { let t = 0; for (const x of list) t += x.weight; let r = rng() * t; for (const x of list) { r -= x.weight; if (r < 0) return x; } return list[list.length - 1]; };
    const cat = pickW(T.cats), e = pickW(cat.items); return { cat: cat.cat, item: e.item, qty: e.min + Math.floor(rng() * (e.max - e.min + 1)) };
  }

  killMonster(m, killer) {
    const kfx = this.modFx(killer), kbf = this.boonFx(killer, m.def.id);
    m.alive = false; m.target = null; m.respawnAt = this.t + Math.max(1, Math.round(m.def.respawnTicks * (1 - (kbf.spawn || 0) / 100)));
    this.event({ type: 'kill', id: m.id, x: m.x, y: m.y });
    const drops = {};
    for (let roll = 0; roll < 1 + (kbf.loot || 0); roll++) for (const l of m.def.loot) {
      if (this.rng() >= l.chance) continue;
      let q = l.min + Math.floor(this.rng() * (l.max - l.min + 1));
      if (l.item === 'gold') q = Math.max(1, Math.round(q * (1 + ((kfx.gold || 0) + (kbf.gold || 0)) / 100)));
      this.dropGround(l.item, q, m.x, m.y, killer.id); drops[l.item] = (drops[l.item] || 0) + q;
    }
    for (let roll = 0; roll < 1 + (kbf.loot || 0); roll++) { const d = this.rollTable(m.def); if (d) { this.dropGround(d.item, d.qty, m.x, m.y, killer.id); drops[d.item] = (drops[d.item] || 0) + d.qty; } }
    { const Q = this.cfg.quiver; if (Q && this.rng() * Q.odds < 1) { this.dropGround(Q.hide, 1, m.x, m.y, killer.id); drops[Q.hide] = (drops[Q.hide] || 0) + 1; this.event({ type: 'hideFound', to: killer.id }); } } // rare, from any monster
    this.event({ type: 'lootdrop', to: killer.id, monster: m.def.id, drops: Object.entries(drops).map(([id, qty]) => ({ id, qty })) }); // for the Lootbag kill tracker
    if (kbf.mend) killer.hp = Math.min(this.maxHp(killer), killer.hp + kbf.mend);
    this.msg(killer, `You defeat the ${m.def.name}.`);
    this.recordKill(killer, m); this.advKill(killer, m.def.id); this.storyKill(killer, m);
    { const mp = this.petByMonster(m.def.id); if (mp && !killer.pets.includes(mp.id) && this._petRng() < 1 / mp.chance) this.givePet(killer, mp); }
    this.slayerKill(killer, m);
    this.checkAchievements(killer);
    for (const p of this.players.values()) if (p.intent && p.intent.type === 'attack' && p.intent.id === m.id) p.intent = null;
  }

  tickMonster(m) {
    if (!m.alive) {
      if (this.t >= m.respawnAt) { m.alive = true; m.hp = m.def.hp; m.x = m.sx; m.y = m.sy; m.target = null; m.engaged = null; }
      return;
    }
    if (m.atkCd > 0) m.atkCd--;
    const cc = this.cfg.combat;
    let tgt = m.target ? this.players.get(m.target) : null;
    if (tgt && (this.world.safeAt(tgt.x, tgt.y) || cheb(m.x, m.y, m.sx, m.sy) > cc.leash)) { tgt = null; m.target = null; if (cheb(m.x, m.y, m.sx, m.sy) > cc.leash) m.hp = m.def.hp; }
    if (!tgt) m.target = null;
    if (!m.target && m.def.aggressive) {
      let best = null, bd = 1e9;
      for (const p of this.players.values()) {
        if (this.world.safeAt(p.x, p.y)) continue;
        const d = cheb(m.x, m.y, p.x, p.y);
        if (d <= cc.aggroRange && d < bd) { best = p; bd = d; }
      }
      if (best) { m.target = best.id; tgt = best; }
    }
    if (tgt) {
      if (cheb(m.x, m.y, tgt.x, tgt.y) > 1) { this.monsterStep(m, tgt.x, tgt.y, 1); return; }
      if (m.atkCd > 0) return;
      m.atkCd = m.def.speed;
      const effAtk = m.def.attack + 9;
      const att = attackRoll(effAtk, m.def.atkBonus);
      const effDef = this.level(tgt, 'guard') + stanceLevelBonus(tgt.stance, 'guard', cc.stanceBonus) + 8;
      const def = attackRoll(effDef, this.equipSum(tgt, 'def'));
      const res = resolveAttack(att, def, m.def.maxHit, this.rng);
      if (res.dmg > 0) { const g = (this.modFx(tgt).guard || 0) + (this.boonFx(tgt, m.def.id).guard || 0); if (g) res.dmg = Math.max(0, Math.round(res.dmg * Math.max(0.1, 1 - g / 100))); }
      if (tgt.god) res.dmg = 0; // admin god mode
      tgt.hp = Math.max(0, tgt.hp - res.dmg);
      this.event({ type: 'hit', targetId: tgt.id, dmg: res.dmg, x: tgt.x, y: tgt.y, by: m.id });
      if (!tgt.intent && !tgt.crafting) this.setIntent(tgt, { type: 'attack', id: m.id }); // auto-retaliate
      if (tgt.hp <= 0) this.killPlayer(tgt, m);
      return;
    }
    // idle: return home or wander
    if (cheb(m.x, m.y, m.sx, m.sy) > 3) this.monsterStep(m, m.sx, m.sy, 0);
    else if (this.rng() < 0.12) {
      const nx = m.x + Math.floor(this.rng() * 3) - 1, ny = m.y + Math.floor(this.rng() * 3) - 1;
      if (this.world.monsterWalkable(nx, ny) && cheb(nx, ny, m.sx, m.sy) <= 3) { m.x = nx; m.y = ny; }
    }
  }

  monsterStep(m, tx, ty, range) {
    const path = findPath(this.world.N, this.world.monsterWalkable, m.x, m.y, (x, y) => cheb(x, y, tx, ty) <= range && this.world.monsterWalkable(x, y), 800);
    if (path && path.length) { m.x = path[0].x; m.y = path[0].y; }
    else if (m.target) m.target = null;
  }

  killPlayer(p, killer) {
    if (p.god) { p.hp = this.maxHp(p); return; } // god mode: nothing can kill you (belt and braces; damage is already 0)
    this.event({ type: 'death', id: p.id, x: p.x, y: p.y });
    this.msg(p, `Oh dear, you are dead! You were slain by the ${killer.def.name}.`);
    // keep the N most valuable stacks (by total stack value); everything else drops where you fell
    const keep = new Set();
    const ranked = p.inv.map((s, i) => ({ s, i })).filter((o) => o.s)
      .sort((a, b) => this.data.items[b.s.id].value * b.s.qty - this.data.items[a.s.id].value * a.s.qty);
    ranked.slice(0, this.cfg.combat.protectedItemsOnDeath).forEach((o) => keep.add(o.i));
    p.inv.forEach((s, i) => { if (s && this.isQuestItem(s.id)) keep.add(i); }); // quest items never drop
    p.inv.forEach((s, i) => { if (s && !keep.has(i)) { this.dropGround(s.id, s.qty, p.x, p.y, p.id); p.inv[i] = null; } });
    p.x = this.cfg.spawn.x; p.y = this.cfg.spawn.y; p.hp = this.maxHp(p);
    this.setIntent(p, null);
    for (const m of this.monsters) if (m.target === p.id) m.target = null;
    this.touch(p);
  }

  // ---------- firemaking ----------
  startLight(p, slot) {
    const s = p.inv[slot]; if (!s) return;
    const burn = this.data.items[s.id].burn;
    if (!burn) return this.msg(p, `You can't light that.`);
    if (!this.needTool(p, 'tinderbox')) return;
    if (this.level(p, 'firemaking') < burn.level) return this.msg(p, `You need level ${burn.level} Firemaking to burn that.`);
    // Put the log down here, step off it (west first, like OSRS), then light it from the side.
    if (this.fires.some((f) => f.x === p.x && f.y === p.y)) return this.msg(p, "There's already a fire here.");
    let st = null;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const x = p.x + dx, y = p.y + dy; if (this.world.walkable(x, y) && !this.fires.some((f) => f.x === x && f.y === y)) { st = { x, y }; break; } }
    if (!st) return this.msg(p, 'There is no room to light a fire here.');
    this.setIntent(p, { type: 'light', item: s.id, lx: p.x, ly: p.y, sx: st.x, sy: st.y, timer: this.cfg.fire.lightTicks });
    this.event({ type: 'gatherStart', id: p.id });
  }
  lightTick(p, it) {
    if (p.x !== it.sx || p.y !== it.sy) { // still stepping off the log
      const r = this.moveToward(p, it.sx, it.sy, 0); if (r === 'blocked') { p.intent = null; this.msg(p, `You can't reach that.`); } return;
    }
    if (--it.timer > 0) return;
    p.intent = null;
    const slot = p.inv.findIndex((s) => s && s.id === it.item);
    if (slot < 0) return this.msg(p, 'You have no logs to burn.');
    if (this.fires.some((f) => f.x === it.lx && f.y === it.ly)) return this.msg(p, "There's already a fire here.");
    const mine = this.fires.filter((f) => f.owner === p.id);
    if (mine.length >= this.cfg.fire.maxPerPlayer) return this.msg(p, `You can only keep ${this.cfg.fire.maxPerPlayer} fires burning.`);
    const burn = this.data.items[it.item].burn;
    removeItem(p.inv, it.item, 1);
    this.fires.push({ id: 'f' + this.seq++, x: it.lx, y: it.ly, owner: p.id, expiresAt: this.t + burn.ticks });
    this.addXp(p, 'firemaking', burn.xp);
    this.msg(p, 'The fire catches and begins to burn.');
    this.touch(p);
  }

  // ---------- leprechauns: themed shop + tool/seed storage ----------
  nearNpc(p, id) { const prop = this.world.props.find((q) => q.kind === 'npc' && q.npcId === id); return !!prop && cheb(p.x, p.y, prop.x, prop.y) <= 3; }
  supplyNpc(p, id) { const n = this.npcs[id]; if (!n || n.role !== 'supply') return null; if (!this.nearNpc(p, id)) { this.msg(p, `Walk closer to ${n.name.split(' ')[0]}.`); return null; } return n; }
  npcBuy(p, id, itemId, qty) {
    if (!this.shopsOpen(p)) return;
    const n = this.supplyNpc(p, id); if (!n || !n.sells.includes(itemId)) return;
    const def = this.data.items[itemId], cost = this.buyPrice(p, def) * qty;
    if (def.cape && def.reqSkill && this.level(p, def.reqSkill) < 99) return this.msg(p, `You need level 99 ${this.data.skills[def.reqSkill].name} for that cape.`);
    if (def.capeAll && !Object.keys(this.data.skills).every((k) => this.level(p, k) >= 99)) return this.msg(p, 'You need level 99 in every skill for that cape.');
    if (count(p.inv, 'gold') < cost) return this.msg(p, 'You cannot afford that.');
    const trial = p.inv.map((s) => (s ? { ...s } : null)); removeItem(trial, 'gold', cost);
    if (addItem(trial, def, qty) > 0) return this.msg(p, 'Your inventory is full.');
    p.inv = trial; this.touch(p);
  }
  npcSell(p, id, slot) {
    if (!this.shopsOpen(p)) return;
    const n = this.supplyNpc(p, id); if (!n) return;
    const s = p.inv[slot]; if (!s || !n.buys.includes(s.id)) return this.msg(p, "I don't buy that.");
    const def = this.data.items[s.id], price = this.sellPrice(p, def, this.cfg.shop.guildSellRate) * s.qty;
    const trial = p.inv.map((x) => (x ? { ...x } : null)); trial[slot] = null;
    if (addItem(trial, this.data.items.gold, price) > 0) return this.msg(p, 'Your inventory is full.');
    p.inv = trial; this.msg(p, `You sell the ${def.name.toLowerCase()} for ${price} Gold.`); this.touch(p);
  }
  npcStoreMove(p, m) {
    if (typeof m.npc !== 'string' || typeof m.item !== 'string') return;
    const n = this.supplyNpc(p, m.npc); if (!n || !n.stores.includes(m.item)) return;
    const def = this.data.items[m.item], bank = (p.npcStore[n.id] ||= {});
    const want = Number.isInteger(m.qty) && m.qty > 0 ? m.qty : Infinity;
    if (m.dir === 'in') {
      const q = Math.min(want, count(p.inv, m.item)); if (q <= 0) return;
      removeItem(p.inv, m.item, q); bank[m.item] = (bank[m.item] || 0) + q;
    } else if (m.dir === 'out') {
      const q = Math.min(want, bank[m.item] || 0); if (q <= 0) return;
      const left = addItem(p.inv, def, q), moved = q - left;
      if (moved <= 0) return this.msg(p, 'Your inventory is full.');
      bank[m.item] -= moved; if (bank[m.item] <= 0) delete bank[m.item];
    } else return;
    if (!Object.keys(bank).length) delete p.npcStore[n.id];
    this.touch(p);
  }

  // ---------- slayer ----------
  // Damage skills: Might sets the hit size for Blade (melee) AND Ranged; Prayer sets the hit size for Magic.
  prayerMultiplier(p) { const cc = this.cfg.combat; return cc.prayerMagicBase + cc.prayerMagicPerLevel * this.level(p, 'prayer'); }
  rangedMaxHit(p, arrow, bonus = this.cfg.combat.stanceBonus) { return maxHit(this.level(p, 'might') + stanceLevelBonus(p.stance, 'might', bonus) + 8, this.equipSum(p, 'rstr') + arrow.rstr, this.cfg.combat.maxHitDivisor); }
  meleeMaxHit(p, bonus = this.cfg.combat.stanceBonus) { return maxHit(this.level(p, 'might') + stanceLevelBonus(p.stance, 'might', bonus) + 8, this.equipSum(p, 'str'), this.cfg.combat.maxHitDivisor); }
  magicMaxHit(p, spell) { return Math.max(1, Math.floor((spell.max + Math.floor(this.equipSum(p, 'matk') / 10)) * this.prayerMultiplier(p))); }
  combatLevel(p) { const L = (k) => this.level(p, k); return Math.floor((L('guard') + L('vigor') + Math.max(L('blade') + L('might'), L('ranged') + L('might'), L('magic') + L('prayer'))) / 4); }
  slayerView(p) {
    const S = this.data.slayer, SH = this.data.slayerShop, st = p.slayer, t = st.task, mon = (id) => this.data.monsters[id];
    const rat = SH.rations, un = SH.unlocks;
    const mods = (slot) => { const m = st.mods[slot]; return m ? { id: m.id, name: this.modIndex[m.id].name, rarity: this.modIndex[m.id].rarity, kind: this.modIndex[m.id].kind, desc: this.modIndex[m.id].desc } : null; };
    return {
      task: t ? { ...t, name: mon(t.monster).name, floors: FLOOR_MONSTERS.map((r, i) => (r || []).some(([m]) => m === t.monster) ? i + 1 : 0).filter(Boolean) } : null, points: st.points, streak: st.streak, done: st.done, cancelCost: S.cancelCost,
      combat: this.combatLevel(p), rewards: S.rewards.map((r) => ({ ...r, name: this.data.items[r.id].name })), streakEvery: S.streakEvery,
      ration: { tier: st.ration, max: rat.maxTier, heal: this.data.items.slayer_ration.heal + st.ration * rat.healPerTier, nextHeal: this.data.items.slayer_ration.heal + (st.ration + 1) * rat.healPerTier, cost: st.ration < rat.maxTier ? rat.costs[st.ration] : null },
      boons: { active: st.boons, max: SH.boons.maxActive },
      unlocks: S.tasks.map((x) => { const tier = st.unlocks[x.monster] || 0; return { monster: x.monster, name: mon(x.monster).name, level: mon(x.monster).level, tier, max: un.maxTier, cost: tier < un.maxTier ? Math.ceil(x.points * un.costMult[tier]) : null, min: Math.round(x.min * (1 + un.extraPerTier * tier)), maxCount: Math.round(x.max * (1 + un.extraPerTier * tier)), next: tier < un.maxTier ? { min: Math.round(x.min * (1 + un.extraPerTier * (tier + 1))), max: Math.round(x.max * (1 + un.extraPerTier * (tier + 1))) } : null }; }),
      slots: Object.entries(SH.slots).map(([slot, cat]) => ({ slot, cat, cost: SH.upgrades.rollCost[cat], item: p.equip[slot] || null, mod: mods(slot) })),
      pending: st.pending ? { slot: st.pending.slot, mod: { id: st.pending.id, name: this.modIndex[st.pending.id].name, rarity: this.modIndex[st.pending.id].rarity, kind: this.modIndex[st.pending.id].kind, desc: this.modIndex[st.pending.id].desc } } : null,
    };
  }
  sendSlayer(p, open, first) { p.send({ type: 'slayer', open: !!open, first: !!first, ...this.slayerView(p) }); }
  slayerAction(p, action) {
    const npc = Object.values(this.npcs).find((n) => n.role === 'slayer'); if (!npc || !this.nearNpc(p, npc.id)) return this.msg(p, 'Walk closer to Vex.');
    const S = this.data.slayer, SH = this.data.slayerShop, st = p.slayer;
    const pay = (cost) => { if (st.points < cost) { this.msg(p, `You need ${cost} points. You have ${st.points}.`); return false; } st.points -= cost; return true; };
    if (action === 'get') {
      if (st.task) return this.msg(p, `You already have a job. ${st.task.left} ${this.data.monsters[st.task.monster].name} to go.`);
      const cl = this.combatLevel(p), pool = S.tasks.filter((t) => cl >= t.minCombat);
      let r = this.rng() * pool.reduce((a, t) => a + t.weight, 0), pick = pool[pool.length - 1];
      for (const t of pool) { r -= t.weight; if (r < 0) { pick = t; break; } }
      const tier = st.unlocks[pick.monster] || 0;
      const total = Math.round((pick.min + Math.floor(this.rng() * (pick.max - pick.min + 1))) * (1 + SH.unlocks.extraPerTier * tier));
      st.task = { monster: pick.monster, left: total, total, tier };
      this.msg(p, `Vex says: Hunt ${total} ${this.data.monsters[pick.monster].name}s.`);
    } else if (action === 'cancel') {
      if (!st.task) return this.msg(p, 'You have no job to cancel.');
      if (st.points < S.cancelCost) return this.msg(p, `To cancel, you need ${S.cancelCost} points. You have ${st.points}.`);
      st.points -= S.cancelCost; st.task = null; st.boons = []; st.streak = 0; this.msg(p, 'Vex crosses out your job. Your streak is gone.');
    } else if (action.startsWith('buy:')) {
      const rw = S.rewards.find((x) => x.id === action.slice(4)); if (!rw) return;
      if (st.points < rw.points) return this.msg(p, `You need ${rw.points} points for that.`);
      const trial = p.inv.map((s) => (s ? { ...s } : null)); if (addItem(trial, this.data.items[rw.id], rw.qty) > 0) return this.msg(p, 'Your inventory is full.');
      p.inv = trial; st.points -= rw.points; this.msg(p, `You trade ${rw.points} points for a ${this.data.items[rw.id].name.toLowerCase()}.`);
    } else if (action === 'ration') { // small sink: Slayer ration tier +1..+5 (more healing)
      if (st.ration >= SH.rations.maxTier) return this.msg(p, 'Your rations are already at the top tier.');
      if (!pay(SH.rations.costs[st.ration])) return; st.ration++;
      this.msg(p, `Your Slayer rations are now +${st.ration}. They heal ${this.data.items.slayer_ration.heal + st.ration * SH.rations.healPerTier}.`);
    } else if (action.startsWith('boon:')) { // medium-small sink: a perk for the current job only
      const b = SH.boons.list.find((x) => x.id === action.slice(5)); if (!b) return;
      if (!st.task) return this.msg(p, 'Get a job first. Boons only last for one job.');
      if (st.boons.includes(b.id)) return this.msg(p, 'You already have that boon.');
      if (st.boons.length >= SH.boons.maxActive) return this.msg(p, `You can only hold ${SH.boons.maxActive} boons at a time.`);
      if (!pay(b.cost)) return; st.boons.push(b.id); this.msg(p, `${b.name} is yours for this job.`);
    } else if (action.startsWith('unlock:')) { // medium sink: bigger jobs per monster, tier 1..4
      const t = S.tasks.find((x) => x.monster === action.slice(7)); if (!t) return;
      const tier = st.unlocks[t.monster] || 0; if (tier >= SH.unlocks.maxTier) return this.msg(p, 'That is already at the top tier.');
      if (!pay(Math.ceil(t.points * SH.unlocks.costMult[tier]))) return; st.unlocks[t.monster] = tier + 1;
      this.msg(p, `Bigger ${this.data.monsters[t.monster].name} jobs! Tier ${tier + 1}.`);
    } else if (action.startsWith('roll:')) { // large sink: random upgrade for an equipment slot
      const slot = action.slice(5), cat = SH.slots[slot]; if (!cat) return;
      if (st.pending) return this.msg(p, 'Keep or toss your last roll first.');
      const U = SH.upgrades; if (!pay(U.rollCost[cat])) return;
      const bad = this.rng() < U.debuffChance, list = bad ? U.debuffs : U.buffs;
      let r = this.rng() * U.rarities.reduce((a, x) => a + x.weight, 0), rar = U.rarities[0].id;
      for (const x of U.rarities) { r -= x.weight; if (r < 0) { rar = x.id; break; } }
      const pool = list.filter((m) => m.rarity === rar && m.cats.includes(cat)), mod = pool[Math.floor(this.rng() * pool.length)];
      st.pending = { slot, id: mod.id };
    } else if (action === 'keep' || action === 'toss') {
      if (!st.pending) return;
      if (action === 'keep') { st.mods[st.pending.slot] = { id: st.pending.id }; this.msg(p, `Your ${st.pending.slot} now has ${this.modIndex[st.pending.id].name}.`); }
      else this.msg(p, 'You toss the roll. The old upgrade stays.');
      st.pending = null;
    } else return;
    this.touch(p); this.sendSlayer(p);
  }
  slayerKill(p, mon) {
    const t = p.slayer && p.slayer.task; if (!t || t.monster !== mon.def.id) return;
    const S = this.data.slayer, SH = this.data.slayerShop, def = S.tasks.find((x) => x.monster === t.monster);
    this.addXp(p, 'slayer', def.xpPerKill); t.left--;
    if (t.left > 0) { this.msg(p, `Job: ${t.left} ${mon.def.name}${t.left === 1 ? '' : 's'} to go.`); this.touch(p); if (t.left % 5 === 0) this.sendSlayer(p); return; }
    p.slayer.streak++; p.slayer.done++; p.slayer.task = null; p.slayer.boons = [];
    const bonus = p.slayer.streak % S.streakEvery === 0 ? S.streakMult : 1, tier = t.tier || 0;
    const scale = (1 + SH.unlocks.extraPerTier * tier * SH.unlocks.pointsShare) * Math.max(0, 1 + (this.modFx(p).points || 0) / 100);
    const pts = Math.max(1, Math.round(def.points * bonus * scale)), marks = def.goldPerKill * t.total;
    p.slayer.points += pts;
    if (this.giveItem(p, 'gold', marks) > 0) this.dropGround('gold', marks, p.x, p.y, p.id);
    this.msg(p, `Job done! You win ${marks} Gold and ${pts} points${bonus > 1 ? ` (bonus x${bonus}!)` : ''}. Go back to Vex for a new job.`);
    this.event({ type: 'slayerDone', to: p.id, monster: def.monster, name: mon.def.name, count: t.total, gold: marks, points: pts, streak: p.slayer.streak });
    this.touch(p); this.sendSlayer(p);
  }

  // ---------- Adventurers' Guild: timed jobs, Fame, and the hidden shop perk ----------
  normalizeAdv(raw) {
    const a = { xp: 0, per: {}, stats: {}, rewarded: 1, ration: 0, boons: [], boonKey: '', unlocks: {}, mods: {}, pending: null }; const GS = this.data.guildShop; if (raw && typeof raw === 'object') { if (Number.isFinite(raw.xp) && raw.xp > 0) a.xp = Math.floor(raw.xp);
      for (const k of PERIODS) { const r = raw.per && raw.per[k]; if (r && typeof r.key === 'string') a.per[k] = { key: r.key, done: { ...(r.done || {}) }, prog: { ...(r.prog || {}) } }; if (a.per[k] && Array.isArray(r.tasks)) a.per[k].tasks = r.tasks.filter((t) => t && typeof t.id === 'string' && (t.kind === 'kill' ? this.data.monsters[t.target] : this.data.items[t.target]) && Number.isFinite(t.need) && Number.isFinite(t.marks) && Number.isFinite(t.rep)).map((t) => ({ id: t.id, kind: t.kind, tier: t.tier, target: t.target, need: t.need, marks: t.marks, rep: t.rep, name: t.name })); } }
      if (raw && typeof raw === 'object') {
        if (Number.isInteger(raw.rewarded) && raw.rewarded >= 1) a.rewarded = Math.min(raw.rewarded, 50);
        for (const k of PERIODS) { const t = raw.stats && raw.stats[k]; a.stats[k] = { done: Number.isInteger(t && t.done) && t.done > 0 ? t.done : 0, streak: Number.isInteger(t && t.streak) && t.streak > 0 ? t.streak : 0, best: Number.isInteger(t && t.best) && t.best > 0 ? t.best : 0, last: t && typeof t.last === 'string' ? t.last : '' }; }
        if (Number.isInteger(raw.ration)) a.ration = Math.max(0, Math.min(GS.rations.maxTier, raw.ration));
        if (typeof raw.boonKey === 'string' && Array.isArray(raw.boons)) { a.boonKey = raw.boonKey; a.boons = [...new Set(raw.boons)].filter((b) => GS.boons.list.some((x) => x.id === b)).slice(0, GS.boons.maxActive); }
        if (raw.unlocks && typeof raw.unlocks === 'object') for (const k of PERIODS) if (Number.isInteger(raw.unlocks[k]) && raw.unlocks[k] > 0) a.unlocks[k] = Math.min(raw.unlocks[k], GS.unlocks.maxTier);
        const modOk = (slot, id) => GS.slots[slot] && this.gModIndex[id] && this.gModIndex[id].cats.includes(GS.slots[slot]);
        if (raw.mods && typeof raw.mods === 'object') for (const [slot, m] of Object.entries(raw.mods)) if (m && modOk(slot, m.id)) a.mods[slot] = { id: m.id };
        if (raw.pending && modOk(raw.pending.slot, raw.pending.id)) a.pending = { slot: raw.pending.slot, id: raw.pending.id };
      }
    for (const k of PERIODS) a.stats[k] ||= { done: 0, streak: 0, best: 0, last: '' };
    return a;
  }
  // ---- what a player can fairly be asked for (jobs follow their skill and combat levels) ----
  minCombatOf(id) { if (!this._mc) { this._mc = {}; for (const t of this.data.slayer.tasks) this._mc[t.monster] = t.minCombat; } const m = this.data.monsters[id]; return this._mc[id] ?? (m ? m.level : 99); }
  canGet(p, id, d = 0) { // can this player get the item right now, from a node, a recipe or a monster drop?
    if (d > 4) return false; if (!this._src) { this._src = { nodes: Object.values(this.data.nodes), recipes: Object.values(this.data.recipes), mons: Object.values(this.data.monsters) }; }
    const S = this._src, cl = this.combatLevel(p);
    return S.nodes.some((n) => n.yield === id && this.level(p, n.skill) >= n.reqLevel) || S.recipes.some((r) => r.output === id && this.level(p, r.skill) >= r.reqLevel && Object.keys(r.inputs).every((i) => this.canGet(p, i, d + 1))) || S.mons.some((m) => m.loot.some((l) => l.item === id) && cl >= this.minCombatOf(m.id));
  }
  advOk(p) { const cl = this.combatLevel(p); return { kill: (id) => cl >= this.minCombatOf(id), bring: (id) => this.canGet(p, id) }; }
  advTasks(p, period) { // the current jobs of a period, resetting this player's progress when a new period starts
    const gt = this.data.guildTasks; if (!gt) return []; const pi = periodInfo(period, this.nowMs()); let st = p.adv.per[period];
    if (!st || st.key !== pi.key) { st = p.adv.per[period] = { key: pi.key, done: {}, prog: {} }; p.dirtySave = true; }
    if (!st.tasks) { st.tasks = genTasks(gt, this.data.items, this.data.monsters, period, pi.key, this.advOk(p)); p.dirtySave = true; } // the jobs are fixed when the period starts, from the player's levels at that moment
    const GS = this.data.guildShop, tier = p.adv.unlocks[period] || 0, fx = this.modFx(p), rw = (1 + GS.unlocks.extraPerTier * tier * GS.unlocks.rewardShare);
    return st.tasks.map((t0) => { const t = { ...t0, need: Math.ceil(t0.need * (1 + GS.unlocks.extraPerTier * tier)), marks: Math.round(t0.marks * rw * Math.max(0, 1 + (fx.marks || 0) / 100) / 10) * 10, rep: Math.round(t0.rep * rw * Math.max(0, 1 + (fx.fame || 0) / 100)), tier }; return { ...t, have: Math.min(t.need, st.prog[t.id] || 0), pack: t.kind === 'bring' ? count(p.inv, t.target) : 0, done: !!st.done[t.id], ends: pi.ends }; });
  }
  advView(p) {
    const gt = this.data.guildTasks; const L = repLevel(gt, p.adv.xp);
    const GS = this.data.guildShop, ad = p.adv, rat = GS.rations, un = GS.unlocks, md = (m) => (m ? { id: m.id, name: this.gModIndex[m.id].name, rarity: this.gModIndex[m.id].rarity, kind: this.gModIndex[m.id].kind, desc: this.gModIndex[m.id].desc } : null);
    const shop = { marks: count(p.inv, 'marks'), ration: { tier: ad.ration, max: rat.maxTier, heal: this.data.items.guild_ration.heal + ad.ration * rat.healPerTier, nextHeal: this.data.items.guild_ration.heal + (ad.ration + 1) * rat.healPerTier, cost: ad.ration < rat.maxTier ? rat.costs[ad.ration] : null },
      charms: { active: this.activeCharms(p), max: GS.boons.maxActive }, unlocks: PERIODS.map((k) => { const tier = ad.unlocks[k] || 0; return { period: k, tier, max: un.maxTier, cost: tier < un.maxTier ? un.base[k] * un.costMult[tier] : null, bonus: Math.round(un.extraPerTier * 100 * (tier + 1)) }; }),
      slots: Object.entries(GS.slots).map(([slot, cat]) => ({ slot, cat, cost: GS.upgrades.rollCost[cat], item: p.equip[slot] || null, mod: md(ad.mods[slot]) })), pending: ad.pending ? { slot: ad.pending.slot, mod: md({ id: ad.pending.id }) } : null };
    return { shop, stats: this.guildStats(p), rewarded: p.adv.rewarded, xp: p.adv.xp, level: L, floor: L <= 1 ? 0 : gt.rep.xpCoef * (L - 1) * (L - 1), next: repNeed(gt, L), periods: PERIODS.map((id) => { const ts = this.advTasks(p, id); return { id, ends: ts.length ? ts[0].ends : 0, tasks: ts }; }), now: this.nowMs() };
  }
  nowMs() { return this.clock(); }
  activeCharms(p) { const a = p.adv; return a && a.boons.length && a.boonKey === periodInfo('daily', this.nowMs()).key ? a.boons : []; } // charms end when the day does
  guildShopAction(p, action) {
    if (!this.nearNpc(p, 'guildmaster')) return this.msg(p, 'Walk closer to Bram.');
    const GS = this.data.guildShop, ad = p.adv, spend = (cost) => { if (count(p.inv, 'marks') < cost) { this.msg(p, `You need ${cost} Marks.`); return false; } removeItem(p.inv, 'marks', cost); return true; };
    if (action.startsWith('buy:')) {
      const i = Number(action.slice(4)), rw = GS.rewards[i]; if (!rw) return;
      const trial = p.inv.map((s) => (s ? { ...s } : null)); if (count(p.inv, 'marks') < rw.marks) return this.msg(p, `You need ${rw.marks} Marks.`);
      removeItem(trial, 'marks', rw.marks); if (addItem(trial, this.data.items[rw.id], rw.qty) > 0) return this.msg(p, 'Your inventory is full.');
      p.inv = trial; this.msg(p, `You buy ${rw.qty} ${this.data.items[rw.id].name.toLowerCase()}${rw.qty > 1 ? 's' : ''}.`);
    } else if (action.startsWith('bag:')) { this.buyBag(p, action.slice(4));
    } else if (action === 'ration') {
      if (ad.ration >= GS.rations.maxTier) return this.msg(p, 'Your rations are already at the top tier.');
      if (!spend(GS.rations.costs[ad.ration])) return; ad.ration++;
      this.msg(p, `Your Guild rations are now +${ad.ration}. They heal ${this.data.items.guild_ration.heal + ad.ration * GS.rations.healPerTier}.`);
    } else if (action.startsWith('charm:')) {
      const b = GS.boons.list.find((x) => x.id === action.slice(6)); if (!b) return;
      const key = periodInfo('daily', this.nowMs()).key; if (ad.boonKey !== key) { ad.boons = []; ad.boonKey = key; }
      if (ad.boons.includes(b.id)) return this.msg(p, 'You already have that charm.');
      if (ad.boons.length >= GS.boons.maxActive) return this.msg(p, `You can only hold ${GS.boons.maxActive} charms at a time.`);
      if (!spend(b.cost)) return; ad.boons.push(b.id); this.msg(p, `${b.name} is yours until the day ends.`);
    } else if (action.startsWith('tier:')) {
      const k = action.slice(5); if (!PERIODS.includes(k)) return;
      const tier = ad.unlocks[k] || 0; if (tier >= GS.unlocks.maxTier) return this.msg(p, 'That is already at the top tier.');
      if (!spend(GS.unlocks.base[k] * GS.unlocks.costMult[tier])) return; ad.unlocks[k] = tier + 1;
      this.msg(p, `Bigger ${k} jobs! Tier ${tier + 1}.`);
    } else if (action.startsWith('roll:')) {
      const slot = action.slice(5), cat = GS.slots[slot]; if (!cat) return;
      if (ad.pending) return this.msg(p, 'Keep or toss your last roll first.');
      const U = GS.upgrades; if (!spend(U.rollCost[cat])) return;
      const bad = this.rng() < U.debuffChance, list = bad ? U.debuffs : U.buffs;
      let r = this.rng() * U.rarities.reduce((a, x) => a + x.weight, 0), rar = U.rarities[0].id;
      for (const x of U.rarities) { r -= x.weight; if (r < 0) { rar = x.id; break; } }
      const pool = list.filter((m) => m.rarity === rar && m.cats.includes(cat)), mod = pool[Math.floor(this.rng() * pool.length)];
      ad.pending = { slot, id: mod.id };
    } else if (action === 'keep' || action === 'toss') {
      if (!ad.pending) return;
      if (action === 'keep') { ad.mods[ad.pending.slot] = { id: ad.pending.id }; this.msg(p, `Your ${ad.pending.slot} now has ${this.gModIndex[ad.pending.id].name}.`); }
      else this.msg(p, 'You toss the roll. The old upgrade stays.');
      ad.pending = null;
    } else return;
    p.syncFull = true; this.touch(p); this.sendGuild(p, false);
  }
  sendGuild(p, first) { p.send({ type: 'guildOpen', first: !!first, ...this.advView(p) }); }
  advKill(p, monsterId) {
    if (!this.data.guildTasks) return;
    for (const period of PERIODS) { const ts = this.advTasks(p, period), st = p.adv.per[period]; for (const t of ts) if (t.kind === 'kill' && t.target === monsterId && !t.done && (st.prog[t.id] || 0) < t.need) st.prog[t.id] = (st.prog[t.id] || 0) + 1; }
  }
  guildClaim(p, id) {
    const gt = this.data.guildTasks; if (!gt || typeof id !== 'string') return;
    if (!this.nearNpc(p, 'guildmaster')) return this.msg(p, 'Walk closer to Bram.');
    const period = PERIODS.find((k) => id.startsWith(k)); if (!period) return; const t = this.advTasks(p, period).find((x) => x.id === id); if (!t || t.done) return;
    if (t.kind === 'bring' && t.have < t.need) { // hand in what you carry; big jobs can be finished in several trips
      const n = Math.min(count(p.inv, t.target), t.need - t.have); if (n <= 0) return this.msg(p, `Bring me ${t.need - t.have} more ${t.name.toLowerCase()}.`);
      removeItem(p.inv, t.target, n); const st = p.adv.per[period]; st.prog[t.id] = (st.prog[t.id] || 0) + n; this.touch(p);
      if (st.prog[t.id] < t.need) { this.msg(p, `Thanks! ${t.need - st.prog[t.id]} more to go.`); return this.sendGuild(p, false); }
    } else if (t.kind === 'kill' && t.have < t.need) return this.msg(p, 'That job is not finished yet.');
    const before = repLevel(gt, p.adv.xp); p.adv.per[period].done[t.id] = true; p.adv.xp += t.rep;
    { const sx = p.adv.stats[period], key = p.adv.per[period].key; sx.done++; if (sx.last !== key) { sx.streak = sx.last === prevKey(period, this.nowMs()) ? sx.streak + 1 : 1; sx.last = key; sx.best = Math.max(sx.best, sx.streak); } }
    const left = this.giveItem(p, 'marks', t.marks); if (left) this.msg(p, 'Your pack is full. Some Marks were left on the ground.');
    this.msg(p, `Job done! +${t.marks} Marks and +${t.rep} Fame.`); const after = repLevel(gt, p.adv.xp);
    if (after > before) { this.msg(p, `Your Fame is now level ${after}!`); this.event({ type: 'fame', id: p.id, level: after }); }
    this.event({ type: 'guildJob', to: p.id, period, name: t.name, kind: t.kind, need: t.need, marks: t.marks, rep: t.rep, streak: p.adv.stats[period].streak, rank: repLevel(gt, p.adv.xp) });
    this.rankRewards(p);
    p.syncFull = true; this.touch(p); this.sendGuild(p, false);
  }
  // Rank rewards: every new rank pays Marks (and sometimes rations); the last rank of a tier also gives a badge and bonus Fame.
  rankRewards(p) {
    const R = this.data.ranks, gt = this.data.guildTasks; if (!R || !gt) return;
    for (let lvl = repLevel(gt, p.adv.xp); p.adv.rewarded < lvl; lvl = repLevel(gt, p.adv.xp)) {
      const n = ++p.adv.rewarded, r = R.ranks[n - 1], rw = r.reward, parts = [`${rw.marks} Marks`];
      const left = this.giveItem(p, 'marks', rw.marks); if (left) this.dropGround('marks', left, p.x, p.y, p.id);
      for (const it of rw.items || []) { const l2 = this.giveItem(p, it.id, it.qty); if (l2) this.dropGround(it.id, l2, p.x, p.y, p.id); parts.push(`${it.qty} ${this.data.items[it.id].name.toLowerCase()}`); }
      if (rw.fame) { p.adv.xp += rw.fame; parts.push(`${rw.fame} Fame`); }
      this.msg(p, `New rank: ${r.title}! You win ${parts.join(', ')}.`); this.event({ type: 'rank', id: p.id, rank: n });
      if (n % 10 === 1 && n > 1) this.msg(p, `You reach the ${rankOf(R, n).tierName} tier!`);
    }
  }
  guildProfile(c) { const gt = this.data.guildTasks; if (!gt) return null; const level = repLevel(gt, c.adv.xp); return { xp: c.adv.xp, level, rank: level, stats: this.guildStats(c) }; }
  guildStats(p) { const out = {}, now = this.nowMs(); for (const k of PERIODS) { const sx = p.adv.stats[k], pi = periodInfo(k, now); out[k] = { done: sx.done, best: sx.best, streak: sx.last === pi.key || sx.last === prevKey(k, now) ? sx.streak : 0 }; } return out; }
  priceMult(p) { const gt = this.data.guildTasks; return gt ? perk(gt, p.adv.xp) : { buy: 1, sell: 1 }; }
  buyPrice(p, def) { return Math.max(1, Math.round(def.value * this.priceMult(p).buy)); }
  sellPrice(p, def, rate = this.cfg.shop.sellRate) { return Math.max(1, Math.floor(def.value * rate * this.priceMult(p).sell)); } // Marla pays 60%, High Alchemy 75%, the guild helpers 90%

  // ---------- storage chests ----------
  nearChest(p, kind) {
    const prop = this.world.props.find((q) => q.kind === (kind === 'personal' ? 'chest' : 'commchest'));
    return !!prop && cheb(p.x, p.y, prop.x, prop.y) <= this.cfg.storage.useRange;
  }
  chestState(p) {
    const sc = this.cfg.storage;
    if (p.chest.kind === 'community') return { type: 'chest', kind: 'community', mode: 'open', slots: this.community.slots, items: this.community.items };
    const st = p.storage;
    return { type: 'chest', kind: 'personal', mode: 'open', slots: st.slots, items: st.items, max: sc.maxSlots, bagSlots: sc.bagSlots, upCost: upgradeCost(st, sc), upAdd: sc.slotsPerUpgrade };
  }
  sendChest(p) { if (p.chest && p.chest.unlocked) p.send(this.chestState(p)); }
  openChest(p, kind) {
    const open = kind === 'community' || (!!p.storageUnlocked && !!p.storage.pin); // PIN asked once per login session; never saved, so logging out locks it again
    p.chest = { kind, unlocked: open };
    if (open) return this.sendChest(p);
    p.send({ type: 'chest', kind, mode: p.storage.pin ? 'locked' : 'setpin' });
  }
  closeChest(p, why) { if (!p.chest) return; p.chest = null; p.send({ type: 'chest', mode: 'closed' }); if (why) this.msg(p, why); }
  chestPin(p, pin) {
    if (!p.chest || p.chest.kind !== 'personal' || p.chest.unlocked || !this.nearChest(p, 'personal')) return;
    const sc = this.cfg.storage, st = p.storage;
    if (!PIN_RE.test(pin)) return this.msg(p, 'A PIN is exactly 4 digits.');
    if (!st.pin) { // first time opening: this PIN becomes the chest's lock
      setPin(st, pin); p.chest.unlocked = true; p.storageUnlocked = true; this.touch(p);
      this.msg(p, 'Your storage PIN is set. Remember it: nobody can recover it for you except an admin reset.');
      return this.sendChest(p);
    }
    const key = p.name.toLowerCase(); const lock = this.pinLocks.get(key) || { fails: 0, until: 0 };
    if (this.t < lock.until) return this.msg(p, `Too many wrong PINs. Try again in ${Math.ceil(((lock.until - this.t) * this.cfg.tickMs) / 1000)} seconds.`);
    if (checkPin(st, pin)) { this.pinLocks.delete(key); p.chest.unlocked = true; p.storageUnlocked = true; return this.sendChest(p); }
    lock.fails++;
    if (lock.fails >= sc.pinAttempts) { lock.fails = 0; lock.until = this.t + sc.pinLockTicks; this.msg(p, `Wrong PIN. Storage locked for ${Math.round((sc.pinLockTicks * this.cfg.tickMs) / 1000)} seconds.`); }
    else this.msg(p, `Wrong PIN. ${sc.pinAttempts - lock.fails} attempt${sc.pinAttempts - lock.fails === 1 ? '' : 's'} left.`);
    this.pinLocks.set(key, lock);
  }
  chestMove(p, m) {
    if (!p.chest || !p.chest.unlocked || !this.nearChest(p, p.chest.kind)) return;
    const comm = p.chest.kind === 'community'; const box = comm ? this.community.items : p.storage.items;
    const qty = Number.isInteger(m.qty) && m.qty > 0 ? m.qty : undefined;
    if (m.dir === 'in' && Number.isInteger(m.slot) && this.isLocked(p, m.slot)) return this.msg(p, 'That item is locked to its slot. Unlock it first (right-click it).');
    let moved = 0, id;
    // Drag & drop onto an EMPTY slot: the item stays exactly where it was dropped (whole stack, or one non-stackable item).
    const dest = m.dir === 'in' ? box : m.dir === 'out' ? p.inv : null, src = m.dir === 'in' ? p.inv : box;
    if (dest && !(m.dir === 'out' && m.noted) && Number.isInteger(m.to) && m.to >= 0 && m.to < dest.length && !dest[m.to] && !(m.dir === 'out' && this.data.items[(src[m.slot] || {}).id]?.stack && dest.some((x) => x && x.id === src[m.slot].id)) && Number.isInteger(m.slot) && m.slot >= 0 && m.slot < src.length && src[m.slot]) {
      const s0 = src[m.slot], def0 = this.data.items[s0.id]; const n = m.dir === 'in' ? Math.min(CHEST_STACK, def0 && def0.stack ? s0.qty : s0.qty) : (def0 && def0.stack ? s0.qty : 1);
      const putId = m.dir === 'in' && def0 && def0.noteOf ? def0.noteOf : s0.id; // a note goes into the chest as the real item
      dest[m.to] = { id: putId, qty: n }; s0.qty -= n; if (s0.qty <= 0) src[m.slot] = null; moved = n; id = putId;
      this.touch(p);
      if (comm) { if (this.onCommunity) this.onCommunity(this.community, { t: new Date().toISOString(), who: p.name, dir: m.dir, item: id, qty: moved }); for (const q of this.players.values()) if (q.chest && q.chest.kind === 'community') this.sendChest(q); } else this.sendChest(p);
      return;
    }
    const transfer = (from, slot, to) => (m.dir === 'in' ? moveToBox(from, slot, to, this.data.items, qty, (i) => this.isLocked(p, i)) : moveFromBox(from, slot, to, this.data.items, qty, !!m.noted));
    if (m.dir === 'in') {
      if (!Number.isInteger(m.slot) || m.slot < 0 || m.slot >= this.cfg.inventorySlots || !p.inv[m.slot]) return;
      id = p.inv[m.slot].id; moved = transfer(p.inv, m.slot, box);
      if (!moved) return this.msg(p, comm ? 'The community chest is full.' : 'Your storage is full.');
    } else if (m.dir === 'out') {
      if (!Number.isInteger(m.slot) || m.slot < 0 || m.slot >= box.length || !box[m.slot]) return;
      id = box[m.slot].id; moved = transfer(box, m.slot, p.inv);
      if (!moved) return this.msg(p, 'Your inventory is full.');
    } else return;
    this.touch(p);
    if (comm) {
      if (this.onCommunity) this.onCommunity(this.community, { t: new Date().toISOString(), who: p.name, dir: m.dir, item: id, qty: moved });
      for (const q of this.players.values()) if (q.chest && q.chest.kind === 'community') this.sendChest(q); // refresh every viewer
    } else this.sendChest(p);
  }
  // "Deposit All Inventory" / "Deposit All Equipped items": everything that is not locked goes into the open chest, until it is full.
  chestDepositAll(p, what) {
    if (!p.chest || !p.chest.unlocked || !this.nearChest(p, p.chest.kind)) return;
    const comm = p.chest.kind === 'community'; const box = comm ? this.community.items : p.storage.items;
    const log = (id, qty) => { if (comm && this.onCommunity) this.onCommunity(this.community, { t: new Date().toISOString(), who: p.name, dir: 'in', item: id, qty }); };
    let kinds = 0, full = false;
    if (what === 'inventory') {
      for (let i = 0; i < p.inv.length; i++) {
        const s = p.inv[i]; if (!s || this.isLocked(p, i)) continue; const id = s.id;
        const n = moveToBox(p.inv, i, box, this.data.items, undefined, (j) => this.isLocked(p, j));
        if (n) { kinds++; log(id, n); } if (p.inv[i] && !this.isLocked(p, i)) { full = true; break; }
      }
    } else if (what === 'equipped') {
      for (const slot of SLOTS) {
        const id = p.equip[slot]; if (!id) continue; const tmp = [{ id, qty: 1 }];
        if (moveToBox(tmp, 0, box, this.data.items) === 1) { delete p.equip[slot]; kinds++; log(id, 1); } else { full = true; break; }
      }
    } else return;
    if (full) this.msg(p, comm ? 'The community chest is full.' : 'Your storage is full.');
    this.msg(p, kinds ? `Deposited ${kinds} kind${kinds === 1 ? '' : 's'} of item.${what === 'inventory' ? ' Locked items stayed in your pack.' : ''}` : what === 'inventory' ? 'Nothing to deposit (locked items stay).' : 'You have nothing equipped.');
    p.syncFull = true; this.touch(p);
    if (comm) { for (const q of this.players.values()) if (q.chest && q.chest.kind === 'community') this.sendChest(q); } else this.sendChest(p);
  }
  chestSwap(p, m) { // rearrange inside the chest: a pure swap, so nothing can be created or lost
    if (!p.chest || !p.chest.unlocked || !this.nearChest(p, p.chest.kind)) return;
    const comm = p.chest.kind === 'community'; const box = comm ? this.community.items : p.storage.items;
    const ok = (i) => Number.isInteger(i) && i >= 0 && i < box.length; if (!ok(m.from) || !ok(m.to) || m.from === m.to) return;
    [box[m.from], box[m.to]] = [box[m.to], box[m.from]]; this.touch(p);
    if (comm) { for (const q of this.players.values()) if (q.chest && q.chest.kind === 'community') this.sendChest(q); } else this.sendChest(p);
  }
  chestBuy(p) {
    if (!p.chest || p.chest.kind !== 'personal' || !p.chest.unlocked || !this.nearChest(p, 'personal')) return;
    const sc = this.cfg.storage, cost = upgradeCost(p.storage, sc);
    if (cost == null) return this.msg(p, 'Your storage is already at its maximum size.');
    if (count(p.inv, 'gold') < cost) return this.msg(p, `That upgrade costs ${cost} Gold.`);
    removeItem(p.inv, 'gold', cost); applyUpgrade(p.storage, sc); this.touch(p);
    this.msg(p, `Your storage now holds ${p.storage.slots} items.`); this.sendChest(p);
  }

  // ---------- farming ----------
  growMs(pt) { const c = this.data.crops[pt.crop]; return c.growSeconds * 1000 * (pt.watered ? 1 - this.cfg.farming.wateringSpeedup : 1); }
  plotReady(pt) { return this.now() >= pt.at + this.growMs(pt); }
  nearPlot(p, i) { const pl = this.world.farmPlots[i]; return !!pl && cheb(p.x, p.y, pl.x, pl.y) <= this.cfg.farming.useRange; }
  plotCost(p) { const f = this.cfg.farming; return p.farm.unlocked >= f.maxPlots ? null : f.plotBaseCost + f.plotCostStep * (p.farm.unlocked - f.startPlots); }
  usablePlot(p, i) {
    if (i >= p.farm.unlocked) { this.msg(p, 'That plot is locked.'); return false; }
    if (!this.nearPlot(p, i)) { this.msg(p, 'You are too far from the plot.'); return false; }
    return true;
  }
  plant(p, i, seedId) {
    if (!this.usablePlot(p, i)) return;
    if (p.farm.patches[i]) return this.msg(p, 'Something is already growing there.');
    const crop = this.cropBySeed[seedId]; if (!crop) return;
    if (!this.needTool(p, 'trowel')) return;
    if (this.level(p, 'farming') < crop.reqLevel) return this.msg(p, `You need level ${crop.reqLevel} Farming to grow ${crop.name.toLowerCase()}.`);
    if (!this.takeAny(p, seedId)) return this.msg(p, "You don't have that seed.");
    p.farm.patches[i] = { crop: crop.id, at: this.now(), watered: false }; this.holdFor(p, 'trowel');
    this.addXp(p, 'farming', crop.plantXp); this.msg(p, `You plant the ${this.data.items[seedId].name.toLowerCase()}.`);
    this.event({ type: 'gatherStart', id: p.id }); this.touch(p);
  }
  water(p, i) {
    if (!this.usablePlot(p, i)) return;
    const pt = p.farm.patches[i]; if (!pt) return this.msg(p, 'Nothing is planted there.');
    if (!this.needTool(p, 'wcan')) return;
    if (this.plotReady(pt)) return this.msg(p, 'It is already fully grown.');
    if (pt.watered) return this.msg(p, 'It has already been watered.');
    pt.watered = true; this.holdFor(p, 'wcan'); this.event({ type: 'gatherStart', id: p.id }); this.addXp(p, 'farming', this.cfg.farming.wateringXp); this.msg(p, 'You water the crop. It will ripen sooner.'); this.touch(p);
  }
  harvest(p, i) {
    if (!this.usablePlot(p, i)) return;
    const pt = p.farm.patches[i]; if (!pt) return this.msg(p, 'Nothing is planted there.');
    if (!this.plotReady(pt)) return this.msg(p, 'It is not ripe yet.');
    const c = this.data.crops[pt.crop], qty = c.yieldMin + Math.floor(this.rng() * (c.yieldMax - c.yieldMin + 1));
    const trial = p.inv.map((s) => (s ? { ...s } : null));
    if (addItem(trial, this.data.items[c.produce], qty) > 0) return this.msg(p, 'Your inventory is full.');
    p.inv = trial; p.farm.patches[i] = null;
    this.addXp(p, 'farming', c.harvestXp * qty); this.msg(p, `You harvest ${qty} ${this.data.items[c.produce].name.toLowerCase()}.`);
    this.event({ type: 'gatherStart', id: p.id }); this.touch(p);
  }
  clearPlot(p, i) {
    if (!this.usablePlot(p, i)) return;
    if (!p.farm.patches[i]) return; p.farm.patches[i] = null; this.msg(p, 'You dig the crop up.'); this.touch(p);
  }
  plotBuy(p) {
    const cost = this.plotCost(p);
    if (cost == null) return this.msg(p, 'You already own every plot.');
    if (!this.world.farmPlots.some((pl) => cheb(p.x, p.y, pl.x, pl.y) <= 4)) return this.msg(p, 'You must be at the farm to buy a plot.');
    if (count(p.inv, 'gold') < cost) return this.msg(p, `The next plot costs ${cost} Gold.`);
    removeItem(p.inv, 'gold', cost); p.farm.unlocked++; this.msg(p, `You now own ${p.farm.unlocked} farm plots.`); this.touch(p);
  }
  farmView(p) {
    return { unlocked: p.farm.unlocked, max: this.cfg.farming.maxPlots, nextCost: this.plotCost(p), now: this.now(),
      plots: p.farm.patches.map((pt) => (pt ? { crop: pt.crop, at: Math.round(pt.at), ready: Math.round(pt.at + this.growMs(pt)), watered: pt.watered } : null)) };
  }

  // ---------- snapshots ----------
  staticInfo() {
    const w = this.world;
    return {
      N: w.N, rows: w.rows, props: w.props, realm: w.realm, guilds: (w.realm.guilds && w.realm.guilds.buildings) || [], safe: SAFE, floors: FLOOR_ORIGIN, mazeSize: MAZE, underY: UNDER_Y,
      nodes: this.nodes.map((n) => ({ id: n.id, def: n.def.id, x: n.x, y: n.y })),
      shop: { name: this.cfg.shop.npcName, stock: this.cfg.shop.stock, sellRate: this.cfg.shop.sellRate, guildRate: this.cfg.shop.guildSellRate },
      prayerMagic: { base: this.cfg.combat.prayerMagicBase, per: this.cfg.combat.prayerMagicPerLevel },
      npcs: this.cfg.npcs.map(({ id, name, role, race, x, y, look, greeting, sells, buys, stores }) => ({ id, name, role, race, x, y, look, greeting, sells, buys, stores })),
      regions: ((this.data.regions && this.data.regions.regions) || []).map((r) => ({ id: r.id, name: r.name, cell: r.cell })), cell: (this.data.regions && this.data.regions.cell) || 64,
      achievements: this.data.achievements.map((a) => ({ id: a.id, name: a.name, desc: a.desc })), pets: (this.cfg.pets && this.cfg.pets.defs) || [], monsterPets: (this.cfg.pets && this.cfg.pets.monsterDefs) || [], altars: this.cfg.altars, combos: this.cfg.combos || [], guides: this.data.guides, appearance: this.data.appearance, farmPlots: w.farmPlots, farming: { start: this.cfg.farming.startPlots, max: this.cfg.farming.maxPlots },
      tickMs: this.cfg.tickMs, xpTable: this.xpTable, inventorySlots: this.cfg.inventorySlots, quests: this.cfg.quests, tcg: this.tcgInfo(),
      skillBags: { ...this.cfg.skillBags, list: this.bagDefs().map((b) => ({ ...b, accepts: [...this.bagAccepts(b)] })) }, slayerShop: this.data.slayerShop, guildShop: this.data.guildShop, ranks: this.data.ranks, lootbag: this.cfg.lootbag, rarity: this.cfg.rarity,
      defs: { items: this.data.items, skills: this.data.skills, recipes: this.data.recipes, monsters: this.data.monsters, nodes: this.data.nodes, crops: this.data.crops, spells: this.data.spells },
    };
  }

  // Where the player is looking while busy (the monster, tree, rock, water, anvil...), so the client can turn the character.
  faceOf(p) {
    const it = p.intent;
    if (it && it.type === 'attack') { const m = this.monsters.find((x) => x.id === it.id); return m && m.alive ? { x: m.x, y: m.y } : null; }
    if (it && it.type === 'gather') { const n = this.nodes.find((x) => x.id === it.id); return n && !n.depleted ? { x: n.x, y: n.y } : null; }
    if (it && it.type === 'light') return { x: it.lx, y: it.ly };
    if (it && it.type === 'useFire') { const f = this.fires.find((x) => x.id === it.id); return f ? { x: f.x, y: f.y } : null; }
    if (p.crafting) {
      const st = this.data.recipes[p.crafting.recipe].station; let best = null, bd = 99;
      for (const s of this.stationTiles) if (s.kind === st) { const d = cheb(p.x, p.y, s.x, s.y); if (d < bd) { bd = d; best = s; } }
      for (const f of st === 'range' ? this.fires : []) { const d = cheb(p.x, p.y, f.x, f.y); if (d < bd) { bd = d; best = f; } }
      return best ? { x: best.x, y: best.y } : null;
    }
    return null;
  }
  playerView(p) {
    return { log: p.intent && p.intent.type === 'light' ? { x: p.intent.lx, y: p.intent.ly } : undefined, face: this.faceOf(p) || undefined, pet: p.pet || undefined, look: p.look || undefined, id: p.id, name: p.name, x: p.x, y: p.y, hp: p.hp, maxHp: this.maxHp(p), equip: p.equip, hold: this.heldTool(p) || undefined, zone: zoneName(p.x, p.y), act: p.crafting ? 'craft' : p.gather ? 'gather' : p.intent && p.intent.type === 'light' ? 'gather' : p.intent && p.intent.type === 'attack' ? 'attack' : null };
  }

  broadcast() {
    const players = [...this.players.values()].map((q) => this.playerView(q));
    const allMonsters = this.monsters.filter((m) => m.alive).map((m) => ({ id: m.id, def: m.def.id, x: m.x, y: m.y, hp: m.hp, maxHp: m.def.hp }));
    const depleted = this.nodes.filter((n) => n.depleted).map((n) => n.id);
    const fires = this.fires.map((f) => ({ id: f.id, x: f.x, y: f.y }));
    for (const p of this.players.values()) {
      const monsters = allMonsters.filter((m) => Math.abs(m.x - p.x) <= 52 && Math.abs(m.y - p.y) <= 52); // only what is near you (the map is big now)
      const ground = this.ground.filter((g) => !g.ownerId || g.ownerId === p.id || this.t >= g.publicAt).map((g) => ({ id: g.id, item: g.item, qty: g.qty, x: g.x, y: g.y }));
      const events = this.events.filter((e) => !e.to || e.to === p.id);
      const me = { locks: Object.keys(p.locks || {}).filter((k) => this.isLocked(p, +k)).map(Number), hp: p.hp, maxHp: this.maxHp(p), energy: p.energy, run: p.run, stance: p.stance, busy: p.intent ? p.intent.type : p.crafting ? 'craft' : null };
      me.tk = p.crafting ? { k: 'craft', left: p.crafting.timer, of: 2, n: p.crafting.left, skill: (this.data.recipes[p.crafting.recipe] || {}).skill } : p.gather ? { k: 'gather', left: p.gather.timer, of: p.gather.of || 0 } : null;
      const fullSync = p.syncFull;
      if (p.syncFull) { const pm = this.priceMult(p); me.cha = { b: pm.buy, s: pm.sell }; me.fame = repLevel(this.data.guildTasks || { rep: { maxLevel: 1, xpCoef: 1 } }, p.adv.xp); me.fxp = p.adv.xp; me.gst = this.guildStats(p); me.inv = p.inv; me.equip = p.equip; me.skills = p.skills; me.spell = p.spell; me.farm = this.farmView(p); me.npcStore = p.npcStore; me.quests = this.questViews(p); me.slayer = this.slayerView(p); me.lootbag = p.lootbag; me.privacy = p.privacy; me.pets = p.pets; me.pet = p.pet; me.ach = p.achievements; me.mons = p.monsters; me.acct = { created: p.created, sessions: p.sessions, playMs: this.playMsOf(p) }; p.syncFull = false; }
      if (fullSync || this.t % 5 === 0) me.comp = this.compView(p);
      if (fullSync || p.tcgDirty) { me.tcg = this.tcgView(p); p.tcgDirty = false; }
      p.send({ type: 'tick', t: this.t, players, monsters, depleted, fires, ground, events, me });
    }
  }
}

Object.assign(Game.prototype, tcgMethods, storyMethods);
