// Story quests: multi-part quests told by one NPC. Each quest has stages (talk / find / kill / give / show) done in order.
// A player's progress is { state, prog (stage index), kills }. Quest items (it.quest) can't be dropped, sold, stored or lost on death.
import { addItem, removeItem, count } from './inventory.js';
import { cheb } from './pathfind.js';
import { floorAt, UNDER_Y } from './world.js';

export const storyMethods = {
  storyDefs() { return this.questDefs().filter((d) => d.kind === 'story'); },
  isQuestItem(id) { const it = this.data.items[id]; return !!(it && it.quest); },
  storyActive(p) { return this.storyDefs().filter((d) => p.quests[d.id].state === 1); },
  storyStage(p, d) { const q = p.quests[d.id]; return q.state === 1 ? d.stages[q.prog] || null : null; },
  // what the client needs to show the current step (text, where to go, who to see)
  storyView(p, d) {
    const q = p.quests[d.id], st = this.storyStage(p, d);
    const v = { prog: q.state === 2 ? d.stages.length : q.prog || 0, step: st ? st.text : '' };
    if (st) {
      v.stage = { type: st.type, npc: st.npc || null, item: st.item || null, qty: st.qty || 0, n: st.n || 0, kills: q.kills || 0, have: st.item ? count(p.inv, st.item) : 0 };
      if (st.type === 'kill') { v.stage.hunt = this.storyHunt(st.monsters); v.stage.huntName = this.data.monsters[st.monsters[0]].name; }
      if (st.spot) v.stage.spot = { x: st.spot.x, y: st.spot.y, r: st.spot.r };
    }
    return v;
  },
  // where a kill step's monsters live: one spot per region (surface) or per Deep Halls floor, f = floor (0 = surface). Worked out once.
  storyHunt(ids) {
    this._hunt ||= new Map(); const key = ids.join(','); if (this._hunt.has(key)) return this._hunt.get(key);
    const groups = new Map();
    for (const sp of this.world.monsterSpawns) {
      const id = typeof sp.def === 'string' ? sp.def : sp.def && sp.def.id; if (!ids.includes(id)) continue;
      const f = sp.y >= UNDER_Y ? floorAt(sp.x, sp.y) : 0, k = f ? 'f' + f : `s${Math.floor(sp.x / 64)},${Math.floor(sp.y / 64)}`;
      (groups.get(k) || groups.set(k, { f, list: [] }).get(k)).list.push(sp);
    }
    const out = [];
    for (const g of groups.values()) { // the spawn closest to the middle of the group
      const cx = g.list.reduce((a, q) => a + q.x, 0) / g.list.length, cy = g.list.reduce((a, q) => a + q.y, 0) / g.list.length;
      const best = g.list.reduce((b, q) => (Math.hypot(q.x - cx, q.y - cy) < Math.hypot(b.x - cx, b.y - cy) ? q : b)); out.push({ x: best.x, y: best.y, f: g.f });
    }
    this._hunt.set(key, out); return out;
  },
  storySay(p, npcId, d, lines) { if (lines && lines.length) p.send({ type: 'qsay', npc: npcId, name: this.npcs[npcId].name, title: d.name, lines }); },
  storyReset(p, d, done) {
    const q = p.quests[d.id]; q.kills = 0; q.prog = done ? d.stages.length : 0;
    if (!done) for (const id of d.clear || []) { const n = count(p.inv, id); if (n) removeItem(p.inv, id, n); }
  },
  storyAdvance(p, d) {
    const q = p.quests[d.id]; q.prog++; q.kills = 0; this.touch(p); p.syncFull = true;
    if (q.prog < d.stages.length) { this.msg(p, `${d.name}: ${d.stages[q.prog].text}`); return false; }
    this.storyComplete(p, d); return true;
  },
  storyComplete(p, d) {
    const q = p.quests[d.id]; q.state = 2; q.at = new Date(this.clock()).toISOString(); q.kills = 0;
    for (const id of d.clear || []) { const n = count(p.inv, id); if (n) removeItem(p.inv, id, n); }
    p.qp = this.questPoints(p.quests); this.giveItem(p, 'gold', d.gold);
    for (const [id, n] of d.items || []) this.giveItem(p, id, n);
    this.touch(p); p.syncFull = true;
    this.msg(p, `Quest done: ${d.name}! You won ${d.gold} Gold and ${d.points} Quest points${(d.items || []).length ? ' and a ' + this.data.items[d.items[0][0]].name : ''}.`);
  },
  // Called when you reach an NPC. Returns true when the story handled it (so the shop/window does not pop open on top).
  storyTalk(p, npcId) {
    const defs = this.storyDefs();
    // 1) a step that needs this NPC (any quest line)
    for (const d of defs) {
      const q = p.quests[d.id], st = this.storyStage(p, d);
      if (q.state === 1 && st && st.npc === npcId) {
        if (st.type === 'give' || st.type === 'show') {
          const have = count(p.inv, st.item), nm = this.data.items[st.item].name;
          if (have < st.qty) { this.msg(p, `${d.name}: you need ${st.qty} ${nm}. You have ${have}.`); continue; }
          if (st.type === 'give') removeItem(p.inv, st.item, st.qty);
        }
        const done = this.storyAdvance(p, d); this.storySay(p, npcId, d, st.say);
        if (done) this.storySay(p, npcId, d, [d.done]);
        return true;
      }
    }
    // 2) this NPC has a new story part for you
    for (const d of defs) {
      const q = p.quests[d.id];
      if (q.state === 0 && d.giverNpc === npcId && !this.questLocked(p, d)) {
        q.state = 1; q.prog = 0; q.kills = 0; this.touch(p); p.syncFull = true;
        this.msg(p, `Quest started: ${d.name}. ${d.start}`); this.storySay(p, npcId, d, d.startSay); return true;
      }
    }
    // 3) their part is running: remind, then let the shop or window open as usual
    for (const d of defs) if (p.quests[d.id].state === 1 && d.giverNpc === npcId) { const st = this.storyStage(p, d); this.msg(p, `${d.busy} Now: ${st ? st.text : ''}`); break; }
    return false;
  },
  // runs every few ticks: step on a camp stone to find what is hidden there
  storyTick(p) {
    for (const d of this.storyActive(p)) {
      const st = this.storyStage(p, d); if (!st || st.type !== 'find' || !st.spot) continue;
      if (cheb(p.x, p.y, st.spot.x, st.spot.y) > st.spot.r) continue;
      if (st.grant) { const trial = p.inv.map((s) => (s ? { ...s } : null)); if (addItem(trial, this.data.items[st.grant], 1) > 0) { if (this.t % 25 === 0) this.msg(p, 'Your pack is full. Make room first.'); continue; } p.inv = trial; }
      this.event({ type: 'qfound', to: p.id, x: st.spot.x, y: st.spot.y });
      this.msg(p, st.found || 'You found something!'); this.storyAdvance(p, d); return;
    }
  },
  storyKill(p, m) {
    for (const d of this.storyActive(p)) {
      const st = this.storyStage(p, d); if (!st || st.type !== 'kill' || !st.monsters.includes(m.def.id)) continue;
      const q = p.quests[d.id]; q.kills = (q.kills || 0) + 1; this.touch(p);
      if (q.kills >= st.n) this.storyAdvance(p, d); else { this.msg(p, `${d.name}: ${q.kills}/${st.n}`); p.syncFull = true; }
    }
  },
};
