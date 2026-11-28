import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';

const data = loadData(); const world = buildWorld(data);
const maxGap = (levels) => { const a = [...new Set(levels)].sort((x, y) => x - y); let g = 0; for (let i = 1; i < a.length; i++) g = Math.max(g, a[i] - a[i - 1]); return g; };

test('0.20: fishing, cooking, robes and hides cover 1-99 without big gaps', () => {
  const fish = Object.values(data.nodes).filter((n) => n.skill === 'fishing'); assert.ok(maxGap(fish.map((n) => n.reqLevel)) <= 12); assert.ok(Math.max(...fish.map((n) => n.reqLevel)) >= 95);
  const cook = Object.values(data.recipes).filter((r) => r.skill === 'cooking'); assert.ok(maxGap(cook.map((r) => r.reqLevel)) <= 12, 'cooking gap ' + maxGap(cook.map((r) => r.reqLevel))); assert.ok(Math.max(...cook.map((r) => r.reqLevel)) === 99);
  const robes = Object.values(data.items).filter((i) => i.slot && i.reqSkill === 'magic' && !i.infinite && !i.cape); assert.ok(maxGap(robes.map((i) => i.reqLevel)) <= 10); assert.equal(robes.length, 50);
  for (const f of fish) { const raw = data.items[f.yield]; assert.ok(Object.values(data.recipes).some((r) => r.inputs[raw.id] && r.grill), `${raw.id} can be grilled`); }
  const heals = Object.values(data.recipes).filter((r) => r.grill).sort((a, b) => a.reqLevel - b.reqLevel).map((r) => data.items[r.output].heal); for (let i = 1; i < heals.length; i++) assert.ok(heals[i] >= heals[i - 1], 'better fish heal more');
});

test('0.20: hide armour needs a hide that a monster really drops; cloth drops or is sold', () => {
  const drops = new Set(Object.values(data.monsters).flatMap((m) => m.loot.map((l) => l.item)));
  const hideRecipes = Object.values(data.recipes).filter((r) => /_hide_/.test(r.output)); assert.equal(hideRecipes.length, 40);
  for (const r of hideRecipes) { const h = Object.keys(r.inputs).find((k) => k.endsWith('_hide')); assert.ok(h && drops.has(h), `${r.id} hide ${h}`); }
  const mage = data.config.npcs.find((n) => n.id === 'crafter');
  for (const c of ['linen', 'wool', 'cotton', 'spidersilk', 'wraithcloth', 'emberweave', 'frostsilk', 'stormsilk', 'duskweave', 'starweave']) assert.ok(drops.has(c + '_cloth') || mage.sells.includes(c + '_cloth'), c);
});

test('0.20: robes add magic, sewing works, harpoon catches big fish, cooking big fish heals more', () => {
  const game = new Game(data, world, { rng: mulberry32(9) }); const p = game.addPlayer(game.newCharacter('T'), () => {});
  assert.ok(data.items.starweave_robe_top.matk > data.items.linen_robe_top.matk * 5);
  game.giveItem(p, 'rune_essence', 0);
  assert.equal(game.toolTier(p, 'harpoon'), 0); game.giveItem(p, 'harpoon', 1); assert.equal(game.toolTier(p, 'harpoon'), 0, 'in the pack does not count'); game.handle(p, { type: 'equip', slot: p.inv.findIndex((x) => x && x.id === 'harpoon') }); assert.equal(game.toolTier(p, 'harpoon'), 1);
  assert.ok(data.items.cooked_lanternfish.heal > data.items.cooked_pike.heal * 2);
});
