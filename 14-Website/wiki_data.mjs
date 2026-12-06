// Builds data/wiki.json: every item and monster with everything we know (stats, drops, shops, recipes, spawns, slayer...).
// Called from build.mjs with the loaded game data `d`, the built world `w` and the world module `W`.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export function buildWiki(d, w, W) {
  const cfg = d.config, I = d.items, M = d.monsters, N = d.nodes;
  const sellRate = cfg.shop.sellRate, rarity = cfg.rarity;
  const rarityOf = (v) => { let r = rarity[0].id; for (const x of rarity) if (v >= x.min) r = x.id; return r; };
  const npcs = cfg.npcs.map((n) => ({ id: n.id, name: n.name, role: n.role, x: n.x, y: n.y, sells: n.sells || [], buys: n.buys || [] }));
  const zones = (list) => { const c = {}; for (const e of list) { const z = W.zoneName(e.x, e.y); c[z] = (c[z] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]); };
  const spells = Object.values(d.spells), recipes = Object.values(d.recipes), crops = Object.values(d.crops), nodes = Object.values(N);
  const slayerBy = Object.fromEntries(d.slayer.tasks.map((t) => [t.monster, t]));
  const mons = Object.values(M);
  // drop tables: overall chance of every item = table chance x category share x item share
  const tableOf = (m) => { const T = m.table; if (!T) return null; const cw = T.cats.reduce((a, c) => a + c.weight, 0);
    return { chance: T.chance, cats: T.cats.map((c) => { const iw = c.items.reduce((a, e) => a + e.weight, 0), share = c.weight / cw; return { cat: c.cat, share, chance: T.chance * share, items: c.items.map((e) => ({ item: e.item, name: I[e.item] ? I[e.item].name : e.item, value: I[e.item] ? I[e.item].value : 0, min: e.min, max: e.max, inCat: e.weight / iw, chance: T.chance * share * (e.weight / iw) })) }; }) }; };
  const tbls = {}; for (const m of mons) tbls[m.id] = tableOf(m);
  const nodeSpawns = {}; for (const n of w.nodes) (nodeSpawns[n.def] ||= []).push(n);
  const monSpawns = {}; for (const m of w.monsterSpawns) (monSpawns[m.def] ||= []).push(m);
  const floorsOf = {}; (d.layers ? d.layers.floors : []).forEach((f, i) => f.roster.forEach(([id, n]) => (floorsOf[id] ||= []).push([i + 1, n])));
  const items = Object.values(I).map((it) => {
    const o = { ...it, rarity: rarityOf(it.value), shopBuyBack: Math.max(1, Math.floor(it.value * sellRate)), alch: Math.max(1, Math.floor(it.value * cfg.alchemy.payRate)), guildPay: Math.max(1, Math.floor(it.value * cfg.shop.guildSellRate)) };
    o.droppedBy = mons.map((m) => { const l = m.loot.find((q) => q.item === it.id); if (l) return { id: m.id, name: m.name, level: m.level, min: l.min, max: l.max, chance: l.chance }; const T = tbls[m.id]; if (!T) return null; for (const c of T.cats) { const e = c.items.find((q) => q.item === it.id); if (e) return { id: m.id, name: m.name, level: m.level, min: e.min, max: e.max, chance: e.chance, table: c.cat }; } return null; }).filter(Boolean).sort((a, b) => a.level - b.level);
    o.soldBy = npcs.filter((n) => n.sells.includes(it.id)).map((n) => n.name); o.boughtBy = npcs.filter((n) => n.buys.includes(it.id)).map((n) => n.name);
    o.gatheredFrom = nodes.filter((n) => n.yield === it.id).map((n) => ({ id: n.id, name: n.name, skill: n.skill, level: n.reqLevel, xp: n.xp, tool: n.tool, count: (nodeSpawns[n.id] || []).length }));
    o.madeBy = recipes.filter((r) => r.output === it.id).map((r) => ({ name: r.name, station: r.station, skill: r.skill, level: r.reqLevel, xp: r.xp, tool: r.tool, qty: r.qty, inputs: r.inputs, req2: r.req2, xp2: r.xp2 }));
    o.usedIn = recipes.filter((r) => r.inputs && r.inputs[it.id]).map((r) => ({ name: r.name, skill: r.skill, level: r.reqLevel, output: r.output, qty: r.inputs[it.id] }));
    o.grownFrom = crops.filter((c) => c.produce === it.id).map((c) => ({ name: c.name, seed: c.seed, level: c.reqLevel, growSeconds: c.growSeconds, harvestXp: c.harvestXp, yieldMin: c.yieldMin, yieldMax: c.yieldMax }));
    o.seedOf = crops.filter((c) => c.seed === it.id).map((c) => ({ name: c.name, produce: c.produce, level: c.reqLevel, growSeconds: c.growSeconds }));
    if (it.rune) o.usedBySpells = spells.filter((s) => s.runes && s.runes[it.rune]).map((s) => ({ name: s.name, type: s.type, level: s.level, qty: s.runes[it.rune] }));
    if (it.infinite) o.freeRunes = it.infinite;
    o.altar = cfg.altars.filter((a) => a.rune === it.id).map((a) => ({ name: a.name, level: a.reqLevel, xp: a.xp }));
    o.enchantedFrom = Object.values(I).filter((q) => q.enchantsTo === it.id).map((q) => q.name);
    o.enchantsToName = it.enchantsTo && I[it.enchantsTo] ? I[it.enchantsTo].name : undefined;
    return o;
  });
  const monsters = mons.map((m) => {
    const spawns = monSpawns[m.id] || [], t = slayerBy[m.id];
    const avgGold = m.loot.filter((l) => l.item === 'gold').reduce((a, l) => a + (l.min + l.max) / 2 * l.chance, 0);
    const avgLoot = m.loot.reduce((a, l) => a + ((l.min + l.max) / 2) * l.chance * (I[l.item] ? I[l.item].value : 0), 0) + (tbls[m.id] ? tbls[m.id].cats.reduce((a, c) => a + c.items.reduce((b, e) => b + (e.min + e.max) / 2 * e.chance * e.value, 0), 0) : 0);
    return { ...m, spawnCount: spawns.length, zones: zones(spawns), floors: floorsOf[m.id] || [], boss: /warden|king/.test(m.id),
      slayer: t ? { min: t.min, max: t.max, minCombat: t.minCombat, points: t.points, goldPerKill: t.goldPerKill, xpPerKill: t.xpPerKill } : null,
      avgGold: Math.round(avgGold * 10) / 10, avgLootValue: Math.round(avgLoot * 10) / 10,
      table: tbls[m.id],
      loot: m.loot.map((l) => ({ ...l, name: I[l.item] ? I[l.item].name : l.item, value: I[l.item] ? I[l.item].value : 0 })) };
  });
  // NPCs: the game's helpers + the shopkeeper, merged with the long lore in 06-Game_Data/lore_npcs.json
  const lp = join(dirname(fileURLToPath(import.meta.url)), '..', '06-Game_Data', 'lore_npcs.json'); const lore = existsSync(lp) ? JSON.parse(readFileSync(lp, 'utf8')) : { order: [], npcs: {} };
  const rawNpcs = [...cfg.npcs, { id: 'shop', name: cfg.shop.npcName, role: 'shop', x: cfg.shop.x, y: cfg.shop.y, race: 'human', greeting: 'Welcome to the Hollowmere General Store, love. I buy almost anything.', look: { skin: 15780000, hair: 12632256, shirt: 3115578, pants: 4144959, hat: 3115578, scale: 1 }, sells: [], buys: [], isShop: true }];
  const npcList = rawNpcs.map((n) => ({ id: n.id, name: n.name, role: n.role, race: n.race || n.role, x: n.x, y: n.y, zone: W.zoneName(n.x, n.y), greeting: n.greeting, look: n.look,
    sells: n.sells || [], buys: n.buys || [], tools: n.storesTools || [], teaches: (d.guides[n.id] ? d.guides[n.id].chapters.map((c) => c.title) : []), isShop: !!n.isShop, lore: lore.npcs[n.id] || null }))
    .sort((a, b) => (lore.order.indexOf(a.id) + 99) % 99 - (lore.order.indexOf(b.id) + 99) % 99);
  const pets = ((cfg.pets && cfg.pets.defs) || []).map((x) => ({ id: x.id, name: x.name, xp: x.xp || (cfg.pets && cfg.pets.xpPerChance), skill: x.skill, skillName: d.skills[x.skill] ? d.skills[x.skill].name : x.skill })); const monsterPets = ((cfg.pets && cfg.pets.monsterDefs) || []).map((x) => ({ id: x.id, name: x.name, monster: x.monster, monsterName: M[x.monster] ? M[x.monster].name : x.monster, level: M[x.monster] ? M[x.monster].level : 0, chance: x.chance }));
  const byId = Object.fromEntries(cfg.npcs.map((n) => [n.id, n.name]));
  const quests = Object.values(cfg.quests).map((q, i, all) => ({ id: q.id, name: q.name, giver: q.giver, difficulty: q.difficulty, length: q.length, task: q.task, requires: q.requires ? all.find((x) => x.id === q.requires).name : null, reward: q.reward.replace('{gold}', q.gold).replace('{points}', q.points), listTitle: q.listTitle, steps: q.kind === 'story' ? q.stages.map((x) => ({ text: x.text, npc: x.id })) : q.kind === 'bring' ? q.steps.map((x) => ({ text: x.text, npc: byId[x.npc] })) : q.npcs.map((id) => ({ text: 'Meet ' + byId[id], npc: byId[id] })) }));
  return { competition: cfg.competition, quests, pets, monsterPets, npcs: npcList, rarity, sellRate, skills: Object.values(d.skills).map((s) => ({ id: s.id, name: s.name })), items, monsters };
}
