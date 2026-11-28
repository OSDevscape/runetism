// Account, Calendar (placeholder) and My Friends pages.
import * as soc from './social.js?v=3';
import * as al from './alerts.js?v=2';

export const homeTabs = (on) => `<div class="tabs"><a href="#/" class="${on === 'hi' ? 'on' : ''}">Hiscores</a><a href="#/friends" class="${on === 'fr' ? 'on' : ''}">My Friends</a></div>`;

export function calendarPage(c) {
  c.app.innerHTML = `<div class="card"><h2>Calendar</h2><p>Competitions will be here.</p><p class="muted">Coming soon: events and XP competitions with start and end dates.</p></div>`;
}

export async function friendsPage(c) {
  const { app, api, esc, nf, since, ago, data } = c, list = soc.follows(); let days = 7;
  const draw = async () => {
    const per = ['day', 'week', 'month'][[1, 7, 30].indexOf(days)];
    if (!list.length) { app.innerHTML = homeTabs('fr') + `<div class="card"><h2>My Friends</h2><p class="muted">You are not following anyone yet. Open a player page and press <b>☆ Follow</b>. The list is stored on this device only.</p></div>`; return; }
    app.innerHTML = homeTabs('fr') + `<div class="card"><h2>My Friends</h2><div class="pills" id="fp"><span class="muted" style="align-self:center">Gains over:</span>${[[1, 'Day'], [7, 'Week'], [30, 'Month']].map(([d, l]) => `<button data-d="${d}" class="${d === days ? 'on' : ''}">${l}</button>`).join('')}</div><div id="fl"><span class="muted">Loading…</span></div></div>`;
    app.querySelectorAll('#fp button').forEach((b) => (b.onclick = () => { days = +b.dataset.d; draw(); }));
    const slugs = list.map((f) => f.slug);
    const [rows, gains] = await Promise.all([
      api('players?slug=in.(' + slugs.map(encodeURIComponent).join(',') + ')&select=slug,name,online,last_seen,total_level,total_xp,combat').catch(() => []),
      Promise.all(slugs.map((s) => api('rpc/player_gains', { p_slug: s, p_since: since(days) }).catch(() => []))),
    ]);
    const by = Object.fromEntries(rows.map((r) => [r.slug, r]));
    const body = list.map((f, i) => {
      const p = by[f.slug], g = gains[i] || [], tot = g.reduce((a, x) => a + Math.max(0, Number(x.gained)), 0), top = g[0] && Number(g[0].gained) > 0 ? g[0] : null;
      return [p ? `<a href="#/p/${f.slug}"><span class="dot ${p.online ? 'on' : ''}"></span>${esc(p.name)}</a>` : `${esc(f.name)} <span class="muted">(private or not found)</span>`, p ? nf(p.total_level) : '–', p ? (p.online ? 'online' : ago(p.last_seen)) : '–', tot ? '+' + nf(tot) : '<span class="muted">0</span>', top ? esc((data.skills.find((s) => s.id === top.skill) || {}).name || top.skill) : '–', `<button class="unf" data-s="${f.slug}" title="Unfollow">✕</button>`];
    });
    document.getElementById('fl').innerHTML = c.table(['Player', 'Total level', 'Seen', `XP this ${per}`, 'Top skill', ''], body);
    app.querySelectorAll('.unf').forEach((b) => (b.onclick = () => { soc.unfollow(b.dataset.s); friendsPage(c); }));
  };
  await draw();
}

