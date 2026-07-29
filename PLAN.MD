# Rankless — Game Design & Technical Plan

An idle RPG with no fixed classes. Players build identity through skill tiers (D → C → B → A → S → Legendary), not a class archetype.

## Working docs

- Architecture notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Implementation milestones: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- Starter skill draft: [docs/STARTER_SKILLS.md](docs/STARTER_SKILLS.md)
- Technical stack: [TECH_STACK.md](TECH_STACK.md)

---

## 1. Tech Stack Recommendation

**Frontend**

- **React + TypeScript** — component-based UI (system-window panels, notifications, skill cards) benefits heavily from TS type-safety given the skill/gear data model below.
- **Vite** — fast dev server/build, minimal config overhead for a solo dev.
- **Tailwind CSS** — fast to build the "system window" glass/holographic aesthetic (backdrop-blur, glow borders, gradients) without hand-rolling CSS.
- **Zustand** (not Redux) — lightweight global state for character/inventory/combat state. Redux is overkill for a solo project.
- **Framer Motion** — for popups/toasts ("Rank Up!", "Legendary Awakened!") and number-tween animations (HP bars, XP bars).

**Backend / Persistence**

- **Supabase** (Postgres + Auth + Realtime, generous free tier) — handles user accounts, save-game persistence, and later leaderboards/shared world state without you standing up your own server.

- Alternative if you want zero backend to start: **localStorage only for MVP**, migrate to Supabase once you validate the loop is fun.
- **Row-level idle-tick calculation**: store `last_seen_timestamp` server-side; compute offline progress on load by diffing timestamps (standard idle-game pattern) — avoids needing a constantly-running server-side game loop.

**Hosting**

- **Vercel or Netlify** (frontend) — free tier is plenty for MVP.
- **Supabase** (backend) — free tier plenty for MVP/early users.

**Payments (for gems/premium currency later)**

- **Stripe** (web) — straightforward for a web-based idle game. If you later wrap this as a mobile app, you'd need Apple/Google IAP instead (their cut is unavoidable on mobile).

**Why this stack:** everything here is free-tier-friendly, has huge documentation/community support (easy for Claude Code to scaffold correctly), and avoids you managing your own server infrastructure — important for a solo dev who wants to focus on game design/balance, not DevOps.

---

## 2. Data Model

### 2.1 Skill Schema

```
type SkillTier = "D" | "C" | "B" | "A" | "S";

type EffectType =
  | "damage"
  | "heal"
  | "defense_buff"
  | "attack_buff"
  | "dot"       // damage over time (poison/bleed/burn)
  | "hot"       // heal over time
  | "debuff"    // lowers enemy stat
  | "utility";  // misc (crit chance, speed, resource gain)

interface SkillEffect {
  type: EffectType;
  magnitude: number;      // % value, meaning depends on effect type
  durationTicks?: number; // for dot/hot/buffs — how many idle-ticks it persists
  procChance: number;     // 0-100, % chance to trigger per combat tick
}

interface Skill {
  id: string;
  name: string;
  tier: SkillTier;
  description: string;
  effects: SkillEffect[];        // most skills: 1 effect. S-tier: 2 effects (core + unique).
  uniqueEffectFlag: boolean;     // true only for S-tier's mandatory unique secondary effect
  balanceScore: number;          // computed via scoring framework (see section 4) — for internal QA, not shown to player
}
```

### 2.2 Legendary Trait Schema

```
interface LegendaryTrait {
  id: string;
  name: string;                  // can be auto-generated from fused skill names
  description: string;
  effects: SkillEffect[];        // typically 1-2 large effects
  uniqueEffect: string;          // narrative + mechanical hook unique to this trait
  unlockRequirement: {
    method: "quest_fusion" | "rare_drop";
    fusedFromSkillIds?: string[];   // if fusion-based
    dropSourceMonsterId?: string;   // if rare-drop-based
    dropRate?: number;               // e.g. 0.5 (%) — low drop rate by design
    gemAlternativeCost?: number;     // buy-to-skip option
  };
}

interface PlayerLegendaryState {
  ownedTraitIds: string[];       // can own many
  embeddedTraitIds: string[];    // max length 3 — the currently ACTIVE ones
  embedSlotsUnlocked: 1 | 2 | 3; // gated by level + item, see section 5
}
```

### 2.3 Character Schema

