import type { SkillTier } from '../../packages/types/src/skills';

export type AllocatableStat = 'attack' | 'defense' | 'maxHealth' | 'critChance' | 'attackSpeed';

export interface StatAllocation {
  attack: number;
  defense: number;
  maxHealth: number;
  critChance: number;
  attackSpeed: number;
}

export interface CharacterStats {
  maxHealth: number;
  attack: number;
  defense: number;
  critChance: number;
  critMultiplier: number;
  attackSpeed: number;
}

const STAT_POINTS_PER_LEVEL = 3;

const BASE_MAX_HEALTH = 100;
const MAX_HEALTH_PER_LEVEL = 15;
const MAX_HEALTH_PER_POINT = 10;

const BASE_ATTACK = 10;
const ATTACK_PER_LEVEL = 2;
const ATTACK_PER_POINT = 2;

const BASE_DEFENSE = 5;
const DEFENSE_PER_LEVEL = 1;
const DEFENSE_PER_POINT = 1;

const BASE_CRIT_CHANCE = 5;
const CRIT_CHANCE_PER_POINT = 0.5;
const MAX_CRIT_CHANCE = 75;

// Fixed for now — not allocatable, keeps the point-spending decision to five clear stats.
const CRIT_MULTIPLIER = 1.5;

// Attack speed is a % chance of landing bonus hits in the same turn (see combat.ts's
// rollBonusHits) rather than anything that shortens real-world tick time — capped well under
// 100 so a bonus hit is never guaranteed, mirroring how MAX_CRIT_CHANCE keeps crits probabilistic.
const BASE_ATTACK_SPEED = 0;
const ATTACK_SPEED_PER_POINT = 0.6;
const MAX_ATTACK_SPEED = 80;

export const createDefaultAllocation = (): StatAllocation => ({
  attack: 0,
  defense: 0,
  maxHealth: 0,
  critChance: 0,
  attackSpeed: 0,
});

// The player's overall "rank" (distinct from equipped skill tiers, which are freely chosen —
// see CLAUDE.md's design-doc alignment notes) is derived purely from level, so the intro
// screen's "climb D -> C -> B -> A -> S" framing is backed by an actual visible mechanic
// instead of just flavor text. Checked highest-first so a level comfortably past a threshold
// doesn't have to fall through every lower entry.
//
// Thresholds are spaced much further apart than the original 10/20/30/40 (D still starts at 1,
// but C/B/A/S now land at 30/60/90/150) — rank-ups are meant to be rare, momentous events, not
// something that happens every ten levels. See RANK_STAT_MULTIPLIER below for why these exact
// values also double as the breakpoints for the stat-growth curve.
const RANK_LEVEL_THRESHOLDS: { rank: SkillTier; minLevel: number }[] = [
  { rank: 'S', minLevel: 150 },
  { rank: 'A', minLevel: 90 },
  { rank: 'B', minLevel: 60 },
  { rank: 'C', minLevel: 30 },
  { rank: 'D', minLevel: 1 },
];

export const getRankForLevel = (level: number): SkillTier => {
  const match = RANK_LEVEL_THRESHOLDS.find((entry) => level >= entry.minLevel);
  return match ? match.rank : 'D';
};

// Ascending order, for comparing "did rank just increase" (e.g. driving the rank-up popup)
// without depending on RANK_LEVEL_THRESHOLDS's highest-first checking order above.
const RANK_ORDER: SkillTier[] = ['D', 'C', 'B', 'A', 'S'];
export const getRankIndex = (rank: SkillTier): number => RANK_ORDER.indexOf(rank);

// Enemy stats scale off `wave` (see combat.ts), not `level` — and in real play `wave` pulls
// steadily ahead of `level` the longer a run goes, because clearing a wave costs several turns'
// worth of XP but only advances the wave counter by one, while the XP curve itself keeps
// growing. Simulated: wave/level start near 0.6 early on, cross 1.0 around level ~40-45, and
// keep climbing past 1.2 by level ~60 — meaning the enemy a level-60 character actually faces
// is scaled as if the character were considerably higher level, which is exactly the "gap
// versus enemy is too big" wall. A flat per-level stat curve can't keep up with a gap that
// widens over time, so the per-level increment itself scales up at each rank breakpoint —
// applied retroactively across the whole curve (not just levels earned within that rank), so
// crossing into a new rank is a genuine, felt power spike, consistent with how the milestone
// bonus points below also front-load a big lump sum at rank-up rather than smoothing it out.
// Simulated against the same wave/level drift out to wave ~430 / level ~125 with this multiplier
// and never hit a permanent wall (periodic deaths-and-retries, never an unwinnable wave) —
// re-simulate at least that far if these multipliers ever get retuned.
const RANK_STAT_MULTIPLIER: Record<SkillTier, number> = {
  D: 1,
  C: 1.4,
  B: 1.9,
  A: 2.5,
  S: 3.3,
};

// Level milestones grant a one-time bonus of stat points on top of the usual per-level pool.
// Cadence: every 10 levels through level 70, then every 5 levels beyond that — more frequent
// once the per-wave grind gets longer, so the player has more chances to keep pace. The bonus
// scales with level (round(level / 2)) rather than a flat amount, so it stays meaningful as the
// game gets harder — a fixed +5 at level 150 would barely register against the stat totals
// available by then. Levels that are *also* a rank threshold (30/60/90/150) grant a much bigger
// "huge but fair" bonus — RANK_MILESTONE_BONUS_MULTIPLIER on top of the usual level-scaled
// amount — since rank-ups are now rare (every 30+ levels) and should feel like a real event.
const isRegularMilestoneLevel = (level: number): boolean => (level <= 70 ? level % 10 === 0 : level % 5 === 0);
export const isMilestoneLevel = (level: number): boolean => level > 0 && isRegularMilestoneLevel(level);

