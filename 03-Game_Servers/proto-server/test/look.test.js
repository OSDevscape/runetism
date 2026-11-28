import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';

const data = loadData();
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(5) }); const add = (c) => { const p = game.addPlayer(c, (m) => p.out.push(m)); p.out = []; return p; }; return { game, add }; };
const GOOD = { hs: 3, hc: 11, eye: 6, skin: 4, shirt: 20, pants: 9, shoes: 12 };

test('appearance has lots of options in every category', () => {
  const a = data.appearance; assert.ok(a.hairStyles.length >= 10); for (const k of ['hairColors', 'eyes', 'skin', 'shirt', 'pants', 'shoes']) assert.ok(a[k].length >= 12, k);
  for (const k of ['hairColors', 'eyes', 'skin', 'shirt', 'pants', 'shoes']) for (const o of a[k]) assert.match(o.hex, /^#[0-9a-f]{6}$/i);
});

test('a brand-new character must create a look; the first save works anywhere and is remembered', () => {
  const { game, add } = mk(); const p = add(game.newCharacter('Kid', true)); assert.equal(p.look, null);
  assert.equal(game.playerView(p).look, undefined);
  game.handle(p, { type: 'look', look: GOOD }); assert.deepEqual(p.look, GOOD); assert.deepEqual(game.playerView(p).look, GOOD);
  const q = add({ ...JSON.parse(JSON.stringify(game.serialize(p))), name: 'Kid2' }); assert.deepEqual(q.look, GOOD);
  const again = add({ ...game.newCharacter('Kid3', true), ...{ look: null } }); assert.equal(again.look, null, 'relog before finishing asks again');
});

test('bad looks are refused (out of range, wrong type, missing parts)', () => {
  const { game, add } = mk(); const p = add(game.newCharacter('Kid', true));
  for (const bad of [{ ...GOOD, hs: 99 }, { ...GOOD, hc: -1 }, { ...GOOD, eye: 1.5 }, { ...GOOD, skin: '3' }, { hs: 0 }, null, 'red', { ...GOOD, hc: 20 }]) { game.handle(p, { type: 'look', look: bad }); assert.equal(p.look, null, JSON.stringify(bad)); }
  assert.equal(game.normalizeLook({ ...GOOD, extra: '#ff0000' }).extra, undefined, 'only palette indices are kept');
});

test('old characters keep working (no forced creator) and need Poppy to change their look', () => {
  const { game, add } = mk(); const c = game.newCharacter('Old'); assert.equal('look' in c, false);
  const p = add(c); assert.equal(p.look, undefined); const poppy = game.world.props.find((q) => q.kind === 'npc' && q.npcId === 'stylist');
  p.x = 30; p.y = 33; game.handle(p, { type: 'look', look: GOOD }); assert.equal(p.look, undefined, 'too far from Poppy');
  p.x = poppy.x; p.y = poppy.y + 2; game.handle(p, { type: 'look', look: GOOD }); assert.deepEqual(p.look, GOOD);
  game.handle(p, { type: 'look', look: { ...GOOD, hs: 0 } }); assert.equal(p.look.hs, 0, 'changeable again');
});

test('talking to Poppy opens the stylist (guide first time, then straight to the mirror)', () => {
  const { game, add } = mk(); const p = add(game.newCharacter('T')); const pr = game.world.props.find((q) => q.kind === 'npc' && q.npcId === 'stylist');
  const talk = () => { p.x = pr.x; p.y = pr.y + 2; game.handle(p, { type: 'npc', id: 'stylist' }); game.tick(); game.tick(); return p.out.filter((m) => m.type === 'stylistOpen').at(-1); };
  assert.equal(talk().first, true); assert.equal(talk().first, false);
});
