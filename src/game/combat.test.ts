import { afterEach, describe, expect, it, vi } from 'vitest';
import { starterSkills } from '../../packages/types/src/skills';
import { createDefaultAllocation, getCharacterStats } from './character';
import {
  allocateStatPoint,
  createInitialBattleState,
  deallocateStatPoint,
  isBattleOver,
  isPassiveSkill,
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

  it('awards experience each turn and levels up once the threshold is reached', () => {
    let state = createInitialBattleState();
    state = resolveBattleTurn(state, 'quick-jab'); // 28 >= 28 -> level 2 immediately, remainder 0
    expect(state.progression.level).toBe(2);
    expect(state.progression.experience).toBe(0);

    state = resolveBattleTurn(state, 'quick-jab'); // 28 < 30 (next threshold) -> still level 2
    expect(state.progression.level).toBe(2);
    expect(state.progression.experience).toBe(28);
  });

  it('grows the XP requirement each level instead of leveling up on every single turn', () => {
    let state = createInitialBattleState();
    state = resolveBattleTurn(state, 'quick-jab'); // level 2, xp 0, next round(28 * 1.06) = 30
    state = resolveBattleTurn(state, 'quick-jab'); // xp 28, still level 2
    expect(state.progression.level).toBe(2);
    expect(state.progression.nextLevelExperience).toBe(30);

    state = resolveBattleTurn(state, 'quick-jab'); // 28 + 28 = 56 >= 30 -> level 3, remainder 26, next round(30 * 1.06) = 32
    expect(state.progression.level).toBe(3);
    expect(state.progression.nextLevelExperience).toBe(32);

    state = resolveBattleTurn(state, 'quick-jab'); // 26 + 28 = 54 >= 32 -> level 4, remainder 22, next round(32 * 1.06) = 34
    expect(state.progression.level).toBe(4);
    expect(state.progression.nextLevelExperience).toBe(34);
  });

  it('is a no-op once the battle is already over', () => {
    const state = { ...createInitialBattleState(), enemy: { health: 0, maxHealth: 100, activeEffects: [] } };
    const next = resolveBattleTurn(state, 'quick-jab');

    expect(next).toBe(state);
  });

  it('grants the base XP rate on a non-boss wave', () => {
    const state = withoutLeveling(createInitialBattleState());
    const next = resolveBattleTurn(state, 'quick-jab');

    expect(next.progression.experience).toBe(28);
    expect(next.log.some((entry) => entry.includes('XP +28'))).toBe(true);
  });

  it('grants a bigger XP bonus on boss waves (wave 5, 10, 15... per monsters.ts)', () => {
    const base = withoutLeveling(createInitialBattleState());
    const bossWaveState = { ...base, wave: 5 };
    const next = resolveBattleTurn(bossWaveState, 'quick-jab');

    expect(next.progression.experience).toBe(70); // round(28 * 2.5)
    expect(next.log.some((entry) => entry.includes('XP +70'))).toBe(true);
  });

  it('switches from geometric to linear XP growth once a threshold reaches the ceiling', () => {
    const base = createInitialBattleState();
    const state = { ...base, progression: { ...base.progression, experience: 480, nextLevelExperience: 500 } };
    const next = resolveBattleTurn(state, 'quick-jab'); // 480 + 28 = 508 >= 500 -> level up, remainder 8

    expect(next.progression.experience).toBe(8);
    // Linear growth (500 + 40 = 540), not geometric (round(500 * 1.06) = 530) — confirms the
    // switch actually took effect once the threshold reached the ceiling.
    expect(next.progression.nextLevelExperience).toBe(540);
  });

  it('adds a proc-chance skill effect on top of base tier damage when it rolls a hit', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = createInitialBattleState();
    const next = resolveBattleTurn(state, 'spark-burst');

    // C-tier base (12) + attack (10) + Spark Burst's 10% damage proc (10), crit guaranteed by
    // the mocked roll (x1.5) => 48 raw, mitigated by enemy defense (4) via 100/(100+4):
    // round(48 * 100/104) = 46.
    expect(state.enemy.health - next.enemy.health).toBe(46);
    expect(next.log.some((entry) => entry.includes('triggers!'))).toBe(true);
  });

  it('falls back to base tier damage when a proc-chance skill effect fails to roll', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const state = createInitialBattleState();
    const next = resolveBattleTurn(state, 'spark-burst');

    // C-tier base (12) + attack (10) = 22 raw, no proc, no crit, mitigated by enemy defense (4)
    // via 100/(100+4): round(22 * 100/104) = 21.
    expect(state.enemy.health - next.enemy.health).toBe(21);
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
    // Enemy attack (10) mitigated by character defense (5) via 100/(100+5): round(10 * 100/105)
    // = 10, reduced 20% by the buff => round(10 * 0.8) = 8.
    expect(seeded.player.health - turn1.player.health).toBe(8);

    const turn2 = resolveBattleTurn(turn1, 'minor-poison');
    // A remainingTicks: 2 buff still applies on its second (final) turn before expiring.
    expect(turn2.player.activeEffects).toEqual([]);
    expect(turn1.player.health - turn2.player.health).toBe(8);

    const turn3 = resolveBattleTurn(turn2, 'minor-poison');
    // Now expired — full, unreduced mitigated damage: round(10 * 100/105) = 10.
    expect(turn2.player.health - turn3.player.health).toBe(10);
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
    // buffed to round(18 * 1.05) = 19, mitigated by enemy defense (4) via 100/(100+4):
    // round(19 * 100/104) = 18.
    // Dot: 10% of 100 max HP = 10 bonus damage on top => 18 + 10 = 28.
    expect(seeded.enemy.health - turn1.enemy.health).toBe(28);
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
    // Heal: 10% of 100 max HP = 10 => 60. Retaliation: enemy attack (10) mitigated by defense
    // (5) via 100/(100+5): round(10 * 100/105) = 10 => 50.
    expect(turn1.player.health).toBe(50);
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

    // Heal 25 (25% of 100) => 75. Retaliation: enemy attack (10) mitigated by defense (5) via
    // 100/(100+5): round(10 * 100/105) = 10 => 65.
    expect(next.player.health).toBe(65);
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

    expect(movedToDefense.statAllocation).toEqual({ attack: 0, defense: 1, maxHealth: 0, critChance: 0, attackSpeed: 0 });
  });
});

