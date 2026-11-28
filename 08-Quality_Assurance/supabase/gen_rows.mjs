import { loadData } from '../../03-Game_Servers/proto-server/src/data.js';
import { buildWorld, mulberry32 } from '../../03-Game_Servers/proto-server/src/world.js';
import { Game } from '../../03-Game_Servers/proto-server/src/game.js';
import { CloudSync } from '../../03-Game_Servers/proto-server/src/sync.js';
import fs from 'node:fs';
const data = loadData(); let t = Date.now(); const g = new Game(data, buildWorld(data), { rng: mulberry32(3), clock: () => t });
const out = [];
for (const [name, pub] of [['Alice', true], ['Hidden', false]]) {
  const p = g.addPlayer(g.newCharacter(name), () => {}); p.privacy.profile = pub;
  const m = g.monsters.find((x) => x.def.id === 'marsh_skitter'); m.alive = true; m.engaged = { [p.id]: g.t }; g.t += 12; g.killMonster(m, p);
  g.giveItem(p, 'bone', 2); g.giveItem(p, 'void_bones', 1); for (const id of ['bone', 'void_bones', 'bone']) { g.t++; g.bury(p, p.inv.findIndex((x) => x && x.id === id)); }
  p.skills.mining = g.xpTable[30]; g.addXp(p, 'mining', 5);
  const c = new CloudSync({ url: 'u', key: 'k' }); const r = c.rows(g, p, g.serialize(p), true);
  out.push(r);
  // an older snapshot (7 days ago) so gains are non-zero
  out.push({ oldsnap: { player: name.toLowerCase(), taken_at: new Date(t - 7 * 86400000).toISOString(), total_xp: 0, skills: { mining: 0 } } });
}
fs.writeFileSync('/tmp/pgt/rows.json', JSON.stringify(out));
