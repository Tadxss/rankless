import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { starterSkills, type SkillDefinition, type SkillTier } from '../packages/types/src/skills';
import { ArenaScene } from './components/ArenaScene';
import { RankUpModal } from './components/RankUpModal';
import {
  getAvailableStatPoints,
  getCharacterStats,
  getMilestoneBonusPoints,
  getRankForLevel,
  getSpentStatPoints,
  isMilestoneLevel,
  isStatAtCap,
  type AllocatableStat,
} from './game/character';
import {
  allocateStatPoint,
  createInitialBattleState,
  deallocateStatPoint,
  isBattleOver,
  isPassiveSkill,
  resolveBattleTurn,
  retreatAndRetry,
  startNextWave,
} from './game/combat';
import { getSkillsByTier, selectSkillForSlot, type LoadoutSlot } from './game/loadout';
import { AUTO_BATTLE_SPEEDS, useGameStore } from './store';

const statRowLabels: { stat: AllocatableStat; label: string }[] = [
  { stat: 'attack', label: 'Attack' },
  { stat: 'defense', label: 'Defense' },
  { stat: 'maxHealth', label: 'Max HP' },
  { stat: 'critChance', label: 'Crit chance' },
  { stat: 'attackSpeed', label: 'Attack speed' },
];

const tierStyles: Record<SkillTier, string> = {
  D: 'border-slate-600 bg-slate-900/70 text-slate-200 shadow-slate-900/20',
  C: 'border-cyan-700/70 bg-cyan-500/10 text-cyan-100 shadow-cyan-500/10',
  B: 'border-violet-700/70 bg-violet-500/10 text-violet-100 shadow-violet-500/10',
  A: 'border-amber-700/70 bg-amber-500/10 text-amber-100 shadow-amber-500/10',
  S: 'border-rose-700/70 bg-rose-500/10 text-rose-100 shadow-rose-500/10',
};

const tierFlavor: { tier: SkillTier; label: string }[] = [
  { tier: 'D', label: 'Unranked' },
  { tier: 'C', label: 'Adept' },
  { tier: 'B', label: 'Veteran' },
  { tier: 'A', label: 'Elite' },
  { tier: 'S', label: 'Legend' },
];

const introFade = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
};

const MAX_LOG_ENTRIES = 8;
const AUTO_BATTLE_BASE_INTERVAL_MS = 1100;
const MILESTONE_POPUP_AUTO_CLOSE_MS = 10000;

