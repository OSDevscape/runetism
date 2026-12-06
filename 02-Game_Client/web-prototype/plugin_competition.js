// Skill of the Week helper: shows how YOU are doing in this week's competition. Read-only: it only shows what the server
// already sends (me.comp). The leaderboard itself lives on the website; the rules are in the website Wiki > Competitions.
import { registerPlugin } from './plugins.js?v=11';
import { skillIcon } from './skillicons.js?v=3';

const nf = (n) => Math.round(n).toLocaleString('en-US');
let got = null; // { at: when the server told us, endsIn }
function left(c) { return got ? Math.max(0, c.endsIn - (performance.now() - got.at)) : c.endsIn; }
function span(ms) { const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s % 60}s`; }
const put = (el, h) => { if (el._h === h) return; el._h = h; el.innerHTML = h; };

registerPlugin({
  id: 'competition', name: 'Skill of the Week', tagline: 'Your progress in this week\'s competition', order: 5, defaultEnabled: true,
  icon: (c, a) => { a.poly(c, [[7, 3], [17, 3], [17, 9], [14, 13], [10, 13], [7, 9]], '#e6c068'); c.fillStyle = '#e6c068'; c.fillRect(11, 13, 2, 4); c.fillRect(8, 17, 8, 3); },
  settings: [],
  onState(api) { const c = api.S.me.comp; if (c && (!got || got.src !== c)) got = { src: c, at: performance.now() }; },
  panel: {
    live: true,
    render(el, api) {
      const c = api.S.me.comp, esc = api.host.esc, defs = api.host.skills();
      if (!c) { put(el, '<div class="pmute">Loading…</div>'); return; }
      if (!c.on) { put(el, `<div class="card ibox"><div class="ovh">🏆 Skill of the Week</div><div class="pmute">The first week begins in ${span(c.opensIn)}.</div></div>`); return; }
      const sk = defs[c.skill] || { name: c.skill }, lv = api.host.levelOf(c.skill), prev = c.prev && defs[c.prev.skill], best = c.best && defs[c.best.skill];
      put(el, `<div class="card ibox"><div class="ovh"><span class="sico sm" style="background-image:url(${skillIcon(c.skill)});vertical-align:middle"></span> ${esc(sk.name)} <small>Skill of the Week</small></div>
        <div class="ovr"><span>You gained</span><b>${nf(c.gain)} XP</b></div>
        <div class="ovr"><span>Your level</span><b>${lv}</b></div>
        <div class="ovr"><span>Place (players online)</span><b>${c.rank} of ${c.online}</b></div>
        <div class="ovr"><span>Week ends in</span><b>${span(left(c))}</b></div>
        <div class="pmute">Skill ${c.number} of ${c.of} this round. Weeks run Monday to Sunday 11:59 pm UTC. See the whole top 10 on the website.</div>
        ${prev ? `<div class="ovr"><span>Last week (${esc(prev.name)})</span><b>${nf(c.prev.gain)} XP</b></div>` : ''}
        ${best ? `<div class="ovr"><span>Your best week (${esc(best.name)})</span><b>${nf(c.best.gain)} XP</b></div>` : ''}</div>`);
    },
  },
});
