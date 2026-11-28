# Runetism 0.20 – Robes, big fish, cooking, monster hides

| Area | New |
|---|---|
| **Mage robes** | 10 cloth sets × 5 pieces (hat, gloves, slippers, robe bottom, robe top) at Magic level 1, 10, 20 … 90. Each piece adds magic damage (`matk`) and a little defence. Sewn at the workbench with a needle. |
| **Cloth** | linen (sold by Zephyr the Mage), wool, cotton, spidersilk, wraithcloth, emberweave, frostsilk, stormsilk, duskweave, starweave (monster drops, 55% chance, 1–3). |
| **Monster hides** | wolf, ogre, stalker, drake, hound, harpy, magma and serpent hide. The 0.19 hide armour sets now need their own hide plus a metal bar instead of plain hide. Drop chance 60%, 1–3. |
| **Fish** | Mirecarp 22, Bogeel 38, Deepbass 46 (rod); Reef lobster 55, Swordfish 65, Gloomshark 75, Manta 85, Lanternfish 95 (**harpoon**, new tool sold by Cletus). Two shoals of each around the lake. |
| **Cooking** | Every fish can be grilled (level = fish + 2, burn chance as before). 13 new dishes from level 36 to 99 using the new crops and fish; heal rises steadily to 70+. |

Run order for the data: `12-Tools_and_Automation/gen_content_0_20.py` runs the 0.19 generator first and then adds these rows (safe to re-run).
Tests: `content020.test.js`. Zephyr's guide has a Robes chapter; Cletus's has Big fish.
