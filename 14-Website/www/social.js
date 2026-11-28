// Things the website remembers on THIS device only (localStorage): your account character, the players you follow, alert settings.
// Nothing here is sent anywhere.
const K = 'runetism.web.v1';
const blank = () => ({ account: '', follows: [], alerts: { on: false, followLevels: true, passed: true, push: false }, seen: {} });
let cache = null;
export function load() {
  if (cache) return cache;
  try { cache = { ...blank(), ...JSON.parse(localStorage.getItem(K) || '{}') }; } catch { cache = blank(); }
  cache.alerts = { ...blank().alerts, ...(cache.alerts || {}) }; cache.follows = Array.isArray(cache.follows) ? cache.follows : []; return cache;
}
const listeners = [];
export const onChange = (fn) => { listeners.push(fn); };
export function save() { try { localStorage.setItem(K, JSON.stringify(cache || blank())); } catch {} for (const f of listeners) { try { f(); } catch {} } }
export const slugOf = (name) => String(name || '').trim().toLowerCase();
export const getAccount = () => load().account;          // the character name (display form) the account page stored
export function setAccount(name) { load().account = String(name || '').trim().slice(0, 24); save(); }
export const follows = () => load().follows.slice();
export const isFollowing = (slug) => load().follows.some((f) => f.slug === slug);
export function follow(slug, name) { const s = load(); if (!s.follows.some((f) => f.slug === slug)) s.follows.push({ slug, name: name || slug }); save(); }
export function unfollow(slug) { const s = load(); s.follows = s.follows.filter((f) => f.slug !== slug); delete s.seen['lv:' + slug]; save(); }
export const toggleFollow = (slug, name) => { if (isFollowing(slug)) { unfollow(slug); return false; } follow(slug, name); return true; };
export const alertSettings = () => load().alerts;
export function setAlert(k, v) { load().alerts[k] = v; save(); }
export const seen = () => load().seen;

// Android app only: tell the home-screen widget which character to show (the app exposes window.RunetismWidget). Does nothing in a browser.
// the skill list (id, name, colour, pixel icon) the home-screen widget draws, set once by the app after its data loads
let skillMeta = [];
export const setSkillMeta = (m) => { skillMeta = m; };
export function syncWidget(base, key) {
  try { const w = window.RunetismWidget, n = getAccount(); if (w && w.save && n) { w.save(slugOf(n), n, base, key, JSON.stringify(skillMeta)); return true; } } catch {}
  return false;
}
export const widgetAvailable = () => !!(window.RunetismWidget && window.RunetismWidget.save);
