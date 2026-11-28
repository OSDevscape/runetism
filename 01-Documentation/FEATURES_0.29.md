# Runetism 0.29.0 — icon tabs, Bestiary, Journal

The word tabs (Pack, Gear, Skills, Combat, Magic) are replaced by a 5 × 2 grid of custom pixel icons (all drawn in code, `02-Game_Client/web-prototype/icons.js`). The ✕ at the right collapses the panel. Config and Admin moved out from beside the minimap into the grid (Admin only appears for staff).

| | | | | |
|---|---|---|---|---|
| Pack | Gear | Skills | World map | Bestiary |
| Combat | Magic | Journal | Config | Admin |

- **World map** opens the map pop-up (same as pressing M). **Bestiary** opens a book pop-up.
- **Bestiary** (`bestiary.js`): left page lists all 71 monsters by level; monsters you have never defeated show `???`, a big **?** picture and a blank entry. Monsters you have defeated show a picture, stats, strengths/weaknesses, drops, kill count and fastest kill. Strengths/weaknesses are worked out by comparing the monster with others within 10 levels (hitpoints, defence, attack, max hit, speed, temper) — the game has no elemental weaknesses yet.
- **Journal**: *Achievements* (moved here from the Skills panel) and *Account* (name, created, time played, sessions, total level/XP, monsters defeated/discovered, achievements, pets). Quests will get a section here when they exist.
- Server: the `me` sync now includes the kill record (`mons`) and account info (`acct`); recording a kill refreshes it.
