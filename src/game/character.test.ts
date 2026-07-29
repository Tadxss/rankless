import { describe, expect, it } from 'vitest';
import {
  allocateStatPoint,
  createDefaultAllocation,
  deallocateStatPoint,
  getAvailableStatPoints,
  getCharacterStats,
  getMilestoneBonusPoints,
  getRankForLevel,
  getRankIndex,
  getTotalStatPoints,
  isMilestoneLevel,
  isStatAtCap,
} from './character';

describe('stat points', () => {
  it('grants no points at level 1 and 3 per level thereafter', () => {
    expect(getTotalStatPoints(1)).toBe(0);
    expect(getTotalStatPoints(2)).toBe(3);
    expect(getTotalStatPoints(5)).toBe(12);
  });

  it('reports all points available when nothing is allocated', () => {
    expect(getAvailableStatPoints(3, createDefaultAllocation())).toBe(6);
  });

  it('grants a one-time, level-scaled bonus on each milestone level, with a huge bonus at rank thresholds', () => {
    // Below the first milestone (level 10): no bonus, just the usual 3/level curve.
    expect(getTotalStatPoints(9)).toBe(8 * 3);
    // At level 10 (a regular milestone, not a rank threshold): +round(10/2)=5.
    expect(getTotalStatPoints(10)).toBe(9 * 3 + 5);
    // At level 20 (another regular milestone): +round(10/2)=5 and +round(20/2)=10 both apply.
    expect(getTotalStatPoints(20)).toBe(19 * 3 + 5 + 10);
    // At level 30 (C rank threshold): a huge 4x bonus — round(30/2)*4=60 — on top of the two
    // earlier regular milestones.
    expect(getTotalStatPoints(30)).toBe(29 * 3 + 5 + 10 + 60);
    // At level 70 (last "every 10" milestone before the cadence switches to every 5): all of
    // 10(+5)/20(+10)/30(rank,+60)/40(+20)/50(+25)/60(rank,+120)/70(+35) apply.
    expect(getTotalStatPoints(70)).toBe(69 * 3 + 5 + 10 + 60 + 20 + 25 + 120 + 35);
  });
});

describe('isMilestoneLevel / getMilestoneBonusPoints', () => {
  it('flags every 10 levels through 70, then every 5 levels beyond that', () => {
    expect(isMilestoneLevel(10)).toBe(true);
    expect(isMilestoneLevel(20)).toBe(true);
    expect(isMilestoneLevel(30)).toBe(true);
    expect(isMilestoneLevel(60)).toBe(true);
    expect(isMilestoneLevel(70)).toBe(true);
    // Past 70, cadence switches to every 5 levels.
    expect(isMilestoneLevel(75)).toBe(true);
    expect(isMilestoneLevel(80)).toBe(true);
    expect(isMilestoneLevel(90)).toBe(true);
    expect(isMilestoneLevel(150)).toBe(true);
    expect(isMilestoneLevel(200)).toBe(true);
  });

  it('does not flag ordinary levels as milestones', () => {
    expect(isMilestoneLevel(11)).toBe(false);
    expect(isMilestoneLevel(15)).toBe(false); // below 70, only multiples of 10 count
    expect(isMilestoneLevel(45)).toBe(false);
    expect(isMilestoneLevel(72)).toBe(false); // above 70, only multiples of 5 count
  });

  it('scales the bonus with level, and grants a much bigger bonus on rank-threshold levels', () => {
    expect(getMilestoneBonusPoints(10)).toBe(5); // regular milestone: round(10/2)
    expect(getMilestoneBonusPoints(20)).toBe(10); // regular milestone: round(20/2)
    expect(getMilestoneBonusPoints(30)).toBe(60); // rank threshold (C): round(30/2) * 4
    expect(getMilestoneBonusPoints(60)).toBe(120); // rank threshold (B): round(60/2) * 4
    expect(getMilestoneBonusPoints(90)).toBe(180); // rank threshold (A): round(90/2) * 4
    expect(getMilestoneBonusPoints(150)).toBe(300); // rank threshold (S): round(150/2) * 4
    expect(getMilestoneBonusPoints(15)).toBe(0); // not a milestone level
  });
});

