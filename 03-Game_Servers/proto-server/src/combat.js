// Centralised combat math. All constants come from config; RNG is injected so tests are deterministic.
export const STANCES = {
  accurate:   { blade: 1, might: 0, guard: 0 },
  aggressive: { blade: 0, might: 1, guard: 0 },
  defensive:  { blade: 0, might: 0, guard: 1 },
  controlled: { blade: 1 / 3, might: 1 / 3, guard: 1 / 3 },
};

export function stanceLevelBonus(stance, skill, bonus) {
  const s = STANCES[stance] || STANCES.accurate;
  // full bonus for single-skill stances, +1 for controlled
  if (stance === 'controlled') return 1;
  return s[skill] ? bonus : 0;
}

export function attackRoll(effLevel, equipBonus) { return effLevel * (equipBonus + 64); }

export function hitChance(att, def) {
  if (att > def) return 1 - (def + 2) / (2 * (att + 1));
  return att / (2 * (def + 1));
}

export function maxHit(effStrength, strBonus, divisor) {
  return Math.floor(0.5 + (effStrength * (strBonus + 64)) / divisor);
}

// Returns { hit, dmg }. rng() in [0,1).
export function resolveAttack(att, def, maxH, rng) {
  const hit = rng() < hitChance(att, def);
  if (!hit) return { hit: false, dmg: 0 };
  return { hit: true, dmg: Math.floor(rng() * (maxH + 1)) };
}
