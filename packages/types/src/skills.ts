export type SkillTier = 'D' | 'C' | 'B' | 'A' | 'S';

export type EffectType =
  | 'damage'
  | 'heal'
  | 'defense_buff'
  | 'attack_buff'
  | 'dot'
  | 'hot'
  | 'debuff'
  | 'crit_chance_buff'
  | 'crit_multiplier_buff'
  | 'attack_speed_buff'
  // Reserved for genuinely non-combat-stat flavor later (per PLAN.MD's broader vision) —
  // nothing in starterSkills currently uses this. Crit chance/multiplier and attack speed used
  // to be lumped into 'utility' and were mechanically inert everywhere in combat.ts as a result;
  // they were split into their own concrete types above specifically so they'd have a real,
  // testable mechanical effect instead of being flavor text with a percentage attached.
  | 'utility';

export interface SkillEffect {
  type: EffectType;
  magnitude: number;
  durationTicks?: number;
  procChance?: number;
  description: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  tier: SkillTier;
  description: string;
  effects: SkillEffect[];
  uniqueEffectFlag?: boolean;
  uniqueEffectDescription?: string;
  balanceNotes?: string;
  // Marks a skill as an always-on background buff rather than an action the player takes — it
  // auto-applies for the whole encounter the moment it's equipped and never appears as a
  // clickable action (see combat.ts's isPassiveSkill/buildPassiveActiveEffects). This can't be
  // inferred from `effects` alone: Grit and Quick Jab have the exact same effect shape (a single
  // unconditional attack_buff, no procChance) but only Grit is meant to be passive — Quick Jab is
  // the active starter attack. Only set on skills whose flavor text explicitly says "passive."
  isPassive?: boolean;
}

