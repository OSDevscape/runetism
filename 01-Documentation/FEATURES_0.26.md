# Runetism 0.26.0 — two layers

## The map is now two layers (each 256 × 256)
- **Layer 1, the Surface.** Hollowmere (the hometown) is in the exact middle (128, 128). Twelve regions ring it, behind walls with gates; roads run from every gate into town.
  Two new regions join the ten: **Sunmeadow Downs** and **Ironback Badlands**.
- **Gathering is balanced over the whole surface.** About 600 trees, rocks and fishing spots grow in groves, veins and fishing holes. Level 1 spots are just outside town; the higher the level, the farther out (level 95 is in the far corners). Every region has trees, rocks and fish. Ponds were added everywhere so fishing works at every distance. Every gathering spot still has its 3-tile monster-free zone.
- **Layer 2, the Underworld** (the 256 × 256 below the surface, rows 256–511). It holds:
  - the **Rune Realm** (hub + six rune rooms, reached from Zephyr's portal) in the middle;
  - **60 rooms of the Deep Halls** in a spiral from the outside in (the cellar stairs lead to room 1). 54 are maze floors, with 14+ monsters each and tougher monsters the deeper you go; the last floor holds The Hollow King;
  - **rune gateways** in the four outer corners (Air, Water, Earth, Fire) and in the middle ring (Nature, Cosmic). Each gateway room has a portal to its rune room and a portal back. Two more middle-ring slots are reserved for future altars.
- **35 new monsters** (levels in between the old ones, each with its own bones and Prayer XP) and **35 new Slayer jobs**.
- The world map (M) has **Surface / Underworld** tabs. Old saves wake up in the new town (the map changed completely).
- **Website:** a new **Maps** page (`#/maps`) shows both layers with overlays for trees, rocks, fishing, monsters, stairs/portals and names. It needs no database.

## For developers
- `12-Tools_and_Automation/gen_layers_0_26.py` (idempotent; run after gen_regions_0_22 and gen_realm_0_25) writes config, regions, monsters, items (bones), slayer, layers.json (floor rosters) and the dungeon guide page.
- World size is 512 × 512: surface top-left 256², Underworld below it (x 0–255, y 256–511); the right half is void. `findPath` now uses a shared buffer.
- Tests moved to the new coordinates; new `test/layers026.test.js`, `08-Quality_Assurance/layers_ui_test.py`, `website_maps_test.py`.

## 0.26.1 – online database check
- `npm start` now loads `03-Game_Servers/proto-server/.env` by itself (the launcher still uses `data\.env`).
- On start the server tests the database connection and prints `Online database check: OK` or the reason it failed (wrong key type, missing table, cannot reach the address).
- Reminder: each new zip ships a placeholder in `14-Website/www/config.js` and no `.env`; copy your own `.env` and anon key in after unzipping.