export async function accountPage(c) {
  const { app, api, esc, nf, ago } = c;
  const draw = async () => {
    const name = soc.getAccount(), st = soc.alertSettings(), fl = soc.follows(), perm = 'Notification' in window ? Notification.permission : 'unsupported';
    let info = '';
    if (name) { try { const [p] = await api('players?slug=eq.' + encodeURIComponent(soc.slugOf(name)) + '&select=slug,name,combat,total_level,total_xp,online,last_seen'); info = p ? `<p>Found <a href="#/p/${p.slug}"><b>${esc(p.name)}</b></a>: combat ${p.combat}, total level ${nf(p.total_level)}, ${p.online ? 'online now' : 'last seen ' + ago(p.last_seen)}.</p>` : '<p class="muted">No public player with that name yet (check the spelling, or they keep their profile private). It is still saved.</p>'; } catch { info = ''; } }
    const inbox = al.inbox();
    app.innerHTML = `<div class="card"><h2>Account</h2><p class="muted">Your character name. It becomes the default player for <b>Compare Players</b> and for alerts, and will be used for Clans too. It is saved on this device only.</p>
      <form id="af" class="cmpf"><input id="an" maxlength="24" placeholder="Your character name" value="${esc(name)}" autocomplete="off"><button>Save</button>${name ? '<button type="button" id="aclr">Clear</button>' : ''}</form>${info}</div>
    <div class="card"><h2>Alerts</h2><p class="muted">Get a notification when a player you follow gains a level, or when someone passes you on the total-XP leaderboard. Checked every few minutes while the app or site is open.</p>
      <label class="chk"><input type="checkbox" id="aon" ${st.on ? 'checked' : ''}> Turn alerts on</label>
      <label class="chk"><input type="checkbox" id="afl" ${st.followLevels ? 'checked' : ''}> A player I follow levels up</label>
      <label class="chk"><input type="checkbox" id="apa" ${st.passed ? 'checked' : ''}> Someone passes me on the leaderboard ${name ? '' : '<span class="muted">(needs your character name above)</span>'}</label>
      ${c.push.available() ? `<label class="chk"><input type="checkbox" id="apush" ${st.push ? 'checked' : ''}> Also send them as phone push notifications (works when the app is closed)</label><p class="muted" id="apst">${st.push ? (c.push.status.registered ? 'Push is on for this phone.' : c.push.status.error || 'Setting up push…') : ''}</p>` : '<p class="muted">Phone push (app closed) is available in the Android app.</p>'}
      <p class="muted" id="aperm">${st.on ? (perm === 'granted' ? 'Notifications allowed.' : perm === 'denied' ? 'Notifications are blocked in this browser, so alerts will only show in the list below.' : '') : ''}</p>
      <h3 class="sub">Recent alerts</h3>${inbox.length ? inbox.map((n) => `<div class="ach"><span>${esc(n.text)}</span><span class="muted">${ago(n.t)}</span></div>`).join('') : '<p class="muted">Nothing yet.</p>'}</div>
    <div class="card"><h2>Home-screen widget</h2>${soc.widgetAvailable() ? `<p>Shows your skills as tiles on your phone's home screen, like your profile. Make the widget taller to see more. ${name ? 'It follows <b>' + esc(name) + '</b>.' : 'Set your character name above first.'}</p><p class="muted">Press and hold an empty spot on your home screen, choose <b>Widgets</b>, then <b>Runetism Skills</b>. It refreshes about every 30 minutes and when you save your name here.</p>` : '<p class="muted">Available in the Android app: press and hold the home screen, choose Widgets, then Runetism Skills. It shows the character saved above.</p>'}</div>
    <div class="card"><h2>Following (${fl.length})</h2>${fl.length ? fl.map((f) => `<div class="ach"><a href="#/p/${f.slug}">${esc(f.name)}</a><button class="unf" data-s="${f.slug}">Unfollow</button></div>`).join('') : '<p class="muted">Nobody yet. Press ☆ Follow on a player page.</p>'}</div>`;
    document.getElementById('af').onsubmit = (e) => { e.preventDefault(); soc.setAccount(document.getElementById('an').value); soc.syncWidget(c.base, c.anonKey); draw(); };
    const clr = document.getElementById('aclr'); if (clr) clr.onclick = () => { soc.setAccount(''); draw(); };
    document.getElementById('aon').onchange = async (e) => { soc.setAlert('on', e.target.checked); if (e.target.checked) { await al.askPermission(); al.start(c.alertDeps); } draw(); };
    const ap = document.getElementById('apush'); if (ap) ap.onchange = async (e) => { soc.setAlert('push', e.target.checked); if (e.target.checked) { if (!soc.alertSettings().on) soc.setAlert('on', true); await c.push.enable(c); await new Promise((r) => setTimeout(r, 1500)); } else await c.push.disable(c); draw(); };
    document.getElementById('afl').onchange = (e) => soc.setAlert('followLevels', e.target.checked);
    document.getElementById('apa').onchange = (e) => soc.setAlert('passed', e.target.checked);
    app.querySelectorAll('.unf').forEach((b) => (b.onclick = () => { soc.unfollow(b.dataset.s); draw(); }));
  };
  await draw();
}
