import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultAllocation, getCharacterStats } from './character';
import {
  allocateStatPoint,
  createInitialBattleState,
  deallocateStatPoint,
  isBattleOver,
  resolveBattleTurn,
  retreatAndRetry,
  startNextWave,
  type BattleState,
} from './combat';

afterEach(() => {
  vi.restoreAllMocks();
});

// Leveling still happens within a handful of turns even from a fresh state (see the XP
// curve tests below), so tests that aren't specifically about leveling neutralize it by
// raising the threshold, letting them assert on retaliation/heal/buff math without an
// incidental level-up (and the maxHealth bump that comes with it) muddying the numbers.
const withoutLeveling = (state: BattleState): BattleState => ({
  ...state,
  progression: { ...state.progression, nextLevelExperience: 1_000_000 },
});

describe('resolveBattleTurn', () => {
  it('reduces enemy health when a skill is used', () => {
    const state = createInitialBattleState();
    const next = resolveBattleTurn(state, 'quick-jab');

    expect(next.enemy.health).toBeLessThan(state.enemy.health);
    expect(next.log[0]).toContain('Quick Jab');
    expect(next.turn).toBe(1);
  });

  it('lets the enemy retaliate after the player turn', () => {
    const state = withoutLeveling(createInitialBattleState());
    const next = resolveBattleTurn(state, 'quick-jab');

    expect(next.player.health).toBeLessThan(state.player.health);
    expect(next.log.some((entry) => entry.includes('retaliated'))).toBe(true);
  });

  it('awards experience each turn but takes a couple of turns to level up', () => {
    let state = createInitialBattleState();
    state = resolveBattleTurn(state, 'quick-jab'); // 20/28
    expect(state.progression.level).toBe(1);
    expect(state.progression.experience).toBe(20);

    state = resolveBattleTurn(state, 'quick-jab'); // 40 >= 28 -> level 2, remainder 12
    expect(state.progression.level).toBe(2);
    expect(state.progression.experience).toBe(12);
  });

  it('grows the XP requirement each level instead of leveling up on every single turn', () => {
    let state = createInitialBattleState();
    state = resolveBattleTurn(state, 'quick-jab');
    state = resolveBattleTurn(state, 'quick-jab');
    // Level 2 at turn 2 (see previous test); threshold grows round(28 * 1.10) = 31.
    expect(state.progression.level).toBe(2);
    expect(state.progression.nextLevelExperience).toBe(31);

    state = resolveBattleTurn(state, 'quick-jab');
    // Level 3 at turn 3 (12 + 20 = 32 >= 31); threshold grows to round(31 * 1.10) = 34.
    expect(state.progression.level).toBe(3);
    expect(state.progression.nextLevelExperience).toBe(34);

    state = resolveBattleTurn(state, 'quick-jab'); // turn 4: 1 + 20 = 21 < 34, no level up
    state = resolveBattleTurn(state, 'quick-jab'); // turn 5: 41 >= 34 -> level 4, threshold round(34 * 1.10) = 37
    expect(state.progression.level).toBe(4);
    expect(state.progression.nextLevelExperience).toBe(37);
  });

  it('is a no-op once the battle is already over', () => {
    const state = { ...createInitialBattleState(), enemy: { health: 0, maxHealth: 100, activeEffects: [] } };
    const next = resolveBattleTurn(state, 'quick-jab');

    expect(next).toBe(state);
  });

  it('adds a proc-chance skill effect on top of base tier damage when it rolls a hit', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = createInitialBattleState();
    const next = resolveBattleTurn(state, 'spark-burst');

    // C-tier base (12) + attack (10) + Spark Burst's 10% damage proc (10), crit guaranteed by
    // the mocked roll (x1.5), then mitigated by enemy defense (4): round(32 * 1.5) - 4 = 44.
    expect(state.enemy.health - next.enemy.health).toBe(44);
    expect(next.log.some((entry) => entry.includes('triggers!'))).toBe(true);
  });

  it('falls back to base tier damage when a proc-chance skill effect fails to roll', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const state = createInitialBattleState();
    const next = resolveBattleTurn(state, 'spark-burst');

    // C-tier base (12) + attack (10), no proc, no crit, mitigated by enemy defense (4): 22 - 4 = 18.
    expect(state.enemy.health - next.enemy.health).toBe(18);
    expect(next.log.some((entry) => entry.includes('failed to trigger'))).toBe(true);
  });

  it('does not log proc results for skills with no chance-based damage effects', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const state = createInitialBattleState();
    const next = resolveBattleTurn(state, 'quick-jab');

    expect(next.log.some((entry) => entry.includes('triggers!') || entry.includes('failed to trigger'))).toBe(false);
  });
});

