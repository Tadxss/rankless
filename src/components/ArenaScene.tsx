import { AnimatePresence, motion } from 'framer-motion';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { EffectType, SkillDefinition } from '../../packages/types/src/skills';
import type { CombatantState } from '../game/combat';
import { getMonsterForWave, type MonsterDefinition, type MonsterTheme } from '../game/monsters';

interface ArenaSceneProps {
  player: CombatantState;
  enemy: CombatantState;
  wave: number;
  turn: number;
  lastSkill: SkillDefinition | null;
  isCriticalHit: boolean;
}

interface FloatingNumber {
  id: number;
  value: number;
  kind: 'damage' | 'heal';
  side: 'player' | 'enemy';
  // A small per-instance horizontal jitter so back-to-back numbers (auto-battle at 2x/3x speed
  // can fire faster than one number's animation finishes) fan out instead of stacking exactly
  // on top of each other, which read as a single frozen/"stuck" number rather than several.
  offsetX: number;
}

let floatingIdCounter = 0;

const useHealthEvents = (health: number, side: 'player' | 'enemy', onEvent: (entry: FloatingNumber) => void, onHit: () => void) => {
  const previousHealth = useRef(health);

  useEffect(() => {
    const delta = health - previousHealth.current;
    if (delta !== 0) {
      onEvent({
        id: floatingIdCounter++,
        value: Math.abs(delta),
        kind: delta < 0 ? 'damage' : 'heal',
        side,
        offsetX: Math.round((Math.random() - 0.5) * 28),
      });
      if (delta < 0) {
        onHit();
      }
    }
    previousHealth.current = health;
  }, [health]);
};

// Effect types that carry a matching impact visual; "utility" has no stat in the engine to
// react to (see CLAUDE.md), so it's intentionally left out here too.
const IMPACT_STYLES: Partial<Record<EffectType, { glyph: string; color: string; target: 'player' | 'enemy' }>> = {
  damage: { glyph: '⚔', color: '#fda4af', target: 'enemy' },
  dot: { glyph: '☠', color: '#4ade80', target: 'enemy' },
  debuff: { glyph: '▼', color: '#c084fc', target: 'enemy' },
  heal: { glyph: '✦', color: '#4ade80', target: 'player' },
  hot: { glyph: '✦', color: '#34d399', target: 'player' },
  attack_buff: { glyph: '▲', color: '#fbbf24', target: 'player' },
  defense_buff: { glyph: '◆', color: '#38bdf8', target: 'player' },
  crit_chance_buff: { glyph: '✹', color: '#f472b6', target: 'player' },
  crit_multiplier_buff: { glyph: '✹', color: '#e879f9', target: 'player' },
  attack_speed_buff: { glyph: '⚡', color: '#facc15', target: 'player' },
};

// Effect categories that get a soft expanding "aura ring" (buffs/heals) rather than a sharp
// slash — a ring reads as "gained something," not "hit."
const RING_CATEGORIES: EffectType[] = [
  'heal',
  'hot',
  'attack_buff',
  'defense_buff',
  'crit_chance_buff',
  'crit_multiplier_buff',
  'attack_speed_buff',
];

const OFFENSIVE_TYPES: EffectType[] = ['damage', 'dot', 'debuff'];

interface SkillImpact {
  id: number;
  glyph: string;
  color: string;
  target: 'player' | 'enemy';
  category: EffectType;
}

let impactIdCounter = 0;

