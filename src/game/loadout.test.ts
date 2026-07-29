import { describe, expect, it } from 'vitest';
import { createDefaultLoadout, isLoadoutComplete, selectSkillForSlot } from './loadout';

describe('loadout selection', () => {
  it('creates an empty loadout for each tier', () => {
    const loadout = createDefaultLoadout();

    expect(loadout.D).toBeNull();
    expect(loadout.C).toBeNull();
    expect(loadout.B).toBeNull();
    expect(loadout.A).toBeNull();
    expect(loadout.S).toBeNull();
  });

  it('records a selected skill for a tier and marks the loadout complete', () => {
    const loadout = createDefaultLoadout();
    const next = selectSkillForSlot(loadout, 'D', 'quick-jab');
    const completed = selectSkillForSlot(next, 'C', 'spark-burst');
    const completedTwo = selectSkillForSlot(completed, 'B', 'blazing-slash');
    const completedThree = selectSkillForSlot(completedTwo, 'A', 'storm-pulse');
    const completedFour = selectSkillForSlot(completedThree, 'S', 'voidflare');

    expect(isLoadoutComplete(completedFour)).toBe(true);
    expect(completedFour.D).toBe('quick-jab');
    expect(completedFour.S).toBe('voidflare');
  });
});
