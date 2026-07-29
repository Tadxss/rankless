import type { SkillTier } from '../../packages/types/src/skills';

export type AllocatableStat = 'attack' | 'defense' | 'maxHealth' | 'critChance';

export interface StatAllocation {
  attack: number;
  defense: number;
  maxHealth: number;
  critChance: number;
}

export interface CharacterStats {
  maxHealth: number;
  attack: number;
  defense: number;
  critChance: number;
  critMultiplier: number;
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

// Fixed for now — not allocatable, keeps the point-spending decision to four clear stats.
const CRIT_MULTIPLIER = 1.5;

export const createDefaultAllocation = (): StatAllocation => ({
  attack: 0,
  defense: 0,
  maxHealth: 0,
  critChance: 0,
});

export const getTotalStatPoints = (level: number): number => (level - 1) * STAT_POINTS_PER_LEVEL;

export const getSpentStatPoints = (allocation: StatAllocation): number =>
  allocation.attack + allocation.defense + allocation.maxHealth + allocation.critChance;

export const getAvailableStatPoints = (level: number, allocation: StatAllocation): number =>
  getTotalStatPoints(level) - getSpentStatPoints(allocation);

export const allocateStatPoint = (
  level: number,
  allocation: StatAllocation,
  stat: AllocatableStat,
): StatAllocation => {
  if (getAvailableStatPoints(level, allocation) <= 0) {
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

export const getCharacterStats = (level: number, allocation: StatAllocation): CharacterStats => ({
  maxHealth: BASE_MAX_HEALTH + (level - 1) * MAX_HEALTH_PER_LEVEL + allocation.maxHealth * MAX_HEALTH_PER_POINT,
  attack: BASE_ATTACK + (level - 1) * ATTACK_PER_LEVEL + allocation.attack * ATTACK_PER_POINT,
  defense: BASE_DEFENSE + (level - 1) * DEFENSE_PER_LEVEL + allocation.defense * DEFENSE_PER_POINT,
  critChance: Math.min(MAX_CRIT_CHANCE, BASE_CRIT_CHANCE + allocation.critChance * CRIT_CHANCE_PER_POINT),
  critMultiplier: CRIT_MULTIPLIER,
});

// The player's overall "rank" (distinct from equipped skill tiers, which are freely chosen —
// see CLAUDE.md's design-doc alignment notes) is derived purely from level, so the intro
// screen's "climb D -> C -> B -> A -> S" framing is backed by an actual visible mechanic
// instead of just flavor text. Checked highest-first so a level comfortably past a threshold
// doesn't have to fall through every lower entry.
const RANK_LEVEL_THRESHOLDS: { rank: SkillTier; minLevel: number }[] = [
  { rank: 'S', minLevel: 40 },
  { rank: 'A', minLevel: 30 },
  { rank: 'B', minLevel: 20 },
  { rank: 'C', minLevel: 10 },
  { rank: 'D', minLevel: 1 },
];

export const getRankForLevel = (level: number): SkillTier => {
  const match = RANK_LEVEL_THRESHOLDS.find((entry) => level >= entry.minLevel);
  return match ? match.rank : 'D';
};
