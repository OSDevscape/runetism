// Discord Notifier (inspired by RuneLite's Dink). Sends a Discord webhook message when something happens in the game:
// collection log (new item), achievements, pets, levels, loot, deaths, slayer jobs, quests. Runs entirely in the player's browser:
// the webhook URLs are saved only on this computer (plugin settings) and are never sent to the game server.
import { registerPlugin } from './plugins.js?v=11';
import { skillIcon } from './skillicons.js?v=3';

// Default embed colours (the Runetism Discord palette). #A67C3D 'Antique Gold' is the colour for general game notifications.
const OFFICIAL = '#A67C3D';
const CATS = [['clog', 'Collection log', '#C9A227', '📖'], ['ach', 'Achievements', '#9B59D0', '🏆'], ['pet', 'Pets', '#F07820', '🐾'], ['level', 'Levels', '#4169E1', '📈'],
  ['loot', 'Loot', '#2E9B45', '💰'], ['death', 'Death', '#000001', '💀'], ['slayer', 'Slayer', '#A11212', '⚔️'], ['quest', 'Quests', '#808890', '📜'], ['guild', "Adventurers' Guild", '#008B8B', '🧭']];
const DEFAULT_MSG = { clog: '{player} has a new item: {item}!', ach: '{player} unlocked the achievement {achievement}!', pet: '{player} found a pet: {pet}!', level: '{player} reached level {level} {skill}!',
  loot: '{player} received {item} x{qty} from {monster} (worth {value} gold).', death: '{player} has died!', slayer: '{player} finished a Slayer job: {count} {monster}. Streak: {streak}.', quest: '{player} completed the quest {quest}!',
  guild: '{player} finished a {period} guild job: {job}. +{marks} Marks, +{fame} Fame.' };
const HOOK = /^https:\/\/(?:(?:ptb|canary)\.)?(?:discord|discordapp)\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+(?:\?[\w=&-]*)?$/;
const hexToInt = (h, d) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); return m ? parseInt(m[1], 16) : parseInt(String(d).replace('#', ''), 16); };
const isUrl = (u) => /^https?:\/\/\S+$/i.test(String(u || '').trim());
const fmt = (n) => Math.round(n).toLocaleString('en-US');

const catSettings = (key, extra = []) => [
  { key: key + 'On', label: 'Enable', type: 'bool', default: false },
  { key: key + 'Msg', label: 'Custom notification message', type: 'textarea', default: '', placeholder: DEFAULT_MSG[key], rows: 2 },
  ...extra];
