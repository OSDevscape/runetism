import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/data.js';
import { buildWorld, mulberry32 } from '../src/world.js';
import { Game } from '../src/game.js';

const data = loadData();
const mk = () => { const game = new Game(data, buildWorld(data), { rng: mulberry32(5) }); const add = (c) => { const p = game.addPlayer(c || game.newCharacter('T'), (m) => p.out.push(m)); p.out = []; return p; }; return { game, add }; };

test('every helper NPC has a guide with the skills the owner asked for', () => {
  const want = { woodcutter: ['woodcutting'], firetender: ['firemaking'], fletcher: ['fletching'], miner: ['mining', 'essence'], smith: ['smithing'], farmer: ['farming'], crafter: ['crafting'], mage: ['runecrafting', 'cosmic'], fisher: ['fishing'], cook: ['cooking'], slayer: ['slayer', 'melee', 'ranged', 'magic', 'dungeon', 'points', 'prayer'] };
  for (const [npc, chs] of Object.entries(want)) { const ids = data.guides[npc].chapters.map((c) => c.id); for (const c of chs) assert.ok(ids.includes(c), `${npc} teaches ${c}`); }
});

test('guide and NPC text stays easy to read: short pages, short sentences, no long words', () => {
  const texts = []; for (const g of Object.values(data.guides)) { texts.push(g.intro); for (const c of g.chapters) { texts.push(c.title); texts.push(...c.pages); } }
  for (const n of data.config.npcs) texts.push(n.greeting);
  const LONG_OK = new Set(['Initiation', 'Recognition', 'Ascendancy', 'Transcendence', 'Runecrafting', 'Woodcutting', 'Firemaking', 'Fletching', 'Smithing', 'Crafting', 'Farming', 'Fishing', 'Cooking', 'enchanting', 'jewelry', 'Thornwood', 'shortbow', 'sapphire', 'emerald', 'unstrung', 'Greyoak', 'Accurate', 'Aggressive', 'Defensive', 'Slayer', 'Careful', 'potatoes', 'Potatoes', 'enchant', 'Enchant', 'Sardines', 'sardine', 'workbench', 'ingredients', 'Cosmic', 'arrowheads']);
  for (const t of texts) {
    const plain = t.replace(/\[\w+\]/g, '').trim(); const words = plain.split(/\s+/);
    assert.ok(words.length <= 18, `page too long: ${t}`);
    for (const sent of plain.split(/[.!?]+/).map((x) => x.trim()).filter(Boolean)) assert.ok(sent.split(/\s+/).length <= 14, `sentence too long: ${sent}`);
    for (const w of words) { const c = w.replace(/[^A-Za-z]/g, ''); assert.ok(c.length <= 9 || LONG_OK.has(c), `hard word "${c}" in: ${t}`); }
  }
});

test('first talk to an NPC opens the guide; later talks do not; it is remembered in the save', () => {
  const { game, add } = mk(); const p = add(); const npc = game.world.props.find((q) => q.kind === 'npc' && q.npcId === 'woodcutter');
  const talk = (id) => { const pr = game.world.props.find((q) => q.kind === 'npc' && q.npcId === id); p.x = pr.x; p.y = pr.y + 2; game.handle(p, { type: 'npc', id }); game.tick(); game.tick(); };
  talk('woodcutter'); assert.equal(p.out.filter((m) => m.type === 'npcOpen').at(-1).first, true);
  talk('woodcutter'); assert.equal(p.out.filter((m) => m.type === 'npcOpen').at(-1).first, false);
  talk('slayer'); assert.equal(p.out.filter((m) => m.type === 'slayer' && m.open).at(-1).first, true);
  const saved = game.serialize ? game.serialize(p) : game.saveView(p);
  assert.deepEqual(Object.keys(saved.guides).sort(), ['slayer', 'woodcutter']);
  const q = add(JSON.parse(JSON.stringify({ ...saved, name: 'T2' }))); assert.equal(q.guides.woodcutter, true); assert.equal(q.guides.fisher, undefined);
  assert.ok(Object.keys(game.staticInfo().guides).length === 14, 'guides sent to client');
});

test('new players are told where the guild houses are; returning players are not', () => {
  const { game, add } = mk(); const p = add(); const txt = game.events.filter((e) => e.to === p.id).map((e) => e.text).join(' ');
  assert.match(txt, /guild houses/); game.events = [];
  const c = game.newCharacter('R'); c.guides = { woodcutter: true }; const r = add(c); assert.equal(game.events.filter((e) => e.to === r.id && /guild houses/.test(e.text)).length, 0);
});