```
interface EquippedSkills {
  S: string;   // skill id — fixed at character creation
  A: string;   // skill id — fixed at character creation
  B: string;   // skill id — swappable, must be tier B
  C: string | null;  // null until slot unlocked (level 10)
  D: string | null;  // null until slot unlocked (level 25)
}

interface CharacterStats {
  level: number;
  xp: number;
  xpToNextLevel: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  critChance: number;
  critMultiplier: number;
}

interface Character {
  id: string;
  userId: string;
  name: string;
  stats: CharacterStats;
  equippedSkills: EquippedSkills;
  ownedSkillIds: {              // skills player has unlocked/collected, not necessarily equipped
    B: string[];
    C: string[];
    D: string[];
  };
  legendary: PlayerLegendaryState;
  gear: EquippedGear;
  gold: number;
  gems: number;
  lastSeenTimestamp: number;    // for offline-progress calculation
  currentStageId: string;       // monster ladder progress
}
```

### 2.4 Gear Schema

```
type GearSlot = "weapon" | "armor" | "accessory";
type GearRarity = "common" | "rare" | "epic" | "legendary";

interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: GearRarity;
  statBonuses: {
    attack?: number;
    defense?: number;
    hp?: number;
    critChance?: number;
  };
  upgradeLevel: number;   // gold-based upgrading, +stats per level
}

interface EquippedGear {
  weapon: GearItem | null;
  armor: GearItem | null;
  accessory: GearItem | null;
}
```

### 2.5 Monster / Stage Schema

```
interface Monster {
  id: string;
  name: string;
  hp: number;
  attack: number;
  defense: number;
  weaknessTag?: EffectType;   // e.g. "dot" — ties into "situational counters" design note
  goldDrop: [number, number]; // min-max range
  xpDrop: number;
  legendaryItemDropTable?: { itemId: string; dropRate: number }[];
}

interface Stage {
  id: string;
  stageNumber: number;
  monsterId: string;
  isBossStage: boolean;
}
```

---

## 3. Combat Resolution (Idle-Tick Loop)

No timing/reflex input — everything resolves via stats and proc chances on a fixed tick interval (e.g., every 1-2 seconds of real time, or batch-computed for offline progress).

**Per tick:**

1. Character auto-attacks: base damage = `attack * (1 + critMultiplier if crit roll succeeds)`
2. For each equipped skill (S, A, B, C, D — whichever are unlocked), roll `procChance`. If triggered, apply `effects[]`.
3. Apply any active DOT/HOT/buff/debuff effects still ticking down from previous procs.
4. Monster auto-attacks back using its own attack/defense stats.
5. Check win/loss condition (monster HP ≤ 0 → victory, character HP ≤ 0 → retreat/revive).
6. On victory: grant gold/xp, roll legendary item drop table if applicable, advance to next stage.

**Offline progress:** on load, compute `(now - lastSeenTimestamp) / tickInterval` = number of ticks missed, simulate them in a fast-forward batch (capped at some max, e.g. 8-12 hours, per standard idle-game monetization pattern — "watch ad to extend cap").

---

## 4. Skill Balance Scoring Framework

Use this BEFORE assigning a tier label to any new skill — score first, tier second, never the reverse.

Factor
Points

Magnitude (raw % effect size)
1-5

Reliability (guaranteed/passive = +2; scales down with lower proc %)
0-2

Scope (single target = 0; multi-target/AoE = +2; combo debuff+damage = +1)
0-3

Simultaneous effects (each additional distinct effect beyond the first)
+1 each

Uptime (passive/always-on = +2; high proc = +1; low proc = 0)
0-2

Downside/cost (real drawback present)
-1 to 0

**Tier mapping by total score:**

- D: 2-4 pts
- C: 5-6 pts
- B: 7-8 pts
- A: 9-10 pts
- S: 11+ pts **AND** must include the mandatory unique secondary effect (qualitative bar, not just score)
- Legendary: designed narratively first (build-defining identity), then balanced downward — not scored up from D.

---

## 5. Starter Skill Pool (Scored Examples)

### D-Tier (30 total planned — 3 sample below)

Name
Effect
Score breakdown
Total

Minor Poison
5% maxHP dmg/tick, 2 ticks, 10% proc
Mag 1 + Rel 0 + Scope 0 + Fx 0 + Uptime 0
1-2

Quick Jab
+5% attack speed equivalent (extra tick chance), passive
Mag 1 + Rel 2 + Scope 0 + Fx 0 + Uptime 2
5 (borderline C — tune magnitude down to 3%)

Iron Skin
+8% defense, passive
Mag 1 + Rel 2 + Scope 0 + Fx 0 + Uptime 2
5 (borderline — tune to +6%)