const SETTINGS = [
  { key: 'primary', label: 'Primary webhook URL', type: 'text', secret: true, default: '', placeholder: 'https://discord.com/api/webhooks/…' },
  { type: 'group', label: 'Webhook URL per category', settings: [
    ...CATS.map(([k, n]) => ({ key: k + 'Hook', label: n, type: 'textarea', secret: true, default: '', rows: 2, placeholder: 'Empty = use the primary webhook' }))] },
  { type: 'group', label: 'Collection log', settings: catSettings('clog', [{ key: 'clogCur', label: 'Ignore Gold and Marks', type: 'bool', default: true }]) },
  { type: 'group', label: 'Achievements', settings: catSettings('ach') },
  { type: 'group', label: 'Pets', settings: catSettings('pet', [{ key: 'petKind', label: 'Which pets', type: 'select', default: 'all', options: [['all', 'All pets'], ['skilling', 'Skilling pets only'], ['monster', 'Monster pets only']] }]) },
  { type: 'group', label: 'Levels', settings: catSettings('level', [{ key: 'levelMin', label: 'Minimum level to notify', type: 'number', default: 1, min: 1, max: 99 }, { key: 'levelEvery', label: 'Notify every', type: 'select', default: '1', options: [['1', 'Every level'], ['5', 'Every 5 levels'], ['10', 'Every 10 levels'], ['99', 'Level 99 only']] }]) },
  { type: 'group', label: 'Loot', settings: catSettings('loot', [{ key: 'lootMin', label: 'Minimum value to notify (gold)', type: 'number', default: 1000, min: 0 }, { key: 'lootCur', label: 'Count Gold and Marks in the value', type: 'bool', default: false }]) },
  { type: 'group', label: 'Death', settings: catSettings('death', [{ key: 'deathWhere', label: 'Include where you died', type: 'bool', default: true }]) },
  { type: 'group', label: 'Slayer', settings: catSettings('slayer', [{ key: 'slayerEvery', label: 'Only every Nth streak (1 = every job)', type: 'number', default: 1, min: 1 }]) },
  { type: 'group', label: 'Quests', settings: catSettings('quest') },
  { type: 'group', label: "Adventurers' Guild", settings: catSettings('guild', [{ key: 'guildPeriod', label: 'Which jobs', type: 'select', default: 'all', options: [['all', 'All jobs'], ['daily', 'Daily only'], ['weekly', 'Weekly only'], ['monthly', 'Monthly only'], ['long', 'Weekly and monthly']] }]) },
  { type: 'group', label: 'Advanced (Discord embed)', settings: [
    { key: 'useEmbed', label: 'Send as an embed', type: 'bool', default: true },
    { key: 'username', label: 'Bot name override', type: 'text', default: '', placeholder: 'Runetism' },
    { key: 'avatar', label: 'Bot avatar image URL', type: 'text', default: '', placeholder: 'https://…/avatar.png' },
    { key: 'content', label: 'Message above the embed (e.g. @here)', type: 'text', default: '' },
    { key: 'color', label: 'Embed colour (hex, empty = the category colour)', type: 'text', default: '', placeholder: '#A67C3D' },
    { key: 'title', label: 'Embed title override', type: 'text', default: '', placeholder: 'Empty = category name' },
    { key: 'thumbOn', label: 'Thumbnail picture (item, skill icon, pet or a small icon for each kind of message)', type: 'bool', default: true },
    { key: 'image', label: 'Large image URL', type: 'text', default: '' },
    { key: 'author', label: 'Show the player as author', type: 'bool', default: true },
    { key: 'authorIcon', label: 'Author icon URL', type: 'text', default: '' },
    { key: 'footer', label: 'Footer text', type: 'text', default: 'Runetism' },
    { key: 'logoFooter', label: 'Hiscore logo in the footer', type: 'bool', default: true },
    { key: 'stamp', label: 'Show the time', type: 'bool', default: true },
    { key: 'fields', label: 'Add detail fields (item, value, level …)', type: 'bool', default: true }] },
];

