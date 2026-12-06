import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { CloudSync } from '../src/sync.js';

const mk = (name) => { const data = loadData(), game = new Game(data, buildWorld(data), { rng: mulberry32(4) }); const p = game.addPlayer(game.newCharacter(name), () => {}); p.inv = p.inv.map(() => null); return { data, game, p }; };

test('pack counts are synced for the website: totals per item, noted items merged, empty when the profile is private', () => {
  const { game, p } = mk('Inv1'); game.giveItem(p, 'logs', 5); game.giveItem(p, 'iron_sword', 1); game.giveItem(p, 'iron_sword', 1); game.giveItem(p, 'gold', 250);
  const sync = new CloudSync({ url: 'https://x.test', key: 'k' });
  assert.deepEqual(sync.rows(game, p, game.serialize(p), true).player.inv, { logs: 5, iron_sword: 2, gold: 250 });
  p.privacy.profile = false; assert.deepEqual(sync.rows(game, p, game.serialize(p), true).player.inv, {}, 'private profile sends an empty pack');
  p.privacy.profile = true; p.inv[10] = { id: 'note_iron_sword', qty: 3 }; assert.equal(sync.packCounts(p).iron_sword, 5);
});
test('an old database without the inv column still syncs', async () => {
  const { game, p } = mk('Inv2'); game.giveItem(p, 'logs', 2); const calls = [], warns = [];
  const fetchFn = async (url, o) => { const body = JSON.parse(o.body); calls.push({ url, body }); if (url.includes('/players') && body[0] && 'inv' in body[0]) return { ok: false, status: 400, text: async () => 'column "inv" of relation "players" does not exist' }; return { ok: true, status: 201, text: async () => '' }; };
  const sync = new CloudSync({ url: 'https://x.test', key: 'k', fetchFn, log: { warn: (m) => warns.push(String(m)) } });
  await sync.player(game, p, game.serialize(p), true);
  const pl = calls.filter((c) => c.url.includes('/players')); assert.equal(pl.length, 2); assert.ok(!('inv' in pl[1].body[0])); assert.ok(calls.some((c) => c.url.includes('player_skills')));
});
test('storage chest counts are synced as bank; private sends empty; old database without bank still syncs', async () => {
  const { game, p } = mk('Bank1'); p.storage.items[0] = { id: 'logs', qty: 400 }; p.storage.items[1] = { id: 'iron_sword', qty: 1 };
  const sync = new CloudSync({ url: 'https://x.test', key: 'k' });
  assert.deepEqual(sync.rows(game, p, game.serialize(p), true).player.bank, { logs: 400, iron_sword: 1 });
  p.privacy.profile = false; assert.deepEqual(sync.rows(game, p, game.serialize(p), true).player.bank, {}); p.privacy.profile = true;
  const calls = [];
  const fetchFn = async (url, o) => { const body = JSON.parse(o.body); calls.push({ url, body }); if (url.includes('/players') && body[0] && 'bank' in body[0]) return { ok: false, status: 400, text: async () => 'column "bank" of relation "players" does not exist' }; return { ok: true, status: 201, text: async () => '' }; };
  const s2 = new CloudSync({ url: 'https://x.test', key: 'k', fetchFn, log: { warn() {} } });
  await s2.player(game, p, game.serialize(p), true);
  const pl = calls.filter((c) => c.url.includes('/players')); assert.equal(pl.length, 2); assert.ok(!('bank' in pl[1].body[0]));
});
test('bank counts cover every bag (slots past the first 60) and merge stacks across bags', () => {
  const { game, p } = mk('Bank2'); p.storage.items[5] = { id: 'logs', qty: 100 }; p.storage.items[130] = { id: 'logs', qty: 50 }; p.storage.items[299] = { id: 'bone', qty: 7 };
  p.storage.slots = 316; while (p.storage.items.length < 316) p.storage.items.push(null); p.storage.items[315] = { id: 'iron_sword', qty: 1 }; // an Extra page
  const sync = new CloudSync({ url: 'https://x.test', key: 'k' });
  assert.deepEqual(sync.rows(game, p, game.serialize(p), true).player.bank, { logs: 150, bone: 7, iron_sword: 1 });
});
test('quest progress is synced for the website; private sends empty; old database without quests still syncs', async () => {
  const { game, p } = mk('Quest1'); const sync = new CloudSync({ url: 'https://x.test', key: 'k' });
  assert.equal(sync.rows(game, p, game.serialize(p), true).player.quests.list[0].state, 0);
  p.x = game.shop.x; p.y = game.shop.y + 1; p.guides.miner = true; game.handle(p, { type: 'questStart' }); game.questMeet(p, 'mage');
  const q = sync.rows(game, p, game.serialize(p), true).player.quests; assert.equal(q.list[0].state, 1); assert.equal(q.list[0].met, 2); assert.equal(q.list[0].total, 14); assert.equal(q.list[0].who.length, 2);
  assert.equal(q.list[0].done_at, null);
  p.quests.friendly_faces.state = 2; p.quests.friendly_faces.at = '2026-11-20T12:00:00.000Z'; assert.equal(sync.rows(game, p, game.serialize(p), true).player.quests.list[0].done_at, '2026-11-20T12:00:00.000Z'); p.quests.friendly_faces.state = 1; delete p.quests.friendly_faces.at;
  p.privacy.profile = false; assert.deepEqual(sync.rows(game, p, game.serialize(p), true).player.quests, {}); p.privacy.profile = true;
  const calls = [];
  const fetchFn = async (url, o) => { const body = JSON.parse(o.body); calls.push({ url, body }); if (url.includes('/players') && body[0] && 'quests' in body[0]) return { ok: false, status: 400, text: async () => 'column "quests" of relation "players" does not exist' }; return { ok: true, status: 201, text: async () => '' }; };
  const s2 = new CloudSync({ url: 'https://x.test', key: 'k', fetchFn, log: { warn() {} } });
  await s2.player(game, p, game.serialize(p), true);
  const pl = calls.filter((c) => c.url.includes('/players')); assert.equal(pl.length, 2); assert.ok(!('quests' in pl[1].body[0]));
});