// Exported (rather than just used internally) so anything that needs to distinguish "a rank
// just changed" from "just a regular milestone" — e.g. RankUpModal's bigger/smaller treatment —
// reads from this single source instead of hardcoding its own copy of the threshold list, which
// drifted out of sync with RANK_LEVEL_THRESHOLDS once already when these moved from 10/20/30/40.
export const RANK_MILESTONE_LEVELS = [30, 60, 90, 150];
const RANK_MILESTONE_BONUS_MULTIPLIER = 4;

export const getMilestoneBonusPoints = (level: number): number => {
  if (!isMilestoneLevel(level)) {
    return 0;
  }
  const base = Math.round(level / 2);
  return RANK_MILESTONE_LEVELS.includes(level) ? base * RANK_MILESTONE_BONUS_MULTIPLIER : base;
};

const getMilestoneBonusPointsUpTo = (level: number): number => {
  let total = 0;
  for (let checkedLevel = 1; checkedLevel <= level; checkedLevel += 1) {
    total += getMilestoneBonusPoints(checkedLevel);
  }
  return total;
};

export const getTotalStatPoints = (level: number): number =>
  (level - 1) * STAT_POINTS_PER_LEVEL + getMilestoneBonusPointsUpTo(level);

export const getSpentStatPoints = (allocation: StatAllocation): number =>
  allocation.attack + allocation.defense + allocation.maxHealth + allocation.critChance + allocation.attackSpeed;

export const getAvailableStatPoints = (level: number, allocation: StatAllocation): number =>
  getTotalStatPoints(level) - getSpentStatPoints(allocation);

// critChance and attackSpeed are the only two stats with a hard ceiling (MAX_CRIT_CHANCE /
// MAX_ATTACK_SPEED) — attack/defense/maxHealth grow forever. Without this check, a point spent
// past that ceiling is silently wasted: getCharacterStats already clamps the *displayed* value
// via Math.min, but allocateStatPoint would still happily consume the point and increment
// allocation[stat] with zero effect. At high levels (hundreds of available points, per the
// milestone system) it's easy to blow well past the useful amount — 140 points fully caps
// critChance, ~134 fully caps attackSpeed — without any feedback that further points do nothing.
// Exported so the UI can disable the "+" button proactively rather than let the player discover
// the no-op by clicking it.
const computeUncappedStatValue = (allocation: StatAllocation, stat: AllocatableStat): number => {
  switch (stat) {
    case 'critChance':
      return BASE_CRIT_CHANCE + allocation.critChance * CRIT_CHANCE_PER_POINT;
    case 'attackSpeed':
      return BASE_ATTACK_SPEED + allocation.attackSpeed * ATTACK_SPEED_PER_POINT;
    default:
      return 0;
  }
};

const STAT_CAPS: Partial<Record<AllocatableStat, number>> = {
  critChance: MAX_CRIT_CHANCE,
  attackSpeed: MAX_ATTACK_SPEED,
};

export const isStatAtCap = (allocation: StatAllocation, stat: AllocatableStat): boolean => {
  const cap = STAT_CAPS[stat];
  return cap !== undefined && computeUncappedStatValue(allocation, stat) >= cap;
};

export const allocateStatPoint = (
  level: number,
  allocation: StatAllocation,
  stat: AllocatableStat,
): StatAllocation => {
  if (getAvailableStatPoints(level, allocation) <= 0 || isStatAtCap(allocation, stat)) {
    return allocation;
  }

  return { ...allocation, [stat]: allocation[stat] + 1 };
};

export const deallocateStatPoint = (allocation: StatAllocation, stat: AllocatableStat): StatAllocation => {
  if (allocation[stat] <= 0) {
    return allocation;
  }

  return { ...allocation, [stat]: allocation[stat] - 1 };
};

export const getCharacterStats = (level: number, allocation: StatAllocation): CharacterStats => {
  const rankMultiplier = RANK_STAT_MULTIPLIER[getRankForLevel(level)];

  return {
    // Rounded: RANK_STAT_MULTIPLIER isn't always a clean multiple of the per-level constants
    // (e.g. 15 * 1.9 = 28.5), which would otherwise leak fractional HP/attack/defense into the
    // UI and combat math.
    maxHealth: Math.round(BASE_MAX_HEALTH + (level - 1) * MAX_HEALTH_PER_LEVEL * rankMultiplier + allocation.maxHealth * MAX_HEALTH_PER_POINT),
    attack: Math.round(BASE_ATTACK + (level - 1) * ATTACK_PER_LEVEL * rankMultiplier + allocation.attack * ATTACK_PER_POINT),
    defense: Math.round(BASE_DEFENSE + (level - 1) * DEFENSE_PER_LEVEL * rankMultiplier + allocation.defense * DEFENSE_PER_POINT),
    critChance: Math.min(MAX_CRIT_CHANCE, BASE_CRIT_CHANCE + allocation.critChance * CRIT_CHANCE_PER_POINT),
    critMultiplier: CRIT_MULTIPLIER,
    // Rounded to 1 decimal place: 0.6-per-point steps land on recurring binary floats (e.g.
    // 0.6 * 6 === 3.5999999999999996) that would otherwise leak into the UI as ugly long decimals.
    attackSpeed: Math.min(
      MAX_ATTACK_SPEED,
      Math.round((BASE_ATTACK_SPEED + allocation.attackSpeed * ATTACK_SPEED_PER_POINT) * 10) / 10,
    ),
  };
};