// Design rule (added after an audit found real same-tier dominance — e.g. Piercing Shot beating
// Spark Burst on every axis — and an entire category of skills, the old 'utility' effects, that
// were mechanically inert regardless of their stated %): no two skills, especially same-tier
// ones, may differ *only* by the magnitude of an otherwise-identical single effect (same type,
// same procChance/duration shape). Every skill needs a genuine identity — a different effect
// combination, a real trade-off (bigger hit but lower reliability; guaranteed-but-passive vs.
// proc-based-but-strong; a downside per PLAN.MD §4's Downside axis), or a distinct role — not
// just a bigger number than its tier-mate. Within a tier, prefer covering distinct archetypes
// (pure damage, pure defense, sustain, debuff/dot, crit-focused, speed-focused, offense/defense
// hybrid, sustain hybrid) over piling up near-identical single-effect skills. This is checked
// automatically by packages/types/src/skills.test.ts — run it (or the full suite) after adding
// or retuning any skill, per PLAN.MD §8's call to use the scoring framework as a lint, not just
// documentation.
export const starterSkills: SkillDefinition[] = [
  {
    id: 'quick-jab',
    name: 'Quick Jab',
    tier: 'D',
    description: 'A simple attack boost for early combat.',
    effects: [
      {
        type: 'attack_buff',
        magnitude: 5,
        description: '+5% attack for 2 ticks',
      },
    ],
    balanceNotes: 'Basic starter offensive skill.',
  },
  {
    id: 'iron-skin',
    name: 'Iron Skin',
    tier: 'D',
    description: 'A basic defense buff for early survivability.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 8,
        description: '+8% defense, passive',
      },
    ],
    balanceNotes: 'Simple defensive starter skill.',
    isPassive: true,
  },
  {
    id: 'minor-poison',
    name: 'Minor Poison',
    tier: 'D',
    description: 'Applies a small status pressure effect.',
    effects: [
      {
        type: 'dot',
        magnitude: 4,
        durationTicks: 2,
        procChance: 10,
        description: '4% max HP damage per tick for 2 ticks',
      },
    ],
    balanceNotes: 'Introduces status pressure at low power.',
  },
  {
    id: 'sure-step',
    name: 'Sure Step',
    tier: 'D',
    description: 'Adds a small crit chance bonus.',
    effects: [
      {
        type: 'crit_chance_buff',
        magnitude: 3,
        description: '+3% crit chance, passive',
      },
    ],
    balanceNotes: 'Low-risk crit-focused starter passive.',
    isPassive: true,
  },
  {
    id: 'guarding-grip',
    name: 'Guarding Grip',
    tier: 'D',
    description: 'Provides a reactive defensive burst.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 6,
        durationTicks: 1,
        procChance: 15,
        description: '+6% defense for 1 tick',
      },
    ],
    balanceNotes: 'Reactive defense for the early game.',
  },
  {
    id: 'grit',
    name: 'Grit',
    tier: 'D',
    description: 'A small, always-on offensive edge.',
    effects: [
      {
        type: 'attack_buff',
        magnitude: 4,
        description: '+4% attack, passive',
      },
    ],
    balanceNotes: 'Lower-magnitude passive counterpart to Quick Jab.',
    isPassive: true,
  },
  {
    id: 'bandage-wrap',
    name: 'Bandage Wrap',
    tier: 'D',
    description: 'A quick patch-up between exchanges.',
    effects: [
      {
        type: 'heal',
        magnitude: 10,
        procChance: 15,
        description: 'Heals 10% max HP',
      },
    ],
    balanceNotes: 'First sustain option available at D-tier.',
  },
  {
    id: 'cinder-spark',
    name: 'Cinder Spark',
    tier: 'D',
    description: 'A brief spark of burning pressure.',
    effects: [
      {
        type: 'dot',
        magnitude: 3,
        durationTicks: 2,
        procChance: 12,
        description: '3% max HP burn per tick for 2 ticks',
      },
    ],
    balanceNotes: 'Slightly weaker fire-flavored alternative to Minor Poison.',
  },
  {
    id: 'brace',
    name: 'Brace',
    tier: 'D',
    description: 'A short defensive set against the next hit.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 5,
        durationTicks: 2,
        procChance: 20,
        description: '+5% defense for 2 ticks',
      },
    ],
    balanceNotes: 'Longer, lower-magnitude alternative to Guarding Grip.',
  },
  {
    id: 'keen-eye',
    name: 'Keen Eye',
    tier: 'D',
    description: 'Sharpens reflexes for a faster follow-through.',
    effects: [
      {
        type: 'attack_speed_buff',
        magnitude: 3,
        description: '+3% attack speed, passive',
      },
    ],
    balanceNotes: 'Passive attack-speed counterpart to Sure Step\'s passive crit chance — same D-tier cost profile, different stat to invest in, not a strictly-better duplicate.',
    isPassive: true,
  },
  {
    id: 'vampiric-strike',
    name: 'Vampiric Strike',
    tier: 'C',
    description: 'Returns a portion of damage as healing.',
    effects: [
      {
        type: 'heal',
        magnitude: 8,
        procChance: 20,
        description: '8% of damage dealt returned as healing',
      },
    ],
    balanceNotes: 'Sustain-focused offensive option.',
  },
  {
    id: 'guard-break',
    name: 'Guard Break',
    tier: 'C',
    description: 'Weakens enemy defenses for a short window.',
    effects: [
      {
        type: 'debuff',
        magnitude: 10,
        durationTicks: 2,
        procChance: 15,
        description: 'Lowers enemy defense by 10% for 2 ticks',
      },
    ],
    balanceNotes: 'Basic debuff tool for mid-tier gameplay.',
  },
  {
    id: 'spark-burst',
    name: 'Spark Burst',
    tier: 'C',
    description: 'A quick, reliable jolt rather than a heavy blow.',
    effects: [
      {
        type: 'damage',
        magnitude: 10,
        procChance: 28,
        description: '+10% damage',
      },
    ],
    balanceNotes: 'The reliable/low-ceiling pick vs. Piercing Shot\'s burst/low-reliability — higher expected value over many turns, but never a big single hit.',
  },
  {
    id: 'stonewall',
    name: 'Stonewall',
    tier: 'C',
    description: 'Provides a stable tank-oriented defense bonus.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 12,
        description: '+12% defense, passive',
      },
    ],
    balanceNotes: 'Dependable defensive staple.',
    isPassive: true,
  },
  {
    id: 'tidal-rush',
    name: 'Tidal Rush',
    tier: 'C',
    description: 'Adds tempo through a short attack-speed effect.',
    effects: [
      {
        type: 'attack_speed_buff',
        magnitude: 5,
        procChance: 28,
        description: '+5% attack speed',
      },
    ],
    balanceNotes: 'The reliable/lower-magnitude speed pick vs. Swift Strikes\' bigger-but-less-consistent burst.',
  },
  {
    id: 'second-wind',
    name: 'Second Wind',
    tier: 'C',
    description: 'A short surge of recovery.',
    effects: [
      {
        type: 'hot',
        magnitude: 6,
        durationTicks: 2,
        procChance: 20,
        description: '6% max HP regen per tick for 2 ticks',
      },
    ],
    balanceNotes: 'First heal-over-time option, sustain-focused C-tier staple.',
  },
  {
    id: 'sundering-blow',
    name: 'Sundering Blow',
    tier: 'C',
    description: 'Cracks the enemy\'s guard open.',
    effects: [
      {
        type: 'debuff',
        magnitude: 8,
        durationTicks: 2,
        procChance: 25,
        description: 'Lowers enemy defense by 8% for 2 ticks',
      },
    ],
    balanceNotes: 'The reliable/lower-magnitude debuff vs. Guard Break\'s bigger-but-less-consistent weaken.',
  },
  {
    id: 'piercing-shot',
    name: 'Piercing Shot',
    tier: 'C',
    description: 'A focused strike aimed at a weak point.',
    effects: [
      {
        type: 'damage',
        magnitude: 14,
        procChance: 15,
        description: '+14% damage',
      },
    ],
    balanceNotes: 'The burst/low-reliability pick vs. Spark Burst\'s reliable/low-ceiling — bigger hits when it lands, but procs less often; neither strictly beats the other.',
  },
  {
    id: 'aegis-line',
    name: 'Aegis Line',
    tier: 'C',
    description: 'A brief, reliable line of defense.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 10,
        durationTicks: 2,
        procChance: 20,
        description: '+10% defense for 2 ticks',
      },
    ],
    balanceNotes: 'Temporary counterpart to Stonewall\'s always-on defense.',
  },
  {
    id: 'swift-strikes',
    name: 'Swift Strikes',
    tier: 'C',
    description: 'Quickens the pace of the fight.',
    effects: [
      {
        type: 'attack_speed_buff',
        magnitude: 8,
        procChance: 16,
        description: '+8% attack speed',
      },
    ],
    balanceNotes: 'The burst/low-reliability speed pick vs. Tidal Rush\'s reliable/lower-magnitude tempo.',
  },
  {
    id: 'blazing-slash',
    name: 'Blazing Slash',
    tier: 'B',
    description: 'A hybrid skill that combines damage and burn pressure.',
    effects: [
      {
        type: 'damage',
        magnitude: 15,
        description: '+15% damage',
      },
      {
        type: 'dot',
        magnitude: 4,
        durationTicks: 3,
        procChance: 20,
        description: '4% burn effect for 3 ticks',
      },
    ],
    balanceNotes: 'First true hybrid offensive skill.',
  },
  {
    id: 'bulwark-stance',
    name: 'Bulwark Stance',
    tier: 'B',
    description: 'A defensive posture that supports both armor and healing.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 15,
        description: '+15% defense, passive',
      },
      {
        type: 'hot',
        magnitude: 5,
        description: '+5% HP regen per tick',
      },
    ],
    balanceNotes: 'High-value defensive identity skill.',
    isPassive: true,
  },
  {
    id: 'rending-hook',
    name: 'Rending Hook',
    tier: 'B',
    description: 'A pressure skill that weakens the enemy while boosting offense.',
    effects: [
      {
        type: 'debuff',
        magnitude: 10,
        durationTicks: 2,
        procChance: 20,
        description: '10% defense reduction',
      },
      {
        type: 'damage',
        magnitude: 10,
        procChance: 20,
        description: '+10% damage',
      },
    ],
    balanceNotes: 'Combo pressure skill.',
  },
  {
    id: 'storm-pulse',
    name: 'Storm Pulse',
    tier: 'B',
    description: 'Increases crit impact for bursts of pressure.',
    effects: [
      {
        type: 'crit_multiplier_buff',
        magnitude: 10,
        procChance: 20,
        description: '+10% crit multiplier',
      },
    ],
    balanceNotes: 'B-tier\'s crit-multiplier pick — makes crits themselves hit harder, distinct from the crit-chance skills elsewhere in the roster.',
  },
  {
    id: 'ember-step',
    name: 'Ember Step',
    tier: 'B',
    description: 'A short burst of speed and tempo.',
    effects: [
      {
        type: 'attack_speed_buff',
        magnitude: 8,
        durationTicks: 3,
        procChance: 20,
        description: '+8% attack speed for 3 ticks',
      },
    ],
    balanceNotes: 'B-tier\'s speed-focused pick — a real shot at multiple bonus hits, lingering for 3 ticks.',
  },
  {
    id: 'thundering-blow',
    name: 'Thundering Blow',
    tier: 'B',
    description: 'A heavy strike that leaves the enemy exposed.',
    effects: [
      {
        type: 'damage',
        magnitude: 14,
        description: '+14% damage, passive',
      },
      {
        type: 'debuff',
        magnitude: 8,
        durationTicks: 2,
        procChance: 20,
        description: '8% defense reduction for 2 ticks',
      },
    ],
    balanceNotes: 'Guaranteed damage core with a chance-based follow-up debuff.',
  },
  {
    id: 'warded-assault',
    name: 'Warded Assault',
    tier: 'B',
    description: 'An advance that keeps its own guard up.',
    effects: [
      {
        type: 'damage',
        magnitude: 12,
        procChance: 20,
        description: '+12% damage',
      },
      {
        type: 'defense_buff',
        magnitude: 8,
        durationTicks: 2,
        procChance: 20,
        description: '+8% defense for 2 ticks',
      },
    ],
    balanceNotes: 'Offense/defense hybrid for players who want pressure without exposure.',
  },
  {
    id: 'venom-edge',
    name: 'Venom Edge',
    tier: 'B',
    description: 'A coated blade that lingers after the cut.',
    effects: [
      {
        type: 'damage',
        magnitude: 10,
        procChance: 20,
        description: '+10% damage',
      },
      {
        type: 'dot',
        magnitude: 5,
        durationTicks: 3,
        procChance: 20,
        description: '5% max HP poison per tick for 3 ticks',
      },
    ],
    balanceNotes: 'Poison-flavored alternative to Blazing Slash\'s burn hybrid.',
  },
  {
    id: 'rally-cry',
    name: 'Rally Cry',
    tier: 'B',
    description: 'A shout that steadies the body and sharpens the next strikes.',
    effects: [
      {
        type: 'attack_buff',
        magnitude: 10,
        durationTicks: 3,
        procChance: 20,
        description: '+10% attack for 3 ticks',
      },
      {
        type: 'hot',
        magnitude: 4,
        durationTicks: 3,
        procChance: 20,
        description: '4% max HP regen per tick for 3 ticks',
      },
    ],
    balanceNotes: 'Sustain/offense hybrid identity skill, alternative to Bulwark Stance.',
  },
  {
    id: 'rending-slash',
    name: 'Rending Slash',
    tier: 'A',
    description: 'A high-impact slash that combines damage and bleed.',
    effects: [
      {
        type: 'damage',
        magnitude: 20,
        procChance: 25,
        description: '+20% damage',
      },
      {
        type: 'dot',
        magnitude: 3,
        durationTicks: 3,
        procChance: 25,
        description: 'Bleed for 3 ticks',
      },
    ],
    balanceNotes: 'Strong damage spike skill.',
  },
  {
    id: 'chain-lightning',
    name: 'Chain Lightning',
    tier: 'A',
    description: 'A precise, high-voltage strike.',
    effects: [
      {
        type: 'damage',
        magnitude: 12,
        procChance: 20,
        description: '+12% damage',
      },
    ],
    balanceNotes: 'A-tier\'s pure-damage pick — no hybrid effect, just a clean, straightforward hit for players who want a simple, single-purpose attack skill.',
  },
  {
    id: 'sacred-ward',
    name: 'Sacred Ward',
    tier: 'A',
    description: 'A support-style skill that mixes defense and healing.',
    effects: [
      {
        type: 'heal',
        magnitude: 20,
        procChance: 20,
        description: 'Heals 20% max HP',
      },
      {
        type: 'defense_buff',
        magnitude: 10,
        durationTicks: 2,
        procChance: 20,
        description: '+10% defense for 2 ticks',
      },
    ],
    balanceNotes: 'Strong defensive support identity.',
  },
  {
    id: 'crimson-onslaught',
    name: 'Crimson Onslaught',
    tier: 'A',
    description: 'An aggressive skill that adds damage while restoring health.',
    effects: [
      {
        type: 'damage',
        magnitude: 18,
        procChance: 20,
        description: '+18% damage on proc',
      },
      {
        type: 'heal',
        magnitude: 6,
        procChance: 20,
        description: 'Restores 6% max HP when it lands',
      },
    ],
    balanceNotes: 'Aggressive sustain hybrid.',
  },
  {
    id: 'tempest-barrage',
    name: 'Tempest Barrage',
    tier: 'A',
    description: 'Boosts crit chance for offensive tempo.',
    effects: [
      {
        type: 'crit_chance_buff',
        magnitude: 12,
        durationTicks: 2,
        procChance: 20,
        description: '+12% crit chance for 2 ticks',
      },
    ],
    balanceNotes: 'A-tier\'s pure crit-chance pick — a big temporary spike, distinct from Stormcaller\'s smaller damage+crit hybrid.',
  },
  {
    id: 'falcon-dive',
    name: 'Falcon Dive',
    tier: 'A',
    description: 'A diving strike that shatters the enemy\'s footing.',
    effects: [
      {
        type: 'damage',
        magnitude: 22,
        procChance: 25,
        description: '+22% damage',
      },
      {
        type: 'debuff',
        magnitude: 10,
        durationTicks: 2,
        procChance: 25,
        description: '10% defense reduction for 2 ticks',
      },
    ],
    balanceNotes: 'Heavy strike paired with a strong follow-up weaken.',
  },
  {
    id: 'phoenix-renewal',
    name: 'Phoenix Renewal',
    tier: 'A',
    description: 'A burst of healing that keeps giving.',
    effects: [
      {
        type: 'heal',
        magnitude: 18,
        procChance: 20,
        description: 'Heals 18% max HP',
      },
      {
        type: 'hot',
        magnitude: 6,
        durationTicks: 3,
        procChance: 20,
        description: '6% max HP regen per tick for 3 ticks',
      },
    ],
    balanceNotes: 'Strongest sustain-only option below S-tier.',
  },
  {
    id: 'stormcaller',
    name: 'Stormcaller',
    tier: 'A',
    description: 'Calls down pressure and sharpens the follow-through.',
    effects: [
      {
        type: 'damage',
        magnitude: 14,
        procChance: 20,
        description: '+14% damage',
      },
      {
        type: 'crit_chance_buff',
        magnitude: 10,
        durationTicks: 2,
        procChance: 20,
        description: '+10% crit chance for 2 ticks',
      },
    ],
    balanceNotes: 'Damage plus crit-chance hybrid — smaller crit bump than Tempest Barrage\'s pure version, but pairs it with guaranteed damage in the same cast.',
  },
  {
    id: 'sacred-mend',
    name: 'Sacred Mend',
    tier: 'S',
    description: 'A flagship sustain skill with a defensive follow-up.',
    effects: [
      {
        type: 'heal',
        magnitude: 25,
        procChance: 20,
        description: 'Heals 25% max HP',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'Grants 15% damage reduction for 2 ticks after healing.',
    balanceNotes: 'Flagship emergency sustain skill.',
  },
  {
    id: 'berserkers-edge',
    name: 'Berserker\'s Edge',
    tier: 'S',
    description: 'A brutal offensive skill with escalating power.',
    effects: [
      {
        type: 'damage',
        magnitude: 30,
        procChance: 22,
        description: '+30% damage',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'Each consecutive proc increases the next proc magnitude by 5%, up to 3 stacks.',
    balanceNotes: 'Highest raw magnitude of the S-tier damage skills, rewarding sustained proc chains — its escalation identity, not proc chance, is the payoff (see PLAN.MD §4: S-tier is differentiated by its mandatory unique effect, not by out-scoring every same-tier skill on every axis).',
  },
  {
    id: 'eclipse-barrage',
    name: 'Eclipse Barrage',
    tier: 'S',
    description: 'A high-impact opening skill for pressure-heavy builds.',
    effects: [
      {
        type: 'damage',
        magnitude: 25,
        procChance: 20,
        description: '+25% damage',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'The first proc each stage applies a brief burst of extra damage to the target.',
    balanceNotes: 'Stage-opening pressure skill.',
  },
  {
    id: 'aegis-nova',
    name: 'Aegis Nova',
    tier: 'S',
    description: 'A defensive apex skill designed for protection-heavy play.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 20,
        durationTicks: 3,
        procChance: 20,
        description: '+20% defense for 3 ticks',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'Converts the next incoming hit into a shielded absorb.',
    balanceNotes: 'Defensive apex skill.',
  },
  {
    id: 'starfall-reign',
    name: 'Starfall Reign',
    tier: 'S',
    description: 'A finisher skill built around crit chains.',
    effects: [
      {
        type: 'damage',
        magnitude: 22,
        procChance: 20,
        description: '+22% damage',
      },
      {
        type: 'crit_chance_buff',
        magnitude: 8,
        procChance: 20,
        description: '+8% crit chance',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'The next proc after a crit becomes empowered and deals bonus damage.',
    balanceNotes: 'High-swing offensive finisher — its damage+crit-chance combo directly feeds its unique crit-chain payoff, unlike Stormcaller\'s (A-tier) unrelated pairing.',
  },
  {
    id: 'voidrend',
    name: 'Voidrend',
    tier: 'S',
    description: 'A strike that tears through armor as easily as flesh.',
    effects: [
      {
        type: 'damage',
        magnitude: 28,
        procChance: 22,
        description: '+28% damage',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'On proc, ignores 50% of the enemy\'s defense.',
    balanceNotes: 'Apex armor-piercing identity skill.',
  },
  {
    id: 'absolute-sanctuary',
    name: 'Absolute Sanctuary',
    tier: 'S',
    description: 'A ward strong enough to blunt even lingering harm.',
    effects: [
      {
        type: 'defense_buff',
        magnitude: 22,
        durationTicks: 3,
        procChance: 20,
        description: '+22% defense for 3 ticks',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'While active, incoming dot and debuff magnitudes are halved.',
    balanceNotes: 'Apex defensive identity skill, counters status-heavy enemies.',
  },
];
