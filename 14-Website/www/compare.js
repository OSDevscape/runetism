// Compare two players side by side, with skill deltas.
import { getAccount, slugOf } from './social.js?v=3';
export async function comparePage(c, a, b) {
  const { app, api, esc, nf, data, sicon, lvlOfXp } = c;
  const form = (x, y) => `<form id="cf" class="cmpf"><input id="ca" placeholder="Player 1" value="${esc(x || '')}" autocomplete="off"><span>vs</span><input id="cb" placeholder="Player 2" value="${esc(y || '')}" autocomplete="off"><button>Compare</button></form>`;
  const acct = getAccount(); a = a || slugOf(acct);
  const bind = () => { const f = document.getElementById('cf'); f.onsubmit = (e) => { e.preventDefault(); const x = slugOf(f.ca.value), y = slugOf(f.cb.value); if (x && y) location.hash = `#/compare/${encodeURIComponent(x)}/${encodeURIComponent(y)}`; }; };
  if (!a || !b) { app.innerHTML = `<div class="card"><h2>Compare players</h2>${form(acct, '')}<p class="muted">${acct ? 'Player 1 is your account character. Type a second player.' : 'Type two players. Tip: set your character on the Account page and it fills in Player 1 for you.'}</p></div>`; bind(); return; }
  const get = async (slug) => { const [pl] = await api('players?slug=eq.' + encodeURIComponent(slug) + '&select=slug,name,combat,total_level,total_xp,online'); if (!pl) return null; const sk = await api('player_skills?player=eq.' + encodeURIComponent(slug) + '&select=skill,xp,level'); pl.sk = Object.fromEntries(sk.map((r) => [r.skill, Number(r.xp)])); return pl; };
  const [A, B] = await Promise.all([get(a), get(b)]);
  if (!A || !B) { app.innerHTML = `<div class="card"><h2>Compare players</h2>${form(a, b)}<p class="muted">${!A ? esc(a) : esc(b)} was not found, or keeps their profile private.</p></div>`; bind(); return; }
  const d = (x, y) => { const v = x - y; return v === 0 ? '<span class="muted">=</span>' : `<span class="${v > 0 ? 'up' : 'dn'}">${v > 0 ? '+' : ''}${nf(v)}</span>`; };
  const row = (label, x, y, fmt = nf) => `<tr><td class="n ${x > y ? 'win' : ''}">${fmt(x)}</td><td class="mid">${label}</td><td class="n ${y > x ? 'win' : ''}">${fmt(y)}</td><td class="n">${d(x, y)}</td></tr>`;
  const skills = data.skills.map((s) => { const xa = A.sk[s.id] || 0, xb = B.sk[s.id] || 0; return `<tr><td class="n ${xa > xb ? 'win' : ''}">${lvlOfXp(xa)} <small class="muted">${nf(xa)}</small></td><td class="mid">${sicon(s.id)} ${esc(s.name)}</td><td class="n ${xb > xa ? 'win' : ''}">${lvlOfXp(xb)} <small class="muted">${nf(xb)}</small></td><td class="n">${d(xa, xb)} <small class="muted">xp</small></td></tr>`; }).join('');
  const wins = data.skills.filter((s) => (A.sk[s.id] || 0) > (B.sk[s.id] || 0)).length, losses = data.skills.filter((s) => (B.sk[s.id] || 0) > (A.sk[s.id] || 0)).length;
  app.innerHTML = `<div class="card"><h2>Compare players</h2>${form(A.name, B.name)}
    <div class="cmphead"><a href="#/p/${A.slug}"><b>${esc(A.name)}</b></a><span class="muted">${wins} skills ahead</span><span class="vs">vs</span><span class="muted">${losses} skills ahead</span><a href="#/p/${B.slug}"><b>${esc(B.name)}</b></a></div>
    <table class="cmp"><tr><th class="n">${esc(A.name)}</th><th></th><th class="n">${esc(B.name)}</th><th class="n">Difference</th></tr>${row('Combat level', A.combat, B.combat)}${row('Total level', A.total_level, B.total_level)}${row('Total XP', Number(A.total_xp), Number(B.total_xp))}${skills}</table></div>`;
  bind();
}
