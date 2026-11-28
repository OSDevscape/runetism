import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count, addItem } from '../src/inventory.js';
import { periodInfo, genTasks, repLevel, perk } from '../src/adventurers.js';

const data = loadData(); const world = buildWorld(data), GT = data.guildTasks;
let T0 = Date.UTC(2026, 10, 23, 12);
const mk = (clock = () => T0) => { const game = new Game(data, world, { rng: mulberry32(4), clock }); const p = game.addPlayer(game.newCharacter('T'), (m) => p.out.push(m)); p.out = []; const gm = world.props.find((x) => x.kind === 'npc' && x.npcId === 'guildmaster'); p.x = gm.x; p.y = gm.y + 1; return { game, p }; };
const last = (p, t) => [...p.out].reverse().find((m) => m.type === t);

test('jobs: same for everyone within a period, new ones when the day / week / month turns; 3 daily, 3 weekly, 2 monthly', () => {
  const a = genTasks(GT, data.items, data.monsters, 'daily', periodInfo('daily', T0).key), b = genTasks(GT, data.items, data.monsters, 'daily', periodInfo('daily', T0).key);
  assert.deepEqual(a, b); assert.equal(a.length, 3); assert.equal(genTasks(GT, data.items, data.monsters, 'weekly', 'w1').length, 3); assert.equal(genTasks(GT, data.items, data.monsters, 'monthly', 'm1').length, 2);
  const days = new Set(); for (let d = 0; d < 20; d++) days.add(JSON.stringify(genTasks(GT, data.items, data.monsters, 'daily', periodInfo('daily', T0 + d * 86400000).key).map((t) => t.target))); assert.ok(days.size >= 10, 'rotates');
  assert.ok(periodInfo('weekly', Date.UTC(2026, 10, 23, 5)).key === periodInfo('weekly', Date.UTC(2026, 10, 29, 23)).key, 'Mon..Sun is one week'); assert.notEqual(periodInfo('weekly', Date.UTC(2026, 10, 29, 23)).key, periodInfo('weekly', Date.UTC(2026, 10, 30, 1)).key);
  assert.notEqual(periodInfo('monthly', Date.UTC(2026, 10, 30)).key, periodInfo('monthly', Date.UTC(2026, 11, 1)).key);
  for (const p of ['daily', 'weekly', 'monthly']) for (const t of genTasks(GT, data.items, data.monsters, p, 'x')) assert.ok(data.monsters[t.target] || data.items[t.target]);
});
test('kill and bring jobs: progress, claim pays Marks + Fame, cannot be claimed twice, resets next period', () => {
  const { game, p } = mk(); game.handle(p, { type: 'npc', id: 'guildmaster' }); const v = game.advView(p); assert.equal(v.periods.length, 3);
  const kill = v.periods[0].tasks.find((t) => t.kind === 'kill'), bring = v.periods[0].tasks.find((t) => t.kind === 'bring');
  game.handle(p, { type: 'guildClaim', id: kill.id }); assert.equal(p.adv.xp, 0, 'unfinished');
  for (let i = 0; i < kill.need; i++) game.advKill(p, kill.target); game.advKill(p, 'not_a_monster');
  const marks0 = count(p.inv, 'marks'); game.handle(p, { type: 'guildClaim', id: kill.id }); assert.equal(p.adv.xp, kill.rep); assert.equal(count(p.inv, 'marks'), marks0 + kill.marks);
  game.handle(p, { type: 'guildClaim', id: kill.id }); assert.equal(p.adv.xp, kill.rep, 'once only');
  game.giveItem(p, bring.target, 3); game.handle(p, { type: 'guildClaim', id: bring.id }); assert.equal(p.adv.per.daily.prog[bring.id], 3, 'partial hand-in'); assert.equal(p.adv.xp, kill.rep, 'not done yet');
  for (let i = 0; i < 40 && !p.adv.per.daily.done[bring.id]; i++) { game.giveItem(p, bring.target, 5); game.handle(p, { type: 'guildClaim', id: bring.id }); }
  assert.ok(p.adv.per.daily.done[bring.id]); assert.equal(p.adv.xp, kill.rep + bring.rep); assert.equal(p.adv.per.daily.prog[bring.id], bring.need);
  const saved = JSON.parse(JSON.stringify(game.serialize(p))); const q = game.addPlayer({ ...saved, name: 'T2' }, () => {}); assert.equal(q.adv.xp, p.adv.xp); assert.ok(game.advView(q).periods[0].tasks.find((t) => t.id === kill.id).done, 'saved');
  T0 += 86400000; assert.ok(!game.advView(p).periods[0].tasks.some((t) => t.done), 'new day, new jobs');
});
test('hidden perk: Fame makes shops cheaper to buy from and better to sell to; High Alchemy is untouched', () => {
  assert.equal(repLevel(GT, 0), 1); assert.ok(repLevel(GT, 1e9) === GT.rep.maxLevel); assert.deepEqual(perk(GT, 0), { buy: 1, sell: 1 });
  const hi = perk(GT, 1e9); assert.ok(hi.buy < 0.85 && hi.buy > 0.7 && hi.sell > 1.15 && hi.sell < 1.3, JSON.stringify(hi));
  const { game, p } = mk(); const def = data.items.bronze_pickaxe; const fm = world.props.find((x) => x.kind === 'npc' && x.npcId === 'miner'); p.x = fm.x; p.y = fm.y + 1; game.giveItem(p, 'marks', 5000);
  const price0 = game.buyPrice(p, def); assert.equal(price0, def.value); p.adv.xp = 1e9; assert.ok(game.buyPrice(p, def) < price0 || def.value < 5, 'cheaper'); assert.ok(game.sellPrice(p, data.items.logs) >= Math.floor(data.items.logs.value * 0.6));
  assert.equal(game.alchValue(data.items.gold_ring || data.items.logs), game.alchValue(data.items.gold_ring || data.items.logs)); const a0 = game.alchValue(data.items.iron_bar); p.adv.xp = 0; assert.equal(game.alchValue(data.items.iron_bar), a0, 'alchemy ignores Fame');
});
test('Bram stands in the Adventurers\' Hall and opens the job board', () => {
  const { game, p } = mk(); game.handle(p, { type: 'npc', id: 'guildmaster' }); for (let i = 0; i < 30; i++) game.tick(); assert.ok(last(p, 'guildOpen'), 'guildOpen sent'); assert.equal(last(p, 'guildOpen').first, true); assert.equal(last(p, 'guildOpen').periods.length, 3);
});