// ---- sending: one message at a time, polite to Discord's rate limit ----
const Q = []; let busy = false; const LOG = [];
const note = (ok, cat, text) => { LOG.unshift({ ok, cat, text, t: Date.now() }); LOG.length = Math.min(LOG.length, 12); };
async function pump(api) {
  if (busy) return; busy = true;
  while (Q.length) {
    const { url, body, cat, logo, thumb } = Q.shift();
    try {
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'wait=false', { method: 'POST', ...(await payload(body, logo, thumb)) });
      if (r.status === 429) { const j = await r.json().catch(() => ({})); Q.unshift({ url, body, cat, logo, thumb }); await new Promise((res) => setTimeout(res, Math.min(10000, (j.retry_after || 2) * 1000 + 200))); continue; }
      note(r.ok, cat, r.ok ? 'sent' : 'Discord said no (HTTP ' + r.status + '). Check the webhook URL.');
    } catch { note(false, cat, 'could not reach Discord'); }
    api.refresh(); await new Promise((res) => setTimeout(res, 1100));
  }
  busy = false; api.refresh();
}
// Pictures travel INSIDE the message as attached files, so no website address is needed: the Hiscore logo (footer icon) and the
// thumbnail (an item or skill icon, scaled up sharply from the game's own pixel art).
const LOGO = 'hiscore_logo.png', THUMB = 'thumb.png'; let logoBlob = null;
const pngOf = (dataUrl, size = 128) => new Promise((res) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingEnabled = im.width > size; x.imageSmoothingQuality = 'high'; const k = Math.min(size / im.width, size / im.height); x.drawImage(im, (size - im.width * k) / 2, (size - im.height * k) / 2, im.width * k, im.height * k); c.toBlob((b) => res(b), 'image/png'); }; im.onerror = () => res(null); im.src = dataUrl; });
async function payload(body, logo, thumb) {
  let tb = thumb ? await pngOf(thumb) : null; if (logo) { try { logoBlob ||= await (await fetch('./' + LOGO)).blob(); } catch { logoBlob = null; } }
  const b = JSON.parse(JSON.stringify(body)); // drop what could not be loaded, so the message still goes out
  for (const e of b.embeds || []) { if (thumb && !tb) delete e.thumbnail; if (logo && !logoBlob && e.footer) delete e.footer.icon_url; }
  if (!tb && !(logo && logoBlob)) return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) };
  const f = new FormData(); f.append('payload_json', JSON.stringify(b)); let n = 0;
  if (logo && logoBlob) f.append('files[' + n++ + ']', logoBlob, LOGO);
  if (tb) f.append('files[' + n++ + ']', tb, THUMB);
  return { body: f };
}
const fill = (tpl, v) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
// Build and queue one notification. `v` = the values for {placeholders}; `f` = detail fields [[name, value]].
function notify(api, cat, v, f = [], force = false, thumb = null) {
  const st = api.settings.all(), [, cname, defCol, emoji] = CATS.find((c) => c[0] === cat);
  if (!force && !st[cat + 'On']) return;
  const url = String(st[cat + 'Hook'] || '').trim() || String(st.primary || '').trim();
  if (!HOOK.test(url)) { if (force) note(false, cat, 'no valid Discord webhook URL set'); api.refresh(); return; }
  const me = api.S.name || 'Adventurer', vals = { player: me, ...v }, text = fill(st[cat + 'Msg'] || DEFAULT_MSG[cat], vals);
  const body = { allowed_mentions: { parse: [] } }; let logo = false;
  if (st.username) body.username = String(st.username).slice(0, 80); if (isUrl(st.avatar)) body.avatar_url = st.avatar.trim();
  if (String(st.content || '').trim()) { body.content = String(st.content).slice(0, 200); body.allowed_mentions = { parse: ['everyone', 'roles', 'users'] }; }
  if (!st.useEmbed) body.content = ((body.content ? body.content + '\n' : '') + text).slice(0, 2000);
  else {
    const e = { title: String(st.title || (emoji + ' ' + cname)).slice(0, 250), description: text.slice(0, 3500), color: hexToInt(st.color, defCol || OFFICIAL) };
    if (st.fields && f.length) e.fields = f.slice(0, 8).map(([name, value]) => ({ name: String(name).slice(0, 200), value: String(value).slice(0, 900) || '-', inline: true }));
    if (st.thumbOn && thumb) e.thumbnail = { url: 'attachment://' + THUMB }; if (isUrl(st.image)) e.image = { url: st.image.trim() };
    if (st.author) e.author = { name: me, ...(isUrl(st.authorIcon) ? { icon_url: st.authorIcon.trim() } : {}) };
    if (String(st.footer || '').trim() || st.logoFooter) e.footer = { text: String(st.footer || '').slice(0, 2000) || '\u200b', ...(st.logoFooter ? { icon_url: 'attachment://' + LOGO } : {}) };
    if (st.logoFooter) logo = true;
    if (st.stamp) e.timestamp = new Date().toISOString();
    body.embeds = [e];
  }
  Q.push({ url, body, cat: cname, logo, thumb: st.thumbOn && thumb ? thumb : null }); pump(api);
}

