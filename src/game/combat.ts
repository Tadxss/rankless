import { starterSkills, type SkillDefinition, type SkillEffect, type SkillTier } from '../../packages/types/src/skills';
import {
  allocateStatPoint as allocateCharacterStatPoint,
  createDefaultAllocation,
  deallocateStatPoint as deallocateCharacterStatPoint,
  getCharacterStats,
  type AllocatableStat,
  type CharacterStats,
  type StatAllocation,
} from './character';
import { BOSS_STAT_MULTIPLIER, getMonsterForWave } from './monsters';

export type ActiveEffectType = 'attack_buff' | 'defense_buff' | 'debuff' | 'dot' | 'hot';

export interface ActiveEffect {
  type: ActiveEffectType;
  magnitude: number;
  remainingTicks: number;
  label: string;
}

export interface CombatantState {
  health: number;
  maxHealth: number;
  activeEffects: ActiveEffect[];
}

export interface ProgressionState {
  level: number;
  experience: number;
  nextLevelExperience: number;
  rewardClaimed: boolean;
}

export interface BattleState {
  turn: number;
  player: CombatantState;
  enemy: CombatantState;
  progression: ProgressionState;
  statAllocation: StatAllocation;
  wave: number;
  rewardAvailable: boolean;
  log: string[];
}

// Boss waves reuse the same wave-based curve, then scale it up — a boss is "a normal encounter,
// but notably tougher," not a separate stat track (see BOSS_STAT_MULTIPLIER in monsters.ts).
const getEnemyMaxHealth = (wave: number): number => {
  const base = 100 + (wave - 1) * 20;
  return getMonsterForWave(wave).isBoss ? Math.round(base * BOSS_STAT_MULTIPLIER.health) : base;
};
const getEnemyAttack = (wave: number): number => {
  const base = 10 + (wave - 1) * 3;
  return getMonsterForWave(wave).isBoss ? Math.round(base * BOSS_STAT_MULTIPLIER.attack) : base;
};
const getEnemyDefense = (wave: number): number => {
  const base = 4 + (wave - 1) * 2;
  return getMonsterForWave(wave).isBoss ? Math.round(base * BOSS_STAT_MULTIPLIER.defense) : base;
};

const XP_PER_TURN = 20;
const INITIAL_NEXT_LEVEL_EXPERIENCE = 28;
// Each level's XP requirement grows by this factor over the last. Kept below PLAN.MD §6's
// ~1.12-1.15x suggestion on purpose: at 1.13+ the curve felt fast for the first few levels
// but dragged badly by level ~15-20 (7-8 turns/level) since there's not yet much else to do
// per turn (no gear, limited content) — 1.10 keeps pacing closer to 2-3 turns/level for much
// longer. Tune all three constants together if playtesting says the pace is off again.
const XP_CURVE_GROWTH = 1.1;

export const createInitialBattleState = (): BattleState => {
  const statAllocation = createDefaultAllocation();
  const characterStats = getCharacterStats(1, statAllocation);

  return {
    turn: 0,
    player: { health: characterStats.maxHealth, maxHealth: characterStats.maxHealth, activeEffects: [] },
    enemy: { health: getEnemyMaxHealth(1), maxHealth: getEnemyMaxHealth(1), activeEffects: [] },
    progression: {
      level: 1,
      experience: 0,
      nextLevelExperience: INITIAL_NEXT_LEVEL_EXPERIENCE,
      rewardClaimed: false,
    },
    statAllocation,
    wave: 1,
    rewardAvailable: false,
    log: [`Encounter started. ${getMonsterForWave(1).name} blocks your path.`],
  };
};

export const isBattleOver = (state: BattleState): boolean =>
  state.enemy.health === 0 || state.player.health === 0;

export const startNextWave = (state: BattleState): BattleState => {
  if (state.enemy.health > 0) {
    return state;
  }

  const enemyMaxHealth = getEnemyMaxHealth(state.wave);
  const monster = getMonsterForWave(state.wave);

  return {
    ...state,
    player: { ...state.player, activeEffects: [] },
    enemy: { health: enemyMaxHealth, maxHealth: enemyMaxHealth, activeEffects: [] },
    rewardAvailable: false,
    log: [
      monster.isBoss
        ? `Wave ${state.wave} begins. A boss draws near: ${monster.name}!`
        : `Wave ${state.wave} begins. ${monster.name} blocks your path.`,
      ...state.log,
    ],
  };
};

export const retreatAndRetry = (state: BattleState): BattleState => {
  if (state.player.health > 0) {
    return state;
  }

  return {
    ...state,
    player: { ...state.player, health: state.player.maxHealth, activeEffects: [] },
    enemy: { health: state.enemy.maxHealth, maxHealth: state.enemy.maxHealth, activeEffects: [] },
    log: [`Retreated and regrouped for another attempt at wave ${state.wave}.`, ...state.log],
  };
};

