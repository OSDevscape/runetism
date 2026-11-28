import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';
import { CloudSync } from '../src/sync.js';

test('cloud sync sends the active pet inside equip (no schema change)', () => {
  const data = loadData(), game = new Game(data, buildWorld(data), { rng: mulberry32(2) });
  const p = game.addPlayer(game.newCharacter('Pet'), () => {});
  const sync = new CloudSync({ url: 'https://x.test', key: 'k' });
  assert.equal(sync.rows(game, p, game.serialize(p), true).player.equip.pet, undefined);
  game.givePet(p, data.config.pets.defs.find((d) => d.id === 'rocky'));
  assert.equal(sync.rows(game, p, game.serialize(p), true).player.equip.pet, 'rocky');
  assert.equal(p.equip.pet, undefined, 'real equipment is untouched');
});

test('pets columns are sent for the leaderboard, and an old database without them still syncs', async () => {
  const data = loadData(), game = new Game(data, buildWorld(data), { rng: mulberry32(3) });
  const p = game.addPlayer(game.newCharacter('Pets2'), () => {});
  game.givePet(p, data.config.pets.defs[0]); game.givePet(p, data.config.pets.defs[1]);
  const calls = [];
  const fetchFn = async (url, o) => { const body = JSON.parse(o.body); calls.push({ url, body }); if (url.includes('/players') && body[0] && 'pet_count' in body[0] && globalThis.__oldDb) return { ok: false, status: 400, text: async () => 'column pet_count does not exist' }; return { ok: true, status: 201, text: async () => '' }; };
  const rows = new CloudSync({ url: 'https://x.test', key: 'k' }).rows(game, p, game.serialize(p), true).player;
  assert.equal(rows.pet_count, 2); assert.deepEqual(rows.pets, [data.config.pets.defs[0].id, data.config.pets.defs[1].id]);
  globalThis.__oldDb = true;
  const sync = new CloudSync({ url: 'https://x.test', key: 'k', fetchFn, log: { warn() {} } });
  await sync.player(game, p, game.serialize(p), true); globalThis.__oldDb = false;
  const pl = calls.filter((c) => c.url.includes('/players')); assert.equal(pl.length, 2); assert.ok(!('pet_count' in pl[1].body[0])); assert.ok(calls.some((c) => c.url.includes('player_skills')));
});