describe('startNextWave', () => {
  it('respawns the enemy at full, scaled-up health and advances past the reward', () => {
    const won = { ...createInitialBattleState(), wave: 2, enemy: { health: 0, maxHealth: 100, activeEffects: [] }, rewardAvailable: true };
    const next = startNextWave(won);

    expect(next.enemy.health).toBe(next.enemy.maxHealth);
    expect(next.enemy.maxHealth).toBeGreaterThan(100);
    expect(next.rewardAvailable).toBe(false);
    expect(isBattleOver(next)).toBe(false);
  });

  it('is a no-op if the enemy is still alive', () => {
    const state = createInitialBattleState();
    const next = startNextWave(state);

    expect(next).toBe(state);
  });

  it('scales up enemy stats and announces the boss on a boss wave', () => {
    const won = { ...createInitialBattleState(), wave: 5, enemy: { health: 0, maxHealth: 100, activeEffects: [] } };
    const next = startNextWave(won);

    // Non-boss wave-5 health would be 100 + 4*20 = 180; BOSS_STAT_MULTIPLIER.health (1.6) scales it up.
    expect(next.enemy.maxHealth).toBe(Math.round(180 * 1.6));
    expect(next.log[0]).toContain('boss');
    expect(next.log[0]).toContain('Shade Monarch');
  });
});

describe('retreatAndRetry', () => {
  it('restores the player and enemy to full health after a defeat', () => {
    const defeated = { ...createInitialBattleState(), player: { health: 0, maxHealth: 100, activeEffects: [] }, enemy: { health: 40, maxHealth: 100, activeEffects: [] } };
    const next = retreatAndRetry(defeated);

    expect(next.player.health).toBe(next.player.maxHealth);
    expect(next.enemy.health).toBe(next.enemy.maxHealth);
    expect(isBattleOver(next)).toBe(false);
  });

  it('is a no-op if the player is still alive', () => {
    const state = createInitialBattleState();
    const next = retreatAndRetry(state);

    expect(next).toBe(state);
  });
});

