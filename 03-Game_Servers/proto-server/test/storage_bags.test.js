import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { newStorage, normalizeStorage, upgradeCost } from '../src/storage.js';

const sc = loadData().config.storage;
test('chest is 5 bags of 60 = 300 slots, upgrades come on top', () => {
  assert.equal(sc.bags, 5); assert.equal(sc.bagSlots, 60); assert.equal(newStorage(sc).slots, 300);
  assert.equal(upgradeCost(newStorage(sc), sc), sc.upgradeBaseCost); assert.ok(sc.maxSlots > 300);
});
test('old chests keep their items and their bought upgrades', () => {
  const old = { slots: 56, items: [{ id: 'logs', qty: 9 }, null, { id: 'bone', qty: 2 }] }; // 40 + 2 upgrades
  const st = normalizeStorage(old, sc);
  assert.equal(st.slots, 300 + 16); assert.equal(st.items[0].qty, 9); assert.equal(st.items[2].id, 'bone'); assert.equal(st.ver, 2);
  const again = normalizeStorage(st, sc); assert.equal(again.slots, 316, 'migrating twice must not add slots again');
  assert.equal(normalizeStorage({ slots: 99999, items: [] }, sc).slots, sc.maxSlots);
});
