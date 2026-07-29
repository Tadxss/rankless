# Rankless

**Live:** [rankless.vercel.app](https://rankless.vercel.app)

**You are not a class. You are what you equip.**

Rankless is a turn-based idle RPG prototype. There's no class you pick at character creation —
you equip one skill from each of five ranks (D, C, B, A, S), and that combination *is* your
identity. It's framed as a Solo Leveling / Reincarnated-as-a-Slime-inspired story: an unassuming
"Rankless" Hunter chosen by a mysterious power System that should have skipped them, climbing the
same D → C → B → A → S scale as their equipped skills.

See [GAME_MECHANICS.md](GAME_MECHANICS.md) for the full pitch and mechanics breakdown, and
[CLAUDE.md](CLAUDE.md) for the architecture reference.

## Tech stack

React + TypeScript + Vite, Tailwind CSS, Framer Motion for animation, Zustand (with a
`localStorage`-backed `persist` middleware) for state. No backend — everything runs client-side.

## Getting started

```bash
npm install
npm run dev
```

## Deployment

Hosted on Vercel, connected to this repo — pushes to `develop` auto-deploy. To deploy manually
from a local checkout: `npx vercel --prod`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Typecheck (`tsc -b`) and produce a production build |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest suite (watch mode by default) |
| `npx vitest run` | Run the full test suite once |

## Project layout

- `packages/types/src/skills.ts` — the starter skill content pool
- `src/game/` — pure, UI-independent game logic (combat resolution, character stats, monsters, loadout)
- `src/components/ArenaScene.tsx` — the animated combat visual
- `src/store.ts` — persisted app state (Zustand + localStorage)
- `src/App.tsx` — the UI shell (intro → loadout → battle)

Docs worth reading before making changes: [CLAUDE.md](CLAUDE.md) (architecture, gotchas already
hit once, design-doc alignment notes), [GAME_MECHANICS.md](GAME_MECHANICS.md) (the game as
designed and played today), and [PLAN.MD](PLAN.MD)/[TECH_STACK.md](TECH_STACK.md) (the original,
more aspirational design spec).
