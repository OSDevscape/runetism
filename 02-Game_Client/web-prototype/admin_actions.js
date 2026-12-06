// Admin panel buttons shared by the game and the website's Admin Dashboard. '@' = target player, %x = the field with that key.
export const ADM = [
  ['Moderation', 'mod', [['Kick', 'kick @ %r'], ['Timeout', 'timeout @ %m %r'], ['Mute', 'mute @ %m %r'], ['Unmute', 'unmute @'], ['Inspect', 'inspect @'], ['Go to', 'goto @'], ['Ban', 'ban @ %r', 1], ['Unban', 'unban @', 1]]],
  ['XP & levels', 'admin', [['Set XP', 'setxp @ %s %v'], ['Add XP', 'addxp @ %s %v'], ['Set level', 'setlevel @ %s %v'], ['Reset skill', 'resetskill @ %s'], ['Set all lvls', 'setall @ %v'], ['Reset ALL', 'resetall @'], ['Heal', 'heal @']]],
  ['Items', 'admin', [['Give', 'give @ %i %q'], ['Take', 'take @ %i %q'], ['Clear pack', 'clearinv @'], ['Clear gear', 'clearequip @']]],
  ['Trading cards (prizes)', 'admin', [['Give coins', 'tcgcoins @ %c'], ['Give packs', 'tcgpack @ %tp %tn']]],
  ['World', 'admin', [['Bring', 'bring @'], ['Tele x,y', 'tele @ %x %y'], ['God on', 'god @ on'], ['God off', 'god @ off'], ['Add Fame', 'addfame @ %v'], ['Reset jobs', 'resetjobs @'], ['Spawn', 'spawn %mon %n'], ['Announce', 'announce %a'], ['Audit log', 'audit 15'], ['Reset PIN', 'resetpin @'], ['Slayer pts', 'slayerpoints @ %v'], ['Clear task', 'canceltask @'], ['Comm log', 'commlog 15'], ['Make mod', 'setrole @ mod'], ['Remove mod', 'setrole @ player']]],
];
export const ADMIN_IDS = { r: 'aR', m: 'aM', s: 'aS', v: 'aV', i: 'aI', q: 'aQ', mon: 'aMon', n: 'aN', c: 'aC', tp: 'aTP', tn: 'aTN', a: 'aA', x: 'aX', y: 'aY' };
// fills a button's command template; val(fieldId) returns what is typed in that field
export const fillTemplate = (tpl, target, val) => tpl.replace(/@/g, target).replace(/%(\w+)/g, (_, k) => val(ADMIN_IDS[k])).replace(/\s+/g, ' ').trim();
