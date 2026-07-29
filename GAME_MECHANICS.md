# Rankless — Game Mechanics & Design Reference

This document describes what Rankless actually *is* as a game — the hook, the loop, and the
mechanics as currently implemented. [PLAN.MD](PLAN.MD) is the original design/data-model spec
(more aspirational, written before implementation started); this file tracks the game as it
plays today, and should be kept in sync with `CLAUDE.md`'s architecture notes as mechanics change.

## The pitch

**You are not a class. You are what you equip.**

Most idle RPGs hand you a hero archetype at character creation — Warrior, Mage, Rogue — and the
rest of the game is grinding numbers up inside that box. Rankless doesn't have that box. You pick
one skill from each of five ranks (D, C, B, A, S) and *that combination is your identity*. Swap
any pick at any time. There's no "wrong" class to have chosen, because there was never a class —
only the build you're currently running.

That mechanical idea is fused to the framing story on purpose, not decorated with it afterward:
the world's power-granting System skips people by bloodline, talent, or luck — and it chose you
anyway, despite you having none of those. Every skill you claim and fight you survive gets logged
by the System into who you become. Your visible **Rank** (D → C → B → A → S, tied directly to
character level) is the same D-through-S scale as your skill loadout — the mechanic and the
narrative are one system, not two.

### What's actually different here, concretely

- **No archetype lock-in.** Respec your stat points freely; re-pick any skill tier at any time.
  Nothing about an early choice traps you into a build.
- **Rank is earned, not chosen.** You don't pick "I am now A-Rank" — it's a readout of your level,
  visible in the header, climbing the same D→S scale your skills already use.
- **Combat animation matches the skill, not just a generic "attack" flash.** Offensive skills
  make your hunter lunge; heals and buffs make them cast in place; each effect type (damage,
  poison, weaken, heal, buff) bursts its own glyph. Most idle-clicker combat is a health bar
  ticking down — this one is trying to actually read as a fight.
- **A real, readable bestiary.** Twelve named monsters across six distinct silhouettes (not
  twelve reskinned health bars), with bosses that are visibly bigger, glow harder, and hit like it.
- **Idle *or* active, your call.** Click skills yourself for the feedback (flash, lunge, floating
  numbers), or flip on Auto-battle and pick a speed (1×/2×/3×) and let it run. The game doesn't
  force a single pace.

## Core loop

1. **Awaken** — the intro screen sets the premise (a "System log" establishing the Rankless
   framing) and leads into loadout selection.
2. **Build your loadout** — pick one skill per rank (D/C/B/A/S) from the starter skill pool.
   This is freely revisitable later, not a one-time binding choice (see `src/game/loadout.ts`).