describe('effect simulation', () => {
  it('applies a defense_buff proc and clears it once its duration expires', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = createInitialBattleState();
    // Guarding Grip: +6% defense for 1 tick, procChance 15 — guaranteed by the mocked roll.
    const next = resolveBattleTurn(state, 'guarding-grip');

    // baseEnemyDamage = 8 + 0, reduced by 6% => round(8 * 0.94) = 8, then decremented to 0 ticks and dropped.
    expect(next.player.activeEffects).toEqual([]);
  });

  it('carries a multi-tick defense_buff across turns and reduces retaliation until it expires', () => {
    const base = withoutLeveling(createInitialBattleState());
    const seeded = {
      ...base,
      player: { ...base.player, activeEffects: [{ type: 'defense_buff' as const, magnitude: 20, remainingTicks: 2, label: 'Test Ward' }] },
    };
    // Minor Poison targets the enemy and has no player-side effects, and its 10% proc chance
    // misses under this mock — so it adds nothing to the player's activeEffects.
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    const turn1 = resolveBattleTurn(seeded, 'minor-poison');
    expect(turn1.player.activeEffects).toHaveLength(1);
    expect(turn1.player.activeEffects[0].remainingTicks).toBe(1);
    // Enemy attack (10) - character defense (5) = 5, reduced 20% => round(5 * 0.8) = 4.
    expect(seeded.player.health - turn1.player.health).toBe(4);

    const turn2 = resolveBattleTurn(turn1, 'minor-poison');
    // A remainingTicks: 2 buff still applies on its second (final) turn before expiring.
    expect(turn2.player.activeEffects).toEqual([]);
    expect(turn1.player.health - turn2.player.health).toBe(4);

    const turn3 = resolveBattleTurn(turn2, 'minor-poison');
    // Now expired — full, unreduced mitigated damage: 10 - 5 = 5.
    expect(turn2.player.health - turn3.player.health).toBe(5);
  });

  it('treats an untimed buff (no durationTicks in content) as lasting the rest of the encounter', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const state = createInitialBattleState();
    // Quick Jab's attack_buff has no durationTicks in the content data.
    const turn1 = resolveBattleTurn(state, 'quick-jab');
    expect(turn1.player.activeEffects).toEqual([
      { type: 'attack_buff', magnitude: 5, remainingTicks: Number.POSITIVE_INFINITY, label: expect.any(String) },
    ]);

    const turn2 = resolveBattleTurn(turn1, 'quick-jab');
    // A second untimed proc stacks alongside the first, both still active indefinitely.
    expect(turn2.player.activeEffects).toHaveLength(2);
    expect(turn2.player.activeEffects.every((effect) => effect.remainingTicks === Number.POSITIVE_INFINITY)).toBe(true);
  });

  it('clears an untimed buff once the next wave starts', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const state = createInitialBattleState();
    const afterBuff = resolveBattleTurn(state, 'quick-jab');
    expect(afterBuff.player.activeEffects).toHaveLength(1);

    const won = { ...afterBuff, enemy: { ...afterBuff.enemy, health: 0 } };
    const nextWave = startNextWave(won);

    expect(nextWave.player.activeEffects).toEqual([]);
  });

  it('ticks a dot down on the enemy across turns and clears it on expiry', () => {
    const base = withoutLeveling(createInitialBattleState());
    const seeded = {
      ...base,
      enemy: { ...base.enemy, activeEffects: [{ type: 'dot' as const, magnitude: 10, remainingTicks: 2, label: 'Test Poison' }] },
    };
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // No crit, and no new procs from Quick Jab's own (unconditional) buff.

    const turn1 = resolveBattleTurn(seeded, 'quick-jab');
    // Quick Jab's own attack_buff self-applies (+5%): D-tier base (8) + attack (10) = 18,
    // buffed to round(18 * 1.05) = 19, mitigated by enemy defense (4) = 15.
    // Dot: 10% of 100 max HP = 10 bonus damage on top => 15 + 10 = 25.
    expect(seeded.enemy.health - turn1.enemy.health).toBe(25);
    expect(turn1.enemy.activeEffects).toHaveLength(1);
    expect(turn1.enemy.activeEffects[0].remainingTicks).toBe(1);
    expect(turn1.log.some((entry) => entry.includes('Test Poison') && entry.includes('10 damage'))).toBe(true);

    const turn2 = resolveBattleTurn(turn1, 'quick-jab');
    expect(turn2.enemy.activeEffects).toEqual([]);
  });

  it('ticks a hot on the player across turns, healing before retaliation, and clears it on expiry', () => {
    const base = withoutLeveling(createInitialBattleState());
    const seeded = {
      ...base,
      player: {
        ...base.player,
        health: 50,
        activeEffects: [{ type: 'hot' as const, magnitude: 10, remainingTicks: 2, label: 'Test Regen' }],
      },
    };
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    const turn1 = resolveBattleTurn(seeded, 'quick-jab');
    // Heal: 10% of 100 max HP = 10 => 60. Retaliation: enemy attack (10) - defense (5) = 5 => 55.
    expect(turn1.player.health).toBe(55);
    expect(turn1.player.activeEffects.filter((effect) => effect.type === 'hot')).toHaveLength(1);

    const turn2 = resolveBattleTurn(turn1, 'quick-jab');
    expect(turn2.player.activeEffects.filter((effect) => effect.type === 'hot')).toEqual([]);
  });

  it('applies an instant heal as a percentage of max HP', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const base = withoutLeveling(createInitialBattleState());
    const state = { ...base, player: { ...base.player, health: 50 } };
    // Sacred Mend: heals 25% max HP, procChance 20 — guaranteed by the mocked roll.
    const next = resolveBattleTurn(state, 'sacred-mend');

    // Heal 25 (25% of 100) => 75. Retaliation: enemy attack (10) - defense (5) = 5 => 70.
    expect(next.player.health).toBe(70);
    expect(next.log.some((entry) => entry.includes('restores 25 HP'))).toBe(true);
  });

  it('clears activeEffects on both combatants when starting the next wave', () => {
    const base = createInitialBattleState();
    const won = {
      ...base,
      wave: 2,
      enemy: { health: 0, maxHealth: 100, activeEffects: [{ type: 'dot' as const, magnitude: 5, remainingTicks: 2, label: 'Lingering' }] },
      player: { ...base.player, activeEffects: [{ type: 'attack_buff' as const, magnitude: 5, remainingTicks: 2, label: 'Lingering' }] },
      rewardAvailable: true,
    };
    const next = startNextWave(won);

    expect(next.enemy.activeEffects).toEqual([]);
    expect(next.player.activeEffects).toEqual([]);
  });

  it('clears activeEffects on both combatants when retreating and retrying', () => {
    const base = createInitialBattleState();
    const defeated = {
      ...base,
      player: { health: 0, maxHealth: 100, activeEffects: [{ type: 'debuff' as const, magnitude: 5, remainingTicks: 2, label: 'Lingering' }] },
      enemy: { health: 40, maxHealth: 100, activeEffects: [{ type: 'dot' as const, magnitude: 5, remainingTicks: 2, label: 'Lingering' }] },
    };
    const next = retreatAndRetry(defeated);

    expect(next.player.activeEffects).toEqual([]);
    expect(next.enemy.activeEffects).toEqual([]);
  });
});

