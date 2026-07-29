# Rankless — Technical Stack

## Overview

Rankless is planned as a small, scalable game project with a strong separation between content, game logic, state, and presentation. The stack should stay lightweight for a solo developer while remaining flexible enough to grow into cloud persistence later.

## Core stack

- React + TypeScript
  - Main UI layer for the web version.
  - TypeScript keeps the skill, gear, and combat data safe to evolve.

- Vite
  - Fast local development and simple build pipeline.
  - Good fit for a solo-built game prototype.

- Tailwind CSS
  - Used for the game UI shell, panels, cards, and system-window style aesthetic.
  - Keeps the UI fast to build without hand-rolling CSS.

- Zustand
  - Lightweight state management for character, combat, inventory, and UI state.
  - Simpler than Redux for this scope.

- Framer Motion
  - Used for popups, rank-up feedback, HP/XP bar transitions, and other polished motion.
  - Good for the arcade-like feel and the glassy system-window presentation.

- Optional animation helpers
  - For more advanced effects later, we can add lightweight helpers like GSAP or canvas-based effects if the combat visuals need more control than standard React animation.

## Architecture split

- packages/types
  - Shared TypeScript domain types.
  - Skills, gear, monsters, stages, character state, and save-state contracts.

- packages/shared
  - Zustand stores, persistence adapters, and reusable hooks.
  - Central place for save/load logic and UI state integration.

- packages/game-core
  - Pure combat engine logic.
  - Offline progression, tick resolution, stat application, and balance helpers.

- apps/web
  - Main playable UI.
  - Renders the HUD, panels, combat screen, and progression interface.

## Persistence

### MVP
- localStorage
  - Enough for a solo-developed prototype.
  - Keeps the project moving without backend setup.

### Later
- Supabase
  - Auth, cloud save, leaderboards, and future multi-device sync.
  - Good fit for later expansion without rebuilding the game loop.

## Tooling

- pnpm
  - Package manager for a monorepo-style structure.

- Vitest
  - Recommended for unit testing the combat engine and balance logic.

- ESLint + TypeScript strict mode
  - Keeps the codebase maintainable as features grow.

- Optional UI polish tools
  - If the visual feel needs more impact, we can layer in GSAP or canvas-based overlays later without changing the overall architecture.

## Development priorities

1. Keep combat logic pure and testable.
2. Keep content data separate from game code.
3. Make save/load pluggable from the start.
4. Prefer simple tools over over-engineering.

## Recommended initial setup

- React + TypeScript + Vite
- Tailwind CSS
- Zustand
- Framer Motion
- Vitest
- localStorage persistence

## Later additions

- Supabase auth and cloud save
- mobile app support if the web game proves promising
- more advanced content systems for legendary traits and expanded skill pools
