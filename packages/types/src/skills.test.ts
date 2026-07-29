import { describe, expect, it } from 'vitest';
import { starterSkills, type SkillDefinition, type SkillTier } from './skills';

// This is the automated "lint script" PLAN.MD §8 calls for: a standing guarantee that no two
// same-tier skills differ only by the magnitude of an otherwise-identical single effect (see the
// design rule in skills.ts's header comment). It catches exactly the kind of case that prompted
// this rule — e.g. Piercing Shot beating Spark Burst on every axis before this rework.
//
// S-tier is exempt: PLAN.MD §4 explicitly says S-tier skills are differentiated by their
// mandatory unique secondary effect (a qualitative bar), not by out-scoring every same-tier
// skill on raw magnitude/reliability — several S-tier skills intentionally have similar numbers
// but very different unique mechanics (e.g. Berserker's Edge's escalating stacks vs. Voidrend's
// defense-piercing proc). Any skill carrying `uniqueEffectFlag` is skipped for this reason.

interface EffectShape {
  type: string;
  hasProcChance: boolean;
  hasDuration: boolean;
}

const shapeOf = (skill: SkillDefinition): EffectShape[] =>
  skill.effects.map((effect) => ({
    type: effect.type,
    hasProcChance: effect.procChance !== undefined,
    hasDuration: effect.durationTicks !== undefined,
  }));

const sameShape = (a: EffectShape[], b: EffectShape[]): boolean =>
  a.length === b.length && a.every((effect, i) => effect.type === b[i].type && effect.hasProcChance === b[i].hasProcChance && effect.hasDuration === b[i].hasDuration);

// isPassive is a real differentiator even for an otherwise-identical single effect: a passive
// skill is a free background bonus that never costs a turn, while a non-passive skill with the
// same effect (e.g. Quick Jab vs. Grit) must be actively clicked every turn — and doing so also
// deals that turn's base tier damage on top. Comparing across that boundary isn't a fair
// "which number is bigger" check, so pairs with different isPassive values are never compared.

// True if `a` is at least as strong as `b` on every effect (magnitude and, where present, proc
// chance) and strictly stronger on at least one — i.e. there is never a reason to pick `b`.
const strictlyDominates = (a: SkillDefinition, b: SkillDefinition): boolean => {
  let strictlyGreaterSomewhere = false;

  for (let i = 0; i < a.effects.length; i += 1) {
    const effectA = a.effects[i];
    const effectB = b.effects[i];

    if (effectA.magnitude < effectB.magnitude) return false;
    if (effectA.magnitude > effectB.magnitude) strictlyGreaterSomewhere = true;

    if (effectA.procChance !== undefined && effectB.procChance !== undefined) {
      if (effectA.procChance < effectB.procChance) return false;
      if (effectA.procChance > effectB.procChance) strictlyGreaterSomewhere = true;
    }
  }

  return strictlyGreaterSomewhere;
};

const tiers: SkillTier[] = ['D', 'C', 'B', 'A', 'S'];

describe('skill balance: no same-tier skill is strictly dominated by another', () => {
  for (const tier of tiers) {
    it(`holds for every ${tier}-tier skill pair`, () => {
      const skillsInTier = starterSkills.filter((skill) => skill.tier === tier && !skill.uniqueEffectFlag);

      const violations: string[] = [];
      for (const skillA of skillsInTier) {
        for (const skillB of skillsInTier) {
          if (skillA.id === skillB.id) continue;
          if (Boolean(skillA.isPassive) !== Boolean(skillB.isPassive)) continue;
          if (!sameShape(shapeOf(skillA), shapeOf(skillB))) continue;
          if (strictlyDominates(skillA, skillB)) {
            violations.push(`${skillA.name} strictly dominates ${skillB.name} — there's never a reason to pick ${skillB.name}`);
          }
        }
      }

      expect(violations).toEqual([]);
    });
  }
});

describe('skill balance: every skill has an effect shape distinct enough to justify its slot', () => {
  it('no two same-tier, non-unique skills are exact duplicates in every field except id/name/description', () => {
    const violations: string[] = [];
    for (const tier of tiers) {
      const skillsInTier = starterSkills.filter((skill) => skill.tier === tier && !skill.uniqueEffectFlag);
      for (let i = 0; i < skillsInTier.length; i += 1) {
        for (let j = i + 1; j < skillsInTier.length; j += 1) {
          const a = skillsInTier[i];
          const b = skillsInTier[j];
          const identical = JSON.stringify(a.effects.map(({ description, ...rest }) => rest)) === JSON.stringify(b.effects.map(({ description, ...rest }) => rest));
          if (identical) {
            violations.push(`${a.name} and ${b.name} (${tier}-tier) have byte-identical effects — one of them is pointless`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('starterSkills content sanity', () => {
  it('keeps the documented per-tier roster counts', () => {
    const counts = tiers.map((tier) => starterSkills.filter((skill) => skill.tier === tier).length);
    expect(counts).toEqual([10, 10, 9, 8, 7]);
  });

  it('every S-tier skill carries the mandatory unique secondary effect (PLAN.MD §4)', () => {
    const sTierSkills = starterSkills.filter((skill) => skill.tier === 'S');
    expect(sTierSkills.every((skill) => skill.uniqueEffectFlag === true)).toBe(true);
  });

  it('no skill uses the reserved, currently-unmodeled "utility" effect type', () => {
    const usesUtility = starterSkills.some((skill) => skill.effects.some((effect) => effect.type === 'utility'));
    expect(usesUtility).toBe(false);
  });
});
