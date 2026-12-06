// Deterministic Hollowmere Basin generator. Terrain chars:
//  '.' grass  ',' path  '^' hills  'f' cellar floor (all walkable)
//  '~' water  '#' wall/border  'h' house (blocked)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

import { carveRegions, regionName, setRegionList, SURFACE, CENTRAL, inCentral } from './regions.js';
import { carveRealm, inRealm, realmName, ROOM_SLOTS } from './realm.js';
import { setGuilds, carveGuilds, guildName, inGuild } from './guilds.js';
const WALKABLE = new Set(['.', ',', '^', 'f', '_', 's', 'a', 'j', 'm', 'b', 'r', 'q', 'A', 'W', 'E', 'F', 'N', 'C', 'X', 'Z', 'g', 'k', 'u']); // ...and the Rune Realm floors (q hub; A W E F N C = air water earth fire nature cosmic) // grass path hills cellar sand snow ash jungle moor bog rock

// ---- Two layers (0.26) ----
// Layer 1 (the surface) is the top-left 256x256. The hometown, Hollowmere, is in its exact middle (128,128).
// Layer 2 (the Underworld) is the 256x256 below it (y 256..511). It is an 8x8 grid of 32-tile slots. The middle 2x2 slots hold the Rune Realm;
// the other slots hold the Rune Hub (the middle 2x2) and the eight altar rooms (the four outer corners, then the middle ring); the 52 remaining slots are
// maze floors of the Deep Halls, chained in a spiral from the outside in. Stairs just move you from floor to floor. The altar rooms have no stairs at all.
export const MAP_SIZE = 512;
export const UNDER_Y = 256;                              // first row of layer 2
export const OFF = 96;                                   // the old 64x64 hometown basin is pasted into the middle of the surface at this offset
export const MAZE = 31;                                  // each floor is 31x31 tiles (15x15 maze cells)
export const SLOT = 32, SLOTS = 8;
export const layerOf = (x, y) => (y >= UNDER_Y ? 2 : 1);
const spiral = () => { const out = []; for (let r = 0; r < 3; r++) { const a = r, b = 7 - r; for (let x = a; x <= b; x++) out.push([x, a]); for (let y = a + 1; y <= b; y++) out.push([b, y]); for (let x = b - 1; x >= a; x--) out.push([x, b]); for (let y = b - 1; y >= a + 1; y--) out.push([a, y]); } return out; };
export const CHAIN = spiral().filter(([a, b]) => !ROOM_SLOTS.some(([p, q]) => p === a && q === b)); // slot [sx, sy] of floor i+1 (altar-room slots are skipped)
export const FLOOR_COUNT = CHAIN.length;                 // 52
export const FLOOR_ORIGIN = CHAIN.map(([sx, sy]) => [sx * SLOT, UNDER_Y + sy * SLOT]);
export const floorAt = (x, y) => { if (y < UNDER_Y || x < 0 || x >= SLOT * SLOTS || y >= UNDER_Y + SLOT * SLOTS) return 0; const sx = Math.floor(x / SLOT), sy = Math.floor((y - UNDER_Y) / SLOT), i = CHAIN.findIndex(([a, b]) => a === sx && b === sy); if (i < 0) return 0; const [ox, oy] = FLOOR_ORIGIN[i]; return x < ox + MAZE && y < oy + MAZE ? i + 1 : 0; };
export let FLOOR_MONSTERS = [];                          // [[monsterId, count], ...] for each floor; filled from 06-Game_Data/layers.json by buildWorld
export const SURFACE_STAIRS = { x: 49 + OFF, y: 52 + OFF }, SURFACE_EXIT = { x: 48 + OFF, y: 52 + OFF };
export const floorStart = (f) => ({ x: FLOOR_ORIGIN[f - 1][0] + 1, y: FLOOR_ORIGIN[f - 1][1] + 1 });
export const floorCenter = (f) => ({ x: FLOOR_ORIGIN[f - 1][0] + 15, y: FLOOR_ORIGIN[f - 1][1] + 15 });
export const GATHER_SAFE = 3; // tiles around every gathering spot that monsters keep out of
export const SAFE = { x0: 22 + OFF, y0: 19 + OFF, x1: 42 + OFF, y1: 40 + OFF };
export const SHRINE_SAFE = { x0: 24 + OFF, y0: 6 + OFF, x1: 44 + OFF, y1: 18 + OFF }; // the portal and Zephyr: monsters stay out
export const isSafe = (x, y) => (x >= SAFE.x0 && x <= SAFE.x1 && y >= SAFE.y0 && y <= SAFE.y1) || (x >= SHRINE_SAFE.x0 && x <= SHRINE_SAFE.x1 && y >= SHRINE_SAFE.y0 && y <= SHRINE_SAFE.y1) || inRealm(x, y) || inGuild(x, y);
export const floorName = (f) => `The Deep Halls, floor ${f}`;

