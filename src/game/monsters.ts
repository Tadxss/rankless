export type MonsterSilhouette = 'shade' | 'slime' | 'golem' | 'wraith' | 'beast' | 'specter';

export interface MonsterTheme {
  primary: string;
  secondary: string;
  glow: string;
}

export interface MonsterDefinition {
  id: string;
  name: string;
  silhouette: MonsterSilhouette;
  isBoss: boolean;
  theme: MonsterTheme;
}

// Regular monsters cycle in order by wave (wave 1 -> index 0, wave 2 -> index 1, ...),
// wrapping around. Boss waves (see isBossWave) pick from bossMonsters instead.
export const regularMonsters: MonsterDefinition[] = [
  {
    id: 'shrieking-shade',
    name: 'Shrieking Shade',
    silhouette: 'shade',
    isBoss: false,
    theme: { primary: '#9f1239', secondary: '#1c0a0a', glow: '#fb7185' },
  },
  {
    id: 'bog-slime',
    name: 'Bog Slime',
    silhouette: 'slime',
    isBoss: false,
    theme: { primary: '#4d7c0f', secondary: '#14290a', glow: '#a3e635' },
  },
  {
    id: 'iron-golem',
    name: 'Iron Golem',
    silhouette: 'golem',
    isBoss: false,
    theme: { primary: '#78716c', secondary: '#1c1917', glow: '#fbbf24' },
  },
  {
    id: 'night-wraith',
    name: 'Night Wraith',
    silhouette: 'wraith',
    isBoss: false,
    theme: { primary: '#4c1d95', secondary: '#0b0620', glow: '#c084fc' },
  },
  {
    id: 'ashfang-hound',
    name: 'Ashfang Hound',
    silhouette: 'beast',
    isBoss: false,
    theme: { primary: '#c2410c', secondary: '#1c0a02', glow: '#fb923c' },
  },
  {
    id: 'frost-slime',
    name: 'Frost Slime',
    silhouette: 'slime',
    isBoss: false,
    theme: { primary: '#0e7490', secondary: '#082f36', glow: '#67e8f9' },
  },
  {
    id: 'rustbound-sentinel',
    name: 'Rustbound Sentinel',
    silhouette: 'specter',
    isBoss: false,
    theme: { primary: '#4d7c6f', secondary: '#0f1e1a', glow: '#5eead4' },
  },
  {
    id: 'crimson-shade',
    name: 'Crimson Shade',
    silhouette: 'shade',
    isBoss: false,
    theme: { primary: '#b91c1c', secondary: '#1c0505', glow: '#f87171' },
  },
];

export const bossMonsters: MonsterDefinition[] = [
  {
    id: 'shade-monarch',
    name: 'Shade Monarch',
    silhouette: 'shade',
    isBoss: true,
    theme: { primary: '#6d28d9', secondary: '#160a2e', glow: '#e879f9' },
  },
  {
    id: 'golem-colossus',
    name: 'Golem Colossus',
    silhouette: 'golem',
    isBoss: true,
    theme: { primary: '#b45309', secondary: '#1c1917', glow: '#fde047' },
  },
  {
    id: 'alpha-direwolf',
    name: 'Alpha Direwolf',
    silhouette: 'beast',
    isBoss: true,
    theme: { primary: '#991b1b', secondary: '#1c0505', glow: '#fca5a5' },
  },
  {
    id: 'hollow-sentinel',
    name: 'Hollow Sentinel',
    silhouette: 'specter',
    isBoss: true,
    theme: { primary: '#0e7490', secondary: '#062028', glow: '#a5f3fc' },
  },
];

// Idle-game pacing: a boss every 5 waves, matching the "boss checkpoint" rhythm from PLAN.MD's
// monster ladder (5 boss stages every 10, roughly halved here since waves move faster than
// PLAN.MD's originally-envisioned fixed stage list).
const BOSS_WAVE_INTERVAL = 5;

export const isBossWave = (wave: number): boolean => wave % BOSS_WAVE_INTERVAL === 0;

// Boss stats scale up from the normal wave curve rather than having their own independent
// formula — keeps a boss feeling like "a normal encounter, but notably tougher" instead of a
// separate balance track to maintain.
export const BOSS_STAT_MULTIPLIER = { health: 1.6, attack: 1.3, defense: 1.3 };

export const getMonsterForWave = (wave: number): MonsterDefinition => {
  if (isBossWave(wave)) {
    const index = Math.floor(wave / BOSS_WAVE_INTERVAL - 1) % bossMonsters.length;
    return bossMonsters[index];
  }

  return regularMonsters[(wave - 1) % regularMonsters.length];
};