// Every resolved turn is "player acts, then the enemy retaliates" — choreograph that as two
// beats. If the used skill is offensive (damage/dot/debuff) the player lunges at the enemy;
// otherwise (a pure heal/buff) the player casts in place instead — self-support shouldn't
// look like a charge across the arena. The enemy always lunges back a moment later, since it
// retaliates every turn regardless of what the player cast. Alongside the lunge, one small
// glyph per distinct effect type on the used skill (⚔ damage, ☠ poison, ▼ weaken, ✦ heal,
// ▲/◆ buffs) bursts on the appropriate side, so the animation reads as "matching the skill"
// rather than a single generic attack every time. A `damage` effect additionally triggers a
// brief slash-trail sweep across the enemy for extra punch.
const useSkillChoreography = (turn: number, lastSkill: SkillDefinition | null) => {
  const [playerAttacking, setPlayerAttacking] = useState(false);
  const [playerCasting, setPlayerCasting] = useState(false);
  const [enemyAttacking, setEnemyAttacking] = useState(false);
  const [impacts, setImpacts] = useState<SkillImpact[]>([]);
  const [showSlash, setShowSlash] = useState(false);
  const previousTurn = useRef(turn);

  useEffect(() => {
    if (turn === previousTurn.current) {
      return undefined;
    }
    previousTurn.current = turn;

    const timers: ReturnType<typeof setTimeout>[] = [];
    const isOffensive = lastSkill?.effects.some((effect) => OFFENSIVE_TYPES.includes(effect.type)) ?? true;

    // playerAttacking and playerCasting are mutually exclusive per turn, but each only gets a
    // fresh "turn off" timer scheduled on the turn that sets it true. If turn N casts (sets
    // playerCasting true, schedules it false at 260ms) and turn N+1 attacks before that fires,
    // the cleanup below cancels the pending "false" — but the isOffensive branch only flips
    // playerAttacking, never touching playerCasting, so it would stay stuck true forever (and
    // its AuraRing/overlay with it). Unconditionally resetting both before branching guarantees
    // whichever one isn't used this turn is cleared, regardless of what happened last turn.
    setPlayerAttacking(false);
    setPlayerCasting(false);

    if (isOffensive) {
      setPlayerAttacking(true);
      timers.push(setTimeout(() => setPlayerAttacking(false), 220));
    } else {
      setPlayerCasting(true);
      timers.push(setTimeout(() => setPlayerCasting(false), 260));
    }

    timers.push(setTimeout(() => setEnemyAttacking(true), 260));
    timers.push(setTimeout(() => setEnemyAttacking(false), 480));

    if (lastSkill) {
      const seen = new Set<EffectType>();
      lastSkill.effects.forEach((effect) => {
        const style = IMPACT_STYLES[effect.type];
        if (!style || seen.has(effect.type)) {
          return;
        }
        seen.add(effect.type);

        const id = impactIdCounter++;
        const showDelay = style.target === 'enemy' ? 220 : 20;

        if (effect.type === 'damage') {
          // Same rule as below: only the "show" timer is cancelable.
          timers.push(
            setTimeout(() => {
              setShowSlash(true);
              setTimeout(() => setShowSlash(false), 300);
            }, showDelay),
          );
        }

        // Only the "show" timer goes in `timers` (so a fast-following turn can cancel a glyph
        // that hasn't appeared yet). The "hide" timer, once scheduled, is deliberately *not*
        // tracked there — if it were, the next turn's cleanup could cancel it while the glyph
        // was already on screen, leaving it stuck forever with nothing left to remove it. Enemy
        // glyphs (220ms show delay + 480ms visible = 700ms total) were especially prone to this
        // at 2x/3x auto-battle speed, since the next turn's cleanup fires well inside that window.
        timers.push(
          setTimeout(() => {
            setImpacts((current) => [
              ...current,
              { id, glyph: style.glyph, color: style.color, target: style.target, category: effect.type },
            ]);
            setTimeout(() => setImpacts((current) => current.filter((impact) => impact.id !== id)), 480);
          }, showDelay),
        );
      });
    }

    return () => timers.forEach(clearTimeout);
  }, [turn, lastSkill]);

  return { playerAttacking, playerCasting, enemyAttacking, impacts, showSlash };
};

// Flashes a big "CRITICAL!" callout and gives the whole arena a brief shake on a crit — same
// cancelable-show/uncancelable-hide split as the impact glyphs above, for the same reason.
const useCriticalCallout = (turn: number, isCriticalHit: boolean) => {
  const [showCallout, setShowCallout] = useState(false);
  const [shake, setShake] = useState(false);
  const previousTurn = useRef(turn);

  useEffect(() => {
    if (turn === previousTurn.current) {
      return undefined;
    }
    previousTurn.current = turn;
    if (!isCriticalHit) {
      return undefined;
    }

    setShowCallout(true);
    setShake(true);
    setTimeout(() => setShowCallout(false), 550);
    const shakeTimer = setTimeout(() => setShake(false), 260);

    return () => clearTimeout(shakeTimer);
  }, [turn, isCriticalHit]);

  return { showCallout, shake };
};