3. **Fight waves** — each wave is one monster; win to advance, lose to retry the same wave
   (`src/game/combat.ts`'s `startNextWave`/`retreatAndRetry`). Every 5th wave is a boss.
4. **Grow** — XP from combat levels you up, which raises your Rank display and grants stat
   points to freely allocate (and freely reallocate) across attack/defense/max HP/crit chance.
5. **Repeat, actively or on auto** — auto-battle cycles your equipped skills round-robin and
   auto-continues into the next wave on victory, stopping itself (not auto-retrying) on defeat.
6. **Progress persists** — the whole run (battle state, loadout, stat allocation, auto-battle
   preference) survives a reload via `src/store.ts`'s Zustand + localStorage persistence.

## Mechanics as implemented

### Skill tiers & loadout

Five ranks — D, C, B, A, S — each a real difficulty/power band (see the balance scoring
framework in [PLAN.MD §4](PLAN.MD#4-skill-balance-scoring-framework)): higher tiers hit harder,
proc more reliably, and (from B up) tend to combine two effects instead of one. You equip exactly
one skill per rank — five active skills total. Skill content lives in
[`packages/types/src/skills.ts`](packages/types/src/skills.ts).

### Combat resolution

Turn-based, not real-time. Each player action (`resolveBattleTurn` in `src/game/combat.ts`):

1. Rolls every effect on the used skill independently against its `procChance` (effects with no
   `procChance` always trigger — that's how "passive" skills work).
2. Resolves damage as `(tier base + proc'd damage bonus + character attack) × (1 + buff/debuff%) × crit multiplier`,
   then mitigated by enemy defense percentage-wise (`raw × 100/(100+defense)`, floored at 1 —
   not flat subtraction, which used to let high defense zero out a hit entirely). Crit is
   player-only; enemies never crit.
3. Applies any active buffs/debuffs/dots/hots still ticking down from earlier turns
   (`ActiveEffect.remainingTicks`, decremented each turn; an effect with no explicit duration in
   its content data lasts the rest of the encounter).
4. The enemy retaliates every turn regardless of what you cast — `enemy attack` mitigated the same
   percentage-wise way against character defense, further reduced by any active defense buff.

### Character stats & allocation

`attack`, `defense`, `maxHealth`, `critChance` grow on a per-level base curve and can be pushed
further with stat points (3 per level). Allocation is a **respec pool, not a permanent spend** —
move a point off one stat and onto another at any time. `critMultiplier` is fixed (not
allocatable), keeping the decision to four clear stats.

### Rank

`getRankForLevel` (in `src/game/character.ts`) derives your visible D→C→B→A→S Rank purely from
level (D at 1, C at 10, B at 20, A at 30, S at 40). It's a status readout, not a gate — it doesn't
restrict which skill tiers you can equip (that stays freely chosen from level 1, a deliberate
simplification from PLAN.MD's original level-gated C/D-unlock design — see `CLAUDE.md`).

### Monsters & bosses

Eight regular monsters cycle by wave; every 5th wave is a boss (one of four), selected
deterministically so a given wave always produces the same encounter. Bosses use the same
wave-scaling stat curve as regular monsters, just multiplied up (1.6× health, 1.3× attack/defense)
— a boss is "the normal curve, notably tougher," not a separate balance track. Each monster has a
`silhouette` (one of six hand-drawn SVG body shapes) and a color `theme`, so new monsters are
roster entries, not new art (`src/game/monsters.ts`).

### Auto-battle

An on/off toggle plus a 1×/2×/3× speed selector. On, it round-robins your five equipped skills
on an interval and auto-continues into the next wave on victory. It deliberately does **not**
auto-retry after a defeat — it stops and waits for you, so a losing streak doesn't run unattended.

### Persistence

The entire run state — combat progress, loadout, stat allocation, auto-battle preference — is
held in a Zustand store (`src/store.ts`) persisted to `localStorage`. Reloading resumes exactly
where you left off, landing back in battle rather than restarting at the intro screen. A "Reset"
button (behind a confirmation) wipes the save and returns to a fresh start.

## What's not built yet

Being upfront about scope, since PLAN.MD describes a larger eventual game:

- **No offline progress.** Closing the tab freezes time; there's no "here's what happened while
  you were away" catch-up simulation yet (a natural idle-genre companion to persistence).
- **No gear/equipment.** Stat allocation is currently the only progression axis beyond skills.
- **No Legendary trait system**, no fusion/rare-drop mechanic.
- **No economy.** No gold, gems, shops, or payments — nothing to spend currency on because
  there's no currency yet.
- **No offline-derived loot/weakness tags.** `MonsterDefinition` doesn't yet carry
  `goldDrop`/`xpDrop`/`weaknessTag`/drop tables from PLAN.MD §2.5.
- **Loadout tiers aren't level-gated.** All five ranks are pickable from level 1, unlike
  PLAN.MD's original "S/A fixed at creation, C/D unlock at level 10/25" design.

None of these are accidental gaps — they're the next layer, not oversights. See the
recommendation in [CLAUDE.md](CLAUDE.md)'s design-doc alignment notes before starting any of them,
since a couple (rank-gating loadout, in particular) are real design decisions, not just missing code.
