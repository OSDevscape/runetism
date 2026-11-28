# Implementation Backlog (through M1)

Legend: [ ] not started. Nothing below is implemented or verified yet.

## Phase 0 — Pre-production
- [x] Repo skeleton, .gitignore, LFS rules (done, awaiting review)
- [x] GDD v0.1, TDD v0.1, ADR 0001–0006, conventions (drafted, **awaiting your approval**)
- [ ] Trademark/name check for "Runetism" and "OSDevscape"
- [ ] Decide team/tooling constraints (see open questions)

## Phase 1 — Unreal foundation
- [ ] P1-01 Install UE (source build for Linux server), create C++ project, module layout
- [ ] P1-02 CI: build client + server targets
- [ ] P1-03 Character controller: walk/run, stamina
- [ ] P1-04 Adjustable camera (rotate/pitch/zoom/collision/persisted settings)
- [ ] P1-05 Test map + nav mesh
- Accept: movement + camera demo on a flat test map; automation test for camera clamps.

## Phase 2 — Gameplay framework (pure-logic first, unit-tested)
- [ ] P2-01 Data schemas + JSON validation CI
- [ ] P2-02 XP/level library (curve from config) + tests
- [ ] P2-03 XP simulation tool
- [ ] P2-04 Item defs, inventory, equipment (server-side, with tests)
- [ ] P2-05 Combat resolver + tick scheduler + tests (seeded RNG)
- [ ] P2-06 Gathering framework (mining, woodcutting, fishing) + smithing recipes

## Backend track (parallel with Phase 2, needed for Phase 4)
- [ ] B-01 ASP.NET Core solution, Postgres/Redis via Docker Compose
- [ ] B-02 Accounts/auth (Argon2id, JWT, refresh rotation, rate limits)
- [ ] B-03 Character + skills + item_instances schema and migrations
- [ ] B-04 Join tickets + session lease
- [ ] B-05 Concurrency tests for item moves

## Phase 3 — Hollowmere region (greybox first)
- [ ] Town, Thornwick Wood, Cinderpick Hills, Mirrowater Shallows, Drowned Cellars, 5 monsters, 3 intro quests

## Phase 4 — Multiplayer
- [ ] Dedicated server ↔ backend integration, checkpointing, movement/combat sync, reconnect, 2-client soak test

## M1 exit
- [ ] All items in GDD §8 working and verified; persistence survives server restart; two simultaneous players.
