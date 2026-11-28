// The Rune Realm (layer 2, the Underworld). The middle of the Underworld (2x2 slots, 64x64 tiles) is ONLY the Rune Hub. Each altar has its own
// room: a 31x31 square out in the ring of slots around the map (the four outer corners, then the middle ring). Zephyr's portal in town -> hub ->
// one portal per altar room. Every room has a single portal back to the hub. There are NO stairs between the altar rooms and the dungeon floors.
export const SLOT = 32, UNDER_Y = 256;
export const REALM = { x0: 96, y0: UNDER_Y + 96, size: 64 };        // the hub
export const ROOM = 31;                                              // an altar room is 31x31 inside its 32x32 slot
export const ROOM_SLOTS = [[0, 0], [7, 0], [7, 7], [0, 7], [2, 2], [5, 5], [5, 2], [2, 5]]; // altar 1..8: the four corners, then the middle ring
export const MAX_ROOMS = ROOM_SLOTS.length;
const HUB_PORTALS = [[31, 13], [44, 18], [49, 31], [44, 44], [31, 49], [18, 44], [13, 31], [18, 18]]; // where the room portals stand in the hub (hub-local)
const THEME_ITEMS = { air: 'cloud', water: 'pool', earth: 'boulder', fire: 'brazier', nature: 'tree', cosmic: 'star', chaos: 'flame', wrath: 'spike' };
// offsets from the room centre for themed pieces (kept off the middle column so the walk to the altar stays open)
const THEMED = [[-8, -6], [8, -6], [-8, 5], [8, 5], [-4, -7], [4, -7], [-6, 2], [6, 2], [-6, -2], [6, -2], [-12, -12], [12, -12], [-12, 12], [12, 12], [-12, 0], [12, 0], [-11, -6], [11, -6], [-11, 7], [11, 7]];
const PILLARS = [[-5, -5], [5, -5], [-5, 0], [5, 0], [-5, 5], [5, 5], [-10, -10], [10, -10], [-10, 10], [10, 10]];
const CRYSTALS = [[-2, -6], [2, -6], [-9, -1], [9, -1], [-3, 5], [3, 5], [-13, -4], [13, -4], [-13, 4], [13, 4]];
let layoutAltars = [];
const roomOrigin = (i) => ({ ox: ROOM_SLOTS[i][0] * SLOT, oy: UNDER_Y + ROOM_SLOTS[i][1] * SLOT });
export const inHub = (x, y) => x >= REALM.x0 && y >= REALM.y0 && x < REALM.x0 + REALM.size && y < REALM.y0 + REALM.size;
const roomIndex = (x, y) => { if (y < UNDER_Y) return -1; for (let i = 0; i < layoutAltars.length; i++) { const { ox, oy } = roomOrigin(i); if (x >= ox && y >= oy && x < ox + ROOM && y < oy + ROOM) return i; } return -1; };
export const inRealm = (x, y) => inHub(x, y) || roomIndex(x, y) >= 0; // hub and altar rooms: monster-free
export function realmName(x, y) {
  if (inHub(x, y)) return 'The Rune Hub';
  const i = roomIndex(x, y); return i >= 0 ? layoutAltars[i].name.replace(/ altar$/i, '') + ' Room' : null;
}
// Writes tiles into T (array of char arrays), returns props + a description for the client. `town` = { portal:{x,y}, arrive:{x,y} } (the town side).
export function carveRealm(T, altars, town) {
  if (altars.length > MAX_ROOMS) throw new Error(`The Rune Realm only has room for ${MAX_ROOMS} altars.`);
  layoutAltars = altars; const props = [], rooms = [];
  const fillBox = (ox, oy, w, ch) => { for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) T[oy + y][ox + x] = (x === 0 || y === 0 || x === w - 1 || y === w - 1) ? '#' : ch; };
  const hub = { ox: REALM.x0, oy: REALM.y0 }; fillBox(hub.ox, hub.oy, REALM.size, 'q');
  const hubArrive = { x: hub.ox + 31, y: hub.oy + 55 };
  props.push({ kind: 'portal', id: 'hub_out', x: hub.ox + 31, y: hub.oy + 58, dest: { ...town.arrive }, label: 'Portal to town', col: 0xe3b341 });
  altars.forEach((a, i) => {
    const { ox, oy } = roomOrigin(i), cx = ox + 15, cy = oy + 14; fillBox(ox, oy, ROOM, a.floor);
    a.x = cx; a.y = cy; props.push({ kind: 'altar', altar: a.id, x: cx, y: cy });
    const arrive = { x: cx, y: oy + 26 }, [hx, hy] = HUB_PORTALS[i];
    props.push({ kind: 'portal', id: `to_${a.id}`, x: hub.ox + hx, y: hub.oy + hy, dest: arrive, label: `${a.name.replace(/ altar$/i, '')} portal`, col: a.col });
    props.push({ kind: 'portal', id: `from_${a.id}`, x: cx, y: oy + 28, dest: { x: hub.ox + hx, y: hub.oy + hy + 1 }, label: 'Portal to the hub', col: a.col });
    const style = THEME_ITEMS[a.id] || 'crystal';
    for (const [dx, dy] of PILLARS) props.push({ kind: 'decor', style: 'pillar', rune: a.id, col: a.col, x: cx + dx, y: cy + dy });
    for (const [dx, dy] of THEMED) props.push({ kind: 'decor', style, rune: a.id, col: a.col, x: cx + dx, y: cy + dy });
    for (const [dx, dy] of CRYSTALS) props.push({ kind: 'decor', style: 'crystal', rune: a.id, col: a.col, x: cx + dx, y: cy + dy });
    rooms.push({ id: a.id, name: a.name.replace(/ altar$/i, '') + ' Room', col: a.col, x: cx, y: cy, ox, oy, size: ROOM });
  });
  const hc = { x: hub.ox + 31, y: hub.oy + 31 };
  for (const [dx, dy] of [[-10, -10], [10, -10], [-10, 10], [10, 10], [0, -22], [0, 22], [-22, 0], [22, 0], [-26, -26], [26, -26], [-26, 26], [26, 26], [-14, 0], [14, 0], [0, -14], [0, 14]]) props.push({ kind: 'decor', style: 'pillar', rune: 'hub', col: 0xe3b341, x: hc.x + dx, y: hc.y + dy });
  for (const [dx, dy] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [-20, -8], [20, -8], [-20, 8], [20, 8], [-8, -20], [8, -20], [-8, 20], [8, 20]]) props.push({ kind: 'decor', style: 'crystal', rune: 'hub', col: 0xc27ae0, x: hc.x + dx, y: hc.y + dy });
  props.push({ kind: 'portal', id: 'town_portal', x: town.portal.x, y: town.portal.y, dest: hubArrive, label: 'Portal to the Rune Realm', col: 0x9a6cf0 });
  return { props, info: { x0: REALM.x0, y0: REALM.y0, size: REALM.size, hub: { x: hc.x, y: hc.y, ox: hub.ox, oy: hub.oy, size: REALM.size }, rooms } };
}
