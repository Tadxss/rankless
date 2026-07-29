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

export type ActiveEffectType =
  | 'attack_buff'
  | 'defense_buff'
  | 'debuff'
  | 'dot'
  | 'hot'
  | 'crit_chance_buff'
  | 'crit_multiplier_buff'
  | 'attack_speed_buff';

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
  // Ids of every equipped skill (across all five loadout tiers), kept on state so passive
  // skills' buffs (see isPassiveSkill/buildPassiveActiveEffects) can be reseeded at every
  // wave/retry boundary without threading the loadout through every call site.
  equippedSkillIds: string[];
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

// The UI only ever displays the first MAX_LOG_ENTRIES (8, see App.tsx) of BattleState.log, but
// every resolver here used to unconditionally prepend to the *entire* array with no cap — over
// a long auto-battle session (hours idle at 10x speed) that array grows into the thousands,
// re-copied in full on every single turn and re-serialized to localStorage by the persist
// middleware on every state change, which is what was actually behind turns/animations getting
// gradually sluggish the longer a run went — not the animations themselves. MAX_LOG_HISTORY caps
// retained history well past what's ever shown (in case a future feature wants scrollback), while
// keeping the array's size bounded regardless of how long a session runs.
const MAX_LOG_HISTORY = 50;
const capLog = (log: string[]): string[] => (log.length > MAX_LOG_HISTORY ? log.slice(0, MAX_LOG_HISTORY) : log);

const XP_PER_TURN = 28;
// Boss waves (see monsters.ts's BOSS_WAVE_INTERVAL) grant bonus XP per turn on top of the base
// rate — they take longer to clear (BOSS_STAT_MULTIPLIER makes them tankier), so without a
// bonus they'd already grant more *total* XP per kill just from taking more turns, but that
// wasn't generous enough on its own; this makes the bigger fight also feel like a proportionally
// bigger reward, not just a slog.
const BOSS_XP_MULTIPLIER = 2.5;
const INITIAL_NEXT_LEVEL_EXPERIENCE = 28;
// Each level's XP requirement grows by this factor over the last — but only up to
// XP_CURVE_LINEAR_CEILING. A geometric curve compounds fast over many levels even at a
// "gentle-looking" rate: 1.1 was fine for ~20 levels but reached ~630 turns to hit level 41 —
// effectively a wall. Dropping to 1.06 pushed that wall out to roughly level 90-100 instead
// (confirmed by simulation: level 90 -> 93 alone took over 800 turns, and level 150, needed for
// S-rank, was unreachable in 20,000 turns) — same failure mode, just further out, because pure
// geometric growth is *inherently* unbounded no matter how gentle the rate. Fix: once the
// threshold would compound past XP_CURVE_LINEAR_CEILING, stop multiplying and switch to adding
// a flat XP_CURVE_LINEAR_INCREMENT per level instead — every level still costs more than the
// last, but the requirement stops runaway-compounding. Re-simulate at least 150-200 levels out
// (not just 40-60) if these ever get retuned again — that's exactly the range the *previous*
// fix didn't check far enough into.
const XP_CURVE_GROWTH = 1.06;
const XP_CURVE_LINEAR_CEILING = 500;
const XP_CURVE_LINEAR_INCREMENT = 40;

const getNextLevelExperience = (currentThreshold: number): number =>
  currentThreshold >= XP_CURVE_LINEAR_CEILING
    ? currentThreshold + XP_CURVE_LINEAR_INCREMENT
    : Math.round(currentThreshold * XP_CURVE_GROWTH);

export const createInitialBattleState = (equippedSkillIds: string[] = []): BattleState => {
  const statAllocation = createDefaultAllocation();
  const characterStats = getCharacterStats(1, statAllocation);

  return {
    turn: 0,
    player: {
      health: characterStats.maxHealth,
      maxHealth: characterStats.maxHealth,
      activeEffects: buildPassiveActiveEffects(equippedSkillIds),
    },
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
    equippedSkillIds,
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
    player: { ...state.player, activeEffects: buildPassiveActiveEffects(state.equippedSkillIds ?? []) },
    enemy: { health: enemyMaxHealth, maxHealth: enemyMaxHealth, activeEffects: [] },
    rewardAvailable: false,
    log: capLog([
      monster.isBoss
        ? `Wave ${state.wave} begins. A boss draws near: ${monster.name}!`
        : `Wave ${state.wave} begins. ${monster.name} blocks your path.`,
      ...state.log,
    ]),
  };
};

