# 0.18 — Prayer, bones and new damage rules

**Damage now**
- **Might** sets how hard you hit with **Blade (melee) and Ranged**. Blade and Ranged levels set how often you hit.
- **Prayer** sets how hard **Magic** spells hit: spell damage x (0.6 + 0.012 x Prayer level), so level 1 = 0.61x, level 50 = 1.2x, level 99 = 1.79x. Magic level still sets accuracy and which spells you can cast.
- Combat level uses the best of Blade+Might, Ranged+Might, Magic+Prayer.
- Numbers live in `06-Game_Data/config.json` (`combat.prayerMagicBase`, `prayerMagicPerLevel`).

**Prayer skill**
- Click a bone in your pack (or right-click > Bury). One bone per game tick. Bones are not stackable.
- Every monster drops its own bone; stronger monsters drop bones worth more XP (items.json `bury`):
  Old bone 4.5 (Marsh Skitter) - Boar 7 - Gnawer 10 - Leech 12 - Bat 15 - Ashbone 20 - Spider 26 - Golem 32 - Wraith 45 - Gargoyle 55 - Ember 70 - **Warden 80 (boss)** - Void 90.
- The game counts how many of each bone you buried (save field `buried`), shown in Player Lookup, on the website and in the database.
- Vex has a new guide chapter, "Prayer and bones".

**Data / website**
- Database schema version 2: `players.bones_buried`, new `player_bones` table (run `schema.sql` again, safe).
- Hiscores site: Prayer skill, "Bones buried" stat and table on each player page.
