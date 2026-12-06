// Copies the shared art code + game data into www/ so the site is fully static (works in a browser AND inside Capacitor).
import { cpSync, mkdirSync, copyFileSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), www = join(here, 'www');
mkdirSync(join(www, 'data'), { recursive: true });
copyFileSync(join(root, '02-Game_Client/web-prototype/art.js'), join(www, 'art.js'));
copyFileSync(join(root, '02-Game_Client/web-prototype/monster_models.js'), join(www, 'monster_models.js'));
copyFileSync(join(root, '02-Game_Client/web-prototype/admin_actions.js'), join(www, 'admin_actions.js'));
copyFileSync(join(root, '02-Game_Client/web-prototype/tcg_ui.js'), join(www, 'tcg_ui.js')); copyFileSync(join(root, '02-Game_Client/web-prototype/tcg.css'), join(www, 'tcg.css'));
{ const { loadData } = await import(pathToFileURL(join(root, '03-Game_Servers/proto-server/src/data.js')).href), { buildTcg, infoOf } = await import(pathToFileURL(join(root, '03-Game_Servers/proto-server/src/tcg.js')).href), d = loadData(); writeFileSync(join(www, 'data', 'tcg.json'), JSON.stringify(infoOf(buildTcg({ items: d.items, monsters: d.monsters, config: d.config, guilds: d.guilds })))); } // every card (the game uses the same code)
copyFileSync(join(root, '02-Game_Client/web-prototype/content.js'), join(www, 'content.js'));
copyFileSync(join(root, '02-Game_Client/web-prototype/flair.js'), join(www, 'flair.js'));
copyFileSync(join(root, '02-Game_Client/web-prototype/flair3d.js'), join(www, 'flair3d.js'));
copyFileSync(join(root, '02-Game_Client/web-prototype/skillicons.js'), join(www, 'skillicons.js'));
copyFileSync(join(root, '02-Game_Client/web-prototype/rankicons.js'), join(www, 'rankicons.js'));
copyFileSync(join(root, '06-Game_Data/ranks.json'), join(www, 'data', 'ranks.json'));
copyFileSync(join(root, '03-Game_Servers/proto-server/src/competition.js'), join(www, 'competition.js')); // Skill of the Week schedule: the same code the game server uses
writeFileSync(join(www, 'data', 'competition.json'), JSON.stringify(JSON.parse(readFileSync(join(root, '06-Game_Data/config.json'), 'utf8')).competition));
cpSync(join(root, '02-Game_Client/web-prototype/vendor'), join(www, 'vendor'), { recursive: true });
for (const f of ['skills', 'monsters', 'achievements', 'appearance']) copyFileSync(join(root, '06-Game_Data', f + '.json'), join(www, 'data', f + '.json'));
{ // items.json carries the three sell prices: Marla (cheapest), High Alchemy, and the guild helpers (pay the most, only for what they buy)
  const C = JSON.parse(readFileSync(join(root, '06-Game_Data/config.json'), 'utf8')), items = JSON.parse(readFileSync(join(root, '06-Game_Data/items.json'), 'utf8'));
  const guilds = C.npcs.filter((n) => (n.buys || []).length && n.role === 'supply');
  for (const it of items) { it.alch = Math.max(1, Math.floor(it.value * C.alchemy.payRate)); const by = guilds.filter((n) => n.buys.includes(it.id)).map((n) => n.name); if (by.length) { it.guild = Math.max(1, Math.floor(it.value * C.shop.guildSellRate)); it.guildBy = by; } }
  writeFileSync(join(www, 'data', 'items.json'), JSON.stringify(items)); }
{ const P = JSON.parse(readFileSync(join(root, '06-Game_Data/config.json'), 'utf8')).pets; writeFileSync(join(www, 'data', 'pets.json'), JSON.stringify([...P.defs.map((d) => ({ ...d, kind: 'skilling' })), ...(P.monsterDefs || []).map((d) => ({ ...d, kind: 'monster' }))])); }
{ const { makeXpTable } = await import(pathToFileURL(join(root, '03-Game_Servers/proto-server/src/xp.js')).href); const C = JSON.parse(readFileSync(join(root, '06-Game_Data/config.json'), 'utf8')); writeFileSync(join(www, 'data', 'xptable.json'), JSON.stringify(makeXpTable(C.xpCurve, C.maxLevel))); }
if (!existsSync(join(www, 'config.js'))) copyFileSync(join(here, 'config.example.js'), join(www, 'config.js'));
console.log('www/ ready');

