# Runetism 0.21 – Skill capes and skilling pets

**Skill capes** – one per skill (18) plus the **Maxed cape**. Sold by *Quill the Cape Keeper* (west of the town square) for 25,000 Marks (Maxed cape 100,000). You need level 99 in that skill to buy *and* to wear it (Maxed cape: level 99 in every skill). Capes use a new `back` equipment slot ("Cape" in the Gear tab), show on your character, and give a small boost (e.g. Blade cape +8 attack/+4 strength, Magic cape +12 magic, others +4 defence).

**Skilling pets** – 12 pets, one for each of mining, woodcutting, fishing, cooking, firemaking, farming, smithing, fletching, crafting, runecrafting, prayer and slayer. Every XP gain rolls for the skill's pet: chance = XP gained ÷ 45,000 (about 1 in 2,600 actions for copper, 1 in 300 for high-level actions). No duplicates. Open **Skills** and click a pet to call it or send it away; it follows you and other players see it. Admin: `givepet <player> <pet|all>`.

Config: `06-Game_Data/config.json` → `pets` (`xpPerChance`, `defs`). Generator: `12-Tools_and_Automation/gen_content_0_21.py`. Tests: `capes_pets.test.js`, `capes_pets_ui_test.py`.
