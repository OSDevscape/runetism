# Runetism 0.19 – "Fill the gaps"

Every ladder now runs from level 1 to level 99 with no big holes.

| Area | Before | Now |
|---|---|---|
| Metals | bronze, iron | + steel 20, cinder 30, gloom 40, emberite 50, voidsteel 60, starsteel 70, dawnsteel 80, aether 90 (ore, bars, pickaxe, hatchet, dagger, sword, helm, greaves, cuirass, shield, arrows) |
| Ore rocks | copper/tin 1, iron 15, gold 25 | + one rock per new metal, level = gear level + 5 (25 … 95) |
| Trees | thorn 1, greyoak 15 | + bogwillow 30, emberbark 45, gloomyew 60, starelm 75, dawnbirch 90 (logs, short bow at tree level, long bow +5, arrow shafts, burn XP) |
| Gems | sapphire … diamond (10–40) | + moonstone 50, sunstone 60, starstone 70, voidstone 80, dawnstone 90 (rocks, cutting, rings, amulets, enchanted jewellery, enchant spells) |
| Ranged armour | leather, studded | + 8 hide sets (hide + bar), one per metal tier |
| Monsters | 13 (L2–50) | 36 (L2–99): 6 new on the surface, fillers on floors 4–5, **3 new dungeon floors (6–8)**, The Hollow King (L99) at the bottom. Each has its own bones, loot and Slayer task |
| Combat spells | strike/bolt (L1–35) | + blast 41–59, wave 65–83, surge 87–99, six combo "bursts" (24–58) and "barrages" (62–92) |
| Staffs | 4 elemental | + battle/arch/storm/star staffs per element (L20/45/70/90) and 6 combo staffs |
| Runes | air water earth fire cosmic | + **combo runes**: mist (air+water, L20), dust (air+earth, 30), mud (water+earth, 40), smoke (air+fire, 50), steam (water+fire, 60), lava (earth+fire, 70) |
| Crops | 5 (L1–22) | + 9 crops, L30 … L94 |

## Combo runes
Carry one rune of the *other* element, right-click an altar of either element and pick "Make … runes".
Each essence uses one partner rune. You get a bonus rune for every 22 Runecrafting levels (normal runes: every 11).
The Mage sells and stores the new runes and staffs. Fergus sells the new seeds. Brokk and the woodcutter buy and store the new tools, ores and logs.

## How it was made
`12-Tools_and_Automation/gen_content_0_19.py` writes the new rows into `06-Game_Data/*.json`. It is safe to run again (it removes its own rows first). Art tables for the client live in `02-Game_Client/web-prototype/content.js`.

## Not included
Mage robes (cloth armour), new fish/cooking tiers, new hide types from monsters (new hide armour uses ordinary hide plus a metal bar).