const HealthBar = ({ health, maxHealth, barColor }: { health: number; maxHealth: number; barColor: string }) => (
  <div className="mt-1.5 h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
    <motion.div
      animate={{ width: `${Math.max(0, (health / maxHealth) * 100)}%` }}
      transition={{ type: 'spring', stiffness: 140, damping: 18 }}
      className={`h-1.5 rounded-full ${barColor}`}
    />
  </div>
);

// A radial burst of small glowing dots — the generic "something happened here" flourish
// layered under hit-flashes, cast rings, etc. Each instance computes its own scatter once at
// mount (it's a short-lived AnimatePresence child, never re-mounted in place), so no memoized
// state is needed.
const ParticleBurst = ({ color, count = 7 }: { color: string; count?: number }) => (
  <>
    {Array.from({ length: count }).map((_, i) => {
      const angle = (360 / count) * i + (i % 2 === 0 ? 10 : -10);
      const distance = 14 + (i % 3) * 7;
      const rad = (angle * Math.PI) / 180;
      const x = Math.cos(rad) * distance;
      const y = Math.sin(rad) * distance;
      return (
        <motion.span
          key={i}
          initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          animate={{ opacity: 0, x, y, scale: 0.2 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: color, boxShadow: `0 0 6px ${color}` }}
        />
      );
    })}
  </>
);

// A quick diagonal streak sweeping across the target — the "a blade just connected" beat that
// a glyph alone doesn't sell.
const SlashTrail = () => (
  <motion.div
    initial={{ opacity: 0, scaleX: 0.2 }}
    animate={{ opacity: [0, 1, 0], scaleX: [0.2, 1.5, 1.5] }}
    transition={{ duration: 0.3, ease: 'easeOut' }}
    className="pointer-events-none absolute left-1/2 top-1/2 h-1 w-24 -translate-x-1/2 -translate-y-1/2 -rotate-[35deg] rounded-full bg-gradient-to-r from-transparent via-white to-transparent"
  />
);

// An expanding, fading ring — the "gained something" beat for buffs/heals, distinct from a
// slash (an attack) or a flat flash (a hit taken).
const AuraRing = ({ color }: { color: string }) => (
  <motion.div
    initial={{ opacity: 0.8, scale: 0.5 }}
    animate={{ opacity: 0, scale: 1.8 }}
    transition={{ duration: 0.55, ease: 'easeOut' }}
    className="pointer-events-none absolute inset-0 rounded-full border-2"
    style={{ borderColor: color, boxShadow: `0 0 12px ${color}` }}
  />
);

