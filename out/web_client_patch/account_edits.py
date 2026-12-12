"""Log out and Remake character, always visible (client side). Same edit format as client_edits.py.
His client already had a Log out button, but only at the bottom of the Settings tab. This adds an account bar at the top of the
side panel (bottom of the sheet on phones): signed-in name, "Remake" (two clicks: it asks "Sure?" first) and "Log out".
Log out = exactly his steps (send `forget` with the saved token, clear osd.remember, set the session flag so the login screen
does not auto-sign-in again, reload) plus a clean close of the socket (code 1000). The Settings button now calls the same function.
Remake sends {type:'relook'} and opens his own creator (Cancel stays available). The server only lets a character that already
has a look change it next to Poppy the Stylist ("Walk closer to Poppy."); patch/server_relook.py lets a `relook` open a
5-minute window to change it anywhere. Without that server patch the Save still works next to Poppy only."""

HELPERS = """// ---- account bar: Log out + Remake character (see patch/account_edits.py) ----
function doLogout() {
  const r = remembered(); if (r) send({ type: 'forget', token: r.token }); setRemembered(null);
  try { sessionStorage.setItem('osd.noauto', '1'); } catch {}
  setTimeout(() => { try { if (S.ws) S.ws.close(1000, 'logout'); } catch {} }, 60); setTimeout(() => location.reload(), 250);
}
// character switcher for testing: the server keeps ONE character per account (characters/<name>.json), so switching = log out,
// then pick a recent user name here (names only, never passwords) or "+ New" and create a fresh account
const recentNames = () => { try { const r = JSON.parse(localStorage.getItem('osd.recent') || '[]'); return Array.isArray(r) ? r.filter((n) => /^[A-Za-z0-9]{3,12}$/.test(n)).slice(0, 6) : []; } catch { return []; } };
function addRecent(n) { try { localStorage.setItem('osd.recent', JSON.stringify([n, ...recentNames().filter((x) => x.toLowerCase() !== n.toLowerCase())].slice(0, 6))); } catch {} }
function renderRecent() {
  let r = $('recent'); if (!r) { r = document.createElement('div'); r.id = 'recent'; $('pw').insertAdjacentElement('afterend', r); }
  r.innerHTML = '<small>Switch character:</small>' + recentNames().map((n) => `<button class="btn" data-rn="${esc(n)}">${esc(n)}</button>`).join('') + '<button class="btn" id="recentNew" title="Make up a new name, pick a password, click Create account">+ New</button>';
  r.querySelectorAll('[data-rn]').forEach((b) => b.onclick = () => { $('u').value = b.dataset.rn; $('pw').focus(); });
  $('recentNew').onclick = () => { $('u').value = 'Hero' + String(Math.floor(Math.random() * 9000) + 1000); $('pw').value = ''; $('err').textContent = 'Pick a password, then click Create account.'; $('pw').focus(); };
}
renderRecent();
let remakeArmed = 0;
function mountAccount() {
  addRecent(S.name); renderRecent();
  let a = $('acct'); if (!a) { a = document.createElement('div'); a.id = 'acct'; $('side').insertBefore(a, $('side').firstChild); }
  a.innerHTML = `<span class="who" title="Signed in as ${esc(S.name)}">${esc(S.name)}</span><button class="btn" id="acctRemake" title="Change how your hero looks: hair, eyes, skin, clothes">Remake</button><button class="btn" id="acctOut" title="Log out and return to the login screen">Log out</button>`;
  $('acctOut').onclick = doLogout;
  $('acctRemake').onclick = () => {
    if (!remakeArmed || Date.now() - remakeArmed > 4000) { remakeArmed = Date.now(); $('acctRemake').textContent = 'Sure?'; setTimeout(() => { remakeArmed = 0; if ($('acctRemake')) $('acctRemake').textContent = 'Remake'; }, 4000); return; }
    remakeArmed = 0; $('acctRemake').textContent = 'Remake'; send({ type: 'relook' }); openCreator(false);
  };
}
"""
ACCT_HELPERS = ("replace", "function connect(create) {", HELPERS + "function connect(create) {")
ACCT_MOUNT = ("replace", "$('login').style.display = 'none'; $('hud').style.display = 'block';", "$('login').style.display = 'none'; $('hud').style.display = 'block'; mountAccount();")
ACCT_SETTINGS = ("replace",
 "$('sLogout').onclick = () => { const r = remembered(); if (r) send({ type: 'forget', token: r.token }); setRemembered(null); try { sessionStorage.setItem('osd.noauto', '1'); } catch {} setTimeout(() => location.reload(), 150); };",
 "$('sLogout').onclick = doLogout;")

ACCOUNT_EDITS = [
  ("account bar: doLogout, mountAccount", *ACCT_HELPERS),
  ("welcome: mount the account bar", *ACCT_MOUNT),
  ("Settings > Log out uses doLogout", *ACCT_SETTINGS),
]
