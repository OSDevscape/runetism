let BUF = null;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// BFS to the nearest tile satisfying isGoal. 8-directional, no corner cutting.
// Returns array of {x,y} (excluding the start), [] if already at goal, or null if unreachable.
export function findPath(N, walkable, sx, sy, isGoal, maxExpand = 5000) {
  if (isGoal(sx, sy)) return [];
  // one shared buffer (the world is 512x512): a tile is "unseen" when its stamp is not this search's stamp
  if (!BUF || BUF.n !== N) BUF = { n: N, prev: new Int32Array(N * N), stamp: new Uint32Array(N * N), cur: 0 };
  const B = BUF, stamp = ++B.cur, prev = B.stamp, link = B.prev;
  const q = [sy * N + sx];
  prev[sy * N + sx] = stamp; link[sy * N + sx] = -1;
  let head = 0, expanded = 0;
  while (head < q.length && expanded < maxExpand) {
    const cur = q[head++]; expanded++;
    const cx = cur % N, cy = (cur / N) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const ni = ny * N + nx;
      if (prev[ni] === stamp) continue;
      if (!walkable(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!walkable(cx + dx, cy) || !walkable(cx, cy + dy))) continue;
      prev[ni] = stamp; link[ni] = cur;
      if (isGoal(nx, ny)) {
        const path = [];
        for (let i = ni; i !== sy * N + sx; i = link[i]) path.push({ x: i % N, y: (i / N) | 0 });
        return path.reverse();
      }
      q.push(ni);
    }
  }
  return null;
}

export const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
