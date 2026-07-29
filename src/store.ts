import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { createInitialBattleState, type BattleState } from './game/combat';
import { createDefaultLoadout, type LoadoutSlot, type LoadoutState } from './game/loadout';

export type GameStage = 'intro' | 'loadout' | 'battle';

export const AUTO_BATTLE_SPEEDS = [1, 2, 3] as const;
export type AutoBattleSpeed = (typeof AUTO_BATTLE_SPEEDS)[number];

interface GameStore {
  battle: BattleState;
  loadout: LoadoutState;
  selectionTier: LoadoutSlot;
  gameStage: GameStage;
  isAutoMode: boolean;
  autoSpeed: AutoBattleSpeed;
  setBattle: (updater: BattleState | ((prev: BattleState) => BattleState)) => void;
  setLoadout: (loadout: LoadoutState) => void;
  setSelectionTier: (tier: LoadoutSlot) => void;
  setGameStage: (stage: GameStage) => void;
  setIsAutoMode: (value: boolean | ((prev: boolean) => boolean)) => void;
  setAutoSpeed: (speed: AutoBattleSpeed) => void;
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
      resetGame: () =>
        set({
          battle: createInitialBattleState(),
          loadout: createDefaultLoadout(),
          selectionTier: 'D',
          gameStage: 'intro',
          isAutoMode: false,
          autoSpeed: 1,
        }),
    }),
    {
      name: 'rankless-save',
      storage: gameStorage,
    },
  ),
);
