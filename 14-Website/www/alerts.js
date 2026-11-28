// Alerts: tells you when a player you follow gains a level, or when someone passes you on the total-XP leaderboard.
// It works by checking the database every few minutes while the site / app is open, and comparing with what it saw last time
// (stored on this device). The first check only remembers things, so you never get a flood of old news.
// Delivery: the phone's own notification (Capacitor Local Notifications plugin, if the app has it) or the browser's Notification API,
// and always a list on the Account page. True background push (app closed) needs a push service; see 14-Website/README.md.
import { follows, getAccount, slugOf, alertSettings, seen, save } from './social.js?v=3';

// pure part (tested): what changed between the last look and now?
export function levelNews(prevLevels, nowLevels, name, skillName) {
  const out = [];
  if (!prevLevels) return out;
  for (const [sk, lv] of Object.entries(nowLevels)) if (prevLevels[sk] != null && lv > prevLevels[sk]) out.push(`${name} reached level ${lv} ${skillName(sk)}!`);
  return out;
}
export function passedNews(prevBoard, nowBoard, mySlug, nameOf) {
  // boards are arrays of slugs, best first. "Passed" = somebody who was below you last time is above you now.
  if (!prevBoard || !mySlug) return [];
  const was = prevBoard.indexOf(mySlug), is = nowBoard.indexOf(mySlug); if (was < 0) return [];
  const below = new Set(prevBoard.slice(was + 1)), out = [];
  const limit = is < 0 ? nowBoard.length : is;
  for (let i = 0; i < limit; i++) if (below.has(nowBoard[i])) out.push(`${nameOf(nowBoard[i])} passed you on the leaderboard${is >= 0 ? ` (you are now #${is + 1})` : ''}!`);
  return out;
}

export async function notify(title, body) {
  try {
    const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (LN && LN.schedule) { await LN.schedule({ notifications: [{ id: Math.floor(Math.random() * 2e9), title, body }] }); return 'phone'; }
    if ('Notification' in window && Notification.permission === 'granted') { new Notification(title, { body, icon: 'icon-192.png' }); return 'browser'; }
  } catch {}
  return 'list';
}
export async function askPermission() {
  try {
    const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (LN && LN.requestPermissions) { const r = await LN.requestPermissions(); return r.display === 'granted' ? 'granted' : 'denied'; }
    if ('Notification' in window) return await Notification.requestPermission();
  } catch {}
  return 'unsupported';
}
export function addInbox(text) { const s = seen(); s.inbox = [{ t: Date.now(), text }, ...(s.inbox || [])].slice(0, 30); save(); }
export const inbox = () => { const s = seen(); return (s.inbox || []).slice(0, 30); };

// one check. deps = { api, lvlOfXp, sname } so this file does not need the rest of the site
export async function check(deps) {
  const st = alertSettings(); if (!st.on || (st.push && window.__pushOn)) return []; // phone push is doing this job already
  const S = seen(), news = [];
  if (st.followLevels) for (const f of follows()) {
    let rows; try { rows = await deps.api('player_skills?player=eq.' + encodeURIComponent(f.slug) + '&select=skill,xp'); } catch { continue; }
    const now = Object.fromEntries(rows.map((r) => [r.skill, deps.lvlOfXp(Number(r.xp))]));
    news.push(...levelNews(S['lv:' + f.slug], now, f.name, deps.sname)); S['lv:' + f.slug] = now;
  }
  const me = slugOf(getAccount());
  if (st.passed && me) {
    try {
      const rows = await deps.api('players?select=slug,name,total_xp&order=total_xp.desc&limit=100'), names = Object.fromEntries(rows.map((r) => [r.slug, r.name])), board = rows.map((r) => r.slug);
      news.push(...passedNews(S.board, board, me, (s) => names[s] || s)); S.board = board;
    } catch {}
  }
  if (news.length) { S.inbox = [...news.map((n) => ({ t: Date.now(), text: n })), ...(S.inbox || [])].slice(0, 30); for (const n of news) await notify('Runetism', n); }
  save(); return news;
}
let timer = null;
export function start(deps, everyMs = 300000) {
  clearInterval(timer); const go = () => { if (document.visibilityState !== 'hidden') check(deps).catch(() => {}); };
  go(); timer = setInterval(go, everyMs); document.addEventListener('visibilitychange', go);
}
