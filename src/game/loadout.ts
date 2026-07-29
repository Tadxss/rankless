import { starterSkills, type SkillTier } from '../../packages/types/src/skills';

export type LoadoutSlot = 'D' | 'C' | 'B' | 'A' | 'S';

export interface LoadoutState {
  D: string | null;
  C: string | null;
  B: string | null;
  A: string | null;
  S: string | null;
}

export const createDefaultLoadout = (): LoadoutState => ({
  D: null,
  C: null,
  B: null,
  A: null,
  S: null,
});

export const isLoadoutComplete = (loadout: LoadoutState): boolean =>
  Object.values(loadout).every(Boolean);

export const selectSkillForSlot = (loadout: LoadoutState, slot: LoadoutSlot, skillId: string): LoadoutState => ({
  ...loadout,
  [slot]: skillId,
});

export const getSkillsByTier = (tier: SkillTier) =>
  starterSkills.filter((skill) => skill.tier === tier);