function App() {
  const battle = useGameStore((state) => state.battle);
  const loadout = useGameStore((state) => state.loadout);
  const selectionTier = useGameStore((state) => state.selectionTier);
  const gameStage = useGameStore((state) => state.gameStage);
  const isAutoMode = useGameStore((state) => state.isAutoMode);
  const autoSpeed = useGameStore((state) => state.autoSpeed);
  const isAutoRetryMode = useGameStore((state) => state.isAutoRetryMode);
  const setBattle = useGameStore((state) => state.setBattle);
  const setLoadout = useGameStore((state) => state.setLoadout);
  const setSelectionTier = useGameStore((state) => state.setSelectionTier);
  const setGameStage = useGameStore((state) => state.setGameStage);
  const setIsAutoMode = useGameStore((state) => state.setIsAutoMode);
  const setAutoSpeed = useGameStore((state) => state.setAutoSpeed);
  const setIsAutoRetryMode = useGameStore((state) => state.setIsAutoRetryMode);
  const highestMilestoneLevel = useGameStore((state) => state.highestMilestoneLevel);
  const setHighestMilestoneLevel = useGameStore((state) => state.setHighestMilestoneLevel);
  const resetGame = useGameStore((state) => state.resetGame);

  const [milestoneReward, setMilestoneReward] = useState<{ level: number; rank: SkillTier; bonusPoints: number } | null>(
    null,
  );

  // Transient, presentation-only — deliberately not persisted. A reload should resume the run,
  // not replay its most recent toast/flash.
  const [lastAction, setLastAction] = useState(() => battle.log[0] ?? 'Choose a skill to begin.');
  const [lastSkillUsed, setLastSkillUsed] = useState<SkillDefinition | null>(null);
  const [justUsedSkillId, setJustUsedSkillId] = useState<string | null>(null);
  const autoSkillIndex = useRef(0);

  // Flashes the used skill's button whether it was a real click or an auto-battle tick, so
  // auto mode visibly "presses" the button it's cycling to rather than silently updating state.
  const flashSkillUsed = (skillId: string) => {
    setJustUsedSkillId(skillId);
    setTimeout(() => setJustUsedSkillId((current) => (current === skillId ? null : current)), 360);
  };

  const equippedSkills = useMemo(() => {
    const tierOrder: LoadoutSlot[] = ['D', 'C', 'B', 'A', 'S'];
    return tierOrder
      .map((tier) => loadout[tier])
      .filter((skillId): skillId is string => Boolean(skillId))
      .map((skillId) => starterSkills.find((skill) => skill.id === skillId))
      .filter((skill): skill is SkillDefinition => Boolean(skill));
  }, [loadout]);

  // Passives auto-apply their buff on equip (see combat.ts's buildPassiveActiveEffects) and
  // aren't an action you take, so they're excluded from both the clickable action bar and the
  // auto-battle rotation below — both already read from this one filtered list.
  const activeSkills = useMemo(() => equippedSkills.filter((skill) => !isPassiveSkill(skill)), [equippedSkills]);
  const passiveSkills = useMemo(() => equippedSkills.filter((skill) => isPassiveSkill(skill)), [equippedSkills]);

  const handleSkill = (skill: SkillDefinition) => {
    const nextBattle = resolveBattleTurn(battle, skill.id);
    setBattle(nextBattle);
    setLastAction(nextBattle.log[0] ?? 'Skill used.');
    setLastSkillUsed(skill);
    flashSkillUsed(skill.id);
  };

  const handleNextWave = () => {
    const nextBattle = startNextWave(battle);
    setBattle(nextBattle);
    setLastAction(nextBattle.log[0] ?? 'Next wave begins.');
  };

  const handleRetryWave = () => {
    const nextBattle = retreatAndRetry(battle);
    setBattle(nextBattle);
    setLastAction(nextBattle.log[0] ?? 'Regrouped for another attempt.');
  };

  // Auto-battle: cycles through the equipped loadout (D -> C -> B -> A -> S -> repeat) on an
  // interval, and auto-continues into the next wave on victory. On defeat, it normally pauses
  // itself so the player notices and decides whether to keep going — unless isAutoRetryMode is
  // on, in which case it immediately retreatAndRetry's the same wave and keeps running instead,
  // for a fully hands-off loop.
  useEffect(() => {
    if (!isAutoMode || gameStage !== 'battle') {
      return undefined;
    }

    const timer = setInterval(() => {
      setBattle((prevBattle) => {
        if (isBattleOver(prevBattle)) {
          if (prevBattle.enemy.health === 0) {
            const nextBattle = startNextWave(prevBattle);
            setLastAction(nextBattle.log[0] ?? 'Next wave begins.');
            return nextBattle;
          }

          if (isAutoRetryMode) {
            const nextBattle = retreatAndRetry(prevBattle);
            setLastAction('Defeated — auto-retrying.');
            return nextBattle;
          }

          setIsAutoMode(false);
          setLastAction('Auto-battle paused after defeat — retry when ready.');
          return prevBattle;
        }

        if (activeSkills.length === 0) {
          return prevBattle;
        }

        const skill = activeSkills[autoSkillIndex.current % activeSkills.length];
        autoSkillIndex.current += 1;
        const nextBattle = resolveBattleTurn(prevBattle, skill.id);
        setLastAction(nextBattle.log[0] ?? 'Skill used.');
        setLastSkillUsed(skill);
        flashSkillUsed(skill.id);
        return nextBattle;
      });
    }, AUTO_BATTLE_BASE_INTERVAL_MS / autoSpeed);

    return () => clearInterval(timer);
  }, [isAutoMode, gameStage, activeSkills, autoSpeed, isAutoRetryMode]);

  const characterStats = useMemo(
    () => getCharacterStats(battle.progression.level, battle.statAllocation),
    [battle.progression.level, battle.statAllocation],
  );
  const availableStatPoints = getAvailableStatPoints(battle.progression.level, battle.statAllocation);
  const rank = useMemo(() => getRankForLevel(battle.progression.level), [battle.progression.level]);

  // Fires once per milestone level crossed (see character.ts's isMilestoneLevel — both rank
  // thresholds at 10/20/30/40 and further "keep playing" markers past S-rank), comparing
  // against the persisted highestMilestoneLevel so a reload doesn't replay a reward already
  // granted. If a single level-up jump crosses more than one milestone at once (possible if a
  // turn's XP overflow spans several thresholds), their bonuses are summed into one popup
  // rather than queuing multiple, showing the highest milestone reached.
  useEffect(() => {
    if (gameStage !== 'battle') {
      return;
    }
    const level = battle.progression.level;
    if (level <= highestMilestoneLevel) {
      return;
    }

    let totalBonus = 0;
    let highestMilestoneReached = highestMilestoneLevel;
    for (let checkedLevel = highestMilestoneLevel + 1; checkedLevel <= level; checkedLevel += 1) {
      if (isMilestoneLevel(checkedLevel)) {
        totalBonus += getMilestoneBonusPoints(checkedLevel);
        highestMilestoneReached = checkedLevel;
      }
    }

    if (totalBonus > 0) {
      setMilestoneReward({ level: highestMilestoneReached, rank: getRankForLevel(highestMilestoneReached), bonusPoints: totalBonus });
      // Pause auto-battle so the popup doesn't sit behind rapid-fire turns the player can't see
      // — they get a moment to claim the reward and allocate points before combat resumes. The
      // toast is stamped too, since otherwise it keeps showing whatever combat line was last
      // logged before the pause — which reads as the game having frozen rather than paused.
      setIsAutoMode(false);
      setLastAction(`System notice — Lv. ${highestMilestoneReached} milestone reached. Claim your reward to resume.`);
    }
    setHighestMilestoneLevel(level);
  }, [battle.progression.level, highestMilestoneLevel, gameStage, setHighestMilestoneLevel, setIsAutoMode]);

  // Auto-closes the reward popup after 10s of no interaction. Owning the timer here (keyed off
  // milestoneReward) rather than inside RankUpModal means a manual "Claim" click — which sets
  // milestoneReward to null itself — naturally cancels this effect's pending timeout via its own
  // cleanup before the callback ever fires, so the two dismiss paths need no extra flag to tell
  // apart: if this callback runs at all, it's because the player didn't act, which is exactly
  // when we want to resume the grind for them (auto mode *and* auto retry, so an idle player
  // doesn't come back to find the game paused on a defeat behind the popup they never saw).
  useEffect(() => {
    if (!milestoneReward) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setMilestoneReward(null);
      setIsAutoMode(true);
      setIsAutoRetryMode(true);
    }, MILESTONE_POPUP_AUTO_CLOSE_MS);

    return () => clearTimeout(timer);
  }, [milestoneReward, setIsAutoMode, setIsAutoRetryMode]);

  const handleResetProgress = () => {
    if (window.confirm('Reset your save? This clears your level, loadout, and progress for good.')) {
      resetGame();
    }
  };

  const handleAllocateStat = (stat: AllocatableStat) => {
    setBattle((prev) => allocateStatPoint(prev, stat));
  };

  const handleDeallocateStat = (stat: AllocatableStat) => {
    setBattle((prev) => deallocateStatPoint(prev, stat));
  };

  // The three stats the level-60+ survivability curve was actually balanced and simulated
  // around (see character.ts's RANK_STAT_MULTIPLIER comment) — crit chance/attack speed stay
  // player choices, not something auto-assign should push a build toward.
  const CORE_SURVIVAL_STATS: AllocatableStat[] = ['attack', 'defense', 'maxHealth'];

  const handleDistributeStatsNow = () => {
    setBattle((prev) => {
      let next = prev;
      let remaining = getAvailableStatPoints(next.progression.level, next.statAllocation);
      let i = 0;
      while (remaining > 0) {
        next = allocateStatPoint(next, CORE_SURVIVAL_STATS[i % CORE_SURVIVAL_STATS.length]);
        i += 1;
        remaining -= 1;
      }
      return next;
    });
  };

  const handleResetStats = () => {
    setBattle((prev) => {
      let next = prev;
      (Object.keys(next.statAllocation) as AllocatableStat[]).forEach((stat) => {
        while (next.statAllocation[stat] > 0) {
          next = deallocateStatPoint(next, stat);
        }
      });
      return next;
    });
  };

  // If the player leaves stat points unspent for 10s (AFK, or just not paying attention), spend
  // them automatically rather than letting them sit idle while enemies keep scaling — same
  // round-robin split as the manual "Distribute" button. Resets on any manual allocate/
  // deallocate (battle.statAllocation changes) or on gaining more points (level changes), so an
  // actively-managing player never has points silently reassigned out from under them.
  useEffect(() => {
    if (gameStage !== 'battle') {
      return undefined;
    }
    const available = getAvailableStatPoints(battle.progression.level, battle.statAllocation);
    if (available <= 0) {
      return undefined;
    }

    const timer = setTimeout(handleDistributeStatsNow, 10000);
    return () => clearTimeout(timer);
  }, [gameStage, battle.progression.level, battle.statAllocation]);

  const handleLoadoutPick = (skillId: string) => {
    const nextLoadout = selectSkillForSlot(loadout, selectionTier, skillId);
    setLoadout(nextLoadout);

    const tierOrder: LoadoutSlot[] = ['D', 'C', 'B', 'A', 'S'];
    const currentIndex = tierOrder.indexOf(selectionTier);
    const nextTier = tierOrder[currentIndex + 1] ?? selectionTier;
    setSelectionTier(nextTier);

    if (nextTier === selectionTier) {
      // Loadout just completed — battle state is still fresh (level 1, wave 1, no turns taken),
      // so replacing it seeds any passive skills' buffs (see combat.ts's isPassiveSkill) into
      // player.activeEffects from the start rather than leaving them dormant until the first turn.
      const equippedSkillIds = Object.values(nextLoadout).filter((id): id is string => id !== null);
      setBattle(createInitialBattleState(equippedSkillIds));
      setGameStage('battle');
    }
  };

  const handleBeginBattle = () => {
    setGameStage('battle');
  };

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-slate-950 px-3 py-3 text-slate-100 sm:px-6 sm:py-4">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-3 overflow-hidden sm:gap-4">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 shadow-lg shadow-black/20 sm:px-5 sm:py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-cyan-400">Rankless</p>
            {/* Flavor tagline — the intro screen already carries the full framing story, so this
                is purely decorative and the first thing worth dropping on a narrow phone screen
                to keep the header from wrapping into a tall, cramped block above the badges. */}
            <p className="hidden text-xs text-slate-500 sm:block">No class. No bloodline. No ceiling.</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {gameStage === 'battle' && (
              <>
                <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:px-3 sm:text-xs ${tierStyles[rank]}`}>
                  {rank}-Rank
                </span>
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200 sm:px-3 sm:text-xs">
                  Lv. {battle.progression.level}
                </span>
                <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-[11px] text-violet-200 sm:px-3 sm:text-xs">
                  Wave {battle.wave}
                </span>
              </>
            )}
            <button
              onClick={handleResetProgress}
              className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/20 sm:px-3"
            >
              Reset
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1">
          {gameStage === 'intro' ? (
            <motion.section
              initial="hidden"
              animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.15 } } }}
              className="flex h-full flex-col items-center justify-center gap-5 overflow-x-hidden overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/80 p-10 text-center shadow-2xl shadow-black/20"
            >
              <motion.p
                variants={introFade}
                className="flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.35em] text-violet-300"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" />
                System signal detected
              </motion.p>

              <motion.div variants={introFade}>
                <h2 className="text-6xl font-black tracking-tight text-white drop-shadow-[0_0_25px_rgba(56,189,248,0.35)]">RANKLESS</h2>
                <p className="mt-2 text-sm uppercase tracking-[0.4em] text-cyan-400">No class. No bloodline. No ceiling.</p>
              </motion.div>

              <motion.div
                variants={introFade}
                className="max-w-xl rounded-xl border border-slate-800 bg-slate-950/70 p-5 text-left font-mono text-[13px] leading-relaxed text-slate-400"
              >
                <p className="text-emerald-400">&gt; SYSTEM LOG // ENTRY 000</p>
                <p className="mt-2">
                  The Gates tore the sky open a decade ago. Hunters awakened by bloodline, by talent, by luck —
                  everyone but you. No rank. No title. Just <span className="text-cyan-300">Rankless</span>.
                </p>
                <p className="mt-2">
                  Then the System chose you anyway. Every skill you claim, every fight you survive, is logged,
                  scored, and written into who you become. There's no fixed class here — only the build you forge,
                  one rank at a time.
                </p>
                <p className="mt-2 text-violet-300">&gt; Objective: climb D → C → B → A → S. Prove the System right.</p>
              </motion.div>

              <motion.div variants={introFade} className="flex flex-wrap items-center justify-center gap-2">
                {tierFlavor.map(({ tier, label }) => (
                  <div key={tier} className={`flex flex-col items-center gap-0.5 rounded-xl border px-3 py-1.5 ${tierStyles[tier]}`}>
                    <span className="text-xs font-semibold uppercase tracking-[0.3em]">{tier}</span>
                    <span className="text-[9px] uppercase tracking-[0.15em] text-slate-400">{label}</span>
                  </div>
                ))}
              </motion.div>

              <motion.button
                variants={introFade}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setGameStage('loadout')}
                className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-10 py-3 text-sm font-semibold uppercase tracking-[0.25em] text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.25)] transition hover:bg-emerald-500/20"
              >
                Awaken
              </motion.button>
            </motion.section>
          ) : gameStage === 'loadout' ? (
            <section className="h-full overflow-x-hidden overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl shadow-black/20">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm uppercase tracking-[0.3em] text-cyan-400">First Awakening</p>
                  <h2 className="mt-2 text-2xl font-semibold">Claim your first skills</h2>
                  <p className="mt-2 max-w-2xl text-sm text-slate-400">
                    The System doesn't care what you were — only what you can do. Pick one skill per rank to shape
                    your first build. The highlighted rank is the one waiting on your choice.
                  </p>
                </div>
                <button
                  onClick={handleBeginBattle}
                  className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-200"
                >
                  Enter the Gate →
                </button>
              </div>

              <div className="mt-6 flex flex-wrap gap-2">
                {(['D', 'C', 'B', 'A', 'S'] as LoadoutSlot[]).map((tier) => {
                  const equippedName = loadout[tier]
                    ? starterSkills.find((skill) => skill.id === loadout[tier])?.name
                    : null;
                  const isActive = selectionTier === tier;

                  return (
                    <button
                      key={tier}
                      onClick={() => setSelectionTier(tier)}
                      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
                        isActive
                          ? 'border-cyan-400 bg-cyan-500/10 text-cyan-200'
                          : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] ${tierStyles[tier]}`}>
                        {tier}
                      </span>
                      {equippedName ? (
                        <span className="max-w-[9rem] truncate">{equippedName}</span>
                      ) : (
                        <span className="text-slate-500">Unassigned</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {getSkillsByTier(selectionTier).map((skill) => {
                  const isEquipped = loadout[selectionTier] === skill.id;

                  return (
                    <button
                      key={skill.id}
                      onClick={() => handleLoadoutPick(skill.id)}
                      className={`rounded-xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${
                        isEquipped
                          ? 'border-cyan-400 bg-cyan-500/10 ring-1 ring-cyan-400/50'
                          : 'border-slate-700 bg-slate-950/70 hover:border-cyan-400/60 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium">{skill.name}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] ${tierStyles[skill.tier]}`}>
                          {skill.tier}
                        </span>
                      </div>
                      <div className="mt-2 text-xs text-slate-400">{skill.description}</div>
                      <div className="mt-2 text-[11px] text-slate-500">
                        {skill.effects[0]?.description ?? 'Utility effect'}
                      </div>
                      {isEquipped && (
                        <div className="mt-3 inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-200">
                          Equipped
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="grid h-full min-h-0 gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <ArenaScene
                  player={battle.player}
                  enemy={battle.enemy}
                  wave={battle.wave}
                  turn={battle.turn}
                  lastSkill={lastSkillUsed}
                  isCriticalHit={lastAction.includes('critical hit')}
                />

                <div className="shrink-0 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
                  <div className="flex items-center justify-between">
                    <span>Progress</span>
                    <span>{battle.progression.experience}/{battle.progression.nextLevelExperience} XP</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-slate-800">
                    <motion.div
                      animate={{ width: `${Math.min(100, (battle.progression.experience / battle.progression.nextLevelExperience) * 100)}%` }}
                      transition={{ type: 'spring', stiffness: 120, damping: 16 }}
                      className="h-1.5 rounded-full bg-amber-400"
                    />
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={lastAction}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="shrink-0 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100"
                  >
                    {lastAction}
                  </motion.div>
                </AnimatePresence>

                {isBattleOver(battle) && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-medium ${battle.enemy.health === 0 ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : 'border-rose-500/30 bg-rose-500/10 text-rose-200'}`}
                  >
                    {battle.enemy.health === 0 ? 'Victory! The enemy has fallen.' : 'Defeat. The battle is over.'}
                  </motion.div>
                )}

                <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
                  {isBattleOver(battle) ? (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      onClick={battle.enemy.health === 0 ? handleNextWave : handleRetryWave}
                      className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold uppercase tracking-[0.15em] text-emerald-200 transition hover:bg-emerald-500/20"
                    >
                      {battle.enemy.health === 0 ? `Continue to wave ${battle.wave}` : 'Retry this wave'}
                    </motion.button>
                  ) : (
                    <>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="text-xs font-medium text-slate-400">Your equipped skills</h3>
                        <div className="flex items-center gap-1.5">
                          {isAutoMode && (
                            <div className="flex items-center overflow-hidden rounded-full border border-slate-700 bg-slate-950/60">
                              {AUTO_BATTLE_SPEEDS.map((speed) => (
                                <button
                                  key={speed}
                                  onClick={() => setAutoSpeed(speed)}
                                  className={`px-2 py-1 text-[11px] font-semibold transition ${
                                    autoSpeed === speed ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-500 hover:text-slate-300'
                                  }`}
                                >
                                  {speed}×
                                </button>
                              ))}
                            </div>
                          )}
                          <button
                            onClick={() => setIsAutoMode((current) => !current)}
                            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] transition ${
                              isAutoMode
                                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                                : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:border-slate-600'
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${isAutoMode ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'}`} />
                            Auto {isAutoMode ? 'On' : 'Off'}
                          </button>
                          <button
                            onClick={() => setIsAutoRetryMode((current) => !current)}
                            title="When on, auto-battle doesn't pause on defeat — it retries the wave and keeps going."
                            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] transition ${
                              isAutoRetryMode
                                ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                                : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:border-slate-600'
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${isAutoRetryMode ? 'animate-pulse bg-amber-400' : 'bg-slate-600'}`} />
                            Auto Retry {isAutoRetryMode ? 'On' : 'Off'}
                          </button>
                        </div>
                      </div>
                      {passiveSkills.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {passiveSkills.map((skill) => (
                            <span
                              key={skill.id}
                              title={skill.effects[0]?.description ?? skill.description}
                              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${tierStyles[skill.tier]}`}
                            >
                              {skill.name}
                              <span className="rounded-full border border-white/20 bg-black/20 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.15em] opacity-80">
                                Passive
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="grid gap-2 sm:grid-cols-2">
                        {activeSkills.map((skill) => {
                          const isJustUsed = skill.id === justUsedSkillId;

                          return (
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            animate={isJustUsed ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                            transition={{ duration: 0.35, ease: 'easeOut' }}
                            key={skill.id}
                            onClick={() => handleSkill(skill)}
                            className={`relative rounded-xl border px-3 py-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${tierStyles[skill.tier]} ${
                              isJustUsed ? 'ring-2 ring-white/80' : ''
                            }`}
                          >
                            {/* overflow-hidden lives on this inner wrapper, not the button itself
                                — putting it on the same element as the ring-2 highlight clips the
                                ring's corners against the overflow boundary, which reads as the
                                button's rounded corners getting visibly "cut" when highlighted. */}
                            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                              <AnimatePresence>
                                {isJustUsed && (
                                  <motion.span
                                    initial={{ opacity: 0.55, scale: 0.3 }}
                                    animate={{ opacity: 0, scale: 1.5 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.4, ease: 'easeOut' }}
                                    className="absolute inset-0 rounded-xl bg-white"
                                  />
                                )}
                              </AnimatePresence>
                            </div>
                            <div className="relative flex items-center justify-between gap-3">
                              <span className="text-sm font-medium">{skill.name}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] ${tierStyles[skill.tier]}`}>
                                {skill.tier}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500">
                              {skill.effects[0]?.description ?? 'Utility effect'}
                            </div>
                          </motion.button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="flex min-h-0 min-w-0 flex-col gap-3">
                <div className="shrink-0 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">Attributes</h2>
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] text-amber-200">
                      {availableStatPoints} pt{availableStatPoints === 1 ? '' : 's'}
                    </span>
                  </div>
                  {availableStatPoints > 0 && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        onClick={handleDistributeStatsNow}
                        title="Instantly spend all available points, split evenly across Attack/Defense/Max HP — the same thing that happens automatically after 10s of not touching your stats."
                        className="flex-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-emerald-200 transition hover:bg-emerald-500/20"
                      >
                        Distribute all
                      </button>
                    </div>
                  )}
                  <div className="mt-2 space-y-1.5 text-xs text-slate-300">
                    {statRowLabels.map(({ stat, label }) => {
                      const displayValue =
                        stat === 'critChance' || stat === 'attackSpeed' ? `${characterStats[stat]}%` : characterStats[stat];
                      const spent = battle.statAllocation[stat];
                      const isCapped = isStatAtCap(battle.statAllocation, stat);

                      return (
                        <div key={stat} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
                          <div>
                            <div className="font-medium">{label}</div>
                            <div className="text-[11px] text-slate-500">
                              {displayValue}
                              {isCapped && <span className="ml-1.5 text-amber-400">MAX</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleDeallocateStat(stat)}
                              disabled={spent === 0}
                              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 text-sm text-slate-300 transition enabled:hover:border-cyan-400 enabled:hover:bg-cyan-500/10 enabled:hover:text-cyan-200 disabled:opacity-30"
                            >
                              −
                            </button>
                            <span className="w-4 text-center text-[11px] text-slate-500">{spent}</span>
                            <button
                              onClick={() => handleAllocateStat(stat)}
                              disabled={availableStatPoints === 0 || isCapped}
                              title={isCapped ? 'Already at maximum — further points here would do nothing.' : undefined}
                              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 text-sm text-slate-300 transition enabled:hover:border-cyan-400 enabled:hover:bg-cyan-500/10 enabled:hover:text-cyan-200 disabled:opacity-30"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    onClick={handleResetStats}
                    disabled={getSpentStatPoints(battle.statAllocation) === 0}
                    className="mt-2 w-full rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-rose-300 transition enabled:hover:bg-rose-500/20 disabled:opacity-30"
                  >
                    Reset all points
                  </button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                  <h2 className="shrink-0 text-sm font-semibold">Equipped loadout</h2>
                  <div className="mt-2 flex shrink-0 flex-wrap gap-1.5">
                    {(['D', 'C', 'B', 'A', 'S'] as LoadoutSlot[]).map((tier) => {
                      const skillId = loadout[tier];
                      const skill = starterSkills.find((entry) => entry.id === skillId);

                      return (
                        <span key={tier} className={`rounded-full border px-2 py-1 text-[11px] ${tierStyles[tier]}`}>
                          {tier}: {skill ? skill.name : '—'}
                        </span>
                      );
                    })}
                  </div>

                  <h2 className="mt-4 shrink-0 text-sm font-semibold">Combat log</h2>
                  <ul className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-x-hidden overflow-y-auto text-xs text-slate-300">
                    {battle.log.slice(0, MAX_LOG_ENTRIES).map((entry, index) => (
                      <li key={`${entry}-${index}`} className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
                        {entry}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      <AnimatePresence>
        {milestoneReward && <RankUpModal reward={milestoneReward} onDismiss={() => setMilestoneReward(null)} />}
      </AnimatePresence>
    </main>
  );
}

export default App;