// Adjusts current health by the same amount maxHealth changed, so a stat increase is
// immediately felt and a decrease can't leave health above the new cap.
const resyncMaxHealth = (state: BattleState, previousMaxHealth: number, nextMaxHealth: number): BattleState => {
  if (previousMaxHealth === nextMaxHealth) {
    return state;
  }

  const healthDelta = nextMaxHealth - previousMaxHealth;
  return {
    ...state,
    player: {
      ...state.player,
      maxHealth: nextMaxHealth,
      health: Math.max(0, Math.min(nextMaxHealth, state.player.health + healthDelta)),
    },
  };
};

export const allocateStatPoint = (state: BattleState, stat: AllocatableStat): BattleState => {
  const nextAllocation = allocateCharacterStatPoint(state.progression.level, state.statAllocation, stat);
  if (nextAllocation === state.statAllocation) {
    return state;
  }

  const previousMaxHealth = getCharacterStats(state.progression.level, state.statAllocation).maxHealth;
  const nextMaxHealth = getCharacterStats(state.progression.level, nextAllocation).maxHealth;

  return resyncMaxHealth({ ...state, statAllocation: nextAllocation }, previousMaxHealth, nextMaxHealth);
};

export const deallocateStatPoint = (state: BattleState, stat: AllocatableStat): BattleState => {
  const nextAllocation = deallocateCharacterStatPoint(state.statAllocation, stat);
  if (nextAllocation === state.statAllocation) {
    return state;
  }

  const previousMaxHealth = getCharacterStats(state.progression.level, state.statAllocation).maxHealth;
  const nextMaxHealth = getCharacterStats(state.progression.level, nextAllocation).maxHealth;

  return resyncMaxHealth({ ...state, statAllocation: nextAllocation }, previousMaxHealth, nextMaxHealth);
};

const getSkill = (skillId: string): SkillDefinition | undefined =>
  starterSkills.find((skill) => skill.id === skillId);

const getTierBaseDamage = (tier: SkillTier): number => {
  switch (tier) {
    case 'D':
      return 8;
    case 'C':
      return 12;
    case 'B':
      return 16;
    case 'A':
      return 20;
    case 'S':
      return 24;
    default:
      return 8;
  }
};

const rollProc = (procChance: number | undefined): boolean =>
  procChance === undefined || Math.random() * 100 < procChance;

const toActiveEffect = (effect: SkillEffect): ActiveEffect => ({
  type: effect.type as ActiveEffectType,
  magnitude: effect.magnitude,
  remainingTicks: effect.durationTicks ?? Number.POSITIVE_INFINITY,
  label: effect.description,
});

const sumMagnitude = (effects: ActiveEffect[], type: ActiveEffectType): number =>
  effects.filter((effect) => effect.type === type).reduce((sum, effect) => sum + effect.magnitude, 0);

const percentOfMax = (magnitude: number, maxHealth: number): number =>
  Math.round((magnitude / 100) * maxHealth);

const tickDown = (effects: ActiveEffect[]): ActiveEffect[] =>
  effects
    .map((effect) => ({ ...effect, remainingTicks: effect.remainingTicks - 1 }))
    .filter((effect) => effect.remainingTicks > 0);

const applyProgression = (state: BattleState): BattleState => {
  let level = state.progression.level;
  let experience = state.progression.experience + XP_PER_TURN;
  let nextLevelExperience = state.progression.nextLevelExperience;
  let leveledUp = false;

  while (experience >= nextLevelExperience) {
    experience -= nextLevelExperience;
    level += 1;
    nextLevelExperience = Math.round(nextLevelExperience * XP_CURVE_GROWTH);
    leveledUp = true;
  }

  return {
    ...state,
    progression: {
      level,
      experience,
      nextLevelExperience,
      rewardClaimed: leveledUp ? false : state.progression.rewardClaimed,
    },
  };
};