export const retreatAndRetry = (state: BattleState): BattleState => {
  if (state.player.health > 0) {
    return state;
  }

  return {
    ...state,
    player: {
      ...state.player,
      health: state.player.maxHealth,
      activeEffects: buildPassiveActiveEffects(state.equippedSkillIds ?? []),
    },
    enemy: { health: state.enemy.maxHealth, maxHealth: state.enemy.maxHealth, activeEffects: [] },
    log: capLog([`Retreated and regrouped for another attempt at wave ${state.wave}.`, ...state.log]),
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

// Passivity can't be inferred from effect shape: Grit and Quick Jab both have a single
// unconditional attack_buff with no procChance, but only Grit is meant to auto-apply — Quick
// Jab is the active starter attack (see the isPassive comment in skills.ts). So this reads the
// explicit content flag rather than guessing from SkillEffect types. Passive skills aren't
// meant to be clicked as an action; see buildPassiveActiveEffects below, which applies their
// buff automatically for the whole encounter instead.
export const isPassiveSkill = (skill: SkillDefinition): boolean => skill.isPassive === true;

// Every player-side buff type gets the same ActiveEffect lifecycle (procced/passive -> ticked
// down each turn -> cleared or reseeded at wave boundaries). 'utility' is deliberately excluded:
// it's reserved for future non-combat-stat flavor (see skills.ts) and nothing currently uses it.
const PLAYER_BUFF_TYPES: ActiveEffectType[] = [
  'attack_buff',
  'defense_buff',
  'hot',
  'crit_chance_buff',
  'crit_multiplier_buff',
  'attack_speed_buff',
];

// Turns every equipped passive skill's buff effects into permanent (Infinity-duration, unless
// the content data specifies otherwise) ActiveEffects on the player. Called at encounter
// creation and re-called at every wave/retry boundary (which otherwise wipes activeEffects) so
// passives stay active without being treated as turn-scoped buffs that could expire mid-fight.
const buildPassiveActiveEffects = (equippedSkillIds: string[]): ActiveEffect[] =>
  equippedSkillIds
    .map((id) => getSkill(id))
    .filter((skill): skill is SkillDefinition => !!skill && isPassiveSkill(skill))
    .flatMap((skill) =>
      skill.effects.filter((effect) => PLAYER_BUFF_TYPES.includes(effect.type as ActiveEffectType)).map(toActiveEffect),
    );

const sumMagnitude = (effects: ActiveEffect[], type: ActiveEffectType): number =>
  effects.filter((effect) => effect.type === type).reduce((sum, effect) => sum + effect.magnitude, 0);

const percentOfMax = (magnitude: number, maxHealth: number): number =>
  Math.round((magnitude / 100) * maxHealth);

// Percentage-based mitigation, not flat subtraction. Flat subtraction (`raw - defense`) is
// fatal once defense approaches or exceeds raw power: it floors every hit at the 1-damage
// minimum, which happens for real around wave/level ~40 in this game's scaling curves —
// confirmed by simulation that a boss's 107 defense against a ~96-power hit produced exactly
// 1 damage per turn against 1400+ HP, an unwinnable fight. This formula instead scales
// damage down proportionally (100/(100+defense)), so defense is always meaningful but never
// fully negates an attacker's output, however far the stats diverge.
const mitigateWithDefense = (rawDamage: number, defense: number): number =>
  Math.max(1, Math.round(rawDamage * (100 / (100 + defense))));

// Attack speed (see character.ts) is a % chance of landing a bonus hit in the same turn, rolled
// like crit chance rather than on a fixed threshold. Each successive bonus hit is half as
// likely as the last, capped at MAX_BONUS_HITS extra hits so a maxed-out stat can't spiral into
// unbounded swings. A 0% chance (the default, unallocated case) can never satisfy `Math.random()
// * 100 < 0`, so this always returns 0 for every battle that hasn't invested in the stat.
const MAX_BONUS_HITS = 3;
const BONUS_HIT_CHANCE_DECAY = 0.5;
const rollBonusHits = (attackSpeedChance: number): number => {
  let bonusHits = 0;
  let chance = attackSpeedChance;
  while (bonusHits < MAX_BONUS_HITS && Math.random() * 100 < chance) {
    bonusHits += 1;
    chance *= BONUS_HIT_CHANCE_DECAY;
  }
  return bonusHits;
};

const tickDown = (effects: ActiveEffect[]): ActiveEffect[] =>
  effects
    .map((effect) => ({ ...effect, remainingTicks: effect.remainingTicks - 1 }))
    .filter((effect) => effect.remainingTicks > 0);

const getXpForTurn = (wave: number): number =>
  getMonsterForWave(wave).isBoss ? Math.round(XP_PER_TURN * BOSS_XP_MULTIPLIER) : XP_PER_TURN;

const applyProgression = (state: BattleState): BattleState => {
  let level = state.progression.level;
  let experience = state.progression.experience + getXpForTurn(state.wave);
  let nextLevelExperience = state.progression.nextLevelExperience;
  let leveledUp = false;

  while (experience >= nextLevelExperience) {
    experience -= nextLevelExperience;
    level += 1;
    nextLevelExperience = getNextLevelExperience(nextLevelExperience);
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
    return { ...state, log: capLog([`Unknown skill: ${skillId}`, ...state.log]) };
  }

  const characterStats: CharacterStats = getCharacterStats(state.progression.level, state.statAllocation);

  const rollResults = skill.effects.map((effect) => ({ effect, procced: rollProc(effect.procChance) }));
  const procced = rollResults.filter((result) => result.procced).map((result) => result.effect);

  const instantDamageBonus = procced
    .filter((effect) => effect.type === 'damage')
    .reduce((sum, effect) => sum + effect.magnitude, 0);

  const healEffects = procced.filter((effect) => effect.type === 'heal');

  const newPlayerEffects = procced
    .filter((effect) => PLAYER_BUFF_TYPES.includes(effect.type as ActiveEffectType))
    .map(toActiveEffect);

  const newEnemyEffects = procced
    .filter((effect) => effect.type === 'debuff' || effect.type === 'dot')
    .map(toActiveEffect);

  const playerEffectsThisTurn = [...state.player.activeEffects, ...newPlayerEffects];
  const enemyEffectsThisTurn = [...state.enemy.activeEffects, ...newEnemyEffects];

  const attackBuffPercent = sumMagnitude(playerEffectsThisTurn, 'attack_buff');
  const defenseBuffPercent = sumMagnitude(playerEffectsThisTurn, 'defense_buff');
  const debuffPercent = sumMagnitude(enemyEffectsThisTurn, 'debuff');

  // Crit chance/multiplier and attack speed buffs stack on top of the character's base stats for
  // this turn's rolls only (they still live as ActiveEffects so they persist/tick down like any
  // other buff — this is just where they get read). critMultiplierBonus divides by 100 because
  // characterStats.critMultiplier is a raw multiplier (1.5), not a percentage, so "+10% crit
  // multiplier" means +0.10, landing 1.5 -> 1.6. Deliberately not re-applying MAX_CRIT_CHANCE/
  // MAX_ATTACK_SPEED here — those caps bound the base stat-allocation curve, and attack_buff/
  // defense_buff already have no post-buff cap, so this stays consistent with that.
  const critChanceBonus = sumMagnitude(playerEffectsThisTurn, 'crit_chance_buff');
  const critMultiplierBonus = sumMagnitude(playerEffectsThisTurn, 'crit_multiplier_buff') / 100;
  const attackSpeedBonus = sumMagnitude(playerEffectsThisTurn, 'attack_speed_buff');
  const effectiveCritChance = characterStats.critChance + critChanceBonus;
  const effectiveCritMultiplier = characterStats.critMultiplier + critMultiplierBonus;
  const effectiveAttackSpeed = characterStats.attackSpeed + attackSpeedBonus;

  // Skill technique power (tier + proc'd damage bonus) is boosted by the character's own
  // attack stat, then by active buffs/debuffs, then by a crit roll — player-only, per design.
  const skillPower = getTierBaseDamage(skill.tier) + instantDamageBonus + characterStats.attack;
  const damageMultiplier = 1 + (attackBuffPercent + debuffPercent) / 100;
  const enemyDefense = getEnemyDefense(state.wave);

  // Attack speed can land extra full-power hits in the same turn (see rollBonusHits) — each hit
  // rolls its own independent crit and is mitigated separately, rather than the skill's power
  // being split across hits. Chance-based effects (procs/heals/buffs/dots) still only roll once
  // per turn above, not once per hit — only the base attack itself repeats.
  const hitCount = 1 + rollBonusHits(effectiveAttackSpeed);
  let resolvedDamage = 0;
  let isCriticalHit = false;
  for (let hit = 0; hit < hitCount; hit += 1) {
    const hitIsCritical = Math.random() * 100 < effectiveCritChance;
    isCriticalHit = isCriticalHit || hitIsCritical;
    const hitMultiplier = hitIsCritical ? effectiveCritMultiplier : 1;
    resolvedDamage += mitigateWithDefense(skillPower * damageMultiplier * hitMultiplier, enemyDefense);
  }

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
  const mitigatedEnemyDamage = mitigateWithDefense(rawEnemyAttack, characterStats.defense);
  const enemyDamage = Math.max(1, Math.round(mitigatedEnemyDamage * (1 - defenseBuffPercent / 100)));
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

  // Multi-hit needs its own line so a bonus hit reads as "extra swings," not a bigger single
  // hit — but it must still contain the substring 'critical hit' when one lands, since
  // App.tsx derives its crit-callout VFX by checking the log text for that phrase.
  const damageLogLine =
    hitCount === 1
      ? isCriticalHit
        ? `${skill.name} lands a critical hit for ${resolvedDamage} damage!`
        : `${skill.name} dealt ${resolvedDamage} damage.`
      : `${skill.name} strikes ${hitCount} times for ${resolvedDamage} damage total${isCriticalHit ? ' (including a critical hit!)' : ''}.`;

  return {
    ...leveledUpState,
    wave: nextWave,
    rewardAvailable,
    log: capLog([
      damageLogLine,
      ...procLogEntries,
      ...dotLogEntries,
      ...hotLogEntries,
      ...healLogEntries,
      `${getMonsterForWave(state.wave).name} retaliated for ${enemyDamage} damage.`,
      battleWon ? `Wave ${state.wave} cleared!` : `Wave ${state.wave} continues.`,
      `XP +${getXpForTurn(state.wave)} • Lv. ${leveledUpState.progression.level}`,
      ...state.log,
    ]),
  };
};
