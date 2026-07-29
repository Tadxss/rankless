# Rankless — Architecture & Engineering Plan

## 1. Product Direction

Rankless is an idle RPG where identity is built through skill tiers rather than fixed classes. The game loop is intentionally simple:

- the player equips a fixed set of skills across tiers
- combat resolves through a deterministic idle tick loop
- the character gains stats, gear, and legendary traits over time
- progression is driven by a persistent save state and offline simulation

The architecture should support rapid iteration on balance and content while keeping the UI thin and the game rules testable.

---

## 2. Core Architectural Principles

1. Keep the combat engine pure and testable.
   - The battle logic should be a deterministic function that takes a game state and returns the next state.
   - UI should not own combat rules.

2. Separate content from logic.
   - Skills, stages, monsters, gear, and traits should live in data files or content modules.
   - Engine code should consume that content rather than hardcoding it.

3. Make persistence pluggable.
   - MVP uses localStorage.
   - Later, the same save contract can be backed by Supabase without rewriting the game loop.

4. Favor small, explicit modules over a large global state object.
   - Character state, combat state, inventory state, and UI state should be composed clearly.

5. Design for offline progression from day one.
   - Every save should track a last-seen timestamp.
   - The engine should support fast-forwarding missed ticks.

---

## 3. Recommended Repo Structure

This project should follow a monorepo layout similar to the one used in Votero, but with game-specific packages.

```text
rankless/
  apps/
    web/                  # React + Vite + TypeScript + Tailwind UI
    mobile/               # optional later, Expo/React Native
  packages/
    types/                # shared domain types and schema contracts
    shared/               # Zustand stores, persistence adapters, hooks
    game-core/            # pure combat engine, offline simulation, balance logic
  docs/
    ARCHITECTURE.md
    IMPLEMENTATION_PLAN.md
  supabase/               # optional later for cloud save/auth/leaderboards
```

### Why this structure works

- The UI stays thin and focused on presentation.
- Shared types prevent mismatches between UI, engine, and persistence.
- The game-core package can be tested independently from React.
- A future mobile app can reuse the same core logic and saved data shape.

---

## 4. Runtime Architecture

### 4.1 UI Layer

The web app should own presentation and interaction only:

- HUD and panels
- skill/equipment selection screens
- notifications and popups
- combat progress bars and stage transitions

It should call into shared hooks and stores, not implement combat rules directly.

### 4.2 State Layer

Use Zustand for app-wide state management.

Suggested stores:

- characterStore: current character, stats, equipped skills, gear
- combatStore: current stage, tick state, active effects, battle outcome
- inventoryStore: owned skills, owned traits, gold, gems
- uiStore: notifications, modal visibility, selected panel, current screen

The stores should be thin wrappers around the game engine and persistence layer.

### 4.3 Game Engine Layer

The game-core package should contain pure functions such as:

- resolveCombatTick(state, config)
- applyOfflineProgress(state, now, tickInterval, maxTicks)
- computeLevelProgress(xp, level)
- applySkillProc(skill, target, source)
- applyLegendaryTraitEffects(state, trait)
- scoreSkillBalance(skillDraft)

These functions should be deterministic and easy to unit test.

### 4.4 Persistence Layer

Define a storage interface up front:

```ts
interface SaveAdapter {
  load(): Promise<SaveState | null>
  save(state: SaveState): Promise<void>
  clear(): Promise<void>
}
```

MVP adapters:

- LocalStorageSaveAdapter

Future adapters:

- SupabaseSaveAdapter
- CloudSyncAdapter

This keeps the rest of the app independent of the storage mechanism.

---

## 5. Data Model Strategy

The current plan already contains the right domain concepts. The implementation should keep them as shared TypeScript types in the packages/types package.

### Shared domain types

- Skill
- SkillEffect
- LegendaryTrait
- Character
- EquippedSkills
- GearItem
- Monster
- Stage
- CombatState
- SaveState

### Content ownership

Content should be editable without touching engine code.

Suggested source format:

- data/skills.ts
- data/traits.ts
- data/stages.ts
- data/monsters.ts
- data/gear.ts

Each entry should be validated against the shared schema before being used in gameplay.

---

## 6. Combat & Progression Flow

### 6.1 Tick loop

The core combat loop should run like this:

1. Resolve player auto-attack.
2. Evaluate equipped skills and roll proc chances.
3. Apply active effects such as dots, buffs, and debuffs.
4. Resolve monster counter-attack.
5. Check win/loss conditions.
6. Grant rewards on victory and advance stage.

This should be fully encapsulated by the engine package.

### 6.2 Offline progress

The save state should always include a timestamp such as lastSeenTimestamp.

On load:

- calculate missed ticks
- simulate them using the engine
- cap the fast-forward window to avoid abuse
- preserve the current stage and state transitions

### 6.3 Progression systems

The first implementation should support:

- experience and leveling
- skill unlock/collection state
- basic gear and upgrades
- one legendary trait and embed slot flow
- stage advancement through a linear ladder

---

## 7. Development Phases

### Phase 0 — Foundation

- scaffold monorepo
- add TypeScript, Vite, Tailwind, Zustand, Framer Motion
- define shared types and folder structure
- create initial content schema and save contract

### Phase 1 — Engine & Data

- implement pure combat resolution functions
- implement offline progress simulation
- define seed content for skills, monsters, stages, and gear
- add unit tests for the core engine

### Phase 2 — Save & State

- implement localStorage adapter
- build Zustand store layers
- support save/load, autosave, and reset flows

### Phase 3 — Core UI

- build main HUD and combat screen
- add skill selection and equipment panels
- add level-up, stage-clear, and notification UI

### Phase 4 — Content Expansion

- add more skills and balance tiers
- add basic legendary trait flow
- add gear upgrades and stat scaling

### Phase 5 — Cloud Persistence

- introduce Supabase auth and save sync
- add cloud backup and account-based progression

---

## 8. MVP Scope

The first release should remain intentionally narrow.

Include:

- one monster ladder with 50 stages and boss checkpoints
- a starter skill pool of roughly 20–25 skills
- one legendary trait and embed flow
- basic gear (weapon, armor, accessory)
- localStorage save only
- simple system-window UI with notifications and popups

Exclude for MVP:

- full skill roster
- full legendary roster
- gacha-style progression complexity
- payments or monetization
- mobile app build

---

## 9. Implementation Order

1. Create the monorepo structure.
2. Define shared types and content schema.
3. Implement the combat engine as a pure package.
4. Add tests for combat resolution and offline simulation.
5. Build the save layer and Zustand stores.
6. Build the first playable web UI.
7. Add progression, gear, and stage progression.
8. Add a first legendary system.
9. Polish and validate the idle loop.
10. Prepare the path to Supabase-backed persistence.

---

## 10. Documentation & Working Style

As the project grows, keep the documentation in sync with the codebase.

Suggested working docs:

- this architecture file
- an implementation plan file with current milestones and checkpoints
- a content balance file for skills/traits/stages
- a changelog or notes file for engine changes

The goal is to make every new feature easy to understand, easy to test, and easy to extend.