export function zoneName(x, y) {
  { const gn = guildName(x, y); if (gn) return gn; }
  if (y >= UNDER_Y) { const rr = realmName(x, y); if (rr) return rr; const fl = floorAt(x, y); return fl ? floorName(fl) : 'The Underworld'; }
  if (x >= SAFE.x0 && x <= SAFE.x1 && y >= SAFE.y0 && y <= SAFE.y1) return 'Hollowmere';
  if (x >= 26 + OFF && x <= 42 + OFF && y <= 17 + OFF && y >= SHRINE_SAFE.y0 - 4) return 'The Rune Shrine';
  const rn = regionName(x, y); if (rn) return rn;
  if (x >= 44 + OFF && x <= 61 + OFF && y >= 44 + OFF && y <= 61 + OFF) return 'The Drowned Cellars';
  if (inCentral(x, y)) {
    if (x <= 23 + OFF && y <= 23 + OFF) return 'Thornwick Wood';
    if (x >= 44 + OFF && y <= 25 + OFF) return 'Cinderpick Hills';
    if (x <= 22 + OFF && y >= 40 + OFF) return 'Mirrowater Shallows';
  }
  return 'Hollowmere Basin';
}

export function buildWorld(data, seed = 1337) {
  const N = data.config.mapSize;
  const rng = mulberry32(seed); setRegionList(data.regions && data.regions.regions);
  FLOOR_MONSTERS = (data.layers && data.layers.floors ? data.layers.floors.map((f) => f.roster) : []);
  const altars = data.config.altars || [];
  const T = Array.from({ length: N }, () => Array(N).fill('v'));
  const rect = (x0, y0, x1, y1, ch) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) T[y][x] = ch; };
  const L = (x0, y0, x1, y1, ch) => rect(x0 + OFF, y0 + OFF, x1 + OFF, y1 + OFF, ch); // paint in the old basin's own coordinates
  rect(0, 0, SURFACE - 1, SURFACE - 1, '.'); rect(0, UNDER_Y, SLOT * SLOTS - 1, UNDER_Y + SLOT * SLOTS - 1, '#');
  const occupied = new Set();
  const walkableTerrain = (x, y) => x >= 0 && y >= 0 && x < N && y < N && WALKABLE.has(T[y][x]);

  // ---- layer 1: the twelve outer regions, the basin and the gates (regions.js) ----
  let regionSpawns = [];
  const townBox = { x0: SAFE.x0, y0: SAFE.y0, x1: SAFE.x1, y1: SAFE.y1 };
  if (data.regions) regionSpawns = carveRegions(T, N, mulberry32(seed + 22), data.regions, { occupied, walkableTerrain, town: townBox }).spawns;

  // ---- the hometown (old basin coordinates + OFF) ----
  L(44, 4, 60, 24, '^');                                   // hills
  L(26, 26, 38, 38, ',');                                  // town plaza
  L(22, 26, 25, 29, 'h'); L(39, 26, 42, 29, 'h'); L(22, 36, 25, 39, 'h'); L(39, 36, 42, 39, 'h'); // houses
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (((x - 12) / 9) ** 2 + ((y - 50) / 8) ** 2 <= 1) T[y + OFF][x + OFF] = '~'; // the lake
  L(44, 44, 61, 61, 'f');                                  // cellars
  L(44, 44, 61, 44, '#'); L(44, 61, 61, 61, '#'); L(44, 44, 44, 61, '#'); L(61, 44, 61, 61, '#');
  L(44, 52, 44, 53, 'f');
  L(50, 47, 50, 48, '#'); L(50, 56, 50, 57, '#'); L(56, 50, 56, 51, '#'); L(56, 54, 56, 55, '#');
  const road = (x0, y0, x1, y1) => {
    let x = x0 + OFF, y = y0 + OFF; const X1 = x1 + OFF, Y1 = y1 + OFF;
    const paint = () => { if (T[y][x] === '.' || T[y][x] === '^') T[y][x] = ','; };
    while (x !== X1) { paint(); x += Math.sign(X1 - x); }
    while (y !== Y1) { paint(); y += Math.sign(Y1 - y); }
    paint();
  };
  road(26, 32, 16, 32); road(38, 32, 50, 32); road(32, 38, 32, 46); road(32, 46, 30, 46); road(38, 26, 38, 11); road(28, 11, 40, 11); road(38, 33, 43, 33); road(43, 33, 43, 52); road(43, 52, 44, 52);
  // ponds out in the meadow around the town (fishing spots need shore tiles at every distance)
  { const pr = mulberry32(seed + 5); let made = 0;
    for (let tries = 0; tries < 400 && made < 11; tries++) {
      const cx = CENTRAL.x0 + 6 + Math.floor(pr() * (CENTRAL.x1 - CENTRAL.x0 - 11)), cy = CENTRAL.y0 + 6 + Math.floor(pr() * (CENTRAL.y1 - CENTRAL.y0 - 11)), rad = 3 + Math.floor(pr() * 3);
      const d = Math.hypot(cx - 128, cy - 128); if (d < 34 || d > 66) continue;
      if (cx > 40 + OFF - rad - 2 && cx < 64 + OFF + rad + 2 && cy > 40 + OFF - rad - 2) continue; // not on the cellars / not across the hills road
      let clash = false; for (let y = cy - rad - 2; y <= cy + rad + 2 && !clash; y++) for (let x = cx - rad - 2; x <= cx + rad + 2; x++) if (T[y][x] !== '.') { clash = true; break; }
      if (clash) continue;
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + pr() * rad) T[cy + y][cx + x] = '~'; made++;
    } }

  // ---- layer 2: the Deep Halls (60 slots in a spiral) ----
  const floorProps = [], floorSpawns = [];
  for (let i = 0; i < FLOOR_COUNT; i++) {
    const f = i + 1, [ox, oy] = FLOOR_ORIGIN[i], fr = mulberry32(seed * 31 + f * 977);
    const set = (lx, ly, ch) => { T[oy + ly][ox + lx] = ch; };
    const g = (lx, ly) => ({ x: ox + lx, y: oy + ly }), centre = g(15, 15);
    for (let ly = 0; ly < MAZE; ly++) for (let lx = 0; lx < MAZE; lx++) set(lx, ly, '#');
    {
      const seen = new Set(), stack = [[0, 0]]; seen.add('0,0'); set(1, 1, 'f');
      while (stack.length) { // depth-first "recursive backtracker"
        const [cx, cy] = stack[stack.length - 1];
        const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy, dx, dy]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < 15 && ny < 15 && !seen.has(nx + ',' + ny));
        if (!opts.length) { stack.pop(); continue; }
        const [nx, ny, dx, dy] = opts[Math.floor(fr() * opts.length)]; seen.add(nx + ',' + ny);
        set(cx * 2 + 1 + dx, cy * 2 + 1 + dy, 'f'); set(nx * 2 + 1, ny * 2 + 1, 'f'); stack.push([nx, ny]);
      }
      for (let k = 0; k < 34; k++) { // knock out a few walls so there are loops (monsters can't trap you in a dead end)
        const lx = 2 + Math.floor(fr() * 28), ly = 2 + Math.floor(fr() * 28);
        if ((lx % 2) !== (ly % 2) && lx < MAZE - 1 && ly < MAZE - 1) set(lx, ly, 'f');
      }
      for (let ly = 14; ly <= 16; ly++) for (let lx = 14; lx <= 16; lx++) set(lx, ly, 'f'); // centre chamber
    }
    set(0, 1, 'f'); set(1, 0, 'f'); // the up-stairs and the rope sit in the wall next to the arrival tile (1,1)
    set(1, 1, 'f');
    const above = f > 1 ? floorCenter(f - 1) : null, up = f === 1 ? SURFACE_EXIT : { x: above.x, y: above.y + 1 }; // up-stairs lead to the floor above (floor 1 -> outside)
    floorProps.push({ kind: 'stairs', dir: 'up', floor: f, id: `up${f}`, ...g(0, 1), dest: up });
    if (f > 1) floorProps.push({ kind: 'rope', floor: f, id: `rope${f}`, ...g(1, 0), dest: SURFACE_EXIT });
    else set(1, 0, '#');
    if (f < FLOOR_COUNT) floorProps.push({ kind: 'stairs', dir: 'down', floor: f, id: `down${f}`, ...centre, dest: floorStart(f + 1) });
    // monsters: open corridor tiles, not near the arrival, not in the centre chamber, never two on one tile
    const open = []; for (let ly = 1; ly < MAZE - 1; ly++) for (let lx = 1; lx < MAZE - 1; lx++) if (T[oy + ly][ox + lx] === 'f' && lx + ly > 9 && !(lx >= 13 && lx <= 17 && ly >= 13 && ly <= 17)) open.push(g(lx, ly));
    const used = []; const spacing = (FLOOR_MONSTERS[i] || []).reduce((s, [, n]) => s + n, 0) > 22 ? 3 : 4;
    for (const [def, n] of FLOOR_MONSTERS[i] || []) for (let k = 0; k < n; k++) {
      for (let tries = 0; tries < 300; tries++) { const o = open[Math.floor(fr() * open.length)]; if (used.some((u) => u.x === o.x && u.y === o.y)) continue; if (tries < 200 && used.some((u) => Math.abs(u.x - o.x) + Math.abs(u.y - o.y) < spacing)) continue; used.push(o); floorSpawns.push({ def, x: o.x, y: o.y }); break; }
    }
  }
  floorProps.push({ kind: 'stairs', dir: 'down', floor: 0, id: 'down0', ...SURFACE_STAIRS, dest: floorStart(1) });

  const realm = carveRealm(T, altars, { portal: { x: 36 + OFF, y: 13 + OFF }, arrive: { x: 36 + OFF, y: 14 + OFF } }); // Zephyr's portal sits next to him; altars live inside the realm

  setGuilds(data.guilds); const guilds = carveGuilds(T);
  // props (blocked)
  const props = [
    { kind: 'furnace', x: 30 + OFF, y: 27 + OFF },
    { kind: 'anvil', x: 34 + OFF, y: 27 + OFF },
    { kind: 'shop', x: data.config.shop.x, y: data.config.shop.y },
    { kind: 'range', x: 36 + OFF, y: 34 + OFF },
    { kind: 'workbench', x: 32 + OFF, y: 27 + OFF }, // fletching + crafting
    { kind: 'chest', x: 30 + OFF, y: 37 + OFF },      // personal storage (PIN protected, one per player)
    { kind: 'commchest', x: 34 + OFF, y: 37 + OFF }, // community storage (shared by everyone)
    ...data.config.npcs.map((n) => ({ kind: 'npc', npcId: n.id, x: n.x, y: n.y })), // leprechauns + slayer master
    ...floorProps,
    ...realm.props,
    ...guilds.props,
  ];
  // farm plots: per-player state, shared tiles. Rows y=23 (first six, free) and y=21 (six more, purchasable). Walkway on y=22.
  const farmPlots = [];
  for (const y of [23, 21]) for (let x = 26; x <= 36; x += 2) farmPlots.push({ i: farmPlots.length, x: x + OFF, y: y + OFF });
  for (const p of props) occupied.add(`${p.x},${p.y}`);
  for (const [x, y] of (data.guilds && data.guilds.keepClear) || []) occupied.add(`${x},${y}`); // where the helpers used to stand: kept clear so the map's trees and rocks stay exactly as before
  for (const f of farmPlots) occupied.add(`${f.x},${f.y}`);
  // monsters of the hometown meadow: the gentle ones, further out the stronger they are
  const monsterSpawns = [...regionSpawns, ...floorSpawns];
  { const mr = mulberry32(seed + 7), kinds = [['marsh_skitter', 7], ['reed_hopper', 7], ['thornhide_boar', 7], ['thorn_wolf', 7], ['cinder_imp', 6], ['basin_bandit', 6], ['hollow_ghoul', 5], ['ridge_ogre', 5]];
    for (const [def, n] of kinds) { const lvl = data.monsters[def].level, rr = 30 + lvl * 1.1; let placed = 0;
      for (let t = 0; t < 4000 && placed < n; t++) {
        const x = CENTRAL.x0 + 2 + Math.floor(mr() * (CENTRAL.x1 - CENTRAL.x0 - 3)), y = CENTRAL.y0 + 2 + Math.floor(mr() * (CENTRAL.y1 - CENTRAL.y0 - 3));
        if (Math.abs(Math.hypot(x - 128, y - 128) - rr) > 12 + t / 400 || !walkableTerrain(x, y) || occupied.has(`${x},${y}`) || isSafe(x, y)) continue;
        if (monsterSpawns.some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) < 5)) continue;
        monsterSpawns.push({ def, x, y }); occupied.add(`${x},${y}`); placed++;
      } } }
  for (const sp of monsterSpawns) occupied.add(`${sp.x},${sp.y}`); // trees and rocks never land on a monster's start tile

  // ---- the gathering pass: trees, rocks and fishing spots over the whole surface, by tier ----
  // A node's tier decides how far from the town it grows: level 1 just outside the town, level 95 out in the far corners. Spots come in groves, veins and fishing holes.
  const nodes = [];
  const place = (def, x, y) => {
    if (!walkableTerrain(x, y) || occupied.has(`${x},${y}`) || isSafe(x, y) || y >= UNDER_Y) return false;
    occupied.add(`${x},${y}`); nodes.push({ def, x, y }); return true;
  };
  // Fishing spots sit ONE TILE OUT IN THE WATER, next to the shore tile you stand on (so you face the water when you fish).
  const wr = mulberry32(seed + 27); // own random stream so trees and rocks are laid out exactly as before
  const waterBeside = (x, y) => { const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([wx, wy]) => T[wy] && T[wy][wx] === '~' && !occupied.has(`${wx},${wy}`) && !isSafe(wx, wy) && wy < UNDER_Y); return opts.length ? opts[Math.floor(wr() * opts.length)] : null; };
  const placeInWater = (def, x, y) => { const w = waterBeside(x, y); if (!w || !gap(w[0], w[1])) return false; occupied.add(`${w[0]},${w[1]}`); nodes.push({ def, x: w[0], y: w[1] }); return true; };
  const gap = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (occupied.has(`${x + dx},${y + dy}`)) return false; return true; };
  const shoreTiles = []; for (let y = 2; y < SURFACE - 2; y++) for (let x = 2; x < SURFACE - 2; x++) if (WALKABLE.has(T[y][x]) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => T[y + dy][x + dx] === '~')) shoreTiles.push([x, y]);
  const radiusOf = (lvl) => 36 + lvl * 1.45;
  const gr = mulberry32(seed + 26), dist = (x, y) => Math.hypot(x - 128, y - 128);
  const plan = (skill, total, per, shore) => {
    const defs = Object.values(data.nodes).filter((n) => n.skill === skill && !n.late).sort((a, b) => a.reqLevel - b.reqLevel), rs = defs.map((d) => radiusOf(d.reqLevel)), sum = rs.reduce((a, b) => a + b, 0);
    defs.forEach((d, i) => {
      const want = Math.max(shore ? 8 : 12, Math.round(total * rs[i] / sum) * (d.reqLevel <= 1 ? 2 : 1)), r = rs[i], w = 9 + d.reqLevel * 0.1; let placed = 0;
      for (let cl = 0; cl < 60 && placed < want; cl++) {
        let centre = null;
        for (let t = 0; t < 500 && !centre; t++) {
          let x, y; if (shore) { const s = shoreTiles[Math.floor(gr() * shoreTiles.length)]; x = s[0]; y = s[1]; } else { x = 3 + Math.floor(gr() * (SURFACE - 6)); y = 3 + Math.floor(gr() * (SURFACE - 6)); }
          if (Math.abs(dist(x, y) - r) <= w + t / 40 && WALKABLE.has(T[y][x]) && !occupied.has(`${x},${y}`) && !isSafe(x, y)) centre = [x, y];
        }
        if (!centre) continue;
        for (let k = 0, tries = 0; k < per && placed < want && tries < 60; tries++) {
          let x = centre[0] + Math.floor(gr() * 11) - 5, y = centre[1] + Math.floor(gr() * 11) - 5;
          if (shore) { const s = shoreTiles[Math.floor(gr() * shoreTiles.length)]; if (Math.abs(s[0] - centre[0]) > 7 || Math.abs(s[1] - centre[1]) > 7) continue; x = s[0]; y = s[1]; }
          if (shore ? !placeInWater(d.id, x, y) : (!gap(x, y) || !place(d.id, x, y))) continue; placed++; k++;
        }
      }
    });
  };
  // the hometown's own starter spots (the helpers stand next to them): only the gentle tiers, in the old basin spots
  const scatter = (def, count, x0, y0, x1, y1) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < 2000) { const x = x0 + OFF + Math.floor(gr() * (x1 - x0 + 1)), y = y0 + OFF + Math.floor(gr() * (y1 - y0 + 1)); if (gap(x, y) && place(def, x, y)) placed++; }
  };
  scatter('thorn_tree', 24, 3, 3, 17, 21); scatter('grey_oak', 6, 3, 3, 17, 21); scatter('bogwillow_tree', 3, 3, 23, 15, 35);
  for (const [d, n] of [['copper_rock', 6], ['tin_rock', 6], ['iron_rock', 5], ['essence_rock', 6], ['gold_rock', 4], ['sapphire_rock', 3], ['emerald_rock', 2], ['ruby_rock', 2]]) scatter(d, n, 45, 5, 59, 23);
  scatter('steel_rock', 3, 47, 26, 61, 43);
  { const lake = shoreTiles.filter(([x, y]) => x >= 1 + OFF && x < 26 + OFF && y >= 38 + OFF && y < 62 + OFF).sort((a, b) => Math.atan2(a[1] - 50 - OFF, a[0] - 12 - OFF) - Math.atan2(b[1] - 50 - OFF, b[0] - 12 - OFF));
    const SP = ['shrimp_spot', 'sardine_spot', 'shrimp_spot', 'trout_spot', 'sardine_spot', 'pike_spot', 'trout_spot', 'carp_spot']; let k = 0;
    lake.forEach(([x, y], i) => { if (i % 5 === 0 && placeInWater(SP[k % SP.length], x, y)) k++; }); }
  plan('woodcutting', 150, 4, false); plan('mining', 240, 3, false); plan('fishing', 110, 3, true);
  // sand pits (laid out last so every older tree, rock and pool stays where it was): a few in the hometown mine, and patches out on the sand
  if (data.nodes.sand_pit) { scatter('sand_pit', 8, 45, 5, 59, 23); const sandT = []; for (let y = 3; y < SURFACE - 3; y++) for (let x = 3; x < SURFACE - 3; x++) if (T[y][x] === 's') sandT.push([x, y]);
    for (let k = 0, placed = 0, tries = 0; placed < 70 && tries < 4000 && sandT.length; tries++) { const [x, y] = sandT[Math.floor(gr() * sandT.length)]; if (gap(x, y) && place('sand_pit', x, y)) placed++; } }

  // blocked tiles = terrain + props + node tiles
  const blocked = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!WALKABLE.has(T[y][x])) blocked[y * N + x] = 1;
  for (const p of props) blocked[p.y * N + p.x] = 1;
  for (const f of farmPlots) blocked[f.y * N + f.x] = 1;
  for (const n of nodes) blocked[n.y * N + n.x] = 1;
  { // a fishing spot on an unreachable shore (a tiny island) is dropped, so every spot can be fished from somewhere you can walk to
    const sp = data.config.spawn, seen = new Uint8Array(N * N), q = [sp.y * N + sp.x]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % N, y = (c / N) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N && !blocked[ny * N + nx] && !seen[ny * N + nx]) { seen[ny * N + nx] = 1; q.push(ny * N + nx); } } }
    for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; if (!data.nodes[n.def] || data.nodes[n.def].skill !== 'fishing') continue;
      const ok = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => { const x = n.x + dx, y = n.y + dy; return x >= 0 && y >= 0 && x < N && y < N && seen[y * N + x]; }));
      if (!ok) nodes.splice(i, 1); }
  }

  // Gathering areas are safe from monsters: no monster walks onto, or aggros anyone on, a tile within GATHER_SAFE of a tree, rock or fishing spot.
  const gatherSafe = new Uint8Array(N * N);
  for (const n of nodes) for (let dy = -GATHER_SAFE; dy <= GATHER_SAFE; dy++) for (let dx = -GATHER_SAFE; dx <= GATHER_SAFE; dx++) { const x = n.x + dx, y = n.y + dy; if (x >= 0 && y >= 0 && x < N && y < N) gatherSafe[y * N + x] = 1; }
  const safeAt = (x, y) => isSafe(x, y) || (x >= 0 && y >= 0 && x < N && y < N && gatherSafe[y * N + x] === 1);
  const monsterOk = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !blocked[y * N + x] && !safeAt(x, y);
  // a monster that would start inside a safe area starts at the nearest open tile outside it
  for (const sp of monsterSpawns) {
    if (monsterOk(sp.x, sp.y)) continue; let found = false;
    for (let r = 1; r <= 16 && !found; r++) for (let dy = -r; dy <= r && !found; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && monsterOk(sp.x + dx, sp.y + dy)) { sp.x += dx; sp.y += dy; found = true; break; }
  }
  const info = { ...realm.info, guilds: guilds.info, layers: { surface: { y0: 0, size: SURFACE }, under: { y0: UNDER_Y, size: SLOT * SLOTS } } };
  return {
    N, rows: T.map((r) => r.join('')), props, farmPlots, nodes, monsterSpawns,
    walkable: (x, y) => x >= 0 && y >= 0 && x < N && y < N && !blocked[y * N + x],
    monsterWalkable: monsterOk, safeAt, realm: info,
  };
}
