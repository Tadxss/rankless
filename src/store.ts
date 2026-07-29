import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { createInitialBattleState, type BattleState } from './game/combat';
import { createDefaultLoadout, type LoadoutSlot, type LoadoutState } from './game/loadout';

export type GameStage = 'intro' | 'loadout' | 'battle';

export const AUTO_BATTLE_SPEEDS = [1, 2, 3, 5, 10] as const;
export type AutoBattleSpeed = (typeof AUTO_BATTLE_SPEEDS)[number];

interface GameStore {
  battle: BattleState;
  loadout: LoadoutState;
  selectionTier: LoadoutSlot;
  gameStage: GameStage;
  isAutoMode: boolean;
  autoSpeed: AutoBattleSpeed;
  // When on, auto-battle doesn't pause itself on defeat (its normal behavior) — it immediately
  // retreatAndRetry's the same wave and keeps running, for a fully hands-off loop. See App.tsx's
  // auto-battle effect.
  isAutoRetryMode: boolean;
  // Highest level the milestone-reward popup has already celebrated (see character.ts's
  // isMilestoneLevel), so a page reload doesn't re-show a reward already granted. Level-keyed
  // rather than rank-keyed since most milestones (25, 50, 60...) don't correspond to a rank change.
  highestMilestoneLevel: number;
  setBattle: (updater: BattleState | ((prev: BattleState) => BattleState)) => void;
  setLoadout: (loadout: LoadoutState) => void;
  setSelectionTier: (tier: LoadoutSlot) => void;
  setGameStage: (stage: GameStage) => void;
  setIsAutoMode: (value: boolean | ((prev: boolean) => boolean)) => void;
  setAutoSpeed: (speed: AutoBattleSpeed) => void;
  setIsAutoRetryMode: (value: boolean | ((prev: boolean) => boolean)) => void;
  setHighestMilestoneLevel: (level: number) => void;
  resetGame: () => void;
}

// ActiveEffect.remainingTicks can be Number.POSITIVE_INFINITY (see combat.ts) for effects with
// no durationTicks in their content data. Plain JSON round-trips Infinity as null, which would
// silently corrupt any untimed buff/debuff still active at save time (tickDown would then treat
// it as NaN and drop it on the next turn). Swap it for a sentinel string on the way out and back
// on the way in, so a mid-encounter reload doesn't quietly break active effects.
const INFINITY_TOKEN = '__Infinity__';

const gameStorage = createJSONStorage<GameStore>(() => localStorage, {
  replacer: (_key, value) => (value === Number.POSITIVE_INFINITY ? INFINITY_TOKEN : value),
  reviver: (_key, value) => (value === INFINITY_TOKEN ? Number.POSITIVE_INFINITY : value),
});

export const useGameStore = create<GameStore>()(
  persist(
    (set) => ({
      battle: createInitialBattleState(),
      loadout: createDefaultLoadout(),
      selectionTier: 'D',
      gameStage: 'intro',
      isAutoMode: false,
      autoSpeed: 1,
      isAutoRetryMode: false,
      highestMilestoneLevel: 0,
      setBattle: (updater) =>
        set((state) => ({
          battle: typeof updater === 'function' ? (updater as (prev: BattleState) => BattleState)(state.battle) : updater,
        })),
      setLoadout: (loadout) => set({ loadout }),
      setSelectionTier: (selectionTier) => set({ selectionTier }),
      setGameStage: (gameStage) => set({ gameStage }),
      setIsAutoMode: (value) =>
        set((state) => ({
          isAutoMode: typeof value === 'function' ? (value as (prev: boolean) => boolean)(state.isAutoMode) : value,
        })),
      setAutoSpeed: (autoSpeed) => set({ autoSpeed }),
      setIsAutoRetryMode: (value) =>
        set((state) => ({
          isAutoRetryMode: typeof value === 'function' ? (value as (prev: boolean) => boolean)(state.isAutoRetryMode) : value,
        })),
      setHighestMilestoneLevel: (highestMilestoneLevel) => set({ highestMilestoneLevel }),
      resetGame: () =>
        set({
          battle: createInitialBattleState(),
          loadout: createDefaultLoadout(),
          selectionTier: 'D',
          gameStage: 'intro',
          isAutoMode: false,
          autoSpeed: 1,
          isAutoRetryMode: false,
          highestMilestoneLevel: 0,
        }),
    }),
    {
      name: 'rankless-save',
      storage: gameStorage,
    },
  ),
);
