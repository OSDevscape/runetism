// Inventory = array of null | { id, qty }. Pure functions so they are easy to test.
export function makeInventory(n) { return Array(n).fill(null); }

export function count(inv, id) {
  let c = 0;
  for (const s of inv) if (s && s.id === id) c += s.qty;
  return c;
}

export function freeSlots(inv) { return inv.reduce((a, s) => a + (s ? 0 : 1), 0); }

// Adds qty of item; returns leftover that did not fit (0 = all added).
export function addItem(inv, itemDef, qty) {
  if (qty <= 0) return 0;
  if (itemDef.stack) {
    const s = inv.find((x) => x && x.id === itemDef.id);
    if (s) { s.qty += qty; return 0; }
    const i = inv.indexOf(null);
    if (i < 0) return qty;
    inv[i] = { id: itemDef.id, qty };
    return 0;
  }
  let left = qty;
  for (let i = 0; i < inv.length && left > 0; i++) {
    if (!inv[i]) { inv[i] = { id: itemDef.id, qty: 1 }; left--; }
  }
  return left;
}

// Removes qty (across slots); returns false and changes nothing if not enough.
export function removeItem(inv, id, qty, fromFront = false) { // fromFront: take from the first slots (cooking/crafting uses the first item)
  if (count(inv, id) < qty) return false;
  let left = qty;
  for (let k = 0; k < inv.length && left > 0; k++) {
    const i = fromFront ? k : inv.length - 1 - k;
    const s = inv[i];
    if (!s || s.id !== id) continue;
    const take = Math.min(s.qty, left);
    s.qty -= take; left -= take;
    if (s.qty === 0) inv[i] = null;
  }
  return true;
}
