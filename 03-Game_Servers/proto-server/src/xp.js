// XP curve: xp(L) = floor( sum_{n=1}^{L-1} floor(a*n + b*r^(n/c)) / d ). Parameters come from 06-Game_Data/config.json.
export function makeXpTable({ a, b, r, c, d }, maxLevel) {
  const table = [0, 0]; // index = level; table[1] = 0
  let sum = 0;
  for (let L = 2; L <= maxLevel; L++) {
    const n = L - 1;
    sum += Math.floor(a * n + b * Math.pow(r, n / c));
    table[L] = Math.floor(sum / d);
  }
  return table;
}

export function levelForXp(table, xp) {
  let lo = 1, hi = table.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (table[mid] <= xp) lo = mid; else hi = mid - 1;
  }
  return lo;
}
