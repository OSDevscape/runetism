// A small line chart (inline SVG, no libraries). pts = [{ t: ms, v: number }] oldest first.
const nf = (n) => Math.round(n).toLocaleString();
const short = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : nf(n));
const dstr = (t, withTime) => { const d = new Date(t); return withTime ? d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
export function lineChart(pts, { color = '#e3b341', label = 'XP' } = {}) {
  if (!pts || pts.length < 2) return '<div class="muted chempty">Not enough history yet. A new point is saved about once an hour while you play.</div>';
  const W = 560, H = 190, L = 46, R = 10, T = 12, B = 26, t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
  let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v)); if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
  const X = (t) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ');
  const area = path + ` L${X(t1).toFixed(1)} ${H - B} L${X(t0).toFixed(1)} ${H - B} Z`;
  const grid = [0, 0.5, 1].map((f) => { const v = lo + (hi - lo) * f, y = Y(v); return `<line x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="cg"/><text x="${L - 5}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ct">${short(v)}</text>`; }).join('');
  const dots = pts.length <= 60 ? pts.map((p) => `<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3" fill="${color}"><title>${dstr(p.t, true)}: ${nf(p.v)} ${label}</title></circle>`).join('') : '';
  return `<svg class="lchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} over time">${grid}<path d="${area}" fill="${color}" opacity=".16"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>${dots}<text x="${L}" y="${H - 7}" class="ct">${dstr(t0)}</text><text x="${W - R}" y="${H - 7}" text-anchor="end" class="ct">${dstr(t1)}</text></svg>`;
}
