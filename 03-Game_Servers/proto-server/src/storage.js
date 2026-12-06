import crypto from 'node:crypto';
import { addItem } from './inventory.js';

// Pure helpers for personal / community storage. A storage is { pin, slots, items } where items is an
// array of length `slots` holding null | { id, qty } (same shape as the inventory, so inventory.js is reused).
export const PIN_RE = /^\d{4}$/;

export function newStorage(cfg) { return { pin: null, ver: 2, slots: cfg.baseSlots, items: Array(cfg.baseSlots).fill(null) }; }

// Accepts whatever was saved (or nothing) and returns a valid storage object. Never trusts saved sizes blindly.
export function normalizeStorage(raw, cfg) {
  const st = newStorage(cfg);
  if (!raw || typeof raw !== 'object') return st;
  // ver 2 = the 5-bag chest. Older chests had 40 slots + purchased upgrades: keep the purchased part on top of the new base.
  let want = Number.isInteger(raw.slots) ? raw.slots : cfg.baseSlots;
  if (raw.ver !== 2 && Number.isInteger(raw.slots) && cfg.oldBaseSlots) want = cfg.baseSlots + Math.max(0, raw.slots - cfg.oldBaseSlots);
  const slots = Math.max(cfg.baseSlots, Math.min(cfg.maxSlots, want));
  st.slots = slots; st.items = Array(slots).fill(null);
  if (Array.isArray(raw.items)) raw.items.slice(0, slots).forEach((s, i) => { if (s && typeof s.id === 'string' && Number.isInteger(s.qty) && s.qty > 0) st.items[i] = { id: s.id, qty: s.qty }; });
  if (raw.pin && typeof raw.pin.salt === 'string' && typeof raw.pin.hash === 'string') st.pin = { salt: raw.pin.salt, hash: raw.pin.hash };
  return st;
}

const hashPin = (pin, salt) => crypto.scryptSync(pin, salt, 32);
export function setPin(st, pin) { const salt = crypto.randomBytes(16).toString('hex'); st.pin = { salt, hash: hashPin(pin, salt).toString('hex') }; }
export function checkPin(st, pin) {
  if (!st.pin || typeof pin !== 'string') return false;
  return crypto.timingSafeEqual(hashPin(pin, st.pin.salt), Buffer.from(st.pin.hash, 'hex'));
}

// Cost of the NEXT slot upgrade, or null when at the cap. Cost rises with every upgrade bought.
export function upgradeCost(st, cfg) {
  if (st.slots >= cfg.maxSlots) return null;
  const bought = Math.round((st.slots - cfg.baseSlots) / cfg.slotsPerUpgrade);
  return cfg.upgradeBaseCost + cfg.upgradeCostStep * bought;
}
export function applyUpgrade(st, cfg) {
  const next = Math.min(cfg.maxSlots, st.slots + cfg.slotsPerUpgrade);
  while (st.items.length < next) st.items.push(null);
  st.slots = next;
}

// Move up to qty of the stack in from[slot] into `to`. Returns how many actually moved (0 = nothing / no room).
export function moveStack(from, slot, to, itemDefs, qty) {
  const s = from[slot]; if (!s) return 0;
  const want = Math.min(Number.isInteger(qty) && qty > 0 ? qty : s.qty, s.qty);
  const def = itemDefs[s.id]; if (!def) return 0;
  const moved = want - addItem(to, def, want);
  if (moved > 0) { s.qty -= moved; if (s.qty <= 0) from[slot] = null; }
  return moved;
}

// ---- chest stacking: EVERY item stacks to CHEST_STACK per chest slot (even gear that cannot stack in the pack) ----
export const CHEST_STACK = 9999;
// Adds n of id to the box, topping up existing stacks first. Returns the leftover that did not fit.
export function boxAdd(box, id, n) {
  for (let i = 0; i < box.length && n > 0; i++) { const s = box[i]; if (s && s.id === id && s.qty < CHEST_STACK) { const k = Math.min(n, CHEST_STACK - s.qty); s.qty += k; n -= k; } }
  for (let i = 0; i < box.length && n > 0; i++) if (!box[i]) { const k = Math.min(n, CHEST_STACK); box[i] = { id, qty: k }; n -= k; }
  return n;
}
// Pack -> chest. Stackable items move from the clicked stack; non-stackable ones are gathered from every pack slot (clicked first).
export function moveToBox(inv, slot, box, defs, qty, locked) { // locked: optional (slot) => true for slots that must stay put
  const s = inv[slot]; if (!s) return 0; const def = defs[s.id]; if (!def) return 0;
  const want = Number.isInteger(qty) && qty > 0 ? qty : Infinity; let moved = 0;
  const boxId = def.noteOf || s.id; // a note goes into the chest as the real item
  const order = def.stack ? [slot] : [slot, ...inv.map((x, i) => (x && x.id === s.id && i !== slot ? i : -1)).filter((i) => i >= 0 && !(locked && locked(i)))];
  for (const i of order) {
    if (moved >= want) break; const src = inv[i]; const take = Math.min(src.qty, want - moved); if (take <= 0) continue;
    const left = boxAdd(box, boxId, take); const done = take - left; if (!done) break;
    src.qty -= done; if (src.qty <= 0) inv[i] = null; moved += done; if (left) break;
  }
  return moved;
}
// Chest -> pack. Takes up to qty from the clicked chest slot (then other chest slots of the same id); non-stackables need one free pack slot each.
export function moveFromBox(box, slot, inv, defs, qty, noted = false) { // noted: hand the items over as one note stack (only for items that cannot stack)
  const s = box[slot]; if (!s) return 0; let def = defs[s.id]; if (!def) return 0;
  if (noted && !def.stack && defs['note_' + s.id]) def = defs['note_' + s.id];
  const want = Number.isInteger(qty) && qty > 0 ? qty : Infinity; let moved = 0;
  const order = [slot, ...box.map((x, i) => (x && x.id === s.id && i !== slot ? i : -1)).filter((i) => i >= 0)];
  for (const i of order) {
    if (moved >= want) break; const src = box[i]; const take = Math.min(src.qty, want - moved); if (take <= 0) continue;
    const done = take - addItem(inv, def, take); if (!done) break;
    src.qty -= done; if (src.qty <= 0) box[i] = null; moved += done; if (done < take) break;
  }
  return moved;
}
