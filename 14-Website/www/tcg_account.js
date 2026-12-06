// Trading cards (0.85): the owner of a character can change their card sleeve and binder colour from the website / Android app.
// The password is checked by the game server (the same bridge as the Admin Dashboard) and is never kept on this device; only a random
// session token is, for this browser tab, for two hours.
const C = window.RUNETISM || {}, base = String(C.supabaseUrl || '').replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const hdr = { apikey: C.anonKey, ...(String(C.anonKey).startsWith('eyJ') ? { Authorization: 'Bearer ' + C.anonKey } : {}), 'content-type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* private mode */ } } };
async function call(fn, body) { const r = await fetch(base + '/rest/v1/rpc/' + fn, { method: 'POST', headers: hdr, body: JSON.stringify(body) }); const t = await r.text(); if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch { /* plain */ } throw new Error(/not logged in/.test(m) ? 'Your sign-in ended. Please sign in again.' : m); } return t ? JSON.parse(t) : null; }
async function request(kind, extra) {
  const id = uid(); await call('admin_submit', { p_id: id, p_kind: kind, ...extra }); const t0 = Date.now();
  while (Date.now() - t0 < 25000) { await sleep(Date.now() - t0 < 4000 ? 700 : 1500); const r = await call('admin_poll', { p_id: id }); if (r && r.status === 'done') return r.result; if (!r) throw new Error('The request was lost. Try again.'); }
  throw new Error('The game server did not answer. Is it running?');
}
// name = the character name (display form); returns the object tcg_ui.js expects as o.cog
export function tcgOwner(name) {
  const K = 'tcg.own.' + String(name).toLowerCase(), S = { token: ss.get(K + '.t'), own: null };
  try { S.own = JSON.parse(ss.get(K + '.o') || 'null'); } catch { S.own = null; }
  const keep = (r) => { S.token = r.token || S.token; if (r.own) S.own = r.own; ss.set(K + '.t', S.token); ss.set(K + '.o', JSON.stringify(S.own)); };
  const drop = () => { S.token = null; S.own = null; ss.set(K + '.t', null); ss.set(K + '.o', null); };
  return {
    session: () => !!(S.token && S.own),
    own: () => S.own || { sleeves: [], binders: [] },
    async login(pw) { const r = await request('plogin', { p_name: name, p_secret: pw }); if (r.ok) keep(r); return r; },
    async set(kind, id) { try { const r = await request('pset', { p_token: S.token, p_line: kind + ':' + id }); return r; } catch (x) { if (/sign-in ended/.test(x.message)) drop(); throw x; } },
  };
}