### C-Tier (30 total planned — 2 sample below)

Name
Effect
Score
Total

Vampiric Strike
8% dmg dealt returned as heal, 20% proc
Mag 2 + Rel 1 + Scope 0 + Fx 1(heal+dmg combo) + Uptime 1
5-6

Guard Break
Lowers enemy defense 10% for 2 ticks, 15% proc
Mag 2 + Rel 1 + Scope 0 + Fx 0(debuff itself) + Uptime 1
5-6

### B-Tier (20 total planned — 2 sample below)

Name
Effect
Score
Total

Blazing Slash
+15% dmg, 15% chance Burn (4% maxHP/tick x3), 20% proc
Mag 3 + Rel 1 + Scope 0 + Fx 1 + Uptime 1
7-8

Bulwark Stance
+15% defense, +5% HP regen/tick, passive
Mag 3 + Rel 2 + Scope 0 + Fx 1 + Uptime 2
8

### A-Tier (15 total planned — 2 sample below)

Name
Effect
Score
Total

Rending Slash
+20% dmg, 12% chance Bleed (3% maxHP/tick x3), 25% proc
Mag 4 + Rel 1 + Scope 1 + Fx 1 + Uptime 1
9-10

Chain Lightning
+12% dmg to primary + splash 6% to "next stage" monster (scope), 20% proc
Mag 3 + Rel 1 + Scope 2 + Fx 1 + Uptime 1
9-10

### S-Tier (10 total planned — 2 sample below, MUST have unique secondary effect)

Name
Core Effect
Unique Secondary Effect
Total

Sacred Mend
Heal 25% maxHP, 20% proc
**Unique:** also grants 15% dmg reduction for 2 ticks after healing
11+

Berserker's Edge
+30% dmg, 25% proc
**Unique:** each consecutive proc increases next proc's magnitude by 5% (stacks up to 3x, resets on miss)
11+

### Legendary (examples — narrative-first)

Name
Effect
Unique Hook
Unlock

Predator's Instinct
+20% dmg, +10% crit chance, passive
On kill, permanently absorbs 1% of that monster's highest stat (small, capped, permanent character growth)
Fuse 3 specific A-tier offense skills

Warden's Aegis
+25% defense, reflects 10% of damage taken
Immune to first killing blow per stage (once per stage, resets)
Rare drop from stage-50 boss, 0.5% drop rate, OR 500 gems

---

## 6. Progression Curve (Draft)

Milestone
Level
Notes

B slot unlocked
1 (start)
Always available, swappable

C slot unlocked
10
First "come back and check in" milestone

D slot unlocked
25

Legendary #1 obtainable
~20-30
Via first fusion quest or early rare drop

2nd Legendary embed slot
~40
+ specific farmable/gem item

3rd Legendary embed slot
~60
+ rarer farmable/gem item

6th equip slot (gem purchase)
40+
Optional, monetization lever

XP/gold curve: standard idle-game exponential scaling (~1.12-1.15x cost per level) — exact tuning to be done via prototype playtesting, not guessed upfront.

---

## 7. MVP Scope (v1 — build this first, nothing more)

- 1 monster ladder (stages 1-50, linear scaling, 5 boss stages every 10)
- Full skill pool NOT required for MVP — build ~5 D, 5 C, 5 B, 5 A, 3 S skills (23 total) to validate the loop, expand later
- 1 Legendary trait to validate the fusion/embed mechanic end-to-end
- Basic gear (weapon/armor/accessory, common/rare/epic rarity only — add legendary gear later)
- LocalStorage save only for MVP (add Supabase once loop is validated)
- No payments/IAP in MVP — validate fun first, monetize second
- Simple system-window UI (Tailwind + Framer Motion popups)

## 8. Post-MVP Roadmap

1. Supabase accounts + cloud save
2. Gem economy + Stripe payments
3. Full skill pool (all 90 skills across tiers)
4. Full Legendary roster + fusion recipes
5. Leaderboards (shared world state — lightweight multiplayer hook)
6. Offline-progress ad-boost monetization
7. Mobile wrapper (Capacitor) if web traction justifies it

---

## Notes for Claude Code

- Scaffold with `npm create vite@latest rankless -- --template react-ts`
- Add Tailwind, Zustand, Framer Motion as first setup step
- Build the combat resolution engine (section 3) as a pure, testable function first — decoupled from UI — so balance can be unit-tested independent of rendering
- Use the scoring framework (section 4) as a validation check/lint script when adding new skills to the data file, not just documentation