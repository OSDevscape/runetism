"""WASD walking that answers at once (client side only). Same edit format as client_edits.py. The server stays the authority:
it still steps one tile per 600 ms tick and still decides where the player is. The client now
  1. starts moving and animating the local player on the first frame after the key goes down (prediction, no waiting for the next tick),
  2. keeps the drawn player at the pace of the server (1 tile per tick, 2 when running) toward the tile it just asked for,
  3. on key-up stops at once on the nearest tile in the walking direction (or the server's own tile if it is further on), asks the server to walk to exactly that tile (the old code left the server walking
     the rest of its 3-tile path), and holds the picture there until the server arrives (max 1.5 s),
  4. hands back to the normal interpolation when the server disagrees (blocked, teleported, dragged more than 4 tiles).
Prediction only runs when the straight line to the chosen tile has no blocked tile in it."""

KW_HELPERS = """// ---- WASD prediction (see patch/move_edits.py) ----
function kwStep(e, x, z, t) {
  const w = S.kw, dt = Math.min(0.1, Math.max(0, (t - (w.t || t)) / 1000)); w.t = t;
  const px = e.mesh.position.x, pz = e.mesh.position.z;
  if (w.hold) { // key released: stand on the tile we asked the server for until it gets there
    const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz), s = Math.min(d, 8 * dt);
    if ((d < 0.02 && Math.round(e.tx) === w.x && Math.round(e.tz) === w.z) || t - w.hold > 1500) { e.fx = px; e.fz = pz; S.kw = null; return { x: px, z: pz }; } // hand back from where we stand, no jump
    e.moving = d > 0.02; if (e.moving) e.face = Math.atan2(dx, dz);
    return { x: d ? px + dx / d * s : px, z: d ? pz + dz / d * s : pz };
  }
  if (Math.hypot(w.x - e.tx, w.z - e.tz) > 4.5 || Math.hypot(px - e.tx, pz - e.tz) > 4) { e.fx = px; e.fz = pz; S.kw = null; return { x: px, z: pz }; } // the server disagrees: glide to its position
  const run = S.me.run && S.me.energy >= 1, sp = (run ? 2 : 1) * 1000 / S.tickMs; // tiles per second, the server's pace
  const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz), s = Math.min(d, sp * dt);
  let nx = d ? px + dx / d * s : px, nz = d ? pz + dz / d * s : pz;
  if (Math.hypot(w.x - x, w.z - z) < Math.hypot(w.x - nx, w.z - nz)) { nx = x; nz = z; } // never behind the normal interpolation
  e.moving = d > 0.02 || e.moving; if (d > 0.02) e.face = Math.atan2(dx, dz);
  return { x: nx, z: nz };
}
"""

KW_KEYS = """// ---- WASD prediction: aim on key-down, stop on key-up (see patch/move_edits.py) ----
function kwAim(me, tx, tz) {
  const px = Math.round(me.tx), pz = Math.round(me.tz), n = Math.max(Math.abs(tx - px), Math.abs(tz - pz)), N = S.info.N;
  for (let i = 1; i <= n; i++) { const cx = Math.round(px + (tx - px) * i / n), cz = Math.round(pz + (tz - pz) * i / n); if (S.blocked[cz * N + cx]) { S.kw = null; return; } } // the server may route round it: wait for its answer
  S.kw = { on: true, hold: 0, x: tx, z: tz, t: S.kw ? S.kw.t : 0 };
}
function kwRelease() {
  const w = S.kw; if (!w || !w.on || w.hold) return;
  const e = S.players.get(S.myId); if (!e) { S.kw = null; return; }
  const N = S.info.N, stx = Math.round(e.tx), stz = Math.round(e.tz), l = Math.hypot(w.x - stx, w.z - stz) || 1, ux = (w.x - stx) / l, uz = (w.z - stz) / l;
  let sx = Math.round(e.mesh.position.x + ux * 0.25), sz = Math.round(e.mesh.position.z + uz * 0.25); // nearest tile, leaning forward
  if (sx < 0 || sz < 0 || sx >= N || sz >= N || S.blocked[sz * N + sx] || (sx - stx) * ux + (sz - stz) * uz < 0) { sx = stx; sz = stz; } // the server is already past it: ask for its own tile, never make it walk back
  w.x = sx; w.z = sz; w.hold = now(); send({ type: 'move', x: sx, y: sz }); lastWasdKey = ''; lastWasd = 0;
}
"""

LERP_HELPER = ("replace", "function lerpEnt(e, t) {", KW_HELPERS + "function lerpEnt(e, t) {")
LERP_LET = ("replace", "  const x = e.fx + (e.tx - e.fx) * k, z = e.fz + (e.tz - e.fz) * k;\n", "  let x = e.fx + (e.tx - e.fx) * k, z = e.fz + (e.tz - e.fz) * k;\n")
LERP_USE = ("replace", "  e.mesh.position.x = x; e.mesh.position.z = z; const y = terrainY(x, z); e.mesh.position.y = y;",
 "  if (e.id === S.myId && S.kw && S.kw.on) { const o = kwStep(e, x, z, t); x = o.x; z = o.z; } // predicted walking\n  e.mesh.position.x = x; e.mesh.position.z = z; const y = terrainY(x, z); e.mesh.position.y = y;")
KEYS_HELPER = ("replace", "function handleHeldKeys(dt) {", KW_KEYS + "function handleHeldKeys(dt) {")
KEYS_UP = ("replace", "  if (!fx && !fz) return;\n  const me = S.players.get(S.myId); if (!me || now() - lastWasd < 280) return;",
 "  if (!fx && !fz) { kwRelease(); return; }\n  const me = S.players.get(S.myId); if (!me || now() - lastWasd < 280) return;")
KEYS_AIM = ("replace", "send({ type: 'move', x: tx, y: tz }); lastWasdKey = key; }", "send({ type: 'move', x: tx, y: tz }); lastWasdKey = key; kwAim(me, tx, tz); }")

MOVE_EDITS = [
  ("lerpEnt: helper for predicted walking", *LERP_HELPER),
  ("lerpEnt: x and z can be overridden", *LERP_LET),
  ("lerpEnt: use the predicted position for the local player", *LERP_USE),
  ("handleHeldKeys: aim and stop helpers", *KEYS_HELPER),
  ("handleHeldKeys: key-up stops at once", *KEYS_UP),
  ("handleHeldKeys: aim when a move is sent", *KEYS_AIM),
]
