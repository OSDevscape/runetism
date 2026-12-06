import fs from 'node:fs';
import { withNotes } from './notes.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DATA_DIR = path.resolve(HERE, '../../../06-Game_Data');

const readJson = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));

// Loads and cross-validates all game data. Throws with a list of problems if references are broken.
export function loadData(dir = DEFAULT_DATA_DIR) {
  const config = readJson(dir, 'config.json');
  const skills = byId(readJson(dir, 'skills.json'));
  const items = byId(readJson(dir, 'items.json'));
  const monsters = byId(readJson(dir, 'monsters.json'));
  const res = readJson(dir, 'resources.json');
  const nodes = byId(res.nodes);
  const stations = byId(res.stations);
  const recipes = byId(readJson(dir, 'recipes.json'));
  const crops = byId(readJson(dir, 'crops.json'));
  const slayer = readJson(dir, 'slayer.json');
  const slayerShop = readJson(dir, 'slayer_shop.json');
  const guildShop = readJson(dir, 'guild_shop.json');
  const achievements = readJson(dir, 'achievements.json');
  const guides = readJson(dir, 'guides.json');
  const appearance = readJson(dir, 'appearance.json');
  const spells = byId(readJson(dir, 'spells.json'));

  const errors = [];
  for (const a of achievements) if (a.check.skill && a.check.skill !== 'any' && !skills[a.check.skill]) errors.push(`achievement ${a.id}: unknown skill '${a.check.skill}'`);
  for (const a of achievements) if (a.check.monster && !monsters[a.check.monster]) errors.push(`achievement ${a.id}: unknown monster '${a.check.monster}'`);
  // slayer shop: every rarity must be able to roll for every kind of slot, on both lists
  { const U = slayerShop.upgrades, rar = new Set(U.rarities.map((r) => r.id)), cats = new Set(Object.values(slayerShop.slots));
    for (const [list, name] of [[U.buffs, 'buffs'], [U.debuffs, 'debuffs']]) {
      const ids = new Set();
      for (const m of list) { if (!rar.has(m.rarity)) errors.push(`slayer_shop ${name}: ${m.id} bad rarity`); if (ids.has(m.id)) errors.push(`slayer_shop: duplicate ${m.id}`); ids.add(m.id); }
      for (const r of rar) for (const c of cats) if (!list.some((m) => m.rarity === r && m.cats.includes(c))) errors.push(`slayer_shop ${name}: no ${r} mod for ${c}`);
    } }
  { const U = guildShop.upgrades, rar = new Set(U.rarities.map((r) => r.id)), cats = new Set(Object.values(guildShop.slots)), seen = new Set();
    for (const [list, name] of [[U.buffs, 'buffs'], [U.debuffs, 'debuffs']]) {
      for (const m of list) { if (!rar.has(m.rarity)) errors.push(`guild_shop ${name}: ${m.id} bad rarity`); if (seen.has(m.id)) errors.push(`guild_shop: duplicate ${m.id}`); seen.add(m.id); }
      for (const r of rar) for (const c of cats) if (!list.some((m) => m.rarity === r && m.cats.includes(c))) errors.push(`guild_shop ${name}: no ${r} mod for ${c}`);
    } }
  const needItem = (id, where) => { if (!items[id]) errors.push(`${where}: unknown item '${id}'`); };
  const needSkill = (id, where) => { if (!skills[id]) errors.push(`${where}: unknown skill '${id}'`); };
  config.startKit.forEach((i) => needItem(i, 'startKit'));
  config.shop.stock.forEach((i) => needItem(i, 'shop.stock'));
  for (const it of Object.values(items)) if (it.reqSkill) needSkill(it.reqSkill, `item ${it.id}`);
  for (const it of Object.values(items)) if (it.bury !== undefined && !(it.bury > 0)) errors.push(`item ${it.id}: bury must be a positive XP amount`);
  for (const m of Object.values(monsters)) for (const l of m.loot) needItem(l.item, `monster ${m.id}`);
  for (const m of Object.values(monsters)) if (m.table) { if (!(m.table.chance > 0 && m.table.chance <= 1)) errors.push(`monster ${m.id}: table chance`); for (const c of m.table.cats) { if (!(c.weight > 0) || !c.items.length) errors.push(`monster ${m.id}: table category ${c.cat}`); for (const e of c.items) { needItem(e.item, `monster ${m.id} table`); if (!(e.weight > 0) || e.min < 1 || e.max < e.min) errors.push(`monster ${m.id}: table item ${e.item}`); } } }
  for (const n of Object.values(nodes)) { needItem(n.yield, `node ${n.id}`); needSkill(n.skill, `node ${n.id}`); }
  for (const r of Object.values(recipes)) {
    needSkill(r.skill, `recipe ${r.id}`); needItem(r.output, `recipe ${r.id}`);
    Object.keys(r.inputs).forEach((i) => needItem(i, `recipe ${r.id}`));
    if (!stations[r.station]) errors.push(`recipe ${r.id}: unknown station '${r.station}'`);
    if (r.req2) needSkill(r.req2.skill, `recipe ${r.id}`); if (r.xp2) Object.keys(r.xp2).forEach((k) => needSkill(k, `recipe ${r.id}`));
    if (r.tool && !Object.values(items).some((i) => i.tool === r.tool)) errors.push(`recipe ${r.id}: no item provides tool '${r.tool}'`);
  }
  for (const cr of Object.values(crops)) { needItem(cr.seed, `crop ${cr.id}`); needItem(cr.produce, `crop ${cr.id}`); }
  for (const it of Object.values(items)) if (it.burn && !items[it.id]) errors.push(`item ${it.id}: bad burn`);
  for (const n of config.npcs) {
    if (n.role === 'supply') { for (const k of ['sells', 'buys', 'stores', 'storesTools']) (n[k] || []).forEach((i) => needItem(i, `npc ${n.id}.${k}`)); for (const i of n.sells) if (!n.buys.includes(i)) errors.push(`npc ${n.id}: sells ${i} but does not buy it back`); }
  }
  for (const t of slayer.tasks) if (!monsters[t.monster]) errors.push(`slayer task: unknown monster '${t.monster}'`);
  for (const r of slayer.rewards) needItem(r.id, 'slayer reward');
  for (const r of guildShop.rewards) needItem(r.id, 'guild shop reward');
  for (const sp of Object.values(spells)) {
    needSkill('magic', `spell ${sp.id}`); Object.keys(sp.runes).forEach((r) => { needItem(r + '_rune', `spell ${sp.id}`); });
    if (sp.type === 'enchant') { needItem(sp.gem, `spell ${sp.id}`); } else if (sp.type === 'charge') { if (!sp.element) errors.push(`spell ${sp.id}: charge needs an element`); } else if (sp.type === 'alch') { if (!(config.alchemy && config.alchemy.payRate > 0)) errors.push('config.alchemy.payRate is missing'); } else if (!(sp.max > 0)) errors.push(`spell ${sp.id}: needs max hit`);
  }
  for (const it of Object.values(items)) {
    if (it.enchantsTo) needItem(it.enchantsTo, `item ${it.id}.enchantsTo`);
    if (it.rune && !items[it.rune + '_rune']) errors.push(`item ${it.id}: bad rune`);
  }
  for (const a of config.altars || []) { needItem(a.rune, `altar ${a.id}`); if (!a.floor || a.floor.length !== 1 || !Number.isInteger(a.col)) errors.push(`altar ${a.id}: needs a one-letter floor and a colour number`); }
  for (const pt of (config.pets && config.pets.defs) || []) { if (!skills[pt.skill]) throw new Error(`pet ${pt.id}: unknown skill ${pt.skill}`); }
  for (const c of config.combos || []) { needItem(c.id + '_rune', `combo ${c.id}`); for (const x of c.altars) if (!(config.altars || []).some((a) => a.id === x)) throw new Error(`combo ${c.id}: unknown altar ${x}`); }
  for (const n of config.npcs) if (!guides[n.id] || !guides[n.id].chapters.length) errors.push(`npc ${n.id}: no guide`);
  for (const [nid, gd] of Object.entries(guides)) {
    if (!config.npcs.some((n) => n.id === nid)) errors.push(`guide for unknown npc '${nid}'`);
    for (const ch of gd.chapters) { needItem(ch.icon, `guide ${nid}.${ch.id}.icon`); for (const pg of ch.pages) for (const m of pg.matchAll(/\[(\w+)\]/g)) needItem(m[1], `guide ${nid}.${ch.id} icon`); }
  }
  if (config.farming.startPlots > config.farming.maxPlots) errors.push('farming: startPlots > maxPlots');
  { const qs = Object.values(config.quests), seen = new Set();
    for (const q of qs) {
      if (q.kind === 'story') {
        if (!config.npcs.some((n) => n.id === q.giverNpc)) errors.push(`quests: ${q.id} unknown giver ${q.giverNpc}`);
        for (const st of q.stages) {
          if (st.npc && !config.npcs.some((n) => n.id === st.npc)) errors.push(`quests: ${q.id}/${st.id} unknown npc ${st.npc}`);
          for (const it of [st.item, st.grant]) if (it && !items[it]) errors.push(`quests: ${q.id}/${st.id} unknown item ${it}`);
          for (const m of st.monsters || []) if (!monsters[m]) errors.push(`quests: ${q.id}/${st.id} unknown monster ${m}`);
          if (st.type === 'find' && !st.spot) errors.push(`quests: ${q.id}/${st.id} needs a spot`);
        }
        for (const [id] of q.items || []) if (!items[id]) errors.push(`quests: ${q.id} unknown reward ${id}`);
        seen.add(q.id); if (q.requires && !seen.has(q.requires)) errors.push(`quests: ${q.id} needs ${q.requires} first`); continue;
      }
      for (const id of q.kind === 'bring' ? q.steps.map((x) => x.npc) : q.npcs) if (!config.npcs.some((n) => n.id === id)) errors.push(`quests: unknown npc ${id}`);
      if (q.kind === 'bring') for (const st of q.steps) { if (st.item && !items[st.item]) errors.push(`quests: unknown item ${st.item}`); if (st.skill && !skills[st.skill]) errors.push(`quests: unknown skill ${st.skill}`); if (!st.item && !st.skill) errors.push(`quests: step for ${st.npc} needs an item or a skill`); }
      if (q.requires && !seen.has(q.requires)) errors.push(`quests: ${q.id} needs ${q.requires} first, which must come earlier in the list`);
      seen.add(q.id);
    } }
  if (config.storage.bags * config.storage.bagSlots !== config.storage.baseSlots) errors.push('storage: bags x bagSlots must equal baseSlots');
  if (config.storage.baseSlots > config.storage.maxSlots) errors.push('storage: baseSlots > maxSlots');
  let ranks = null; try { ranks = readJson(dir, 'ranks.json'); } catch { ranks = null; }
  if (ranks) for (const r of ranks.ranks) for (const it of (r.reward.items || [])) if (!items[it.id]) errors.push(`ranks: rank ${r.n} gives unknown item '${it.id}'`);
  if (errors.length) throw new Error('Game data invalid:\n' + errors.join('\n'));
  let regions = null; try { regions = readJson(dir, 'regions.json'); } catch { regions = null; }
  if (regions) { for (const r of regions.regions) { for (const [id] of [...(r.nodes || []), ...(r.trees || []), ...(r.fish || [])]) if (!nodes[id]) errors.push(`region ${r.id}: unknown node '${id}'`); for (const [id] of r.monsters || []) if (!monsters[id]) errors.push(`region ${r.id}: unknown monster '${id}'`); } }
  let layers = null; try { layers = readJson(dir, 'layers.json'); } catch { layers = null; }
  if (layers) for (const [i, f] of layers.floors.entries()) for (const [id, n] of f.roster) { if (!monsters[id]) errors.push(`layers floor ${i + 1}: unknown monster '${id}'`); if (!(n > 0)) errors.push(`layers floor ${i + 1}: bad count for '${id}'`); }
  if (errors.length) throw new Error('Game data invalid:\n' + errors.join('\n'));
  let guilds = null; try { guilds = readJson(dir, 'guilds.json'); } catch { guilds = null; }
  let guildTasks = null; try { guildTasks = readJson(dir, 'guild_tasks.json'); } catch { guildTasks = null; }
  // Tools are equipped like weapons: they go in the main hand.
  for (const it of Object.values(items)) if (it.tool && !it.slot) it.slot = 'mainhand';
  return { ranks, guildTasks, guilds, regions, layers, config, skills, items: withNotes(items), monsters, nodes, stations, recipes, crops, slayer, slayerShop, guildShop, achievements, spells, guides, appearance };
}
