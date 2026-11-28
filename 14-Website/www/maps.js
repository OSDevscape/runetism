// Maps page: both layers of the world, drawn from data/maps.json (built from the real world generator). No database needed.
const MC = { '.': '#5f9a3c', ',': '#b09a6c', '^': '#7d8043', f: '#6e665c', '~': '#3a6f9a', '#': '#2a2724', h: '#a0522d', v: '#000', _: '#d9c078', s: '#e6eef2', a: '#4b4640', l: '#ff5a14', j: '#2e7a3a', m: '#6d7048', b: '#4f6038', r: '#8a8378', q: '#E6E6E6', A: '#9CD3F5', W: '#2F6FD0', E: '#7A4B1E', F: '#C8261E', N: '#2E7D32', C: '#6A2FC0', X: '#F2C811', Z: '#E8661A' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TP = 3; // pixels per tile
const KIND = { tree: '#2fd05a', rock: '#e8e8e8', fish: '#4cc3ff' };

export async function mapsPage(app) {
  const M = await (await fetch('data/maps.json')).json();
  app.innerHTML = `<div class="card"><h2>World maps</h2><p class="muted">Runetism has two layers, each 256 × 256 tiles. The <b>Surface</b> has the hometown Hollowmere in the exact middle and twelve regions around it. The <b>Underworld</b> holds the Rune Hub in the middle, eight rune rooms (one per altar) around the edges and ${M.floors.length} dungeon floors. The rune rooms have no stairs; you reach them through Zephyr's portal. Build ${esc(M.version)}.</p></div>
    ${['surface', 'under'].map((k) => `<div class="card mapcard" id="mc_${k}"><h2>${k === 'surface' ? 'Surface' : 'The Underworld'}</h2>
      <div class="pills">${(k === 'surface' ? [['tree', 'Trees'], ['rock', 'Rocks'], ['fish', 'Fishing'], ['mon', 'Monsters'], ['place', 'Places'], ['label', 'Names']] : [['mon', 'Monsters'], ['place', 'Stairs & portals'], ['label', 'Names']]).map(([id, t]) => `<button data-o="${id}" class="on">${t}</button>`).join('')}</div>
      <div class="mapwrap"><canvas width="${256 * TP}" height="${256 * TP}"></canvas></div><div class="muted mapinfo">Move the mouse (or tap) over the map.</div></div>`).join('')}
    <div class="card"><h2>Legend</h2><p class="muted"><span style="color:${KIND.tree}">●</span> trees &nbsp; <span style="color:${KIND.rock}">●</span> rocks &nbsp; <span style="color:${KIND.fish}">●</span> fishing spots &nbsp; <span style="color:#ff4040">●</span> monster spawns (bigger = tougher) &nbsp; <span style="color:#ffd24a">◆</span> stairs, ropes and portals &nbsp; <span style="color:#fff">★</span> helpers and the shop. Trees, rocks and fish get better the farther you go from Hollowmere, and every gathering spot has a monster-free zone around it.</p></div>`;
  for (const k of ['surface', 'under']) draw(M, k, app.querySelector('#mc_' + k));
}

function draw(M, k, card) {
  const rows = k === 'surface' ? M.surface : M.underworld, y0 = k === 'surface' ? 0 : M.under, cv = card.querySelector('canvas'), cx = cv.getContext('2d'), info = card.querySelector('.mapinfo');
  const on = {}; card.querySelectorAll('.pills button').forEach((b) => { on[b.dataset.o] = true; b.onclick = () => { on[b.dataset.o] = !on[b.dataset.o]; b.classList.toggle('on', on[b.dataset.o]); paint(); }; });
  const inLayer = (y) => (k === 'surface' ? y < M.under : y >= M.under);
  const px = (x, y) => [x * TP + TP / 2, (y - y0) * TP + TP / 2];
  const tag = (t, x, y, col) => { cx.font = 'bold 11px sans-serif'; cx.textAlign = 'center'; const w = cx.measureText(t).width + 6; x = Math.max(w / 2 + 1, Math.min(cv.width - w / 2 - 1, x)); cx.fillStyle = '#000b'; cx.fillRect(x - w / 2, y - 8, w, 14); cx.fillStyle = col; cx.fillText(t, x, y + 3); };
  function paint() {
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { cx.fillStyle = MC[rows[y][x]] || '#000'; cx.fillRect(x * TP, y * TP, TP, TP); }
    if (k === 'surface') for (const [d, x, y] of M.nodes) { const [, sk] = M.nodeDefs[d], key = sk === 'woodcutting' ? 'tree' : sk === 'mining' ? 'rock' : 'fish'; if (!on[key]) continue; const [a, b] = px(x, y); cx.fillStyle = KIND[key]; cx.fillRect(a - 1, b - 1, 2.5, 2.5); }
    if (on.mon) for (const [d, x, y] of M.monsters) { if (!inLayer(y)) continue; const [, lv] = M.monsterDefs[d], [a, b] = px(x, y); cx.fillStyle = '#ff4040'; cx.beginPath(); cx.arc(a, b, 1 + lv / 60, 0, 7); cx.fill(); }
    if (on.place) for (const [kind, x, y] of M.places) { if (!inLayer(y)) continue; if (kind === 'decor') continue; const [a, b] = px(x, y); cx.fillStyle = ['npc', 'shop'].includes(kind) ? '#fff' : '#ffd24a'; cx.font = '10px sans-serif'; cx.textAlign = 'center'; cx.fillText(['npc', 'shop'].includes(kind) ? '★' : '◆', a, b + 3); }
    if (on.label) {
      if (k === 'surface') { for (const r of M.regions) tag(r.name, (r.cell[0] + 0.5) * 64 * TP, (r.cell[1] + 0.5) * 64 * TP, '#ffd24a'); tag('Hollowmere', M.town.x * TP, M.town.y * TP - 22, '#fff'); }
      else { M.floors.forEach(([fx, fy], i) => tag(String(i + 1), (fx + 15) * TP, (fy - M.under + 15) * TP, '#9fb0c8'));
        tag('Rune Hub', (M.realm.hub.ox + 32) * TP, (M.realm.hub.oy - M.under + 32) * TP, '#fff'); for (const r of M.realm.rooms) tag(r.name, (r.ox + 15.5) * TP, (r.oy - M.under + 15.5) * TP, '#fff'); }
    }
  }
  const where = (x, y) => {
    if (k === 'surface') { const r = M.regions.find((q) => Math.floor(x / 64) === q.cell[0] && Math.floor(y / 64) === q.cell[1]); return r ? r.name : (x >= 118 && x <= 138 && y >= 115 && y <= 136 ? 'Hollowmere' : 'Hollowmere Basin'); }
    const sx = Math.floor(x / 32), sy = Math.floor((y - M.under) / 32), i = M.floors.findIndex(([fx, fy]) => fx === sx * 32 && fy === M.under + sy * 32);
    if (x >= M.realm.x0 && x < M.realm.x0 + M.realm.size && y >= M.realm.y0 && y < M.realm.y0 + M.realm.size) return 'The Rune Hub';
    const rm = M.realm.rooms.find((r) => x >= r.ox && x < r.ox + 31 && y >= r.oy && y < r.oy + 31); if (rm) return rm.name;
    return i < 0 ? 'The Underworld' : 'Deep Halls, floor ' + (i + 1);
  };
  const move = (e) => { const r = cv.getBoundingClientRect(), t = e.touches ? e.touches[0] : e, x = Math.floor((t.clientX - r.left) / r.width * 256), y = Math.floor((t.clientY - r.top) / r.height * 256) + y0; if (x < 0 || y < y0 || x > 255) return; info.textContent = `${where(x, y)} · tile ${x}, ${y - y0}`; };
  cv.onmousemove = move; cv.onclick = move; cv.ontouchstart = move; paint();
}
