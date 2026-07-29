export type SkillTier = 'D' | 'C' | 'B' | 'A' | 'S';

export type EffectType =
  | 'damage'
  | 'heal'
  | 'defense_buff'
  | 'attack_buff'
  | 'dot'
  | 'hot'
  | 'debuff'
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
}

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
        type: 'utility',
        magnitude: 3,
        description: '+3% crit chance, passive',
      },
    ],
    balanceNotes: 'Low-risk utility starter.',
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
    description: 'Sharpens focus on an opening.',
    effects: [
      {
        type: 'utility',
        magnitude: 4,
        description: '+4% crit chance, passive',
      },
    ],
    balanceNotes: 'Passive crit alternative to Sure Step.',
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
    description: 'A straightforward offensive burst.',
    effects: [
      {
        type: 'damage',
        magnitude: 10,
        procChance: 15,
        description: '+10% damage',
      },
    ],
    balanceNotes: 'Simple offensive burst.',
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
  },
  {
    id: 'tidal-rush',
    name: 'Tidal Rush',
    tier: 'C',
    description: 'Adds tempo through a short attack-speed effect.',
    effects: [
      {
        type: 'utility',
        magnitude: 6,
        procChance: 20,
        description: '+6% attack speed equivalent',
      },
    ],
    balanceNotes: 'Utility skill for tempo pressure.',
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
        procChance: 18,
        description: 'Lowers enemy defense by 8% for 2 ticks',
      },
    ],
    balanceNotes: 'Lower-magnitude, lower-proc alternative to Guard Break.',
  },
  {
    id: 'piercing-shot',
    name: 'Piercing Shot',
    tier: 'C',
    description: 'A focused strike aimed at a weak point.',
    effects: [
      {
        type: 'damage',
        magnitude: 12,
        procChance: 18,
        description: '+12% damage',
      },
    ],
    balanceNotes: 'Slightly higher-magnitude, lower-proc alternative to Spark Burst.',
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
        type: 'utility',
        magnitude: 7,
        procChance: 20,
        description: '+7% attack speed equivalent',
      },
    ],
    balanceNotes: 'Higher-magnitude tempo option alongside Tidal Rush.',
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
        type: 'utility',
        magnitude: 10,
        procChance: 20,
        description: '+10% crit multiplier',
      },
    ],
    balanceNotes: 'Offense-focused utility tool.',
  },
  {
    id: 'ember-step',
    name: 'Ember Step',
    tier: 'B',
    description: 'A short burst of speed and tempo.',
    effects: [
      {
        type: 'utility',
        magnitude: 8,
        durationTicks: 3,
        procChance: 20,
        description: '+8% attack speed equivalent for 3 ticks',
      },
    ],
    balanceNotes: 'Tempo and reactive burst option.',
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
    description: 'A flashy skill with splash pressure.',
    effects: [
      {
        type: 'damage',
        magnitude: 12,
        procChance: 20,
        description: '+12% damage to the current target',
      },
    ],
    balanceNotes: 'Broad-scope offensive effect.',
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
        type: 'utility',
        magnitude: 12,
        durationTicks: 2,
        procChance: 20,
        description: '+12% crit chance for 2 ticks',
      },
    ],
    balanceNotes: 'High-ceiling offensive tempo.',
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
        type: 'utility',
        magnitude: 10,
        durationTicks: 2,
        procChance: 20,
        description: '+10% crit chance for 2 ticks',
      },
    ],
    balanceNotes: 'Damage plus crit-chance hybrid, alternative to Tempest Barrage.',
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
        procChance: 25,
        description: '+30% damage',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'Each consecutive proc increases the next proc magnitude by 5%, up to 3 stacks.',
    balanceNotes: 'High-ceiling offensive identity.',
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
        type: 'utility',
        magnitude: 8,
        procChance: 20,
        description: '+8% crit chance',
      },
    ],
    uniqueEffectFlag: true,
    uniqueEffectDescription: 'The next proc after a crit becomes empowered and deals bonus damage.',
    balanceNotes: 'High-swing offensive finisher.',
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
