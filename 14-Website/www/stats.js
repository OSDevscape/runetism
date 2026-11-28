// Server stats page: total players, total XP, kills per day, most-trained skill.
export async function statsPage(c) {
  const { app, api, esc, nf, data, since, sicon, table } = c;
  let days = 7, S = null, shownBy = 'server';
  const load = async () => {
    try { S = await api('rpc/server_stats', { p_since: since(days) }); shownBy = 'server'; }
    catch {
      // the database function is not installed yet (run migrate_v4_to_v5.sql): work out what we can from the public tables
      const [pl, sk] = await Promise.all([api('players?select=total_xp,online&limit=20000'), api('player_skills?select=skill,xp&limit=50000')]);
      const by = {}; for (const r of sk) by[r.skill] = (by[r.skill] || 0) + Number(r.xp);
      S = { players: pl.length, online: pl.filter((p) => p.online).length, total_xp: pl.reduce((a, p) => a + Number(p.total_xp), 0), kills_gained: null, skills: Object.entries(by).map(([skill, gained]) => ({ skill, gained })).sort((a, b) => b.gained - a.gained) }; shownBy = 'tables';
    }
  };
  const draw = () => {
    const top = (S.skills || [])[0], per = S.kills_gained == null ? null : S.kills_gained / days;
    const big = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
    app.innerHTML = `<div class="card"><h2>Server stats</h2><div class="pills" id="sp">${[[1, 'Day'], [7, 'Week'], [30, 'Month']].map(([d, l]) => `<button data-d="${d}" class="${d === days ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="stats">${big(nf(S.players), 'Total players')}${big(nf(S.online), 'Online now')}${big(nf(S.total_xp), 'Total XP')}${big(per == null ? '–' : nf(Math.round(per)), 'Kills per day')}${big(S.kills_gained == null ? '–' : nf(S.kills_gained), `Kills this ${['day', 'week', 'month'][[1, 7, 30].indexOf(days)]}`)}</div>
      <h2 style="margin-top:16px">Most-trained skill</h2>${top && Number(top.gained) > 0 ? `<div class="mts">${sicon(top.skill)} <b>${esc((data.skills.find((s) => s.id === top.skill) || {}).name || top.skill)}</b> <span class="muted">${shownBy === 'server' ? '+' + nf(top.gained) + ' XP this ' + ['day', 'week', 'month'][[1, 7, 30].indexOf(days)] : nf(top.gained) + ' XP in total'}</span></div>` : '<p class="muted">Nobody has trained yet.</p>'}
      ${(S.skills || []).length ? table(['Skill', shownBy === 'server' ? 'XP gained' : 'Total XP'], S.skills.filter((s) => Number(s.gained) > 0).slice(0, 8).map((s) => [`${sicon(s.skill)} ${esc((data.skills.find((x) => x.id === s.skill) || {}).name || s.skill)}`, nf(s.gained)])) : ''}
      ${shownBy === 'tables' ? '<p class="muted">Kills per day and gains by period need one database update: run <code>07-Infrastructure/supabase/migrate_v4_to_v5.sql</code> in Supabase.</p>' : ''}
      <p class="muted">Only players who share their profile are counted.</p></div>`;
    app.querySelectorAll('#sp button').forEach((b) => (b.onclick = async () => { days = +b.dataset.d; await load(); draw(); }));
  };
  await load(); draw();
}