// A small original "hunter/assassin" — hooded dark cloak, a curved dagger, a shadowed face
// with only glowing eyes visible. Hand-drawn as flat SVG shapes (no external art assets),
// standing in for a real character sprite — leaning into the "Shadow Monarch" side of the
// game's Solo Leveling / Reincarnated as a Slime framing rather than a generic knight. The
// dagger arm swings independently of the whole-body lunge (see ArenaScene's isAttacking
// prop), and the eyes blink on a slow idle loop, so the character reads as alive rather than
// a rigid cutout.
const PlayerFighter = ({ isAttacking }: { isAttacking: boolean }) => (
  <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible">
    <defs>
      <linearGradient id="playerCloak" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="100%" stopColor="#0b1220" />
      </linearGradient>
    </defs>
    <rect x="24" y="46" width="6" height="13" rx="2" fill="#0b1220" />
    <rect x="34" y="46" width="6" height="13" rx="2" fill="#0b1220" />

    {/* off-hand dagger — a mirrored match to the main blade, counter-swinging for a
        dual-wield flourish rather than sitting still as a small stub */}
    <motion.g
      style={{ transformOrigin: '18px 30px' }}
      animate={isAttacking ? { rotate: [-35, 35, -35] } : { rotate: -35 }}
      transition={isAttacking ? { duration: 0.22, ease: 'easeInOut', times: [0, 0.55, 1] } : { duration: 0.2 }}
    >
      <rect x="16.5" y="12" width="3" height="19" rx="1.3" fill="#e2e8f0" />
      <rect x="14.5" y="30" width="7" height="3" rx="1" fill="#475569" />
      <rect x="16" y="32" width="4" height="8" rx="1.5" fill="#1e293b" />
    </motion.g>
    <rect x="17" y="30" width="5.5" height="15" rx="2.75" fill="#1e293b" transform="rotate(-20 19.75 37.5)" />

    {/* main dagger arm — swings on attack */}
    <motion.g
      style={{ transformOrigin: '46px 30px' }}
      animate={isAttacking ? { rotate: [35, -35, 35] } : { rotate: 35 }}
      transition={isAttacking ? { duration: 0.22, ease: 'easeInOut', times: [0, 0.55, 1] } : { duration: 0.2 }}
    >
      <rect x="44.5" y="12" width="3" height="19" rx="1.3" fill="#e2e8f0" />
      <rect x="42.5" y="30" width="7" height="3" rx="1" fill="#475569" />
      <rect x="44" y="32" width="4" height="8" rx="1.5" fill="#1e293b" />
    </motion.g>
    <rect x="40" y="30" width="5.5" height="15" rx="2.75" fill="#1e293b" transform="rotate(20 42.75 37.5)" />

    {/* cloak body with a violet shadow-monarch trim */}
    <path d="M18 48 L20.5 26 Q32 20 43.5 26 L46 48 Q32 55 18 48 Z" fill="url(#playerCloak)" />
    <path d="M23 29 L27 48" stroke="#a78bfa" strokeWidth="1.4" opacity="0.75" strokeLinecap="round" />
    <path d="M41 29 L37 48" stroke="#a78bfa" strokeWidth="1.4" opacity="0.5" strokeLinecap="round" />

    {/* hood, shadowed face, glowing eyes */}
    <path d="M20 21 Q19 4 32 4 Q45 4 44 21 Q43.5 27 32 29 Q20.5 27 20 21 Z" fill="#1e293b" />
    <path d="M23.5 19 Q23 11 32 11 Q41 11 40.5 19 Q40 24 32 25.5 Q24 24 23.5 19 Z" fill="#070b14" />
    <motion.circle
      cx="28.3"
      cy="18"
      r="1.4"
      fill="#67e8f9"
      style={{ filter: 'drop-shadow(0 0 3px #67e8f9)', transformOrigin: '28.3px 18px' }}
      animate={{ scaleY: [1, 1, 0.1, 1, 1] }}
      transition={{ duration: 4.4, repeat: Infinity, times: [0, 0.9, 0.94, 0.98, 1], ease: 'easeInOut' }}
    />
    <motion.circle
      cx="35.7"
      cy="18"
      r="1.4"
      fill="#67e8f9"
      style={{ filter: 'drop-shadow(0 0 3px #67e8f9)', transformOrigin: '35.7px 18px' }}
      animate={{ scaleY: [1, 1, 0.1, 1, 1] }}
      transition={{ duration: 4.4, repeat: Infinity, times: [0, 0.9, 0.94, 0.98, 1], ease: 'easeInOut' }}
    />
  </svg>
);

interface SilhouetteProps {
  isAttacking: boolean;
  theme: MonsterTheme;
}

const EnemyEyes = ({ theme }: { theme: MonsterTheme }) => (
  <>
    <motion.circle
      cx="27.5"
      cy="18"
      r="2"
      fill={theme.glow}
      style={{ filter: `drop-shadow(0 0 3px ${theme.glow})` }}
      animate={{ opacity: [0.75, 1, 0.75] }}
      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
    />
    <motion.circle
      cx="36.5"
      cy="18"
      r="2"
      fill={theme.glow}
      style={{ filter: `drop-shadow(0 0 3px ${theme.glow})` }}
      animate={{ opacity: [0.75, 1, 0.75] }}
      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
    />
  </>
);