export const resolveBattleTurn = (state: BattleState, skillId: string): BattleState => {
  if (isBattleOver(state)) {
    return state;
  }

  const skill = getSkill(skillId);
  if (!skill) {
    return { ...state, log: [`Unknown skill: ${skillId}`, ...state.log] };
  }

  const characterStats: CharacterStats = getCharacterStats(state.progression.level, state.statAllocation);

  const rollResults = skill.effects.map((effect) => ({ effect, procced: rollProc(effect.procChance) }));
  const procced = rollResults.filter((result) => result.procced).map((result) => result.effect);

  const instantDamageBonus = procced
    .filter((effect) => effect.type === 'damage')
    .reduce((sum, effect) => sum + effect.magnitude, 0);

  const healEffects = procced.filter((effect) => effect.type === 'heal');

  const newPlayerEffects = procced
    .filter((effect) => effect.type === 'attack_buff' || effect.type === 'defense_buff' || effect.type === 'hot')
    .map(toActiveEffect);

  const newEnemyEffects = procced
    .filter((effect) => effect.type === 'debuff' || effect.type === 'dot')
    .map(toActiveEffect);

  const playerEffectsThisTurn = [...state.player.activeEffects, ...newPlayerEffects];
  const enemyEffectsThisTurn = [...state.enemy.activeEffects, ...newEnemyEffects];

  const attackBuffPercent = sumMagnitude(playerEffectsThisTurn, 'attack_buff');
  const defenseBuffPercent = sumMagnitude(playerEffectsThisTurn, 'defense_buff');
  const debuffPercent = sumMagnitude(enemyEffectsThisTurn, 'debuff');

  // Skill technique power (tier + proc'd damage bonus) is boosted by the character's own
  // attack stat, then by active buffs/debuffs, then by a crit roll — player-only, per design.
  const skillPower = getTierBaseDamage(skill.tier) + instantDamageBonus + characterStats.attack;
  const damageMultiplier = 1 + (attackBuffPercent + debuffPercent) / 100;
  const isCriticalHit = Math.random() * 100 < characterStats.critChance;
  const criticalMultiplier = isCriticalHit ? characterStats.critMultiplier : 1;
  const enemyDefense = getEnemyDefense(state.wave);
  const resolvedDamage = Math.max(
    1,
    Math.round(skillPower * damageMultiplier * criticalMultiplier) - enemyDefense,
  );

  // Dots bypass defense entirely (lingering damage, not a direct hit).
  const dotEffects = enemyEffectsThisTurn.filter((effect) => effect.type === 'dot');
  const dotDamage = dotEffects.reduce((sum, effect) => sum + percentOfMax(effect.magnitude, state.enemy.maxHealth), 0);
  const totalEnemyDamage = resolvedDamage + dotDamage;
  const nextEnemyHealth = Math.max(0, state.enemy.health - totalEnemyDamage);

  const hotEffects = playerEffectsThisTurn.filter((effect) => effect.type === 'hot');
  const hotHeal = hotEffects.reduce((sum, effect) => sum + percentOfMax(effect.magnitude, characterStats.maxHealth), 0);
  const instantHeal = healEffects.reduce((sum, effect) => sum + percentOfMax(effect.magnitude, characterStats.maxHealth), 0);
  const totalHeal = instantHeal + hotHeal;
  const healedPlayerHealth = Math.min(characterStats.maxHealth, state.player.health + totalHeal);

  const rawEnemyAttack = getEnemyAttack(state.wave);
  const flatMitigatedEnemyDamage = Math.max(1, rawEnemyAttack - characterStats.defense);
  const enemyDamage = Math.max(1, Math.round(flatMitigatedEnemyDamage * (1 - defenseBuffPercent / 100)));
  const nextPlayerHealth = Math.max(0, healedPlayerHealth - enemyDamage);

  const nextTurn = state.turn + 1;
  const previousLevel = state.progression.level;
  const previousMaxHealth = characterStats.maxHealth;

  const progressedState = applyProgression({
    ...state,
    turn: nextTurn,
    enemy: { ...state.enemy, health: nextEnemyHealth, activeEffects: tickDown(enemyEffectsThisTurn) },
    player: {
      ...state.player,
      health: nextPlayerHealth,
      maxHealth: characterStats.maxHealth,
      activeEffects: tickDown(playerEffectsThisTurn),
    },
  });

  const leveledUpState =
    progressedState.progression.level === previousLevel
      ? progressedState
      : resyncMaxHealth(
          progressedState,
          previousMaxHealth,
          getCharacterStats(progressedState.progression.level, progressedState.statAllocation).maxHealth,
        );

  const battleWon = nextEnemyHealth === 0;
  const rewardAvailable = battleWon ? true : state.rewardAvailable;
  const nextWave = battleWon ? state.wave + 1 : state.wave;

  const procLogEntries = rollResults
    .filter(({ effect }) => effect.procChance !== undefined && effect.type !== 'utility')
    .map(({ effect, procced: didProc }) =>
      didProc ? `${effect.description} triggers!` : `${effect.description} failed to trigger.`,
    );

  const dotLogEntries = dotEffects.map(
    (effect) => `${effect.label} deals ${percentOfMax(effect.magnitude, state.enemy.maxHealth)} damage.`,
  );
  const hotLogEntries = hotEffects.map(
    (effect) => `${effect.label} restores ${percentOfMax(effect.magnitude, characterStats.maxHealth)} HP.`,
  );
  const healLogEntries = healEffects.map(
    (effect) => `${effect.description} restores ${percentOfMax(effect.magnitude, characterStats.maxHealth)} HP.`,
  );

  return {
    ...leveledUpState,
    wave: nextWave,
    rewardAvailable,
    log: [
      isCriticalHit ? `${skill.name} lands a critical hit for ${resolvedDamage} damage!` : `${skill.name} dealt ${resolvedDamage} damage.`,
      ...procLogEntries,
      ...dotLogEntries,
      ...hotLogEntries,
      ...healLogEntries,
      `${getMonsterForWave(state.wave).name} retaliated for ${enemyDamage} damage.`,
      battleWon ? `Wave ${state.wave} cleared!` : `Wave ${state.wave} continues.`,
      `XP +${XP_PER_TURN} • Lv. ${leveledUpState.progression.level}`,
      ...state.log,
    ],
  };
};
