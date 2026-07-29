import { describe, expect, it } from 'vitest';
import {
  allocateStatPoint,
  createDefaultAllocation,
  deallocateStatPoint,
  getAvailableStatPoints,
  getCharacterStats,
  getRankForLevel,
  getTotalStatPoints,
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
    });
  });

  it('grows stats with level', () => {
    const stats = getCharacterStats(4, createDefaultAllocation());

    expect(stats.maxHealth).toBe(100 + 3 * 15);
    expect(stats.attack).toBe(10 + 3 * 2);
    expect(stats.defense).toBe(5 + 3 * 1);
  });

  it('applies allocated points on top of the level curve', () => {
    const allocation = { attack: 2, defense: 1, maxHealth: 3, critChance: 4 };
    const stats = getCharacterStats(1, allocation);

    expect(stats.attack).toBe(10 + 2 * 2);
    expect(stats.defense).toBe(5 + 1 * 1);
    expect(stats.maxHealth).toBe(100 + 3 * 10);
    expect(stats.critChance).toBe(5 + 4 * 0.5);
  });

  it('caps critChance so it can never guarantee a crit', () => {
    const stats = getCharacterStats(1, { attack: 0, defense: 0, maxHealth: 0, critChance: 999 });

    expect(stats.critChance).toBe(75);
  });
});

describe('getRankForLevel', () => {
  it('starts at D and climbs D -> C -> B -> A -> S at the level thresholds', () => {
    expect(getRankForLevel(1)).toBe('D');
    expect(getRankForLevel(9)).toBe('D');
    expect(getRankForLevel(10)).toBe('C');
    expect(getRankForLevel(19)).toBe('C');
    expect(getRankForLevel(20)).toBe('B');
    expect(getRankForLevel(29)).toBe('B');
    expect(getRankForLevel(30)).toBe('A');
    expect(getRankForLevel(39)).toBe('A');
    expect(getRankForLevel(40)).toBe('S');
    expect(getRankForLevel(100)).toBe('S');
  });
});