// Hooded, clawed shade — the original enemy design, now recolorable per monster theme.
const ShadeSilhouette = ({ isAttacking, theme }: SilhouetteProps) => (
  <>
    <rect x="24" y="46" width="6" height="13" rx="2" fill={theme.secondary} />
    <rect x="34" y="46" width="6" height="13" rx="2" fill={theme.secondary} />
    <motion.g
      style={{ transformOrigin: '14px 26px' }}
      animate={isAttacking ? { rotate: [-30, 30, -30] } : { rotate: -30 }}
      transition={isAttacking ? { duration: 0.2, ease: 'easeInOut', times: [0, 0.55, 1] } : { duration: 0.2 }}
    >
      <path d="M8 8 L14 6 L13 26 L9 27 Z" fill={theme.glow} />
    </motion.g>
    <rect x="42" y="30" width="5.5" height="14" rx="2.75" fill={theme.primary} />
    <rect x="20" y="28" width="24" height="20" rx="7" fill="url(#enemyTorso)" />
    <rect x="17" y="30" width="5.5" height="14" rx="2.75" fill={theme.primary} transform="rotate(-15 19.75 37)" />
    <circle cx="32" cy="17" r="10.5" fill="#1f2937" />
    <path d="M18 17 Q32 -1 46 17 Q40 8 32 9 Q24 8 18 17 Z" fill="#0b0f19" />
    <EnemyEyes theme={theme} />
  </>
);

// A gelatinous blob — no limbs, so its "attack tell" is a squash-and-stretch lurch instead of
// a weapon swing.
const SlimeSilhouette = ({ isAttacking, theme }: SilhouetteProps) => (
  <motion.g
    style={{ transformOrigin: '32px 44px' }}
    animate={isAttacking ? { scaleX: [1, 1.25, 0.9, 1], scaleY: [1, 0.8, 1.1, 1] } : { scaleX: 1, scaleY: 1 }}
    transition={isAttacking ? { duration: 0.3, ease: 'easeInOut' } : { duration: 0.2 }}
  >
    <path d="M12 50 Q6 30 20 20 Q32 8 44 20 Q58 30 52 50 Q52 60 32 60 Q12 60 12 50 Z" fill="url(#enemyTorso)" />
    <ellipse cx="24" cy="26" rx="4" ry="3" fill="white" opacity="0.25" />
    <circle cx="26" cy="34" r="2.2" fill="#0f172a" />
    <circle cx="38" cy="34" r="2.2" fill="#0f172a" />
    <path d="M26 42 Q32 46 38 42" stroke={theme.secondary} strokeWidth="1.4" fill="none" strokeLinecap="round" />
  </motion.g>
);

// Blocky construct — a stiff, mechanical arm-smash for its attack tell.
const GolemSilhouette = ({ isAttacking, theme }: SilhouetteProps) => (
  <>
    <rect x="22" y="48" width="8" height="12" rx="1.5" fill={theme.secondary} />
    <rect x="34" y="48" width="8" height="12" rx="1.5" fill={theme.secondary} />
    <motion.g
      style={{ transformOrigin: '46px 30px' }}
      animate={isAttacking ? { rotate: [0, 55, 0] } : { rotate: 0 }}
      transition={isAttacking ? { duration: 0.24, ease: 'easeInOut', times: [0, 0.5, 1] } : { duration: 0.2 }}
    >
      <rect x="42" y="26" width="10" height="16" rx="2" fill={theme.primary} />
    </motion.g>
    <rect x="12" y="26" width="10" height="16" rx="2" fill={theme.primary} />
    <rect x="18" y="26" width="28" height="22" rx="3" fill="url(#enemyTorso)" />
    <rect x="24" y="10" width="16" height="16" rx="2" fill="#1f2937" />
    <motion.rect
      x="27"
      y="16"
      width="10"
      height="3"
      fill={theme.glow}
      style={{ filter: `drop-shadow(0 0 3px ${theme.glow})` }}
      animate={{ opacity: [0.7, 1, 0.7] }}
      transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
    />
  </>
);