registerPlugin({
  id: 'discord', name: 'Discord Notifier', tagline: 'Send game events to a Discord channel', order: 4, defaultEnabled: false,
  icon: (c, a) => { a.poly(c, [[3, 6], [21, 6], [21, 17], [11, 17], [6, 21], [7, 17], [3, 17]], '#5865f2'); a.circ(c, 8.5, 11.5, 1.6, '#fff'); a.circ(c, 15.5, 11.5, 1.6, '#fff'); },
  settings: SETTINGS,
  onWelcome(api) { // remember what is already in the pack so only NEW items count for the collection log
    if (!api.data.get('seeded', false)) { api.data.set('seen', inv(api)); api.data.set('seeded', true); }
  },
  onState(api) {
    if (!api.settings.get('clogOn')) return; const seen = new Set(api.data.get('seen', [])), items = api.S.info.defs.items, st = api.settings.all(); let changed = false;
    for (const id of inv(api)) if (!seen.has(id)) { seen.add(id); changed = true; const d = items[id]; if (!d || d.noteOf || (st.clogCur && (id === 'gold' || id === 'marks'))) continue; notify(api, 'clog', { item: d.name }, [['Item', d.name], ['Value', fmt(d.value || 0) + ' gold']], false, api.host.iconUrl(id)); }
    if (changed) api.data.set('seen', [...seen]);
  },
  onEvent(ev, api) {
    const S = api.S, me = S.myId, st = api.settings.all(), info = S.info; if (!info) return;
    if (ev.type === 'achievement' && (!ev.to || ev.to === me)) { const a = (info.achievements || []).find((x) => x.id === ev.id); notify(api, 'ach', { achievement: ev.name || (a && a.name) || ev.id }, [['Achievement', ev.name || ev.id], ['Description', (a && a.desc) || '-']]); }
    else if (ev.type === 'petFound' && ev.id === me) {
      const sk = (info.pets || []).find((x) => x.id === ev.pet), mp = (info.monsterPets || []).find((x) => x.id === ev.pet), kind = mp ? 'monster' : 'skilling', want = st.petKind || 'all';
      if (want === 'all' || want === kind) notify(api, 'pet', { pet: (sk || mp || {}).name || ev.pet }, [['Pet', (sk || mp || {}).name || ev.pet], ['Type', kind === 'monster' ? 'Monster pet' : 'Skilling pet']], false, (api.host.petPic && api.host.petPic(ev.pet, mp && mp.monster)) || null);
    } else if (ev.type === 'levelup' && (!ev.to || ev.to === me)) {
      const lv = ev.level, every = Number(st.levelEvery) || 1; if (lv < (Number(st.levelMin) || 1) || (every > 1 && lv % every !== 0 && lv !== 99)) return;
      const sk = (info.defs.skills[ev.skill] || {}).name || ev.skill; let total = 0; for (const k of Object.keys(info.defs.skills)) total += lvlOf(info, S.me.skills[k] || 0);
      notify(api, 'level', { skill: sk, level: lv }, [['Skill', sk], ['Level', lv], ['Total level', total]], false, skillIcon(ev.skill));
    } else if (ev.type === 'lootdrop' && (!ev.to || ev.to === me)) {
      const items = info.defs.items, mon = (info.defs.monsters[ev.monster] || {}).name || ev.monster; let total = 0, best = null;
      for (const d of ev.drops) { const def = items[d.id]; if (!def) continue; const cur = d.id === 'gold' || d.id === 'marks'; const v = (cur && !st.lootCur ? 0 : (def.value || 0) * d.qty); total += v; if (!best || v > best.v) best = { v, d, def }; }
      if (total < (Number(st.lootMin) || 0) || !best) return;
      notify(api, 'loot', { item: best.def.name, qty: fmt(best.d.qty), monster: mon, value: fmt(total) }, [['Monster', mon], ['Drops', ev.drops.map((d) => `${(items[d.id] || {}).name || d.id} x${fmt(d.qty)}`).join(', ')], ['Value', fmt(total) + ' gold']], false, api.host.iconUrl(best.d.id));
    } else if (ev.type === 'death' && ev.id === me) {
      const where = st.deathWhere ? ` at ${ev.x}, ${ev.y}` : ''; notify(api, 'death', { x: ev.x, y: ev.y, where }, st.deathWhere ? [['Where', `${ev.x}, ${ev.y}`]] : [], false, skillIcon('n_death'));
    } else if (ev.type === 'slayerDone' && (!ev.to || ev.to === me)) {
      if (ev.streak % (Number(st.slayerEvery) || 1) !== 0) return;
      notify(api, 'slayer', { monster: ev.name, count: ev.count, streak: ev.streak, gold: fmt(ev.gold), points: ev.points }, [['Monster', `${ev.count} ${ev.name}`], ['Reward', `${fmt(ev.gold)} gold, ${ev.points} points`], ['Streak', ev.streak]], false, skillIcon('n_slayer'));
    } else if (ev.type === 'guildJob' && (!ev.to || ev.to === me)) {
      const w = st.guildPeriod || 'all'; if (w !== 'all' && !(w === 'long' ? ev.period !== 'daily' : ev.period === w)) return;
      const pn = ev.period[0].toUpperCase() + ev.period.slice(1), rk = ((info.ranks && info.ranks.ranks) || [])[Math.max(0, (ev.rank || 1) - 1)];
      notify(api, 'guild', { period: ev.period, job: ev.name, marks: ev.marks, fame: ev.rep, streak: ev.streak }, [['Job', ev.name], ['Type', pn], ['Reward', `${ev.marks} Marks, ${ev.rep} Fame`], ['Streak', ev.streak], ...(rk ? [['Rank', rk.title]] : [])], false, skillIcon('n_guild'));
    } else if (ev.type === 'quest' && (!ev.to || ev.to === me)) notify(api, 'quest', { quest: ev.name || ev.id }, [['Quest', ev.name || ev.id]], false, skillIcon('n_quest'));
  },
  panel: {
    render(el, api) {
      const st = api.settings.all(), set = CATS.filter(([k]) => st[k + 'On']).map((c) => c[1]), ok = HOOK.test(String(st.primary || '').trim()) || CATS.some(([k]) => HOOK.test(String(st[k + 'Hook'] || '').trim()));
      el.innerHTML = `<div class="pmute">${ok ? 'A webhook is set.' : '<b>No webhook yet.</b> Open ⚙ and paste your Discord webhook URL.'} Switched on: ${set.length ? set.join(', ') : 'nothing yet'}.</div>
      <div class="prow"><select class="dtest">${CATS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><button class="pbtn" data-t="1">Send test</button></div>
      <div class="pmute">Webhook URLs stay on this computer. Treat them like a password.</div>${LOG.map((l) => `<div class="dlog ${l.ok ? '' : 'bad'}">${new Date(l.t).toLocaleTimeString()} · ${api.host.esc(l.cat)} · ${api.host.esc(l.text)}</div>`).join('') || '<div class="pmute">Nothing sent yet.</div>'}`;
      el.querySelector('[data-t]').onclick = () => { const k = el.querySelector('.dtest').value, S = api.S; const demo = { clog: [{ item: 'Dragon pickaxe' }, [['Item', 'Dragon pickaxe']]], ach: [{ achievement: 'Test achievement' }, [['Achievement', 'Test achievement']]], pet: [{ pet: 'Rocky' }, [['Pet', 'Rocky']]], level: [{ skill: 'Mining', level: 99 }, [['Skill', 'Mining'], ['Level', 99]]], loot: [{ item: 'Gold bar', qty: 3, monster: 'Test monster', value: '1,500' }, [['Value', '1,500 gold']]], death: [{ x: 0, y: 0, where: '' }, []], slayer: [{ monster: 'Marsh skitter', count: 12, streak: 3, gold: 80, points: 8 }, [['Streak', 3]]], quest: [{ quest: 'Test quest' }, []], guild: [{ period: 'daily', job: 'Kill 10 rats', marks: 12, fame: 30, streak: 2 }, [['Job', 'Kill 10 rats']]] }[k]; const its = S.info.defs.items, idOf = (n) => Object.keys(its).find((i) => its[i].name === n), pets = [...(S.info.pets || []), ...(S.info.monsterPets || [])], pt = pets.find((p) => p.name === 'Rocky') || pets[0];
        const th = { clog: idOf('Dragon pickaxe') && api.host.iconUrl(idOf('Dragon pickaxe')), loot: idOf('Gold bar') && api.host.iconUrl(idOf('Gold bar')), level: skillIcon('mining'), pet: pt && api.host.petPic && api.host.petPic(pt.id, pt.monster), death: skillIcon('n_death'), slayer: skillIcon('n_slayer'), quest: skillIcon('n_quest'), guild: skillIcon('n_guild') }[k] || null;
        notify(api, k, demo[0], demo[1], true, th); api.refresh(); };
    },
  },
});
const lvlOf = (info, xp) => { const t = info.xpTable; let lo = 1, hi = t.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= xp) lo = m; else hi = m - 1; } return lo; };
function inv(api) { const out = new Set(); for (const s of api.S.me.inv || []) if (s) out.add(s.id); for (const id of Object.values(api.S.me.equip || {})) if (id) out.add(id); return [...out]; }
