# Runetism 0.25 – Rune Realm, Nature rune, High Alchemy, safer gathering

**Login page:** "playable prototype" removed.

**Better rocks and trees are farther from home.** The hometown basin now has only level 1–30 rocks, trees and fish (copper, tin, iron, essence, gold, sapphire/emerald/ruby, steel, thorn, grey oak, bogwillow, carp). Everything better lives in the faraway regions, graded by distance: Sunscar Desert (steel → diamond, level 25–45) → Emberleaf Jungle / Frostpeak Tundra / Saltwind Coast (45–65) → Stormcrag Highlands / Barrowmoor (up to 80) → Ashfall Wastes, Gloomwood Depths, Mistmarsh, Gemstone Gulch (up to 99). Data: `12-Tools_and_Automation/gen_regions_0_22.py` → `06-Game_Data/regions.json`.

**Gathering areas are monster-free.** Monsters can't walk onto, or attack anyone standing on, any tile within 3 of a tree, rock or fishing spot (`GATHER_SAFE` in `world.js`). A monster that would start inside one starts just outside. The portal and Zephyr's shrine area is also a monster-free zone.

**The Rune Realm.** The altars moved off the surface. Zephyr now stands beside a **portal** (north of town). It leads to the **Rune Hub**, which has a portal for each altar. Each portal opens a themed room — Air (clouds), Water (pools), Earth (boulders), Fire (braziers), Nature (glowing trees), Cosmic (stars) — with its own floor colour, pillars, crystals, drifting lights and one altar. Every room has a portal back to the hub; the hub has one back to town. Safe from monsters. Built in the empty south-east map corner (`src/realm.js`; room look comes from each altar's `col`/`floor` in `config.json`). Room for up to 8 altars.

**Nature rune and High Alchemy.** Nature altar: Runecrafting level **20**. **High Alchemy**: Magic level **25**, costs 1 nature + 2 fire runes, turns one item into Marks and gives 31 Magic XP — training Magic without fighting. It pays 75% of an item's value (Marla pays 60%), so it rivals her prices; set `config.alchemy.payRate`. Cast from the Magic tab, then click the item. Zephyr sells and buys nature runes.

Generator: `12-Tools_and_Automation/gen_realm_0_25.py`. Tests: `realm_gather_alch.test.js`; UI: `realm_ui_test.py`, `alchemy_ui_test.py`.