// maps.json: both layers of the world (rows of tile characters + places) for the Maps page. Built from the real world generator.
{
  const { loadData } = await import(pathToFileURL(join(root, '03-Game_Servers/proto-server/src/data.js')).href);
  const W = await import(pathToFileURL(join(root, '03-Game_Servers/proto-server/src/world.js')).href);
  const d = loadData(), w = W.buildWorld(d);
  const U = W.UNDER_Y, defs = Object.keys(d.nodes), mdefs = Object.keys(d.monsters);
  const slice = (y0) => w.rows.slice(y0, y0 + 256).map((r) => r.slice(0, 256));
  const places = w.props.filter((p) => ['stairs', 'rope', 'portal', 'npc', 'shop', 'chest', 'commchest', 'furnace', 'anvil', 'range', 'workbench'].includes(p.kind) && p.kind !== 'decor')
    .map((p) => [p.kind, p.x, p.y, p.label || p.npcId || p.id || p.kind]);
  const out = {
    version: JSON.parse(readFileSync(join(root, '03-Game_Servers/proto-server/package.json'), 'utf8')).version,
    under: U, surface: slice(0), underworld: slice(U),
    regions: d.regions.regions.map((r) => ({ id: r.id, name: r.name, cell: r.cell })),
    nodeDefs: defs.map((i) => [d.nodes[i].name, d.nodes[i].skill, d.nodes[i].reqLevel]), nodes: w.nodes.map((n) => [defs.indexOf(n.def), n.x, n.y]),
    monsterDefs: mdefs.map((i) => [d.monsters[i].name, d.monsters[i].level]), monsters: w.monsterSpawns.map((m) => [mdefs.indexOf(m.def), m.x, m.y]),
    places, floors: W.FLOOR_ORIGIN,
    realm: { x0: w.realm.x0, y0: w.realm.y0, size: w.realm.size, hub: w.realm.hub, rooms: w.realm.rooms.map((r) => ({ id: r.id, name: r.name, x: r.x, y: r.y, ox: r.ox, oy: r.oy, col: '#' + r.col.toString(16).padStart(6, '0') })) },
    town: { x: 128, y: 128 },
  };
  const { buildWiki } = await import(pathToFileURL(join(here, 'wiki_data.mjs')).href);
  const wiki = buildWiki(d, w, W); writeFileSync(join(www, 'data', 'wiki.json'), JSON.stringify(wiki)); console.log('wiki.json', Math.round(JSON.stringify(wiki).length / 1024) + ' KB', wiki.items.length + ' items', wiki.monsters.length + ' monsters');
  writeFileSync(join(www, 'data', 'maps.json'), JSON.stringify(out)); console.log('maps.json', Math.round(JSON.stringify(out).length / 1024) + ' KB');
}
// logos + app icons
const logo = join(root, '10-Marketing/logo'); mkdirSync(join(here, 'resources'), { recursive: true });
copyFileSync(join(logo, 'hiscores-mark.svg'), join(www, 'logo.svg')); copyFileSync(join(logo, 'icon-hiscores-192.png'), join(www, 'icon-192.png')); copyFileSync(join(logo, 'icon-hiscores-512.png'), join(www, 'icon-512.png'));
copyFileSync(join(logo, 'icon-hiscores-1024.png'), join(here, 'resources/icon.png')); // used by: npx @capacitor/assets generate --android
