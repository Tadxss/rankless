import { describe, expect, it } from 'vitest';
import { bossMonsters, getMonsterForWave, isBossWave, regularMonsters } from './monsters';

describe('isBossWave', () => {
  it('flags every 5th wave as a boss wave', () => {
    expect(isBossWave(1)).toBe(false);
    expect(isBossWave(4)).toBe(false);
    expect(isBossWave(5)).toBe(true);
    expect(isBossWave(10)).toBe(true);
    expect(isBossWave(11)).toBe(false);
  });
});

describe('getMonsterForWave', () => {
  it('cycles through regular monsters in order on non-boss waves', () => {
    expect(getMonsterForWave(1)).toBe(regularMonsters[0]);
    expect(getMonsterForWave(2)).toBe(regularMonsters[1]);
    expect(getMonsterForWave(3)).toBe(regularMonsters[2]);
    expect(getMonsterForWave(4)).toBe(regularMonsters[3]);
    // The regular-monster index is (wave - 1) % length regardless of intervening boss waves,
    // so wave 5 being a boss doesn't reset the cycle — wave 6 continues from index (6-1)%8=5.
    expect(getMonsterForWave(6)).toBe(regularMonsters[5]);
  });

  it('picks a boss monster on boss waves, cycling deterministically', () => {
    expect(getMonsterForWave(5)).toBe(bossMonsters[0]);
    expect(getMonsterForWave(10)).toBe(bossMonsters[1]);
    expect(getMonsterForWave(15)).toBe(bossMonsters[2]);
    expect(getMonsterForWave(20)).toBe(bossMonsters[3]);
    expect(getMonsterForWave(25)).toBe(bossMonsters[0]);
  });

  it('every regular and boss monster is flagged with the correct isBoss value', () => {
    expect(regularMonsters.every((monster) => monster.isBoss === false)).toBe(true);
    expect(bossMonsters.every((monster) => monster.isBoss === true)).toBe(true);
  });

  it('has a wide-enough roster with unique ids', () => {
    expect(regularMonsters.length).toBeGreaterThanOrEqual(8);
    expect(bossMonsters.length).toBeGreaterThanOrEqual(4);

    const allIds = [...regularMonsters, ...bossMonsters].map((monster) => monster.id);
    expect(new Set(allIds).size).toBe(allIds.length);
  });
});
