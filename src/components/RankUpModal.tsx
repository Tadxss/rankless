import { motion } from 'framer-motion';
import type { SkillTier } from '../../packages/types/src/skills';
import { RANK_MILESTONE_LEVELS } from '../game/character';

interface RankUpModalProps {
  reward: { level: number; rank: SkillTier; bonusPoints: number };
  onDismiss: () => void;
}

// Reuses the header's rank badge palette (App.tsx's tierStyles) rather than inventing new
// per-rank colors, so the celebration reads as "the same rank," just bigger.
const rankGlow: Record<SkillTier, string> = {
  D: 'text-slate-200 drop-shadow-[0_0_25px_rgba(148,163,184,0.35)]',
  C: 'text-cyan-200 drop-shadow-[0_0_25px_rgba(34,211,238,0.45)]',
  B: 'text-violet-200 drop-shadow-[0_0_25px_rgba(167,139,250,0.45)]',
  A: 'text-amber-200 drop-shadow-[0_0_25px_rgba(251,191,36,0.45)]',
  S: 'text-rose-200 drop-shadow-[0_0_25px_rgba(251,113,133,0.45)]',
};

export function RankUpModal({ reward, onDismiss }: RankUpModalProps) {
  const isRankThreshold = RANK_MILESTONE_LEVELS.includes(reward.level);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 12 }}
        transition={{ type: 'spring', stiffness: 220, damping: 20 }}
        className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/95 p-8 text-center shadow-2xl shadow-black/40"
      >
        <p className="flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.35em] text-violet-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" />
          System notice
        </p>

        <p className={`mt-4 font-black tracking-tight ${isRankThreshold ? 'text-7xl' : 'text-5xl'} ${rankGlow[reward.rank]}`}>
          {isRankThreshold ? reward.rank : `Lv. ${reward.level}`}
        </p>
        <p className="mt-1 text-sm uppercase tracking-[0.3em] text-slate-400">
          {isRankThreshold ? 'Rank achieved' : 'Milestone reached'}
        </p>

        <p className="mt-5 text-sm text-slate-300">
          The System has logged your growth. <span className="font-semibold text-amber-200">+{reward.bonusPoints} stat points</span>{' '}
          awarded.
        </p>

        <button
          onClick={onDismiss}
          className="mt-6 w-full rounded-full border border-emerald-500/30 bg-emerald-500/10 px-6 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-200 transition hover:bg-emerald-500/20"
        >
          Claim
        </button>
      </motion.div>
    </motion.div>
  );
}
