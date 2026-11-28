# Build 0.12.0 — The Deep Halls (5-floor dungeon) and the Slayer point shop

## The Deep Halls
- Replaces the old Drowned Cellars fights. The old cellar room is now the entrance hall: walk to the **Stairs down** (Vex stands by the door).
- **5 floors**, each a small maze (23x23 tiles). Each floor is a different maze; the same maze every time (fixed seed).
- **Stairs down in the centre** of every floor (the bottom floor has none). You land by the **Stairs up** of the next floor.
- **Stairs up + a rope** hang in the wall beside the arrival tile. Stairs up go one floor up (floor 1 goes outside). The **rope goes all the way out** to the entrance (floors 2-5), a quick exit.
- Monsters, 8-10 per floor, harder each floor (all aggressive):
  1. Cellar Gnawer (10), Mire Leech (12)
  2. Ashbone Walker (18), Gloom Bat (16)
  3. Crypt Spider (22), Rust Golem (26), Hollow Warden boss (30)
  4. Wraith Acolyte (34), Stone Gargoyle (38)
  5. Ember Knight (44), Void Stalker (50)
- All of them (except the Warden) are Slayer jobs.
- Tech: the map is now 128x128. Floors sit in the empty area and stairs move you between them. Maze walls are low so the camera can always see in. Monsters/labels from other floors are hidden. Zone name shows "The Deep Halls, floor N".

## Slayer point shop (Vex's window, tabs)
- **Upgrades (large sink):** roll a random upgrade for a slot (head, neck, body, legs, hands, feet, weapon, off-hand, ring). Weapon 45 pts, gear 35, jewellery 40. 30% of rolls are bad (a debuff). Rarity: Common 60%, Uncommon 25%, Rare 10%, Epic 4%, Legendary 1%. Each result can be **kept or tossed** (the old one stays if you toss). Upgrades belong to the slot, so they stay when you swap items. 20 buffs + 20 debuffs in `06-Game_Data/slayer_shop.json`; the window lists them all under "What can I get?".
- **Rations (small sink):** Slayer rations +1 to +5 (20/40/70/110/160 pts). +5 per tier healing, works on all your rations.
- **Boons (medium-small sink):** 8 perks for the **current job only** (max 3 at once, vanish when the job ends or is cancelled): extra damage, less damage taken, accuracy, faster monster respawn, more Marks, more XP, heal on kills, double loot.
- **Unlocks (medium sink):** every job monster, tiers 1-4 (+25% job size each). Cost scales with the monster's points. Bigger jobs pay a few more points (half the size gain). Tier shows as stars.
- Everything is data in `slayer_shop.json` so numbers are easy to tune.
- Vex's guide has two new chapters (the dungeon, spending points) in small words.

## Honest limits
- Numbers (costs, odds, effects) are first guesses, not balanced by play.
- Monsters on a floor you left do not move until you are near (the server still runs them).
- Upgrade effects: accuracy, damage, crit, leech, damage taken, regen, run energy, max HP, food healing, combat XP, Slayer XP, Marks, attack speed, Slayer points.
- Dungeon art for new monsters is simple procedural shapes.
- Not tested with real players on a slow connection.