// Floating wraith — a wispy trailing hem instead of legs, reaches toward the target on attack.
const WraithSilhouette = ({ isAttacking, theme }: SilhouetteProps) => (
  <>
    <path
      d="M18 34 Q14 50 20 58 Q24 52 28 58 Q32 50 36 58 Q40 52 44 58 Q50 50 46 34 Z"
      fill="url(#enemyTorso)"
      opacity="0.85"
    />
    <motion.g
      style={{ transformOrigin: '46px 30px' }}
      animate={isAttacking ? { rotate: [-10, 25, -10], x: [0, 6, 0] } : { rotate: -10, x: 0 }}
      transition={isAttacking ? { duration: 0.22, ease: 'easeInOut', times: [0, 0.55, 1] } : { duration: 0.2 }}
    >
      <path d="M40 22 Q52 24 50 34 Q46 32 40 30 Z" fill={theme.primary} opacity="0.9" />
    </motion.g>
    <path d="M24 22 Q12 24 14 34 Q18 32 24 30 Z" fill={theme.primary} opacity="0.9" />
    <circle cx="32" cy="24" r="12" fill="#150a2b" opacity="0.92" />
    <EnemyEyes theme={theme} />
  </>
);

// Low, four-legged beast — head leads the charge, lunging forward on attack instead of
// swinging a weapon.
const BeastSilhouette = ({ isAttacking, theme }: SilhouetteProps) => (
  <>
    <rect x="14" y="46" width="6" height="12" rx="2" fill={theme.secondary} />
    <rect x="24" y="47" width="6" height="11" rx="2" fill={theme.secondary} />
    <rect x="38" y="47" width="6" height="11" rx="2" fill={theme.secondary} />
    <rect x="46" y="46" width="6" height="12" rx="2" fill={theme.secondary} />
    <path d="M46 36 Q58 30 56 20" stroke={theme.primary} strokeWidth="4" fill="none" strokeLinecap="round" />
    <ellipse cx="34" cy="38" rx="18" ry="11" fill="url(#enemyTorso)" />
    <motion.g
      style={{ transformOrigin: '20px 34px' }}
      animate={isAttacking ? { x: [0, -8, 0] } : { x: 0 }}
      transition={isAttacking ? { duration: 0.22, ease: 'easeInOut', times: [0, 0.55, 1] } : { duration: 0.2 }}
    >
      <ellipse cx="16" cy="32" rx="9" ry="8" fill={theme.primary} />
      <path d="M8 28 L2 24 L6 32 Z" fill={theme.primary} />
      <path d="M8 22 L4 14 L11 20 Z" fill={theme.primary} />
      <path d="M18 20 L15 12 L21 18 Z" fill={theme.primary} />
      <circle cx="13" cy="30" r="1.6" fill={theme.glow} style={{ filter: `drop-shadow(0 0 3px ${theme.glow})` }} />
      <circle cx="19" cy="28" r="1.6" fill={theme.glow} style={{ filter: `drop-shadow(0 0 3px ${theme.glow})` }} />
    </motion.g>
  </>
);

// Armored sentinel — a boxy visored helm and a cape, thrusts its spear forward on attack
// instead of swinging.
const SpecterSilhouette = ({ isAttacking, theme }: SilhouetteProps) => (
  <>
    <rect x="24" y="46" width="6" height="13" rx="1.5" fill={theme.secondary} />
    <rect x="34" y="46" width="6" height="13" rx="1.5" fill={theme.secondary} />
    <path d="M18 44 L14 26 Q32 20 50 26 L46 44 Q32 50 18 44 Z" fill={theme.secondary} opacity="0.6" />
    <motion.g
      style={{ transformOrigin: '44px 30px' }}
      animate={isAttacking ? { x: [0, 14, 0] } : { x: 0 }}
      transition={isAttacking ? { duration: 0.2, ease: 'easeInOut', times: [0, 0.5, 1] } : { duration: 0.2 }}
    >
      <rect x="44" y="4" width="2.6" height="34" rx="1" fill="#cbd5e1" />
      <path d="M43 4 L45.6 4 L44.3 -3 Z" fill="#e2e8f0" />
    </motion.g>
    <rect x="40" y="30" width="5.5" height="14" rx="2.5" fill={theme.primary} />
    <rect x="20" y="28" width="24" height="20" rx="5" fill="url(#enemyTorso)" />
    <rect x="17" y="30" width="5.5" height="14" rx="2.5" fill={theme.primary} />
    <rect x="21" y="8" width="22" height="18" rx="3" fill="#1f2937" />
    <motion.rect
      x="25"
      y="15"
      width="14"
      height="3"
      fill={theme.glow}
      style={{ filter: `drop-shadow(0 0 3px ${theme.glow})` }}
      animate={{ opacity: [0.7, 1, 0.7] }}
      transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
    />
  </>
);

