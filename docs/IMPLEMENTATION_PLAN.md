# Rankless — Implementation Plan

## Goal

Build a playable MVP for Rankless in a way that is easy to extend later.

## Immediate next step

Start with a very small vertical slice:

1. scaffold the project structure
2. define the core content data for the starter skills
3. implement a simple combat tick engine
4. wire a minimal UI that shows combat progress and skill effects
5. add save/load with localStorage

## Phase 1 — Project Scaffold

- create a Vite + React + TypeScript app
- add Tailwind CSS and Framer Motion
- add Zustand and a shared types package
- create the initial folder structure

## Phase 2 — Core Game Engine

- implement combat tick resolution
- implement simple skill proc application
- implement level progression and reward application
- write unit tests for the engine

## Phase 3 — Content Seed

- use the starter skill draft as the first content source of truth
- define a small monster ladder and boss checkpoints
- define one legendary trait and unlock flow
- define basic gear items and upgrades

## Phase 4 — Persistence

- implement localStorage save adapter
- build autosave and load flows
- connect the engine to the character store

## Phase 5 — UI

- build the main battle screen and HUD
- build the skill and gear panels
- add notifications for level-up and stage-clear events

## Phase 6 — Polish

- add balance tuning and content polish
- add animation and feedback states
- validate the idle loop and progression pacing

## Phase 7 — Cloud Expansion

- move to Supabase persistence
- add auth and cloud saves
- support leaderboards or shared progression later