describe('isPassiveSkill', () => {
  it('classifies buff-only skills as passive and anything that damages/heals/debuffs/dots as not', () => {
    const ironSkin = starterSkills.find((skill) => skill.id === 'iron-skin')!;
    const quickJab = starterSkills.find((skill) => skill.id === 'quick-jab')!;

    expect(isPassiveSkill(ironSkin)).toBe(true);
    expect(isPassiveSkill(quickJab)).toBe(false);
  });
});

describe('attack speed bonus hits', () => {
  it('rolls extra hits from attack speed, each independently mitigated, and logs a multi-hit line', () => {
    const base = withoutLeveling(createInitialBattleState());
    const state: BattleState = {
      ...base,
      statAllocation: { ...base.statAllocation, attackSpeed: 50 }, // 50 * 0.6 = 30% bonus-hit chance
    };

    // Sequence: bonus-hit roll #1 succeeds (0.1 < 30), bonus-hit roll #2 fails (50 >= 15, the
    // decayed chance), then two non-crit rolls (50 >= base 5% crit chance) for the two hits.
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.5);

    const next = resolveBattleTurn(state, 'quick-jab');

    expect(state.enemy.health - next.enemy.health).toBe(36);
    expect(next.log[0]).toBe('Quick Jab strikes 2 times for 36 damage total.');
  });

  it('never rolls a bonus hit with the default (unallocated) attack speed', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // the most favorable possible roll for a bonus hit
    const state = withoutLeveling(createInitialBattleState());
    const next = resolveBattleTurn(state, 'quick-jab');

    expect(next.log[0]).not.toContain('strikes');
  });
});