describe('stat allocation', () => {
  // Real play only ever reaches a higher level via resolveBattleTurn, which keeps
  // player.maxHealth/health in sync with the level curve — so this fixture must too.
  const withLevelAndPoints = (level: number): BattleState => {
    const base = createInitialBattleState();
    const maxHealth = getCharacterStats(level, createDefaultAllocation()).maxHealth;

    return {
      ...base,
      progression: { ...base.progression, level },
      player: { ...base.player, maxHealth, health: maxHealth },
    };
  };

  it('is a no-op at level 1, where there are no points to spend', () => {
    const state = createInitialBattleState();
    const next = allocateStatPoint(state, 'attack');

    expect(next).toBe(state);
  });

  it('spending a point on maxHealth raises the cap and current health by the same amount', () => {
    const state = withLevelAndPoints(3); // 6 points available
    const next = allocateStatPoint(state, 'maxHealth');

    expect(next.player.maxHealth).toBe(state.player.maxHealth + 10);
    expect(next.player.health).toBe(state.player.health + 10);
  });

  it('spending a point on attack or defense does not change maxHealth', () => {
    const state = withLevelAndPoints(3);
    const next = allocateStatPoint(state, 'attack');

    expect(next.player.maxHealth).toBe(state.player.maxHealth);
    expect(next.statAllocation.attack).toBe(1);
  });

  it('refunds a maxHealth point via deallocateStatPoint, clamping current health down to the new cap', () => {
    const state = withLevelAndPoints(3);
    const allocated = allocateStatPoint(state, 'maxHealth');
    const refunded = deallocateStatPoint(allocated, 'maxHealth');

    expect(refunded.player.maxHealth).toBe(state.player.maxHealth);
    expect(refunded.player.health).toBe(state.player.health);
    expect(refunded.statAllocation.maxHealth).toBe(0);
  });

  it('lets a point moved off one stat be spent on another (respec, not permanent spend)', () => {
    const state = withLevelAndPoints(3);
    const onAttack = allocateStatPoint(state, 'attack');
    const movedToDefense = allocateStatPoint(deallocateStatPoint(onAttack, 'attack'), 'defense');

    expect(movedToDefense.statAllocation).toEqual({ attack: 0, defense: 1, maxHealth: 0, critChance: 0 });
  });
});