describe('allocateStatPoint', () => {
  it('moves a point from the available pool into a stat', () => {
    const allocation = allocateStatPoint(2, createDefaultAllocation(), 'attack');

    expect(allocation.attack).toBe(1);
    expect(getAvailableStatPoints(2, allocation)).toBe(2);
  });

  it('is a no-op once the pool is exhausted', () => {
    const level = 2; // 3 total points
    let allocation = createDefaultAllocation();
    allocation = allocateStatPoint(level, allocation, 'attack');
    allocation = allocateStatPoint(level, allocation, 'attack');
    allocation = allocateStatPoint(level, allocation, 'attack');

    const exhausted = allocateStatPoint(level, allocation, 'defense');

    expect(exhausted).toBe(allocation);
    expect(exhausted.defense).toBe(0);
  });

  it('is a no-op on critChance/attackSpeed once they hit their hard cap, even with points left to spend', () => {
    const level = 999; // plenty of points available, so the cap is what blocks it, not the pool
    const critCapped = { ...createDefaultAllocation(), critChance: 140 }; // 5 + 140 * 0.5 = 75 = MAX_CRIT_CHANCE
    const nextCrit = allocateStatPoint(level, critCapped, 'critChance');
    expect(nextCrit).toBe(critCapped);

    const speedCapped = { ...createDefaultAllocation(), attackSpeed: 134 }; // 134 * 0.6 = 80.4 >= MAX_ATTACK_SPEED
    const nextSpeed = allocateStatPoint(level, speedCapped, 'attackSpeed');
    expect(nextSpeed).toBe(speedCapped);

    // One point below the cap still works normally.
    const almostCapped = { ...createDefaultAllocation(), critChance: 139 };
    expect(allocateStatPoint(level, almostCapped, 'critChance').critChance).toBe(140);
  });
});

describe('isStatAtCap', () => {
  it('flags critChance and attackSpeed once they reach their max, and never flags uncapped stats', () => {
    expect(isStatAtCap({ ...createDefaultAllocation(), critChance: 139 }, 'critChance')).toBe(false);
    expect(isStatAtCap({ ...createDefaultAllocation(), critChance: 140 }, 'critChance')).toBe(true);
    expect(isStatAtCap({ ...createDefaultAllocation(), attackSpeed: 133 }, 'attackSpeed')).toBe(false);
    expect(isStatAtCap({ ...createDefaultAllocation(), attackSpeed: 134 }, 'attackSpeed')).toBe(true);
    // attack/defense/maxHealth have no ceiling, however many points are spent.
    expect(isStatAtCap({ ...createDefaultAllocation(), attack: 100000 }, 'attack')).toBe(false);
  });
});

describe('deallocateStatPoint', () => {
  it('refunds a point back to the pool so it can be moved elsewhere', () => {
    const level = 2;
    const allocated = allocateStatPoint(level, createDefaultAllocation(), 'attack');
    const refunded = deallocateStatPoint(allocated, 'attack');

    expect(refunded.attack).toBe(0);
    expect(getAvailableStatPoints(level, refunded)).toBe(3);

    const movedToDefense = allocateStatPoint(level, refunded, 'defense');
    expect(movedToDefense.defense).toBe(1);
    expect(getAvailableStatPoints(level, movedToDefense)).toBe(2);
  });

  it('is a no-op on a stat with nothing allocated', () => {
    const allocation = createDefaultAllocation();
    const next = deallocateStatPoint(allocation, 'critChance');

    expect(next).toBe(allocation);
  });
});

