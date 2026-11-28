// The surface (layer 1) of the big map: a 4x4 grid of 64x64 cells. The four middle cells (a 128x128 square) are Hollowmere Basin with the
// hometown in the very centre. The twelve cells around the edge are themed regions, each behind a wall with gates.
// Everything is described in 06-Game_Data/regions.json (see 12-Tools_and_Automation/gen_layers_0_26.py). This file carves the terrain,
// roads and gates and places each region's monsters. Trees, rocks and fishing spots are placed by world.js (gathering pass), by tier.
export const CELL = 64;
export const SURFACE = 256;                 // layer 1 is the top 256x256; layer 2 (the Underworld) starts at y = 256
export const CENTRAL = { x0: 64, y0: 64, x1: 191, y1: 191 };
let LIST = [];
export const setRegionList = (l) => { LIST = l || []; };
export const inCentral = (x, y) => x >= CENTRAL.x0 && x <= CENTRAL.x1 && y >= CENTRAL.y0 && y <= CENTRAL.y1;
export function regionName(x, y) {
  if (y >= SURFACE || x >= SURFACE || x < 0 || y < 0) return null;
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); const r = LIST.find((q) => q.cell[0] === cx && q.cell[1] === cy);
  return r ? r.name : null;
}

export function carveRegions(T, N, rng, cfg, h) {
  const { occupied, walkableTerrain, town } = h;
  const org = (r) => [r.cell[0] * CELL, r.cell[1] * CELL];
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const set = (x, y, ch) => { if (x >= 0 && y >= 0 && x < N && y < N) T[y][x] = ch; };
  const roadTiles = [];
  const road = (x0, y0, x1, y1) => { let x = x0, y = y0; const mark = (a, b) => { if (T[b][a] !== '#') { set(a, b, ','); roadTiles.push([a, b]); occupied.add(`${a},${b}`); } };
    while (y !== y1) { mark(x, y); y += Math.sign(y1 - y); } while (x !== x1) { mark(x, y); x += Math.sign(x1 - x); } mark(x1, y1); };
  const inner = new Map(); // region id -> [{x,y}] gate approach tiles inside the region

  for (const r of cfg.regions) {
    const [ox, oy] = org(r);
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) T[oy + y][ox + x] = (x === 0 || y === 0 || x === CELL - 1 || y === CELL - 1) ? '#' : r.ground;
    if (r.sea === 'e') for (let y = 1; y < CELL - 1; y++) { const e = Math.round(46 + 3 * Math.sin(y * 0.35) + rng() * 2); for (let x = e; x < CELL - 1; x++) T[oy + y][ox + x] = '~'; }
    for (const b of r.blobs || []) for (let k = 0; k < b.n; k++) {
      const cx = ri(9, 54), cy = ri(9, 54), rad = ri(b.r[0], b.r[1]);
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + rng() * rad) set(ox + cx + x, oy + cy + y, b.ch);
    }
    for (let k = 0; k < (r.ruins || 0); k++) { // broken stone rings
      const cx = ri(10, 50), cy = ri(10, 50), w = ri(4, 7), hh = ri(4, 7);
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if ((x === 0 || y === 0 || x === w - 1 || y === hh - 1) && rng() > 0.3) set(ox + cx + x, oy + cy + y, '#');
    }
  }
  // the basin: one big open meadow (the hometown is painted over it by world.js)
  for (let y = CENTRAL.y0; y <= CENTRAL.y1; y++) for (let x = CENTRAL.x0; x <= CENTRAL.x1; x++) T[y][x] = '.';

  // gates: three tiles wide through the wall rows, always in the middle of the shared side
  const byCell = new Map(cfg.regions.map((r) => [r.cell.join(','), r]));
  const addInner = (id, pt) => { if (!inner.has(id)) inner.set(id, []); inner.get(id).push(pt); };
  const toTown = []; // gate tiles on the basin side, joined to the town by roads
  for (const r of cfg.regions) {
    const [cx, cy] = r.cell, [ax, ay] = org(r);
    for (const [dx, dy] of [[1, 0], [0, 1]]) { // pair with the right and lower neighbour
      const n = byCell.get(`${cx + dx},${cy + dy}`); if (!n) continue; const [bx, by] = org(n);
      for (let d = -1; d <= 1; d++) {
        if (dy) { set(ax + 31 + d, ay + CELL - 1, ','); set(bx + 31 + d, by, ','); } else { set(ax + CELL - 1, ay + 31 + d, ','); set(bx, by + 31 + d, ','); }
      }
      if (dy) { addInner(r.id, { x: ax + 31, y: ay + CELL - 2 }); addInner(n.id, { x: bx + 31, y: by + 1 }); } else { addInner(r.id, { x: ax + CELL - 2, y: ay + 31 }); addInner(n.id, { x: bx + 1, y: by + 31 }); }
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // gates onto the basin
      const nx = cx + dx, ny = cy + dy; if (!(nx >= 1 && nx <= 2 && ny >= 1 && ny <= 2)) continue;
      for (let d = -1; d <= 1; d++) {
        if (dy === 1) set(ax + 31 + d, ay + CELL - 1, ','); else if (dy === -1) set(ax + 31 + d, ay, ','); else if (dx === 1) set(ax + CELL - 1, ay + 31 + d, ','); else set(ax, ay + 31 + d, ',');
      }
      const inside = dy === 1 ? { x: ax + 31, y: ay + CELL - 2 } : dy === -1 ? { x: ax + 31, y: ay + 1 } : dx === 1 ? { x: ax + CELL - 2, y: ay + 31 } : { x: ax + 1, y: ay + 31 };
      const outside = dy === 1 ? { x: ax + 31, y: ay + CELL } : dy === -1 ? { x: ax + 31, y: ay - 1 } : dx === 1 ? { x: ax + CELL, y: ay + 31 } : { x: ax - 1, y: ay + 31 };
      addInner(r.id, inside); toTown.push(outside);
    }
  }
  for (const g of toTown) { // a road from every gate on the basin side into the town
    const tx = Math.max(town.x0, Math.min(town.x1, g.x)), ty = Math.max(town.y0, Math.min(town.y1, g.y));
    road(g.x, g.y, g.x, ty); road(g.x, ty, tx, ty);
  }

  const spawns = [];
  for (const r of cfg.regions) {
    const [ox, oy] = org(r), mid = { x: ox + 32, y: oy + 32 };
    for (const p of inner.get(r.id) || []) road(p.x, p.y, mid.x, mid.y);
    const gates = inner.get(r.id) || [];
    for (const g of gates) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) occupied.add(`${g.x + x},${g.y + y}`); // keep the doorways clear
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) occupied.add(`${mid.x + x},${mid.y + y}`);
    const x0 = ox + 3, y0 = oy + 3, x1 = ox + CELL - 4, y1 = oy + CELL - 4;
    for (const [def, n] of r.monsters || []) {
      for (let k = 0; k < n; k++) for (let t = 0; t < 600; t++) {
        const x = ri(x0, x1), y = ri(y0, y1);
        if (!walkableTerrain(x, y) || occupied.has(`${x},${y}`) || gates.some((g) => Math.abs(g.x - x) + Math.abs(g.y - y) < 10)) continue;
        if (spawns.some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) < cfg.spacing)) continue;
        spawns.push({ def, x, y }); break;
      }
    }
  }
  return { spawns, roadTiles };
}