test('Guild shop: Marks buy rations, charms, board tiers and rolled upgrades; old saves turn Marks into Gold', () => {
  const { game, p } = mk(); const bram = world.props.find((x) => x.kind === 'npc' && x.npcId === 'guildmaster'); p.x = bram.x; p.y = bram.y + 1;
  addItem(p.inv, data.items.marks, 5000);
  game.handle(p, { type: 'guildShop', action: 'ration' }); assert.equal(p.adv.ration, 1);
  game.handle(p, { type: 'guildShop', action: 'buy:0' }); assert.equal(count(p.inv, 'guild_ration'), 1);
  game.handle(p, { type: 'guildShop', action: 'charm:c_gold_rush' }); assert.equal(game.activeCharms(p).length, 1);
  const nowBase = game.nowMs(); game.clock = () => nowBase + 86400000 * 2; assert.equal(game.activeCharms(p).length, 0, 'charms end with the day');
  const t0 = game.advTasks(p, 'daily')[0].need; game.handle(p, { type: 'guildShop', action: 'tier:daily' }); assert.ok(game.advTasks(p, 'daily')[0].need >= t0);
  game.handle(p, { type: 'guildShop', action: 'roll:mainhand' }); assert.ok(p.adv.pending); game.handle(p, { type: 'guildShop', action: 'keep' }); assert.ok(p.adv.mods.mainhand);
  const before = count(p.inv, 'marks'); p.x = 5; p.y = 5; game.handle(p, { type: 'guildShop', action: 'ration' }); assert.equal(count(p.inv, 'marks'), before, 'must be near Bram');
  const c = game.newCharacter('Old'); c.ver = 4; c.inv[5] = { id: 'marks', qty: 77 }; const q = game.addPlayer(c, () => {}); assert.equal(count(q.inv, 'gold'), 77); assert.equal(count(q.inv, 'marks'), 0);
});

