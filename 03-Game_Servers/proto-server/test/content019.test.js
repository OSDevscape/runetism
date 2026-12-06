import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32, FLOOR_MONSTERS } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData();
const world = buildWorld(data);
const maxGap = (levels) => { const a = [...new Set(levels)].sort((x, y) => x - y); let g = 0; for (let i = 1; i < a.length; i++) g = Math.max(g, a[i] - a[i - 1]); return g; };

test('0.19: no big level gaps in rocks, trees, monsters, spells, crops, gear', () => {
  const nodes = Object.values(data.nodes);
  const rocks = nodes.filter((n) => n.skill === 'mining' && n.id !== 'essence_rock' && !n.yield.startsWith('uncut_') );
  assert.ok(maxGap(rocks.map((n) => n.reqLevel)) <= 14, 'ore rocks: no gap over 14 levels');
  assert.ok(Math.max(...rocks.map((n) => n.reqLevel)) >= 90);
  const gems = nodes.filter((n) => n.yield.startsWith('uncut_')); assert.equal(gems.length, 9); assert.ok(maxGap(gems.map((n) => n.reqLevel)) <= 10);
  const trees = nodes.filter((n) => n.skill === 'woodcutting'); assert.ok(maxGap(trees.map((n) => n.reqLevel)) <= 15); assert.equal(Math.max(...trees.map((n) => n.reqLevel)), 90);
  const ms = Object.values(data.monsters).map((m) => m.level); assert.ok(maxGap(ms) <= 8, 'monster gap ' + maxGap(ms)); assert.ok(Math.max(...ms) === 99);
  const sp = Object.values(data.spells).filter((s) => s.type === 'combat'); assert.ok(maxGap(sp.map((s) => s.level)) <= 8, 'spell gap'); assert.ok(Math.max(...sp.map((s) => s.level)) >= 95);
  const cr = Object.values(data.crops).map((c) => c.reqLevel); assert.ok(maxGap(cr) <= 10); assert.ok(Math.max(...cr) >= 90);
  for (const slot of ['mainhand', 'body', 'head', 'legs', 'offhand']) for (const skill of ['blade', 'guard']) {
    const lv = Object.values(data.items).filter((i) => i.slot === slot && i.reqSkill === skill).map((i) => i.reqLevel); if (lv.length) assert.ok(maxGap(lv) <= 10, `${slot}/${skill}`);
  }
  assert.ok(maxGap(Object.values(data.items).filter((i) => i.ranged).map((i) => i.reqLevel)) <= 15, 'bows');
});

test('0.19: every spell rune, recipe part, loot drop and shop item exists; spell runes are real rune items', () => {
  for (const s of Object.values(data.spells)) for (const r of Object.keys(s.runes)) assert.ok(data.items[r + '_rune'], `${s.id} rune ${r}`);
  for (const [id, c] of Object.entries(data.config.combos.map((c) => [c.id, c]).reduce((o, [k, v]) => ({ ...o, [k]: v }), {}))) { assert.equal(c.altars.length, 2); assert.ok(data.items[id + '_rune']); }
  const spawned = new Set([...FLOOR_MONSTERS.flat().map(([d]) => d), ...world.monsterSpawns.map((m) => m.def)]);
  for (const id of Object.keys(data.monsters)) assert.ok(spawned.has(id), `${id} is placed in the world`);
  const nodeIds = new Set(world.nodes.map((n) => n.def)); for (const n of Object.values(data.nodes)) assert.ok(nodeIds.has(n.id), `${n.id} is placed`);
  // every item can be obtained: made by a recipe, dropped, gathered, sold, a crop, or in the start kit
  const got = new Set([...Object.values(data.recipes).map((r) => r.output), ...Object.values(data.nodes).map((n) => n.yield), ...Object.values(data.monsters).flatMap((m) => [...m.loot.map((l) => l.item), ...((m.table && m.table.cats) || []).flatMap((c) => c.items.map((e) => e.item))]), ...Object.values(data.crops).flatMap((c) => [c.seed, c.produce]), ...data.config.startKit, ...data.config.npcs.flatMap((n) => n.sells || []), ...Object.values(data.spells).filter((s) => s.type === 'enchant').map((s) => data.items[s.gem + '_ring'].enchantsTo)]);
  for (const i of Object.values(data.items)) if (i.enchantsTo) got.add(i.enchantsTo);
  const missing = Object.keys(data.items).filter((id) => !got.has(id) && !data.items[id].quest && !data.items[id].poweredOrb && !['burnt_food', 'ash', 'wardens_edge', 'slayer_ration', 'marks', 'guild_ration', 'badge_initiation', 'badge_recognition', 'badge_mastery', 'badge_ascendancy', 'badge_transcendence', 'ore_sack', 'gem_sack', 'log_bag', 'fish_barrel', 'runic_cloth', 'ranger_hide'].includes(id)); // the three skilling bags: bought from Bram or a legendary gather drop
  assert.deepEqual(missing.filter((id) => !/_(arrow|arrowhead)$/.test(id) || true).slice(0, 12), [], 'items nobody can get');
});

