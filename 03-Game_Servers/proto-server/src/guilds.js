// The four guild houses of Hollowmere (v0.36). Each house is three rooms (Upstairs, Ground floor, Basement) joined by spiral stairs. The rooms sit
// off to the side of the map (top-right, x >= 256) and are reached through the house door. Data: 06-Game_Data/guilds.json.
import { OFF } from './world.js';
export const ROWS = { up: 0, ground: 1, basement: 2 };
let G = null;
export const setGuilds = (g) => { G = g; };
const origin = (bi, fl) => ({ ox: G.region.x0 + bi * G.region.colStep, oy: G.region.y0 + ROWS[fl] * G.region.rowStep });
export function guildAt(x, y) { // -> { b, fl, name } for a tile inside a guild room
  if (!G) return null; const R = G.region;
  for (let bi = 0; bi < G.buildings.length; bi++) for (const fl of Object.keys(ROWS)) { const { ox, oy } = origin(bi, fl); if (x >= ox && y >= oy && x < ox + R.w && y < oy + R.h) return { b: G.buildings[bi], bi, fl, floor: G.buildings[bi].floors[fl] }; }
  return null;
}
export const guildName = (x, y) => { const g = guildAt(x, y); return g ? g.floor.name : null; };
export const inGuild = (x, y) => !!guildAt(x, y);

// Writes the rooms into T and returns { props, info }. Each floor has ONE spiral staircase (back right); walking to it opens a pop-up
// (go up / go down). The front door is on the ground floor. Rugs are floor tiles: u = blue rug, k = red middle (both walkable).
export function carveGuilds(T) {
  const props = [], info = { region: G.region, buildings: [] }; const R = G.region, S = G.stairs;
  G.buildings.forEach((b, bi) => {
    const [hx0, hy0, hx1, hy1] = b.house; const east = b.door.face === 'e';
    const dx = (east ? hx1 : hx0) + OFF, dy = b.door.y + OFF, outside = { x: dx + (east ? 1 : -1), y: dy };
    const gb = { id: b.id, name: b.name, house: [hx0 + OFF, hy0 + OFF, hx1 + OFF, hy1 + OFF], door: { x: dx, y: dy, face: b.door.face }, floors: {} };
    const arrival = (fl) => { const o = origin(bi, fl); return { x: o.ox + S.arrive[0], y: o.oy + S.arrive[1] }; };
    for (const fl of Object.keys(ROWS)) {
      const { ox, oy } = origin(bi, fl), f = b.floors[fl];
      for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) T[oy + y][ox + x] = (x === 0 || y === 0 || x === R.w - 1 || y === R.h - 1) ? '#' : 'g';
      for (const [x0, y0, x1, y1, ch] of f.rugs || []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) T[oy + y][ox + x] = ch;
      const at = (lx, ly) => ({ x: ox + lx, y: oy + ly });
      const up = fl === 'basement' ? 'ground' : fl === 'ground' ? 'up' : null, down = fl === 'up' ? 'ground' : fl === 'ground' ? 'basement' : null;
      const opts = {}; if (up) opts.up = { ...arrival(up), name: b.floors[up].name }; if (down) opts.down = { ...arrival(down), name: b.floors[down].name };
      props.push({ kind: 'stairs', style: 'spiral', id: `g${bi}_${fl}_st`, floor: 0, ...at(S.at[0], S.at[1]), opts, dest: opts.up || opts.down, label: 'Spiral stairs' });
      if (fl === 'ground') props.push({ kind: 'door', id: `g${bi}_out`, ...at(S.door[0], S.door[1]), dest: outside, face: 's', label: 'Door to Hollowmere' });
      props.push({ kind: 'decor', style: 'banner', icon: f.icon, label: f.name, ...at(S.banner[0], S.banner[1]) });
      for (const [kind, lx, ly] of f.stations) props.push({ kind, ...at(lx, ly) });
      for (const [style, lx, ly, face, col] of f.decor || []) props.push({ kind: 'decor', style, ...(face ? { face } : {}), ...(col !== undefined ? { col } : {}), ...at(lx, ly) });
      gb.floors[fl] = { name: f.name, icon: f.icon, ox, oy, w: R.w, h: R.h };
    }
    // the door in the house wall, facing the plaza; the person walks up to the plaza tile beside it
    const g0 = origin(bi, 'ground');
    props.push({ kind: 'door', id: `g${bi}_in`, x: dx, y: dy, dest: { x: g0.ox + S.door[0], y: g0.oy + S.door[1] - 1 }, face: b.door.face, label: b.name, icons: ['up', 'ground', 'basement'].map((k) => b.floors[k].icon) });
    info.buildings.push(gb);
  });
  return { props, info };
}