const EnemyFighter = ({ isAttacking, monster }: { isAttacking: boolean; monster: MonsterDefinition }) => {
  const SilhouetteComponent = {
    shade: ShadeSilhouette,
    slime: SlimeSilhouette,
    golem: GolemSilhouette,
    wraith: WraithSilhouette,
    beast: BeastSilhouette,
    specter: SpecterSilhouette,
  }[monster.silhouette];

  return (
    <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible">
      <defs>
        <linearGradient id="enemyTorso" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={monster.theme.primary} />
          <stop offset="100%" stopColor={monster.theme.secondary} />
        </linearGradient>
      </defs>
      <SilhouetteComponent isAttacking={isAttacking} theme={monster.theme} />
    </svg>
  );
};

// A compact "combat scene": player fighter vs. a monster drawn from the wave's roster (see
// game/monsters.ts), facing off with a violet shadow-monarch glow between them. Not sprite
// art — original hand-drawn SVG stand-ins for the idle-RPG "two combatants on screen" feel
// the design references (Solo Leveling / Reincarnated as a Slime).
export function ArenaScene({ player, enemy, wave, turn, lastSkill, isCriticalHit }: ArenaSceneProps) {
  const [floats, setFloats] = useState<FloatingNumber[]>([]);
  const [hitSide, setHitSide] = useState<'player' | 'enemy' | null>(null);
  const { playerAttacking, playerCasting, enemyAttacking, impacts, showSlash } = useSkillChoreography(turn, lastSkill);
  const { showCallout, shake } = useCriticalCallout(turn, isCriticalHit);
  const monster = getMonsterForWave(wave);

  const pushFloat = (entry: FloatingNumber) => {
    setFloats((current) => [...current, entry]);
    setTimeout(() => setFloats((current) => current.filter((f) => f.id !== entry.id)), 650);
  };

  const flashHit = (side: 'player' | 'enemy') => {
    setHitSide(side);
    setTimeout(() => setHitSide((current) => (current === side ? null : current)), 280);
  };

  useHealthEvents(player.health, 'player', pushFloat, () => flashHit('player'));
  useHealthEvents(enemy.health, 'enemy', pushFloat, () => flashHit('enemy'));

  const enemyBurstColor = isCriticalHit && hitSide === 'enemy' ? '#fde047' : monster.theme.glow;
  const enemyBurstCount = isCriticalHit && hitSide === 'enemy' ? 12 : 7;

  return (
    <motion.div
      animate={shake ? { x: [0, -7, 7, -5, 5, 0] } : { x: 0 }}
      transition={{ duration: 0.26 }}
      className="relative flex h-44 shrink-0 items-center justify-between overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-8"
    >
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-36 w-36 -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/20 blur-3xl" />

      <div className="relative z-10 flex flex-col items-center">
        <motion.div
          animate={
            playerAttacking
              ? { x: 24, scale: 1.08 }
              : playerCasting
                ? { y: -6, scale: 1.12 }
                : hitSide === 'player'
                  ? { x: [0, -6, 6, -4, 0] }
                  : { y: [0, -4, 0] }
          }
          transition={
            playerAttacking || playerCasting
              ? { duration: 0.22, ease: 'easeOut' }
              : hitSide === 'player'
                ? { duration: 0.28 }
                : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
          }
          className="relative h-20 w-20"
          style={{ filter: 'drop-shadow(0 0 10px rgba(139,92,246,0.5))' }}
        >
          <PlayerFighter isAttacking={playerAttacking} />
          <AnimatePresence>
            {hitSide === 'player' && (
              <Fragment key="player-hit">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.55 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 rounded-full bg-rose-500 blur-sm"
                />
                <ParticleBurst color="#fb7185" count={6} />
              </Fragment>
            )}
            {playerCasting && (
              <Fragment key="player-cast">
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 0.6, scale: 1.3 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 rounded-full bg-emerald-400 blur-md"
                />
                <AuraRing color="#34d399" />
                <ParticleBurst color="#6ee7b7" count={6} />
              </Fragment>
            )}
          </AnimatePresence>
        </motion.div>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-cyan-300">Hunter</span>
        <HealthBar health={player.health} maxHealth={player.maxHealth} barColor="bg-cyan-400" />
        <span className="mt-1 text-[10px] text-slate-500">{player.health}/{player.maxHealth}</span>
      </div>

      <div className="relative z-10 flex flex-col items-center gap-1">
        <span className="text-[9px] uppercase tracking-[0.4em] text-violet-400">Wave {wave}</span>
        <span className="text-xl font-bold text-slate-600">VS</span>
        <AnimatePresence>
          {showCallout && (
            <motion.span
              initial={{ opacity: 0, scale: 0.5, y: 0 }}
              animate={{ opacity: 1, scale: 1.15, y: -4 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="absolute top-10 whitespace-nowrap text-sm font-black uppercase tracking-[0.15em] text-amber-300"
              style={{ textShadow: '0 0 12px rgba(252,211,77,0.8)' }}
            >
              Critical!
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="relative z-10 flex flex-col items-center">
        {monster.isBoss && (
          <span className="mb-1 rounded-full border border-amber-400/50 bg-amber-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.3em] text-amber-300">
            Boss
          </span>
        )}
        <motion.div
          animate={
            enemyAttacking
              ? { x: -24, scale: monster.isBoss ? 1.14 : 1.08 }
              : hitSide === 'enemy'
                ? { x: [0, 6, -6, 4, 0] }
                : { y: [0, 4, 0] }
          }
          transition={
            enemyAttacking
              ? { duration: 0.2, ease: 'easeOut' }
              : hitSide === 'enemy'
                ? { duration: 0.28 }
                : { duration: 2.7, repeat: Infinity, ease: 'easeInOut' }
          }
          className={`relative ${monster.isBoss ? 'h-24 w-24' : 'h-20 w-20'}`}
          style={monster.isBoss ? { filter: `drop-shadow(0 0 16px ${monster.theme.glow}99)` } : undefined}
        >
          <EnemyFighter isAttacking={enemyAttacking} monster={monster} />
          <AnimatePresence>
            {hitSide === 'enemy' && (
              <Fragment key="enemy-hit">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.6 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 rounded-full bg-white blur-sm"
                />
                <ParticleBurst color={enemyBurstColor} count={enemyBurstCount} />
              </Fragment>
            )}
            {showSlash && <SlashTrail key="enemy-slash" />}
          </AnimatePresence>
        </motion.div>
        <span className="mt-1 max-w-[7.5rem] truncate text-center text-[10px] font-semibold uppercase tracking-[0.05em] text-rose-300">
          {monster.name}
        </span>
        <HealthBar health={enemy.health} maxHealth={enemy.maxHealth} barColor="bg-rose-400" />
        <span className="mt-1 text-[10px] text-slate-500">{enemy.health}/{enemy.maxHealth}</span>
      </div>

      {/* Skill-category glyphs (⚔/☠/✦/etc.) burst high and brief, right at the top of the box;
          damage/heal numbers start lower, nearer the character, and rise past that zone. Kept
          on different top offsets and horizontal columns on purpose — stacking them at the same
          spot read as a single frozen blob rather than two distinct, readable events. */}
      <AnimatePresence>
        {impacts.map((impact) => (
          <motion.div
            key={impact.id}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1.3 }}
            exit={{ opacity: 0, scale: 1.6 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className={`pointer-events-none absolute top-1 z-30 text-2xl ${impact.target === 'player' ? 'left-14' : 'right-14'}`}
            style={{ color: impact.color, textShadow: `0 0 10px ${impact.color}` }}
          >
            {impact.glyph}
            {RING_CATEGORIES.includes(impact.category) && (
              <span className="absolute inset-0 -z-10">
                <AuraRing color={impact.color} />
              </span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {floats.map((float) => (
          <motion.div
            key={float.id}
            initial={{ opacity: 0, y: 0, x: float.offsetX }}
            animate={{ opacity: 1, y: -22, x: float.offsetX }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className={`pointer-events-none absolute top-16 z-20 text-base font-bold ${float.side === 'player' ? 'left-20' : 'right-20'} ${
              float.kind === 'damage' ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {float.kind === 'damage' ? '-' : '+'}
            {float.value}
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}