test('0.19: tiers rise: each metal beats the last; each tree bow beats the last; ore level matches smelt level', () => {
  const metals = ['bronze', 'iron', 'steel', 'cinder', 'gloom', 'emberite', 'voidsteel', 'starsteel', 'dawnsteel', 'aether'];
  for (const k of ['sword', 'body', 'helm', 'legs', 'shield', 'dagger']) for (let i = 1; i < metals.length; i++) { const a = data.items[`${metals[i - 1]}_${k}`], b = data.items[`${metals[i]}_${k}`]; assert.ok(a && b, k + metals[i]); assert.ok(b.reqLevel > a.reqLevel && (b.atk + b.def) > (a.atk + a.def), `${metals[i]}_${k}`); }
  for (const m of metals.slice(2)) { const r = data.recipes[`smelt_${m}`], rock = Object.values(data.nodes).find((n) => n.yield === `${m}_ore`); assert.equal(r.reqLevel, rock.reqLevel); assert.equal(data.items[`${m}_arrow`].reqLevel, data.items[`${m}_sword`].reqLevel); }
  const bows = ['thorn', 'oak', 'bogwillow', 'emberbark', 'gloomyew', 'starelm', 'dawnbirch'].map((t) => data.items[`${t}_longbow`]); for (let i = 1; i < bows.length; i++) assert.ok(bows[i].ratk > bows[i - 1].ratk && bows[i].reqLevel > bows[i - 1].reqLevel);
  assert.ok(data.items.aether_pickaxe.tier > data.items.steel_pickaxe.tier);
});

test('0.19: combo runes: needs the other rune, level, and one of each per essence; at the right altars only', () => {
  const game = new Game(data, world, { rng: mulberry32(5) }); const p = game.addPlayer(game.newCharacter('T'), () => {});
  const alt = (id) => world.props.find((q) => q.kind === 'altar' && q.altar === id); const at = (a) => { p.x = a.x; p.y = a.y + 1; };
  const run = () => { game.tick(); game.tick(); };
  const give = (id, n) => assert.equal(game.giveItem(p, id, n), 0);
  give('rune_essence', 6); give('water_rune', 4); const air = alt('air'); at(air);
  game.handle(p, { type: 'altar', id: 'air', combo: 'mist' }); run(); assert.equal(count(p.inv, 'mist_rune'), 0, 'needs level 20');
  p.skills.runecrafting = game.xpTable[20]; game.handle(p, { type: 'altar', id: 'air', combo: 'mist' }); run();
  assert.equal(count(p.inv, 'mist_rune'), 4, 'limited by water runes'); assert.equal(count(p.inv, 'water_rune'), 0); assert.equal(count(p.inv, 'rune_essence'), 2);
  game.handle(p, { type: 'altar', id: 'air', combo: 'mist' }); run(); assert.equal(count(p.inv, 'mist_rune'), 4, 'no water runes left');
  give('earth_rune', 2); game.handle(p, { type: 'altar', id: 'air', combo: 'lava' }); run(); assert.equal(count(p.inv, 'lava_rune'), 0, 'lava is not made at the air altar');
  // spells can use combo runes, and a combo staff makes them free
  assert.ok(data.items.staff_mud.infinite === 'mud');
});