describe('getCharacterStats', () => {
  it('computes level-1, no-allocation baseline stats', () => {
    const stats = getCharacterStats(1, createDefaultAllocation());

    expect(stats).toEqual({
      maxHealth: 100,
      attack: 10,
      defense: 5,
      critChance: 5,
      critMultiplier: 1.5,
      attackSpeed: 0,
    });
  });

  it('grows stats with level', () => {
    const stats = getCharacterStats(4, createDefaultAllocation());

    expect(stats.maxHealth).toBe(100 + 3 * 15);
    expect(stats.attack).toBe(10 + 3 * 2);
    expect(stats.defense).toBe(5 + 3 * 1);
  });

  it('applies a rank-tiered multiplier to the per-level growth, retroactively across the whole curve', () => {
    // D-rank (level < 30): multiplier 1, unchanged from the base curve.
    expect(getCharacterStats(29, createDefaultAllocation()).maxHealth).toBe(100 + 28 * 15);

    // C-rank (level >= 30): 1.4x applies to the *entire* (level - 1) term, not just levels
    // earned within the rank — a rank-up is meant to be a felt power spike.
    expect(getCharacterStats(30, createDefaultAllocation()).maxHealth).toBe(709);
    // B-rank (level >= 60): 1.9x.
    expect(getCharacterStats(60, createDefaultAllocation()).maxHealth).toBe(1782);
    // A-rank (level >= 90): 2.5x.
    expect(getCharacterStats(90, createDefaultAllocation()).maxHealth).toBe(3438);
    // S-rank (level >= 150): 3.3x.
    expect(getCharacterStats(150, createDefaultAllocation()).maxHealth).toBe(7476);
  });

  it('applies allocated points on top of the level curve', () => {
    const allocation = { attack: 2, defense: 1, maxHealth: 3, critChance: 4, attackSpeed: 0 };
    const stats = getCharacterStats(1, allocation);

    expect(stats.attack).toBe(10 + 2 * 2);
    expect(stats.defense).toBe(5 + 1 * 1);
    expect(stats.maxHealth).toBe(100 + 3 * 10);
    expect(stats.critChance).toBe(5 + 4 * 0.5);
  });

  it('caps critChance so it can never guarantee a crit', () => {
    const stats = getCharacterStats(1, { attack: 0, defense: 0, maxHealth: 0, critChance: 999, attackSpeed: 0 });

    expect(stats.critChance).toBe(75);
  });

  it('applies allocated points and caps attackSpeed so a bonus hit is never guaranteed', () => {
    const stats = getCharacterStats(1, { attack: 0, defense: 0, maxHealth: 0, critChance: 0, attackSpeed: 10 });
    expect(stats.attackSpeed).toBe(6);

    const capped = getCharacterStats(1, { attack: 0, defense: 0, maxHealth: 0, critChance: 0, attackSpeed: 999 });
    expect(capped.attackSpeed).toBe(80);
  });

  it('rounds attackSpeed to 1 decimal place, avoiding binary-float drift like 0.6 * 6', () => {
    const stats = getCharacterStats(1, { attack: 0, defense: 0, maxHealth: 0, critChance: 0, attackSpeed: 6 });
    // 0.6 * 6 === 3.5999999999999996 in raw JS float math — this must come out as a clean 3.6.
    expect(stats.attackSpeed).toBe(3.6);
  });
});

describe('getRankForLevel', () => {
  it('starts at D and climbs D -> C -> B -> A -> S at the (now much further apart) level thresholds', () => {
    expect(getRankForLevel(1)).toBe('D');
    expect(getRankForLevel(29)).toBe('D');
    expect(getRankForLevel(30)).toBe('C');
    expect(getRankForLevel(59)).toBe('C');
    expect(getRankForLevel(60)).toBe('B');
    expect(getRankForLevel(89)).toBe('B');
    expect(getRankForLevel(90)).toBe('A');
    expect(getRankForLevel(149)).toBe('A');
    expect(getRankForLevel(150)).toBe('S');
    expect(getRankForLevel(300)).toBe('S');
  });
});

describe('getRankIndex', () => {
  it('orders ranks ascending so a rank-up can be detected by comparing indices', () => {
    expect(getRankIndex('D')).toBe(0);
    expect(getRankIndex('C')).toBe(1);
    expect(getRankIndex('B')).toBe(2);
    expect(getRankIndex('A')).toBe(3);
    expect(getRankIndex('S')).toBe(4);
    expect(getRankIndex('S')).toBeGreaterThan(getRankIndex('D'));
  });
});
