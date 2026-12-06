import fs from 'node:fs';
import path from 'node:path';
import { addItem, removeItem, count } from './inventory.js';
import { levelForXp } from './xp.js';
import { isSafe, zoneName } from './world.js';
import { PACKS } from './tcg.js';

export class AdminError extends Error {}
const RANK = { player: 1, mod: 2, admin: 3 };
const rankOf = (actor) => RANK[actor && actor.role] || 0; // unknown / missing role = no rank (never staff)
const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
const num = (s, lo, hi, what) => { const v = Number(s); if (s === undefined || s === '' || !Number.isFinite(v) || v < lo || v > hi) throw new AdminError(`${what} must be a number from ${fmt(lo)} to ${fmt(hi)}.`); return v; };
const int = (s, lo, hi, what) => { const v = num(s, lo, hi, what); if (!Number.isInteger(v)) throw new AdminError(`${what} must be a whole number.`); return v; };

// Executes staff commands. The ONLY entry point is exec(actor, line); permissions come from actor.role,
// which the server sets from the account (never from the client). Every call is written to audit.log.
export class Admin {
  constructor({ game, store, mod, sessions, kickKey, dir, logger }) {
    this.logger = logger || null; this.game = game; this.store = store; this.mod = mod; this.sessions = sessions; this.kickKey = kickKey;
    this.auditFile = path.join(dir, 'audit.log');
    this.commands = this.defineCommands();
  }