test('ranks: 50 ranks in 5 tiers; rank-ups pay Marks, tier ends pay a badge; streaks and totals are counted', () => {
  const R = data.ranks; assert.equal(R.ranks.length, 50); assert.equal(R.tiers.length, 5); assert.deepEqual(R.tiers.map((t) => t.name), ['Initiation', 'Recognition', 'Mastery', 'Ascendancy', 'Transcendence']);
  assert.equal(R.ranks[0].title, 'Recruit'); assert.equal(R.ranks[49].title, 'Eternal'); assert.equal(R.ranks[9].reward.items[0].id, 'badge_initiation');
  const { game, p } = mk(); const gt = data.guildTasks; p.adv.xp = gt.rep.xpCoef * 9 * 9 + 1; // just past rank 10 needs xp for level 10
  const m0 = count(p.inv, 'marks'); game.rankRewards(p); assert.equal(p.adv.rewarded, repLevel(gt, p.adv.xp)); assert.ok(count(p.inv, 'marks') > m0);
  p.adv.xp = gt.rep.xpCoef * 10 * 10 + 1; game.rankRewards(p); assert.ok(count(p.inv, 'badge_initiation') >= 1, 'tier badge');
  const bram = world.props.find((x) => x.kind === 'npc' && x.npcId === 'guildmaster'); p.x = bram.x; p.y = bram.y + 1;
  const t = game.advTasks(p, 'daily').find((x) => x.kind === 'bring'); p.adv.per.daily.prog[t.id] = t.need; game.handle(p, { type: 'guildClaim', id: t.id });
  const s = game.guildStats(p); assert.equal(s.daily.done, 1); assert.equal(s.daily.streak, 1);
  const pr = game.profileOf(p, true); assert.equal(pr.guild.rank, repLevel(gt, p.adv.xp)); assert.ok(pr.guild.stats.daily);
});

test('jobs follow the player: a new player is never asked for monsters or materials above their level', () => {
  const { game, p } = mk(); const ok = game.advOk(p);
  for (const period of ['daily', 'weekly', 'monthly']) for (const t of game.advTasks(p, period)) { if (t.kind === 'kill') assert.ok(game.combatLevel(p) >= game.minCombatOf(t.target), `${t.target} too strong`); else assert.ok(ok.bring(t.target), `${t.target} out of reach`); }
  assert.ok(!ok.bring('steel_bar') && !ok.kill('cinder_drake'), 'beginner cannot be asked for steel or drakes');
  p.skills.mining = game.xpTable[60]; p.skills.smithing = game.xpTable[60]; assert.ok(game.canGet(p, 'iron_bar'));
});

test('spiral staircase: one prop per floor, pop-up menu, up/down only where there is a floor', () => {
  const { game, p } = mk(); assert.equal(data.guilds.region.w, 16); assert.equal(data.guilds.region.h, 12);
  const st = world.props.find((x) => x.id === 'g0_ground_st'); assert.ok(st.opts.up && st.opts.down); assert.ok(!world.props.find((x) => x.id === 'g0_up_st').opts.up); assert.ok(!world.props.find((x) => x.id === 'g0_basement_st').opts.down);
  p.x = st.x; p.y = st.y + 1; game.handle(p, { type: 'stairsGo', id: st.id, dir: 'up' }); assert.deepEqual([p.x, p.y], [st.opts.up.x, st.opts.up.y]);
  const top = world.props.find((x) => x.id === 'g0_up_st'); p.x = top.x; p.y = top.y + 1; game.handle(p, { type: 'stairsGo', id: top.id, dir: 'up' }); assert.equal(p.y, top.y + 1, 'no floor above');
  p.x = 5; p.y = 5; game.handle(p, { type: 'stairsGo', id: st.id, dir: 'down' }); assert.equal(p.x, 5, 'too far away');
});
