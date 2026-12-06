import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { count } from '../src/inventory.js';
const data = loadData();
const BAITS = Object.values(data.items).filter((i) => i.ammo === 'bait');
const mk = (seed = 3) => { const game = new Game(data, buildWorld(data), { rng: mulberry32(seed) }); const p = game.addPlayer(game.newCharacter('T'), () => {}); p.inv = p.inv.map(() => null); return { game, p }; };
const give = (g, p, id, q = 1) => assert.equal(g.giveItem(p, id, q), 0);

test('bait: 5 tiers from fishing level 2, tiny double chance, tinier next-fish chance, sold by Cletus', () => {
  assert.equal(BAITS.length, 5); assert.equal(Math.min(...BAITS.map((b) => b.reqLevel)), 2);
  const s = [...BAITS].sort((a, b) => a.reqLevel - b.reqLevel);
  for (let i = 1; i < s.length; i++) { assert.ok(s[i].bait.double > s[i - 1].bait.double && s[i].bait.next > s[i - 1].bait.next && s[i].value > s[i - 1].value); }
  for (const b of s) { assert.ok(b.bait.double <= 5 && b.bait.next < 1 && b.bait.next < b.bait.double / 2, 'very slight'); assert.equal(b.reqSkill, 'fishing'); }
  const f = data.config.npcs.find((n) => n.id === 'fisher'); for (const b of s) assert.ok(f.sells.includes(b.id) && f.buys.includes(b.id));
});
test('equipping bait: level gated, stays in the pack, replaces a worn quiver without losing it', () => {
  const { game, p } = mk(); give(game, p, 'bait_cricket', 10); give(game, p, 'bait_worm', 10); give(game, p, 'quiver_1');
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'bait_cricket') }); assert.equal(p.equip.ammo, undefined, 'fishing 15 needed');
  game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'quiver_1') }); assert.equal(p.equip.ammo, 'quiver_1');
  p.skills.fishing = game.xpTable[2]; game.handle(p, { type: 'equip', slot: p.inv.findIndex((s) => s && s.id === 'bait_worm') });
  assert.equal(p.equip.ammo, 'bait_worm'); assert.equal(count(p.inv, 'bait_worm'), 10); assert.equal(count(p.inv, 'quiver_1'), 1, 'the quiver went back to the pack');
});
test('fishing with bait uses one bait per catch, sometimes doubles, rarely lands the next fish, and runs out', () => {
  const { game, p } = mk(8); const spot = game.nodes.find((n) => n.def.yield === 'raw_shrimp' || (n.def && n.def.id === 'shrimp_spot')); assert.ok(spot);
  p.skills.fishing = game.xpTable[95]; p.equip.mainhand = 'small_net'; give(game, p, 'bait_glow', 400); p.equip.ammo = 'bait_glow';
  const d = spot.def; let doubles = 0, nexts = 0; const ev = game.event.bind(game); game.event = (e) => { if (e.type === 'baitNext') nexts++; ev(e); };
  for (let i = 0; i < 400; i++) { p.gather = { timer: 1, of: d.attemptTicks }; game.rng = mulberry32(100 + i); const r = game.baitCatch(p, d); if (!r) break; if (r.extra) doubles++; }
  assert.ok(doubles > 0 && doubles < 60, 'about 5%: ' + doubles); assert.ok(nexts <= 5, 'very rare: ' + nexts);
  assert.equal(count(p.inv, 'bait_glow'), 0, 'one bait per catch'); assert.equal(p.equip.ammo, undefined, 'slot clears when the bait is gone');
  const bare = mk(8); const r2 = bare.game.baitCatch(bare.p, d); assert.equal(r2, null, 'no bait, no bonus');
});