describe('crit/speed buff effects (formerly inert "utility" type)', () => {
  it('applies a passive crit_chance_buff so a roll between the base and buffed chance now crits', () => {
    const base = withoutLeveling(createInitialBattleState(['sure-step'])); // +3% crit chance, passive
    expect(base.player.activeEffects).toEqual([
      { type: 'crit_chance_buff', magnitude: 3, remainingTicks: Number.POSITIVE_INFINITY, label: expect.any(String) },
    ]);

    // 7% roll: below the buffed 5+3=8% crit chance, above the unbuffed base 5% — only crits
    // because the passive is actually applied to this turn's crit roll.
    vi.spyOn(Math, 'random').mockReturnValue(0.07);
    const next = resolveBattleTurn(base, 'quick-jab');
    expect(next.log[0]).toContain('critical hit');
  });

  it('applies a proc-based crit_multiplier_buff to a crit landed the same turn it procs', () => {
    const base = withoutLeveling(createInitialBattleState());
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.1) // Storm Pulse's own 20% proc succeeds (10 < 20)
      .mockReturnValueOnce(0.5) // bonus-hit roll: irrelevant, base attack speed is 0
      .mockReturnValueOnce(0.01); // crit roll succeeds (1 < 5% base crit chance)
    const next = resolveBattleTurn(base, 'storm-pulse');

    expect(next.log[0]).toContain('critical hit');
    expect(next.log.some((entry) => entry.includes('crit multiplier') && entry.includes('triggers!'))).toBe(true);
  });

  it('applies a passive attack_speed_buff that can roll its own bonus hits', () => {
    const base = withoutLeveling(createInitialBattleState(['keen-eye'])); // +3% attack speed, passive
    expect(base.player.activeEffects).toEqual([
      { type: 'attack_speed_buff', magnitude: 3, remainingTicks: Number.POSITIVE_INFINITY, label: expect.any(String) },
    ]);

    vi.spyOn(Math, 'random').mockReturnValueOnce(0.02).mockReturnValue(0.5); // 2 < 3% -> one bonus hit
    const next = resolveBattleTurn(base, 'quick-jab');
    expect(next.log[0]).toContain('strikes 2 times');
  });
});

describe('passive skill auto-apply', () => {
  it('seeds an equipped passive skill\'s buff into player.activeEffects at battle creation', () => {
    const state = createInitialBattleState(['iron-skin']);

    expect(state.player.activeEffects).toEqual([
      { type: 'defense_buff', magnitude: 8, remainingTicks: Number.POSITIVE_INFINITY, label: expect.any(String) },
    ]);
  });

  it('does not seed anything for a non-passive equipped skill', () => {
    const state = createInitialBattleState(['quick-jab']);
    expect(state.player.activeEffects).toEqual([]);
  });

  it('reseeds the passive buff when starting the next wave', () => {
    const state = createInitialBattleState(['iron-skin']);
    const won = { ...state, enemy: { ...state.enemy, health: 0 } };
    const next = startNextWave(won);

    expect(next.player.activeEffects).toEqual([
      { type: 'defense_buff', magnitude: 8, remainingTicks: Number.POSITIVE_INFINITY, label: expect.any(String) },
    ]);
  });

  it('reseeds the passive buff when retreating and retrying', () => {
    const state = createInitialBattleState(['iron-skin']);
    const defeated = { ...state, player: { ...state.player, health: 0 } };
    const next = retreatAndRetry(defeated);

    expect(next.player.activeEffects).toEqual([
      { type: 'defense_buff', magnitude: 8, remainingTicks: Number.POSITIVE_INFINITY, label: expect.any(String) },
    ]);
  });
});

describe('log history cap', () => {
  // The UI only ever shows the first 8 entries (App.tsx's MAX_LOG_ENTRIES), but the underlying
  // array used to grow forever — over a long auto-battle session this meant an ever-larger array
  // copied every turn and re-serialized to localStorage on every state change, which is what was
  // actually behind turns/animations getting gradually sluggish the longer a session ran.
  it('never lets the log grow past a bounded history, however many turns are resolved', () => {
    let state = withoutLeveling(createInitialBattleState());
    for (let i = 0; i < 200; i += 1) {
      state = resolveBattleTurn(state, 'quick-jab');
      if (isBattleOver(state)) {
        state = state.enemy.health === 0 ? startNextWave(state) : retreatAndRetry(state);
      }
    }

    expect(state.log.length).toBeLessThanOrEqual(50);
    // Still keeps the most recent entries — capping trims the tail (oldest), not the head.
    expect(state.log.some((entry) => entry.startsWith('Encounter started.'))).toBe(false);
  });
});