  // ---------- helpers ----------
  account(name) {
    const acc = this.store.accounts[String(name ?? '').toLowerCase()];
    if (!acc) throw new AdminError(`No account named '${name ?? ''}'.`);
    return acc.name;
  }
  live(canon) { return this.sessions.get(canon.toLowerCase())?.p || null; }
  inGame(actor) { if (!Number.isFinite(actor.x)) throw new AdminError('That command needs you to be standing in the game world. Use it from the in-game Admin panel.'); }
  need(a, n, usage) { if (a.length < n) throw new AdminError(`Usage: /${usage}`); }
  outrank(actor, canon) { if (rankOf(actor) <= RANK[this.mod.roleOf(canon)]) throw new AdminError(`You can't do that to ${canon}.`); }
  clamp(c) { const max = levelForXp(this.game.xpTable, c.skills?.vigor || 0); c.hp = Math.max(1, Math.min(Number.isFinite(c.hp) ? c.hp : max, max)); }
  tell(canon, text) { const p = this.live(canon); if (p) this.game.msg(p, text); }
  // Apply fn to a character: the live player if online, otherwise the saved file. Returns { canon, online }.
  editChar(name, fn) {
    const canon = this.account(name); const p = this.live(canon);
    if (p) { p.skills = p.skills || {}; fn(p); this.clamp(p); this.game.touch(p); this.game.checkAchievements(p); return { canon, online: true }; }
    const ch = this.store.loadChar(canon);
    if (!ch) throw new AdminError(`${canon} has not created a character yet.`);
    ch.skills = ch.skills || {}; fn(ch); this.clamp(ch); this.store.saveChar(canon, ch);
    return { canon, online: false };
  }
  skill(s) {
    const k = String(s ?? '').toLowerCase();
    const sk = Object.values(this.game.data.skills).find((x) => x.id === k || x.name.toLowerCase() === k);
    if (!sk) throw new AdminError(`Unknown skill '${s ?? ''}'. Skills: ${Object.keys(this.game.data.skills).join(', ')}.`);
    return sk;
  }
  item(s) {
    const norm = (x) => String(x ?? '').toLowerCase().replace(/[\s'’-]+/g, '_');
    const k = norm(s); const it = Object.values(this.game.data.items).find((i) => i.id === k || norm(i.name) === k);
    if (!it) throw new AdminError(`Unknown item '${s ?? ''}'.`);
    return it;
  }

  log(actor, line, result, note = '') {
    if (this.logger) this.logger.command(actor, line, result, note);
    try { fs.appendFileSync(this.auditFile, JSON.stringify({ t: new Date().toISOString(), actor: actor.name, role: actor.role, line, result, note }) + '\n'); } catch { /* never break gameplay over logging */ }
  }

  // the commands this staff member may use, for the dashboard's help pop-up
  commandList(actor) { return Object.entries(this.commands).filter(([, c]) => rankOf(actor) >= RANK[c.min]).map(([name, c]) => ({ name, min: c.min, usage: c.usage, help: c.help })); }

  exec(actor, raw) {
    const line = String(raw ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().replace(/^\/+/, '').slice(0, 200);
    const toks = line.split(/\s+/).filter(Boolean); const name = (toks.shift() || '').toLowerCase();
    let lines, result = 'ok', note = '';
    try {
      if (rankOf(actor) < RANK.mod) { result = 'denied'; throw new AdminError('You do not have permission to use admin commands.'); }
      const cmd = this.commands[name];
      if (!cmd) throw new AdminError(`Unknown command '${name}'. Try /help.`);
      if (rankOf(actor) < RANK[cmd.min]) { result = 'denied'; throw new AdminError(`You do not have permission to use /${name}.`); }
      lines = cmd.run(actor, toks, line);
    } catch (e) {
      if (e instanceof AdminError) { lines = [e.message]; if (result === 'ok') result = 'error'; note = e.message; }
      else { console.error('admin command crashed:', e); lines = ['Internal error.']; result = 'error'; note = String(e && e.message); }
    }
    this.log(actor, line, result, note);
    return lines;
  }

  defineCommands() {
    const A = this, g = this.game, d = g.data, C = Object.create(null);
    const def = (name, min, usage, help, run) => { C[name] = { min, usage, help, run }; };
    const maxXp = () => g.xpTable[g.cfg.maxLevel];
    const lvl = (xp) => levelForXp(g.xpTable, xp);
    const defaultXp = (id) => (g.cfg.startingSkills[id] ? g.xpTable[g.cfg.startingSkills[id]] : 0);
    const reasonOf = (a, from) => a.slice(from).join(' ').trim();
    const liveTarget = (name) => { const canon = A.account(name); const p = A.live(canon); if (!p) throw new AdminError(`${canon} is not online.`); return p; };
    const moveTo = (p, x, y) => {
      if (!Number.isInteger(x) || !Number.isInteger(y) || !g.world.walkable(x, y)) throw new AdminError(`(${x}, ${y}) isn't a walkable tile.`);
      p.x = x; p.y = y; g.setIntent(p, null);
    };
    const changeSkill = (name, sk, compute) => {
      let before = 0, after = 0;
      const r = A.editChar(name, (c) => { before = c.skills[sk.id] || 0; after = compute(before); c.skills[sk.id] = after; });
      A.tell(r.canon, `An administrator changed your ${sk.name} to level ${lvl(after)}.`);
      return [`${r.canon}: ${sk.name} ${fmt(before)} xp (lvl ${lvl(before)}) -> ${fmt(after)} xp (lvl ${lvl(after)})${r.online ? '' : ' [offline - saved]'}`];
    };

    def('help', 'mod', 'help', 'List the commands you can use', (actor) =>
      ['Staff commands (player names are case-insensitive):', ...Object.entries(C).filter(([, c]) => rankOf(actor) >= RANK[c.min]).map(([n, c]) => `  /${c.usage} - ${c.help}`)]);

    def('who', 'mod', 'who', 'List online players', () => {
      const ps = [...g.players.values()];
      return [`${ps.length} online:`, ...ps.map((p) => `  ${p.name} [${p.role || 'player'}]${p.god ? ' GOD' : ''} ${zoneName(p.x, p.y)} (${p.x},${p.y}) hp ${p.hp}/${g.maxHp(p)}`)];
    });

    def('inspect', 'mod', 'inspect <player>', 'Show levels, gear, pack and moderation status', (actor, a) => {
      A.need(a, 1, 'inspect <player>');
      const canon = A.account(a[0]); const live = A.live(canon); const c = live || A.store.loadChar(canon);
      if (!c) return [`${canon} has no character yet.`];
      const sk = c.skills || {}; let total = 0;
      const levels = Object.values(d.skills).map((s) => { const L = lvl(sk[s.id] || 0); total += L; return `${s.name} ${L}`; }).join(' · ');
      const inv = (c.inv || []).filter(Boolean).map((s) => (s.qty > 1 ? `${s.qty}x ${s.id}` : s.id));
      const eq = Object.entries(c.equip || {}).map(([k, v]) => `${k}: ${v}`);
      const bits = []; const ban = A.mod.bans[canon.toLowerCase()]; if (ban) bits.push(ban.until ? 'TIMED OUT' : 'BANNED'); if (A.mod.muteUntil(canon)) bits.push('MUTED'); if (A.mod.isGod(canon)) bits.push('GOD MODE');
      return [`${canon} [${A.mod.roleOf(canon)}] ${live ? 'online' : 'offline'} at (${c.x},${c.y}) hp ${c.hp}${bits.length ? ' - ' + bits.join(', ') : ''}`,
        `Levels (total ${total}): ${levels}`, `Gear: ${eq.join(', ') || 'none'}`, `Pack (${inv.length}/${g.cfg.inventorySlots}): ${inv.join(', ') || 'empty'}`,
        `Storage: ${c.storage ? `${c.storage.items.filter(Boolean).length}/${c.storage.slots} used, PIN ${c.storage.pin ? 'set' : 'not set'}` : 'none'} · Farm plots: ${c.farm ? c.farm.unlocked : 'n/a'}`];
    });

    // ----- moderation -----
    def('kick', 'mod', 'kick <player> [reason]', 'Disconnect a player', (actor, a) => {
      A.need(a, 1, 'kick <player> [reason]'); const canon = A.account(a[0]); A.outrank(actor, canon);
      if (!A.live(canon)) throw new AdminError(`${canon} is not online.`);
      A.kickKey(canon.toLowerCase(), 4001, `Kicked: ${reasonOf(a, 1) || 'No reason given'}`); return [`Kicked ${canon}.`];
    });
    def('timeout', 'mod', 'timeout <player> <minutes> [reason]', 'Kick and block login for a while (1-43200 min)', (actor, a) => {
      A.need(a, 2, 'timeout <player> <minutes> [reason]'); const canon = A.account(a[0]); A.outrank(actor, canon);
      const mins = int(a[1], 1, 43200, 'Minutes'); const reason = reasonOf(a, 2);
      A.mod.ban(canon, actor.name, reason, mins);
      if (A.live(canon)) A.kickKey(canon.toLowerCase(), 4003, `Timed out for ${mins} minute${mins === 1 ? '' : 's'}${reason ? ': ' + reason : ''}`);
      return [`${canon} timed out for ${mins} minute${mins === 1 ? '' : 's'}.`];
    });
    def('mute', 'mod', 'mute <player> <minutes> [reason]', 'Block a player from public chat (1-43200 min)', (actor, a) => {
      A.need(a, 2, 'mute <player> <minutes> [reason]'); const canon = A.account(a[0]); A.outrank(actor, canon);
      const mins = int(a[1], 1, 43200, 'Minutes'); const until = A.mod.mute(canon, actor.name, reasonOf(a, 2), mins);
      const p = A.live(canon); if (p) { p.mutedUntil = until; g.msg(p, `You have been muted for ${mins} minute${mins === 1 ? '' : 's'}.`); }
      return [`${canon} muted for ${mins} minute${mins === 1 ? '' : 's'}.`];
    });
    def('unmute', 'mod', 'unmute <player>', 'Allow a muted player to chat again', (actor, a) => {
      A.need(a, 1, 'unmute <player>'); const canon = A.account(a[0]); A.outrank(actor, canon);
      const had = A.mod.unmute(canon); const p = A.live(canon); if (p) { p.mutedUntil = 0; if (had) g.msg(p, 'You have been unmuted.'); }
      return [had ? `${canon} unmuted.` : `${canon} was not muted.`];
    });
    def('ban', 'admin', 'ban <player> [reason]', 'Permanently ban an account', (actor, a) => {
      A.need(a, 1, 'ban <player> [reason]'); const canon = A.account(a[0]); A.outrank(actor, canon); const reason = reasonOf(a, 1);
      A.mod.ban(canon, actor.name, reason, null);
      if (A.live(canon)) A.kickKey(canon.toLowerCase(), 4002, `Banned${reason ? ': ' + reason : ''}`);
      return [`Banned ${canon}.`];
    });
    def('unban', 'admin', 'unban <player>', 'Lift a ban or timeout', (actor, a) => {
      A.need(a, 1, 'unban <player>'); const canon = A.account(a[0]); return [A.mod.unban(canon) ? `Unbanned ${canon}.` : `${canon} is not banned.`];
    });
    def('setrole', 'admin', 'setrole <player> <mod|player>', 'Promote or demote a moderator', (actor, a) => {
      A.need(a, 2, 'setrole <player> <mod|player>'); const canon = A.account(a[0]); const role = String(a[1]).toLowerCase();
      if (role !== 'mod' && role !== 'player') throw new AdminError('Role must be mod or player.');
      if (!A.mod.setMod(canon, role === 'mod')) throw new AdminError(`${canon} is an admin account; its role is set in server config.`);
      const p = A.live(canon); if (p) { p.role = role; g.msg(p, role === 'mod' ? 'You are now a moderator. Type /help.' : 'You are no longer a moderator.'); }
      return [`${canon} is now ${role === 'mod' ? 'a moderator' : 'a regular player'}.`];
    });

    // ----- xp / levels -----
    def('setxp', 'admin', 'setxp <player> <skill> <xp>', 'Set a skill\'s XP', (actor, a) => {
      A.need(a, 3, 'setxp <player> <skill> <xp>'); const sk = A.skill(a[1]); const v = Math.round(num(a[2], 0, maxXp(), 'XP') * 10) / 10;
      return changeSkill(a[0], sk, () => v);
    });
    def('addxp', 'admin', 'addxp <player> <skill> <xp>', 'Add (or subtract with a minus) XP', (actor, a) => {
      A.need(a, 3, 'addxp <player> <skill> <xp>'); const sk = A.skill(a[1]); const v = num(a[2], -maxXp(), maxXp(), 'XP');
      return changeSkill(a[0], sk, (before) => Math.max(0, Math.min(maxXp(), Math.round((before + v) * 10) / 10)));
    });
    def('setlevel', 'admin', 'setlevel <player> <skill> <level>', 'Set a skill to an exact level', (actor, a) => {
      A.need(a, 3, 'setlevel <player> <skill> <level>'); const sk = A.skill(a[1]); const L = int(a[2], 1, g.cfg.maxLevel, 'Level');
      return changeSkill(a[0], sk, () => g.xpTable[L]);
    });
    def('resetskill', 'admin', 'resetskill <player> <skill>', 'Reset one skill to its starting value', (actor, a) => {
      A.need(a, 2, 'resetskill <player> <skill>'); const sk = A.skill(a[1]); return changeSkill(a[0], sk, () => defaultXp(sk.id));
    });
    def('setall', 'admin', 'setall <player> <level>', 'Set every skill to one level', (actor, a) => {
      A.need(a, 2, 'setall <player> <level>'); const L = int(a[1], 1, g.cfg.maxLevel, 'Level');
      const r = A.editChar(a[0], (c) => { for (const id of Object.keys(d.skills)) c.skills[id] = g.xpTable[L]; });
      A.tell(r.canon, `An administrator set all your skills to level ${L}.`); return [`${r.canon}: all skills set to level ${L}${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('resetall', 'admin', 'resetall <player>', 'Reset ALL skills to starting values', (actor, a) => {
      A.need(a, 1, 'resetall <player>');
      const r = A.editChar(a[0], (c) => { c.skills = {}; for (const id of Object.keys(d.skills)) c.skills[id] = defaultXp(id); });
      A.tell(r.canon, 'An administrator reset your skills.'); return [`${r.canon}: all skills reset${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('heal', 'admin', 'heal <player>', 'Restore full health', (actor, a) => {
      A.need(a, 1, 'heal <player>'); const r = A.editChar(a[0], (c) => { c.hp = 1e9; }); return [`${r.canon} healed.`];
    });

    // ----- items -----
    def('give', 'admin', 'give <player> <item> [qty]', 'Add items to a pack (item id or name)', (actor, a) => {
      A.need(a, 2, 'give <player> <item> [qty]'); const it = A.item(a[1]); const qty = int(a[2] ?? '1', 1, 100000, 'Quantity'); let left = 0;
      const r = A.editChar(a[0], (c) => { left = addItem(c.inv, it, qty); });
      const added = qty - left; if (added > 0) A.tell(r.canon, `An administrator gave you ${added > 1 ? added + 'x ' : ''}${it.name}.`);
      return [`Gave ${r.canon} ${added}x ${it.name}.${left ? ` Pack full: ${left} not added.` : ''}${r.online ? '' : ' [offline - saved]'}`];
    });
    def('take', 'admin', 'take <player> <item> [qty]', 'Remove items from a pack', (actor, a) => {
      A.need(a, 2, 'take <player> <item> [qty]'); const it = A.item(a[1]); const qty = int(a[2] ?? '1', 1, 100000, 'Quantity'); let took = 0;
      const r = A.editChar(a[0], (c) => { took = Math.min(count(c.inv, it.id), qty); if (took > 0) removeItem(c.inv, it.id, took); });
      if (took > 0) A.tell(r.canon, `An administrator removed ${took > 1 ? took + 'x ' : ''}${it.name} from your pack.`);
      return [`Removed ${took}x ${it.name} from ${r.canon}${took < qty ? ` (they only had ${took})` : ''}.${r.online ? '' : ' [offline - saved]'}`];
    });
    def('clearinv', 'admin', 'clearinv <player>', 'Empty a pack', (actor, a) => {
      A.need(a, 1, 'clearinv <player>'); const r = A.editChar(a[0], (c) => { c.inv = c.inv.map(() => null); }); A.tell(r.canon, 'An administrator emptied your pack.'); return [`${r.canon}'s pack cleared.`];
    });
    def('resetpin', 'admin', 'resetpin <player>', 'Clear a forgotten storage PIN (they set a new one on next open)', (actor, a) => {
      A.need(a, 1, 'resetpin <player>'); const r = A.editChar(a[0], (c) => { if (c.storage) c.storage.pin = null; if (c.chest) c.chest = null; });
      g.pinLocks.delete(r.canon.toLowerCase()); A.tell(r.canon, 'An administrator reset your storage PIN.'); return [`${r.canon}: storage PIN cleared${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('commlog', 'admin', 'commlog [count]', 'Show recent community-chest deposits and withdrawals', (actor, a) => {
      const n = int(a[0] ?? '15', 1, 40, 'Count'); let rows = [];
      try { rows = fs.readFileSync(path.join(path.dirname(A.auditFile), 'community.log'), 'utf8').trim().split('\n').filter(Boolean).slice(-n); } catch { /* none yet */ }
      return rows.length ? rows.map((r) => { try { const e = JSON.parse(r); return `${e.t.slice(5, 16).replace('T', ' ')} ${e.who} ${e.dir === 'in' ? 'deposited' : 'took'} ${e.qty}x ${e.item}`; } catch { return r; } }) : ['Community chest log is empty.'];
    });
    def('slayerpoints', 'admin', 'slayerpoints <player> <points>', 'Set Slayer Points', (actor, a) => {
      A.need(a, 2, 'slayerpoints <player> <points>'); const v = int(a[1], 0, 1e6, 'Points');
      const r = A.editChar(a[0], (c) => { c.slayer = c.slayer || { task: null, points: 0, streak: 0, done: 0 }; c.slayer.points = v; }); return [`${r.canon}: Slayer Points set to ${v}${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('tcgcoins', 'admin', 'tcgcoins <player> <coins>', 'Give trading card coins (a minus takes them away)', (actor, a) => {
      A.need(a, 2, 'tcgcoins <player> <coins>'); const v = int(a[1], -1e7, 1e7, 'Coins'); let now = 0;
      const r = A.editChar(a[0], (c) => { g.tcgGift(c, v, null, 0); now = c.tcg.credits; }); if (r.online && v > 0) A.tell(r.canon, `You were given ${v} card coins!`);
      return [`${r.canon}: card coins now ${now}${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('tcgpack', 'admin', 'tcgpack <player> <pack> [count]', 'Give unopened card packs (items, armor, weapons, outfits, capes, pets, monsters, npcs)', (actor, a) => {
      A.need(a, 2, 'tcgpack <player> <pack> [count]'); const id = String(a[1]).toLowerCase().replace(/ pack$/, ''), pk = PACKS.find((x) => x.id === id || x.name.toLowerCase().startsWith(id));
      if (!pk) throw new AdminError(`Unknown pack '${a[1]}'. Packs: ${PACKS.map((x) => x.id).join(', ')}.`); const n = int(a[2] ?? '1', 1, 100, 'Count');
      const r = A.editChar(a[0], (c) => g.tcgGift(c, 0, pk.id, n)); if (r.online) A.tell(r.canon, `You were given ${n} ${pk.name}${n > 1 ? 's' : ''}! Open ${n > 1 ? 'them' : 'it'} in the Trading cards plugin.`);
      return [`${r.canon}: gave ${n} x ${pk.name}${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('canceltask', 'admin', 'canceltask <player>', 'Clear a Slayer task (free)', (actor, a) => {
      A.need(a, 1, 'canceltask <player>'); const r = A.editChar(a[0], (c) => { if (c.slayer) c.slayer.task = null; }); return [`${r.canon}: Slayer task cleared${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('clearequip', 'admin', 'clearequip <player>', 'Remove all worn gear (deleted, not returned)', (actor, a) => {
      A.need(a, 1, 'clearequip <player>'); const r = A.editChar(a[0], (c) => { c.equip = {}; }); A.tell(r.canon, 'An administrator removed your gear.'); return [`${r.canon}'s gear cleared.`];
    });

    // ----- world -----
    def('goto', 'mod', 'goto <player>', 'Teleport to a player', (actor, a) => {
      A.inGame(actor); A.need(a, 1, 'goto <player>'); const t = liveTarget(a[0]); moveTo(actor, t.x, t.y); return [`Teleported to ${t.name}.`];
    });
    def('bring', 'admin', 'bring <player>', 'Teleport a player to you', (actor, a) => {
      A.inGame(actor); A.need(a, 1, 'bring <player>'); const t = liveTarget(a[0]); moveTo(t, actor.x, actor.y); g.msg(t, 'An administrator summoned you.'); return [`Brought ${t.name} to you.`];
    });
    def('tele', 'admin', 'tele <player> <x> <y>', 'Teleport a player to a tile', (actor, a) => {
      A.need(a, 3, 'tele <player> <x> <y>'); const t = liveTarget(a[0]); moveTo(t, Number(a[1]), Number(a[2])); return [`${t.name} teleported to (${t.x}, ${t.y}).`];
    });
    def('quest', 'admin', 'quest <player> <done|reset> [quest]', 'Finish a quest (and the ones before it) or reset it (and the ones after it). Without a quest name: finish the next one / reset all. Live players only.', (actor, a) => {
      A.need(a, 2, 'quest <player> <done|reset> [quest]'); const t = liveTarget(a[0]), defs = g.questDefs(), key = (a[2] || '').toLowerCase().replace(/[^a-z]/g, '');
      const pick = a[2] ? defs.findIndex((d) => d.id.replace(/_/g, '') === key || d.name.toLowerCase().replace(/[^a-z]/g, '') === key) : -1;
      if (a[2] && pick < 0) throw new AdminError(`Unknown quest. Try: ${defs.map((d) => d.id).join(', ')}`);
      if (a[1] === 'done') {
        const to = a[2] ? pick : Math.max(0, defs.findIndex((d) => t.quests[d.id].state !== 2));
        for (const d of defs.slice(0, to + 1)) { const q = t.quests[d.id]; if (q.state === 2) continue; q.state = 2; q.at = new Date().toISOString(); for (const id of g.questNeeds(d)) q.met[id] = true; if (d.kind === 'story') g.storyReset(t, d, true); }
      } else if (a[1] === 'reset') { for (const d of defs.slice(Math.max(0, pick))) { const q = t.quests[d.id]; q.state = 0; q.met = {}; delete q.at; if (d.kind === 'story') g.storyReset(t, d, false); } } else throw new AdminError('Usage: /quest <player> <done|reset> [quest]');
      t.qp = g.questPoints(t.quests); g.touch(t); t.syncFull = true; return [`Quests ${a[1] === 'done' ? 'completed' : 'reset'} for ${t.name}${a[2] ? ' (' + defs[pick].name + ')' : ''}.`];
    });
    def('god', 'admin', 'god [player] [on|off]', 'God mode (nothing can hurt or kill): yourself, or a named player. Kept after they log out.', (actor, a) => {
      let who = null, want = null;
      for (const t of a) { const k = t.toLowerCase(); if (k === 'on' || k === 'off') want = k === 'on'; else if (!who) who = t; else throw new AdminError('Usage: /god [player] [on|off]'); }
      const canon = who ? A.account(who) : A.account(actor.name);
      const now = A.mod.isGod(canon), on = want === null ? !now : want;
      A.mod.setGod(canon, on);
      const p = A.live(canon); if (p) { p.god = on; if (on) { p.hp = g.maxHp(p); g.touch(p); g.msg(p, 'God mode is ON. Nothing can hurt you.'); } else g.msg(p, 'God mode is OFF.'); }
      return [`God mode ${on ? 'ON' : 'OFF'} for ${canon}${p ? '' : ' [offline - applies when they log in]'}.`];
    });
    def('addfame', 'admin', 'addfame <player> <fame>', "Add (or subtract with a minus) Adventurers' Guild Fame", (actor, a) => {
      A.need(a, 2, 'addfame <player> <fame>'); const v = int(a[1], -1e7, 1e7, 'Fame'); let after = 0;
      const r = A.editChar(a[0], (c) => { if (!c.adv) throw new AdminError(`${a[0]} has no guild record yet.`); c.adv.xp = Math.max(0, (c.adv.xp || 0) + v); after = c.adv.xp; if (c.id && g.rankRewards) g.rankRewards(c); c.syncFull = true; });
      return [`${r.canon}: Fame ${after}${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('resetjobs', 'admin', 'resetjobs <player>', "Give a player fresh daily, weekly and monthly guild jobs", (actor, a) => {
      A.need(a, 1, 'resetjobs <player>'); const r = A.editChar(a[0], (c) => { if (!c.adv) throw new AdminError(`${a[0]} has no guild record yet.`); c.adv.per = {}; c.syncFull = true; });
      return [`${r.canon}: guild jobs reset${r.online ? '' : ' [offline - saved]'}.`];
    });
    def('givepet', 'admin', 'givepet <player> <pet|all>', 'Give a skilling pet (or all of them)', (actor, a) => {
      A.need(a, 2, 'givepet <player> <pet|all>'); const defs = (d.config.pets && d.config.pets.defs) || []; const key = String(a[1]).toLowerCase();
      const ids = key === 'all' ? defs.map((x) => x.id) : defs.filter((x) => x.id === key).map((x) => x.id);
      if (!ids.length) throw new AdminError(`Unknown pet '${a[1]}'. Pets: ${defs.map((x) => x.id).join(', ')}.`);
      const r = A.editChar(a[0], (c) => { c.pets = [...new Set([...(Array.isArray(c.pets) ? c.pets : []), ...ids])]; if (!c.pet) c.pet = ids[0]; });
      return [`Gave ${r.canon} ${ids.length} pet(s).${r.online ? '' : ' [offline - saved]'}`];
    });
    def('spawn', 'admin', 'spawn <monster> [count]', 'Spawn temporary monsters at your position', (actor, a) => {
      A.need(a, 1, 'spawn <monster> [count]'); const id = String(a[0]).toLowerCase(); if (!d.monsters[id]) throw new AdminError(`Unknown monster '${a[0]}'. Monsters: ${Object.keys(d.monsters).join(', ')}.`);
      A.inGame(actor); const n = int(a[1] ?? '1', 1, 10, 'Count'); if (isSafe(actor.x, actor.y)) throw new AdminError("Monsters can't be spawned inside the town.");
      for (let i = 0; i < n; i++) g.spawnTemp(id, actor.x, actor.y); return [`Spawned ${n}x ${d.monsters[id].name}.`];
    });
    def('announce', 'admin', 'announce <text>', 'Broadcast a message to everyone', (actor, a, line) => {
      const text = line.replace(/^\S+\s*/, '').trim().slice(0, 140); if (!text) throw new AdminError('Usage: /announce <text>');
      g.event({ type: 'announce', text }); return ['Announcement sent.'];
    });
    def('audit', 'admin', 'audit [count]', 'Show the latest audit-log entries', (actor, a) => {
      const n = int(a[0] ?? '10', 1, 40, 'Count'); let rows = [];
      try { rows = fs.readFileSync(A.auditFile, 'utf8').trim().split('\n').filter(Boolean).slice(-n); } catch { /* none yet */ }
      return rows.length ? rows.map((r) => { try { const e = JSON.parse(r); return `${e.t.slice(5, 16).replace('T', ' ')} ${e.actor}[${e.role}] /${e.line} -> ${e.result}${e.note ? ' (' + e.note + ')' : ''}`; } catch { return r; } }) : ['Audit log is empty.'];
    });
    return C;
  }
}
