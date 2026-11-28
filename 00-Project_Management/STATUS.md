# Status — M1 vertical slice

## Verified (automated, run in this environment)
- 26 server tests: XP curve, combat math, inventory, pathfinding, world reachability, gathering, smithing chain, equipment reqs, combat/loot/respawn, aggro, death, shop, chat, 2-player visibility, malformed-input fuzz, WebSocket integration, persistence across server restart, bot playthrough of the whole loop.
- Headless Chrome client smoke test: login, 3D render, camera, click-to-move, panels, equip, chop, furnace/shop UI, chat; zero console errors.
- Two simultaneous clients seeing each other in combat (screenshots).

## M1 checklist (GDD §8)
Controllable 3D character ✅ · adjustable camera (rotate/tilt/zoom/collision/smoothing/persisted settings/rebind) ✅ · walk/run+energy ✅ · 8 skills ✅ · XP ✅ · inventory ✅ · equipment ✅ · combat ✅ · 5 monsters ✅ · mining/woodcutting/fishing/smithing ✅ · town + wilderness + dungeon ✅ · persistent characters ✅ · 2+ players ✅

## Known gaps (honest)
- Prototype tech stack, not UE5/ASP.NET/PostgreSQL (ADR-0007). Art is procedural flat-shaded low-poly (OSRS-style direction: blended hilly terrain, jointed walking characters, pixel item icons) but still placeholder-quality vs. real modelled/textured assets; no audio.
- Not yet: quests/NPC dialogue, cooking, banking, trading, marketplace, ranged/magic, guilds, launcher, Steam, admin tools, rate-limit/anti-bot beyond basics.
- Balance is first pass (see sim: fresh L1 vs boar ~48% w/o food; Warden ~17% at lvl 30 iron, no food).
- Never load-tested; tested with 2-3 clients only. Passwords are scrypt-hashed but there is no TLS/account recovery.

## Build 0.4.0 - Admin/Mod controls
Done: roles tied to account (Bender), kick/timeout/mute/ban, xp/level/item editing (online+offline), world tools, audit log, Admin tab. See 01-Documentation/ADMIN.md. 33 server tests + `08-Quality_Assurance/admin_ui_test.py` pass.
Gaps: localhost-only admin creation is not a substitute for real auth (2FA/OIDC planned); no IP bans; audit log is a local file.

## Build 0.5.0 - Storage, Cooking, Firemaking, Farming
Done: PIN storage chest with purchasable slots, community chest (250), 3 skills, iron tools/armor, fish/rod/net, 7 dishes, fires, 12-plot farming. See 01-Documentation/FEATURES_0.5.md. 45 server tests + `08-Quality_Assurance/features_ui_test.py`.
Gaps: crop yields/XP and prices are untuned guesses; no crop disease; 4-digit PIN is only as strong as the attempt limiter; community chest has no anti-grief limits beyond the audit log; farm art is placeholder.

## Build 0.6.0/0.6.1 - Tool-keeper NPCs (leprechaun, hillbilly, dwarf, elf) + Slayer Master
Done: 3 tool/seed-keeper NPCs (shop + per-player storage, stored tools auto-used), Slayer Master with tasks/points/streaks/rewards, popup-X fix. 49 server tests + `08-Quality_Assurance/npc_ui_test.py`.
Gaps: Slayer Points have only two sinks (cancel, ration); task monsters are limited by spawn counts/respawn timers; NPCs have no idle animation or dialogue tree; all prices are first guesses.

## Build 0.6.2
- Fixed: Admin "Target player" list showed `undefined` (now real online names). Chest Deposit/Withdraw amounts (1/10/100/All) now move multiple non-stackable items across slots, personal and community.
- Added: "Remember me on this computer" at login. Server stores only a SHA-256 hash of a random revocable token (30 days, max 5 devices); the password is never saved. Config tab → Log out revokes it. Kick/ban/duplicate-login disconnects disable auto-login for that tab session.
- Verified: 53 server tests pass; Playwright `08-Quality_Assurance/v062_ui_test.py` plus admin/features/npc UI tests pass.

## Build 0.7.0
- Added 5 skills (17 total): Ranged, Magic, Fletching, Crafting, Runecrafting — see `01-Documentation/FEATURES_0.7.md`.
- Verified: 63 server tests (new `skills17.test.js`, 10 tests) pass; Playwright `skills_ui_test.py` plus admin/features/npc/v062 UI tests pass.

## Build 0.7.1
- Knife icon redrawn (blade points up-right). Admin item picker grouped by category › subcategory. Ranged and Magic now sit with the other combat skills in the Skills tab and Admin skill list.

## Build 0.7.2
- Ranged and Magic moved above Vigor (Skills tab and Admin skill list).

## Build 0.8.0
- NPC guides for all 5 helpers (first-talk auto-open, re-readable, picture icons, read-aloud), simple-words NPC dialog, welcome hint. Direction: built for a young child to play with his dad; later port to Supabase + mobile APK.
- Verified: 67 server tests (new `guides.test.js` incl. a readability check) and Playwright `guide_ui_test.py` pass.

## Build 0.9.0
- Character creator after account creation (11 hair styles, 20 hair colours, 12 eyes, 14 skin, 24 shirt, 18 pants, 16 shoes) + Poppy the Stylist NPC to change it later.
- Verified: 72 server tests (new `look.test.js`), Playwright `creator_ui_test.py` and the older UI tests (updated to dismiss the creator).

## Build 0.10.0 — Level-up celebration
Fireworks on level-up (heavy show + big "99" banner at 99), flashing Skills tab/row when new things unlock, unlock popup with "show everything". Verified: 73/73 server tests; levelup_ui_test.py passes with no page errors; screenshots reviewed. Not yet run this build: the older UI suites (only client additions, no flows changed).

## Build 0.10.1 — More storable tools
Brokk also stores chisel + smith's hammer, Elowen knife + tinderbox, the Leprechaun needle (stored tools work automatically). Storage page now shows an "I can keep these for you" icon grid: gold = in your pack, green = already kept, dim = don't have. 74/74 tests; storage page checked in browser, no page errors.

## Build 0.11.0 — Tile grid + facing
Faint tile grid + hover square (Config toggle), characters face their work target. 75/75 server tests; grid_face_ui_test.py passes, screenshots reviewed. Older UI suites not re-run (additive client changes).

## Build 0.11.1 — Step off the fire
When a log catches fire the player steps off it (west first, then other free sides). 76/76 server tests (new test checks the step). Not browser-tested: the walk uses the normal move code.

## Build 0.11.2 — Log on the ground while lighting
Lighting now puts the log on the ground, the player steps west (else another free side), lights it from the side, and the fire appears on the log tile. Server: light intent has log tile + stand tile; playerView.log. 76/76 tests; light_ui_test.py passes, screenshot reviewed.

## Build 0.12.0 — The Deep Halls + Slayer shop
5 maze floors (map now 128x128), centre stairs down, stairs up + rope, 8 new monsters + warden on floor 3, all as Slayer jobs. Slayer shop: Upgrades (20 buffs/20 debuffs, 5 rarities, keep/toss), Rations +1..+5, Boons (8, per job), Unlocks (tiers 1-4 per monster). See FEATURES_0.12.md. Tests: 90 server tests (new dungeon.test.js, slayer_shop.test.js); browser: dungeon_ui_test.py, slayer_shop_ui_test.py.

## Build 0.13.0 - Plugin system (sidebar, Player Lookup, Lootbag, Skills XP)
Done: reusable client plugin framework (icons, panels, collapse/expand/widen, settings, overlays, manager with on/off), 3 plugins, real Lootbag storage with history/value/rarity/sort, server profile lookup with offline players + privacy, storage/directory seams for later Supabase. 95 server tests + browser test. See 01-Documentation/PLUGINS.md.
Gaps: quests/guilds are placeholders in profiles; achievements derived from stats; rarity derived from item value; not tested with many real players; Supabase/Android not started (seams documented).

## Build 0.13.1 - Plugin tweaks
Done: Lootbag kill tracker (per monster, loot value, hide items), Skills XP shows only skills with gains (+hide 99), merged XP line, cooking order first-item-first, staff held at the end. 97 server tests, plugins + staff browser tests, regression suites.
Gaps: kill tracker data is stored in the browser (per player, per device) until the Supabase adapter exists; loot value uses item base value.

## Build 0.13.3 - Lootbag is the tracker only
Done: removed Bag view, per-monster + all collapse, expand button resizes window to fit content. Browser test updated.

## Build 0.13.4
Done: Loot Tracker rename, Alt+drag panels (remembered), native right-click menu blocked over the game. Browser test extended.

## Build 0.13.5 - Renamed to Runetism
Game renamed from Tessarune to Runetism (title, login screen, welcome message, docs). Studio name OSDevscape Games unchanged. Trademark/name check for Runetism still open (BACKLOG).

## Build 0.14.0 - Player statistics + online database (Supabase) groundwork
Done: save v4 (monster stats kc/pb/sessions/last kill, achievement unlock times, sessions, playtime), Lookup plugin shows them, optional Supabase mirror (src/sync.js, schema.sql with RLS + gains/leaderboard functions, SUPABASE_SETUP.md). 100 server tests incl. mocked-HTTP sync tests.
Gaps: not tested against a hosted Supabase project (no network here), but the schema was run on real PostgreSQL 16; logins still local (Supabase Auth not done); public profile website not built.

## Build 0.14.1
Fixed schema.sql: player_gains failed in Supabase ("column gained does not exist"). Now verified on real PostgreSQL 16: re-runnable, sync rows insert, anon sees only public players, characters private, gains/leaderboard work.

## Build 0.15.0
Done: Config/Admin icons by the minimap, staff + bow grips, pickaxe/hatchet/net/rod/tinderbox held while used. 103 server tests, icons_tools_ui_test, hold_preview renders.
Gaps: hammer/knife/needle/chisel/trowel are not shown in hand yet; fishing rod spot has no rod-specific pose; art is simple boxes.

## Build 0.15.1
Done: hammer, knife, needle, chisel (and ring/amulet moulds) are held while crafting. 104 server tests. Gaps: trowel/watering can not shown yet; small tools are simple boxes.

## 0.15.2
- Trowel shows in hand when planting, watering can when watering.
- Pickaxe and hatchet heads rotated a quarter turn (vertical).

## Website (14-Website, renumbered from 04 to avoid clashing with 04-Backend)
- Static Hiscores site (home, player page with portrait, search), Capacitor-ready (`capacitor.config.json`, `www/`). See 14-Website/README.md.
- Game client already remembers last character and auto-logs in.

## 0.16.1
- Website: Play button removed; native Android back button (Capacitor App plugin). Versions aligned: server, client BUILD, website all 0.16.1. Client sets document.title = Runetism.

## 0.17.0
- New NPC Zephyr the Rune Mage (by the altars, x34 y13): sells staffs + air/water/earth/fire runes; stores rune essence, staffs, all runes. Has the Runecrafting and Cosmic runes & enchanting guides.
- Brokk: Runecrafting guide replaced by "Mining Rune Essence"; sells hammer + chisel. Elowen sells knife, tinderbox, bronze arrows, thornwood shortbow. Leprechaun sells needle + both moulds (stores them as tools).
- Marla's store is now empty (she still buys items).

## 0.17.1
- Logos: 10-Marketing/logo (game rune mark, Hiscores podium mark, lockups, 1024 app icons). Used on game login + favicon, website header + favicon, Capacitor resources/icon.png.

## 0.17.2
- Packaging: logo in root README; Hiscores table text columns left-aligned.

## 0.17.3
- Android launcher icons + splash shipped pre-made in 14-Website/android/app/src/main/res (overwrites Capacitor defaults when unzipped over the project).

## 0.17.4
- 14-Website/android is now a COMPLETE Capacitor Android project (0.17.3 shipped only the icon folder, which broke Gradle). Icons/splash installed, Gradle copies www/ on every build, app name "Runetism Hiscores". Not built here (no Android SDK/Gradle download in the sandbox).

## 0.18.0
- Might = hit size for Blade AND Ranged. New skill Prayer (bury bones; 13 bone kinds, one per monster, different XP) = hit size for Magic. Combat level formula updated.
- DB schema v2 (player_bones, players.bones_buried) + migrate_v1_to_v2.sql; sync + website updated. See 01-Documentation/FEATURES_0.18.md.

## 0.18.1
- schema.sql / migrate_v1_to_v2.sql: replaced "add column if not exists" (Supabase editor parser rejects it) with a DO block. Re-verified on PostgreSQL 16.


## 0.19.0 – Fill the gaps
- 8 new metal tiers, 5 trees, 5 gems, 9 crops, 23 monsters (floors 6–8), 29 spells, 20 staffs, 6 combo runes (new altar `combo` message), +260 items.
- Generator: `12-Tools_and_Automation/gen_content_0_19.py`; art: `content.js`. Tests: `content019.test.js` (114 pass); UI: `content019_ui_test.py`.
- No schema change (skills/monsters/items are data-driven). Website needs `content.js` (build.mjs copies it).

## 0.20.0 – Robes, big fish, cooking, hides
- +98 items, 71 recipes, 8 fishing shoals (harpoon tool), 8 hide types, 10 cloth tiers, 50 robe pieces, 13 dishes. No schema change.
- Generator `gen_content_0_20.py` (calls 0.19 first); tests `content020.test.js` (117 pass).

## 0.21.0 – Skill capes + skilling pets
- 19 capes (`back` slot, level-99 gate on buy and equip), Quill the Cape Keeper, 12 pets (rolled in `addXp` from a separate RNG stream), Skills-tab pet list, follower models, admin `givepet`. 119 tests pass.

## 0.22.0 – Big map
- Map 128→256; 10 new regions (`regions.json`, `src/regions.js`), new ground tiles, world-map overlay (M), per-player monster broadcast radius 52, long-path BFS. 121 tests pass; `regions_ui_test.py` tours all regions. 3 cells left empty.

## 0.22.1 – Website player page
- Removed the Bones buried card; Equipped items, Monsters and Achievements are collapsible; new Equipped items card (click an item for its stat bonuses, capes and jewelry included); active pet drawn beside the portrait (sent inside the `equip` json, so no schema change; build.mjs writes `data/pets.json`).

## 0.23.0 – More achievements
- 198 achievements, in-game list, admin-level bug fixed (admin edits now trigger the check). Region visits saved per player. 127 tests pass.

## 0.23.1 – Pet leaderboard (schema v3)
- players.pets + players.pet_count (run 07-Infrastructure/supabase/migrate_v2_to_v3.sql); website home "Pet collectors" top 10; player page lists all pets. Old databases keep syncing without the columns (one warning). 128 tests pass.

## 0.23.2 – Uncluttered town
- Trees no longer grow against the town edge (wild trees now x3–17 west of town), wolf/boar/reed-hopper starts moved away from town, monster start tiles are reserved so nothing grows on them. 128 tests pass.

## 0.24.0 – Installer / updater / launcher
- 05-Launcher: launcher.mjs (zero-dependency engine + local window), install.ps1/Install-Runetism.bat, Runetism.vbs, Uninstall, make_release.mjs; server.js accepts an IPC shutdown. 7 launcher tests + 128 server tests pass. Windows scripts not run in the Linux sandbox.

## 0.26.0 – two layers (surface + Underworld)
- Hometown moved to the middle of a full 256x256 surface; twelve regions; gathering spots balanced over the whole surface, better the farther out.
- Underworld layer: Rune Realm, rune gateways (4 corners + middle ring), 60 Deep Halls rooms (54 mazes), 35 new monsters + slayer jobs.
- World map tabs, website Maps page, old saves wake in new town. See 01-Documentation/FEATURES_0.26.md.

## 0.25.0 – Rune Realm, nature rune, alchemy
- Hometown limited to level 1-30 gathering, higher tiers by distance; GATHER_SAFE monster-free zones; Rune Realm portal hub with 6 themed altar rooms (altars moved off surface); Nature rune + High Alchemy; login text. 133 tests pass.

## Build 0.27.0 - Chaos & Wrath runes, Underworld redesign
Done: Chaos (mid) and Wrath (high) runes/altars/staffs/7 spells; Underworld centre is only the Rune Hub, 8 coloured altar rooms ring the map with no stairs into them, dungeon is 52 floors; map recoloured with the rune palette (game + website). See 01-Documentation/FEATURES_0.27.md. 137 server tests; layers UI tour updated.
Gaps: spell/staff numbers are first guesses; not hand-played; old saves standing inside the old gateway rooms are moved to town if the tile is no longer walkable.

## Build 0.27.1
Fixed: `14-Website/build.mjs` failed on Windows (absolute path passed to `import()`); now uses `pathToFileURL`. Thanks to OSMays for the fix.

## Build 0.28.0 - Website Wiki
Done: **Wiki** button next to Maps; every item (559) and monster (71) has a page with picture, description, stat block, drops/sources/recipes/shops/spawn zones/slayer/prayer info (data/wiki.json built from the real game data by `14-Website/wiki_data.mjs`). All collapsible sections on the website are collapsed by default. Test: `08-Quality_Assurance/website_wiki_test.py`.
Gaps: monster pictures are drawn in the browser with WebGL (blank if WebGL is unavailable); NPC shops are listed per item, not as their own pages.

## Build 0.29.0 - Icon tabs, Bestiary, Journal
Done: 5×2 custom-icon tab grid (Config/Admin moved into it), Bestiary book pop-up with ? entries for undiscovered monsters, Journal (achievements + account info). See 01-Documentation/FEATURES_0.29.md. New test `08-Quality_Assurance/bestiary_ui_test.py`; icons/achievements tests updated.
Gaps: no Quests yet (placeholder text only); bestiary strengths/weaknesses are comparisons with similar-level monsters (no elemental system); not hand-played.

## Build 0.30.0 - Wiki: NPCs
Done: Wiki tab **NPCs** (9 characters: Zephyr, Vex, Brokk, Elowen, Fergus, Cletus, Poppy, Quill, Marla) with portrait, at-a-glance block, a 400-650 word background, personality/goals/fears, secrets, relationships, 3 quest-line ideas each, and what they sell/buy/teach. Lore is source text in `12-Tools_and_Automation/lore_src/` -> `gen_lore_0_30.py` -> `06-Game_Data/lore_npcs.json` (website only; the game never loads it). Lore is canon-in-progress and ties together: the Sundering, Veyrani, the Hub's eight doors, Lantern Wardens, Ironvow Guild, Tidecallers, Concourse scribes.
Gaps: lore not yet used in-game (NPC dialogue must stay at the easy-reading level for the kids); the Marla/Quill/Hub storylines are ideas, not implemented quests.

## Build 0.30.1
Fixed: Android build ran out of memory in D8 dex merge (`mergeExtDexDebug`) — Gradle heap raised from 1.5 GB to 4 GB in `14-Website/android/gradle.properties`. Not built here (no Android SDK in this environment).

## Build 0.31.0
Done: side panels fit the window (scroll inside); Skills 2-col, Magic sub-tabs, Journal filter; silver Mod tab/panel (mod-only commands, server denies the rest). Test: mod_panel_ui_test.py. 137 server tests pass.
Gaps: not hand-played; Android/installer/Supabase unverified.

## Build 0.32.0
Done: chests support drag and drop (pack<->chest, inside chest, items stay in the dropped slot; new server msg chestSwap + optional `to` on chestMove). NPC guide pop-up has a "Don't pop this guide up again" tick box (saved per account in the browser; guide stays reachable via the NPC). Tests: 138 server, chest_dnd_ui_test.py.
Gaps: guide_ui_test/features_ui_test use pre-0.26 coordinates and fail (test data only, not the game).

## Build 0.33.0
Done: Skills tab has a collapsible Pets button (Skilling / Monsters[placeholder]); Magic tab Stop Casting sits right under Attack/Enchant/Alchemy; all items stack to 9,999 per slot in personal + community chests (gear included; withdrawing needs one free pack slot per non-stackable item). Tests: 139 server, pets_magic_ui_test.py, chest_dnd_ui_test.py.

## Build 0.34.0
Done: Website Wiki has a Pets tab (Skilling: 12 pets with picture, skill, drop chance; Monsters: placeholder). Test: website_wiki_test.py (12 pets, tabs).
Gaps: pet pictures use the in-game pet art; not eyeballed beyond the test.

## Build 0.35.0
Done: 24 monster pets (not every monster; odds 1 in 40 to 1 in 300 kills, weaker = easier); skilling pet odds cut from 1 in 45,000 XP to 1 in 4,000-10,000 XP (varied per skill); Skills tab Monsters sub-tab and Wiki Pets > Monsters list; pet guide text updated. 140 server tests; pets UI + wiki tests pass.
Gaps: monster pets are drawn as shrunken copies of the monster (not hand-made art); odds are my first guess, tune in 06-Game_Data/config.json (pets.defs[].xp, pets.monsterDefs[].chance).

## v0.36.0 — Guild houses, skill icons, Adventurers' Guild
- Storage chest stays unlocked for the session after one PIN entry; locks again at log out.
- The 4 town houses are now guilds (doors face the plaza), each with Upstairs / Ground / Basement floors joined by spiral stairs. 3 houses (9 floors) hold the skilling guilds and their NPCs; the 4th is the Adventurers' Guild.
- 20 custom skill icons (Skills tab, guild signs, website profile/wiki).
- Adventurers' Guild: Bram posts daily/weekly/monthly jobs (kill or bring items). Jobs earn Fame; Fame gives a hidden shop perk (cheaper buying, better selling; alchemy unaffected).
- Welcome text updated; Bram lore added to wiki. 145 server tests pass. Not hand-played; guide_ui_test and features_ui_test remain stale.

## v0.37.0 — Gold & Marks, Guild shop
- The old coin "Marks" is now **Gold** (item id `gold`). Old saves and the community chest convert automatically (save ver 5).
- New Adventurers' Guild coin **Marks** (blue token), paid for guild jobs along with Fame (ARxp). Not sellable, not alchemisable.
- Guild shop at Bram (mirror of the Slayer shop, recolored blue and reflavored, paid in Marks): Shop (Guild ration), Upgrades (rolled slot perks, incl. +Marks/+Fame from jobs), Rations (+1..+5), Charms (all-monster perks until the daily reset), Tiers (bigger daily/weekly/monthly jobs).
- Data: `06-Game_Data/guild_shop.json` (generated by `gen_guildshop_0_37.py`). New test `guild_shop_ui_test.py`; 146 server tests pass. `npc_ui_test`, `guide_ui_test`, `features_ui_test` remain stale.

## v0.38.0 — Guild rooms, ranks, level-fair jobs
- Guild floors are half size (16×12), heavily decorated (bookshelves, tables, racks, plants, statues, rugs, themed piles). ONE visible spiral staircase per floor; walking to it opens an Up / Down pop-up.
- 50 Adventurer ranks (= Fame level) in 5 Progression Tiers (Initiation, Recognition, Mastery, Ascendancy, Transcendence), with 50 military-style insignia drawn in code (`rankicons.js`). Rewards per rank (Marks, guild rations), tier badges and bonus Fame at tier ends (`ranks.json`, `gen_ranks_0_38.py`).
- Rank shown in: Journal > Account, guild window (new Ranks tab), Player Lookup plugin, website home (Top adventurers), website player page (Adventurers' Guild + Pets sections).
- Streaks (daily/weekly/monthly) and completed-job counts are tracked and synced. Database: run `07-Infrastructure/supabase/migrate_v3_to_v4.sql` (the server still works without it).
- Guild jobs are fixed per player when each period starts, from their skill / combat levels (never a monster or material they cannot handle). Slayer already used combat level.
- Bram's guide explains the five tiers. 149 server tests pass; new `guild_rooms_ui_test`, `website_player_test`.

## v0.38.1
- Hiscores player page: Pets and Adventurers' Guild sections are collapsible (collapsed by default); pets split into Skilling pets and Monster pets with counts.

## v0.39.0 — Discord Notifier plugin
- New plugin (off by default): sends Discord webhook messages (embeds) for Collection log, Achievements, Pets, Levels, Loot, Death, Slayer, Quests. Primary webhook URL at the top, optional webhook per category, per-category Enable / custom message / filters (e.g. Loot minimum value), and an Advanced group for the embed (colour hex, thumbnail, image, footer text+icon, author, timestamp, fields, bot name/avatar). Send-test button and send log.
- Plugin framework: new setting types text, textarea, number, group (collapsible); secret masking; settings boxes no longer rebuild while typing. New server event `slayerDone`.
- Notes: webhook URLs live only in the browser (localStorage). No collection-log screen or quests exist yet: Collection log = first time an item is seen; Quests waits for a future event. New test `discord_ui_test.py`. Not hand-played against real Discord; `npc_ui_test`, `guide_ui_test`, `features_ui_test` remain stale.

## v0.39.1
- Discord Notifier: new **Adventurers' Guild** category (daily/weekly/monthly job completed; filter by period; custom message; embed fields incl. rank). New server event `guildJob`.
- Hiscores player page: sections reordered (Skills, Equipped items, Adventurers' Guild, Pets, Monsters, Achievements). Skills are now tiles like the OSTS app (coloured top edge, icon, name, level, hiscore rank, bar toward 99). Tapping a tile opens a bottom sheet: Stats (level, total XP, rank, XP to next), Road to 99 (ring, XP to 99, progress, status, gains for the chosen period).
- Not included: OSTS's "Road to Max plan" (best method / hours / finish date) — the game has no XP-rate data for it. Rank is computed from all players' skill rows. Website build now also writes `data/xptable.json`.

## v0.40.0 — Discord colours/logo, Infoboxes, plugin bar on the far right
- Discord Notifier: default embed colours now follow the palette image (Collection log #C9A227, Achievements #9B59D0, Pets #F07820, Levels #4169E1, Loot #2E9B45, Death black, Slayer #A11212, Quests #808890, Adventurers' Guild #008B8B; #A67C3D Antique Gold kept as the general fallback). Thumbnail URL and Footer icon URL boxes removed; the Hiscore logo (`hiscore_logo.png`) is attached to the message and used for both (each can be switched off).
- New plugin Infoboxes (skill / Slayer / Adventurers' Guild floating boxes, see PLUGINS.md). New server events `gathered`, `crafted`, per-tick `me.tk`, message `guildInfo`.
- Plugin icon column moved to the far right edge, full height; game side panel shifted left 44 px.
- Tests: `infobox_ui_test.py`, `discord_ui_test.py` updated. 149 server tests pass. Not hand-played; Discord not tried against a real channel. Death colour is #000001 (pure #000000 is shown by Discord as "no colour").

## v0.40.0 (continued) — Plugin dock, Snapboxes, god-mode fix
- Plugin panels now open in a dock left of the icon column and push the whole game (3D view, side panel, chat) to the left. No more floating panels. 🔌 button under the zone name in the minimap box hides/shows the plugin bar.
- New plugin Snapboxes (hold Alt to see slots; Alt+drag a floating box into a slot; count, vertical/horizontal, corner). Guild and Slayer info boxes (and every other floating box) can be snapped or set free.
- **Admin fix**: the "God mode" button ran `/god`, which only toggled the ADMIN's own invulnerability (so the son was never protected), and it was lost on log out. Now `/god [player] [on|off]` sets it for any named account, it is saved with the account (survives log out and restart), and `killPlayer` can't kill a god. Shown as GOD in /who and /inspect. New `/addfame`, `/resetjobs`. Role checks hardened (unknown/missing role = no rank).
- Tests: `snapboxes_ui_test`, admin tests (+4: god persistence, real monster damage control, full permission sweep of every command for every role, addfame/resetjobs/offline). 153 server tests pass.

## v0.40.2 — Snapbox rework, pinned skill boxes, tidier dock
- Snapboxes are free-floating (Alt + drag the edge); add/remove boxes and a vertical/horizontal stack choice per box in the Snapboxes panel.
- Skills XP: right-click a skill -> Add to screen (box stays until log out; right-click it to remove). Overlays can now be created on the fly (`overlay` may be a function).
- Dock shows ONE plugin panel at a time; collapse/expand button removed from panel headers.
- New custom plug icon, larger, glowing, bottom-right of the minimap box (no longer covers long zone names).
- Skills XP list updates its numbers in place (right-click no longer lost to a redraw). Tests updated: `snapboxes_ui_test`, `plugins_ui_test`.

## v0.40.3
- The old "Skill box" (pinned, from Skills XP) and "Skill info box" (Infoboxes) were the same idea drawn twice: now ONE design (`skillbox.js`), used by both. A pinned skill no longer also pops up as the automatic box. Box names in the Snapboxes panel: All skills box, Current skill box, <Skill> box, Slayer box, Guild jobs box.

## v0.40.4
- Discord Notifier thumbnails: Collection log and Loot use the item picture, Levels use the skill icon (sent as `thumb.png`, scaled to 128 px). No other message has a thumbnail now; the Hiscore logo stays only as the footer icon.
- Chat: a small local-time clock sits next to the chat text box (`#chatclock`).
- Test updated: `discord_ui_test`.

## v0.40.5
- Chat clock now sits in its own small box outside (right of) the chat box.
- Skill boxes now show only **Gained**, **Per hour**, **Actions left** (the "Made", "Next action" and "Left to make" rows and their settings are gone). Tests updated: `infobox_ui_test`, `snapboxes_ui_test`, `discord_ui_test`.

## v0.40.6
- New **Action timer** box (Infoboxes): its own box with the ticks (or seconds) until the current action finishes (cooking, smithing, fletching, chopping...), plus "Left to make" for crafting. Setting to switch it on/off and to show ticks or seconds. Test updated: `infobox_ui_test`.

## v0.40.7
- Snapboxes: removing every box and adding a new one now gives box 1 (a new box takes the lowest free number instead of counting up forever).
- Discord thumbnails: Pets use a picture of the pet (drawn like the Bestiary pictures); Death, Slayer, Quests and Adventurers' Guild each have their own custom pixel icon (`n_death`, `n_slayer`, `n_quest`, `n_guild` in `skillicons.js`). The "Send test" button now looks up the real item (Dragon pickaxe, Gold bar) instead of always using logs. Achievements still have no thumbnail.
- Tests updated: `snapboxes_ui_test`, `discord_ui_test` (8 messages incl. Quests).

## v0.41.0
- **Metal boots and gauntlets**: all 10 metal tiers (Bronze to Aether) now have Gauntlets (hands) and Boots (feet). Smithed at the anvil from 1 bar each (Guard level = the helm's; smithing level 1 and 2 above the helm), defence about 60% of the helm. New pixel icons; they show on the character like the other hands/feet armour.
- **Other players on the minimap and the World map**: cyan dots (outlined) on the minimap, only for players on your floor; the World map now shows every other online player (hover a dot for the name) and refreshes while open.
- **Pop-ups**: a click out in the world closes the open pop-up windows (map, shop, crafting, chests, NPC, stairs, guild, Slayer, plot, Bestiary). Starting a craft (cooking, smithing, fletching...) closes the crafting window. The guide and "new unlocks" windows stay (they are for reading).
- **Projectiles**: arrows are tinted by their metal and arc through the air with feathers; spells are coloured by name (wind, water, earth, fire, mist, dust, mud, smoke, steam, lava, chaos, wrath) and sized by tier (strike < bolt < burst < blast < wave < barrage < surge < storm), leave a fading trail and splash on impact. (Arrows were failing to draw because of a code error; fixed.) The server's `shot` event now names the arrow or spell.
- **Pulling monsters**: shooting or casting at a monster that is not fighting someone up close makes it come to you.
- Tests: new `gear_pull.test.js` (4), `popups_map_ui_test.py`. 157 server tests pass.

## v0.42.0 (website + database)
- Website: **hamburger menu** (Account, Calendar placeholder, Compare Players, Map, Wiki, Server stats); **Account** page (character name = default for Compare Players, alerts, future Clans); **XP graph** per skill inside the skill pop-up (from `xp_snapshots`); **Follow** (☆ on player pages) + **My Friends** tab on the home page; **Compare Players** with skill deltas; **Server stats** page; **Alerts** (followed player level-ups, "passed on the leaderboard") checked every 5 min while open.
- Database: schema v5 (`07-Infrastructure/supabase/migrate_v4_to_v5.sql`): `xp_snapshots.kills` + `server_stats(p_since)` function (tested on a real PostgreSQL 16 with row-level security). The game server writes `kills` into snapshots and falls back (with a warning) if the column is missing.
- Android: native **home-screen widget** "Runetism Skills" + a tiny bridge so the app can tell it which character to show. Type-checked against stand-ins for the Android classes, NOT built with Android Studio.
- Not done: true background push (needs Firebase + a server job); alerts only run while the app/site is open.
- Tests: new `website_social_test.py`; `website_ui_test.py` brought up to date; sync test for kills (158 server tests).

## v0.43.0 (phone push)
- **Phone push notifications** (Firebase Cloud Messaging): the Android app registers its token + followed players + account character in the database (`push_devices`, filled only through the `register_push` / `unregister_push` functions; the public key cannot read it). A job in the game server (`src/push.js`, no new packages) checks every 5 minutes and sends "X reached level N Skill!" and "Y passed you on the leaderboard (you are now #N)!". First look only remembers (no flood); dead tokens are forgotten; off unless `FCM_SERVICE_ACCOUNT_FILE` is set.
- Account page: "Also send them as phone push notifications" (Android app only). While push is active the app stops its own polling (no duplicates).
- App: `@capacitor/push-notifications` added and synced into the Android project; `POST_NOTIFICATIONS` permission added. Setup guide: `01-Documentation/PUSH_SETUP.md`.
- Database schema v6 (`migrate_v5_to_v6.sql`), tested on PostgreSQL 16: anon can call the two functions but sees 0 rows.
- Tests: `push.test.js` (3: signed Google token, FCM sends, seeding, merging, forgetting dead phones), website test covers registration/sync/unregister with a stand-in plugin. NOT tested against real Firebase or a real phone (needs your Firebase project).

## v0.43.1 (website)
- **Bottom navigation bar**: Home, Friends, Compare, Stats, Account, pinned to the bottom (safe-area aware), current page highlighted. The hamburger menu still holds everything (adds Calendar, Map, Wiki). Test updated: `website_social_test`.

## v0.43.2 (website + Android widget)
- **Bottom bar is now Home, Friends, Profile, Account.** Stats is gone from the bar (still in the menu). Profile opens your account character's profile (or the Account page until you set a name) and lights up on your own profile.
- **Home-screen widget redesigned** to look like the profile skill tiles: 3 columns, coloured top edge, pixel icon, skill name, big level in the skill colour, rank (#n). Default size 4x3; stretch it taller to see more skills. The app now sends the skill names, colours and icons to the widget.
- NOT built in Android Studio: the widget code type-checks against stand-in classes only, so look at it on a real phone and tell me what to nudge. Website tests pass.

## v0.43.3 (Android widget)
- Widget now starts at 5x5 (stretch it as big as your launcher allows).
- Resizing no longer blanks it: redraws run one at a time, the last good skills and ranks are remembered (so a network hiccup shows them instead of "Could not load"), and the picture size is capped for the launcher. Sized from the widget's maximum height so tall widgets fill up.
- Still only type-checked against stand-in Android classes, not built in Android Studio.

## v0.43.4 (Android widget)
- Widget tiles now stretch to fill the whole widget: the rows share all the height, the icon and level scale with the tile. Resize it and the tiles regrow. Still not built in Android Studio.

## v0.43.5 (Android widget)
- The #rank on each tile is now half the size of the level number (bold, easier to read).
- Top right of the widget: the time of the data (today: "11:21 PM", older: "Nov 25 11:21 PM"; it is when the player's hiscores were last updated) and a custom gold refresh button. Tap it to look for newer data and redraw. Tapping anywhere else still opens the app.
- Not built in Android Studio; only type-checked against stand-in classes.

## v0.44.0 (game)
- **Lock an item to its pack slot**: right-click > "Lock to slot" / "Unlock slot". A small gold padlock shows on the slot. Locked items cannot be deposited (no Deposit entry, click and drag are refused with a message). The lock is saved with the character and only counts while the same item is still in that slot.
- **Deposit All Inventory** and **Deposit All Equipped items** buttons at the bottom right of both the Storage chest and the Community chest. Locked items stay in the pack. Stops with a message when the chest is full. Community deposits are written to the community log like before.
- **Run energy grows with Might and Guard** (config `run.levelsPerDouble`, 40): drain per step is divided by 1 + (Might + Guard - 2) / 40. Level 1/1 is the same as before, 20+20 runs about twice as long, 99+99 about six times. Energy also comes back faster when you stand still, and now comes back slowly while WALKING (it only came back when standing still before), so a long dungeon walk no longer leaves you stuck at zero.
- Tests: game (stamina), features (lock + deposit all, save/load), new `chest_lock_ui_test.py`. Server suite 163 pass.

## v0.45.0 (game)
- **Noted items** (like Old School RuneScape): any item that can't stack has a note, "<Name> (noted)", drawn as the item icon, smaller, on a square-ish parchment. A note stacks with NO limit in ONE pack slot, so 300 swords take one slot instead of 28+.
  - In a chest, switch the **Noted** button on, then take items out: they come out as a note. Stackable items (gold, arrows) just come out normally.
  - Put a note (or Deposit All) into a chest and it turns back into the real items inside the chest.
  - Notes are made on the fly from the item list (`src/notes.js`), so the item data files did not grow and the wiki/shop lists are untouched.
- **Chest buttons are icons now**, bottom right: Noted (blank parchment) | Deposit equipped (cuirass with an arrow leaving it) | Deposit all inventory (backpack). Hover text names them. Custom pixel icons live in `art.js` (`ui_noted`, `ui_deposit_equipped`, `ui_backpack`).
- Collection-log Discord notices ignore notes. Tests: features (notes), chest_lock_ui_test (icons, noted). Server suite 164 pass.

## v0.45.1 (game)
- **Marla's shop shows what she will buy**: every kind of item in your pack, with the price she pays each and how many you have. Each row has amount buttons (down arrow, the amount, up arrow, All) and a Sell button that shows the total. Locked slots are not offered and are never sold. Noted items sell too, priced like the real item. New server message `shopSellItem {item, qty}`; the right-click "Sell" still works.
- Tests: features (Marla sells an amount, locks, notes, distance), new `shop_sell_ui_test.py`. Server suite 165 pass.

## v0.45.2 (game)
- **Noted now asks how many.** With the Noted button on, clicking (or dragging) an item that has more than one in the chest opens a "Take as notes" pop-up: item, how many are in the chest, down/up arrows, a number box, quick 1 / 10 / 100 / All buttons, Cancel and "Take N". Nothing leaves the chest until you press Take. Single items are taken straight away. The pop-up starts on your Click amount.
- Test: `chest_lock_ui_test.py` takes exactly 2 of 4 as a note.

## v0.45.3 (game)
- **Locking only works while a chest is open.** "Lock to slot" / "Unlock slot" show in the right-click menu only with the Storage or Community chest open; the server refuses `lockSlot` otherwise (with a message). Locks you already set still protect the item (deposit, Deposit All, Marla) everywhere, you just can't change them away from a chest.

## v0.46.0 (game)
- **Fishing spots are one tile out in the water**, next to the shore tile you stand on, so you face the water when you fish. (World rule in `world.js`: each spot takes a free water tile beside a shore tile; spots on unreachable shores are dropped. Trees and rocks are laid out exactly as before, because the water placement uses its own random stream.)
- **Spots are marked clearly**: the fish you catch (its icon) floats above the ring, and the ring is tinted by the tool you need (light blue = net, green = rod, orange = harpoon). Hover still shows the shoal name.
- **The whole tile is clickable**: an invisible box covers the full square, so you no longer have to hit the thin ring.
- Tests: whole suite 166 pass; `fish_spot_ui_test.py` (screenshot check). The number of spots dropped from 126 to 125 because one sat on an island.

## v0.47.0 (game)
- **Tools are equipped like a sword.** Pickaxes, hatchets, nets, rods, harpoon, tinderbox, hammer, knife, needle, chisel, moulds, trowel and watering can all go in the main hand (click one in the pack to equip it, it swaps with your weapon). Gathering, crafting, lighting fires and farming only work with the right tool EQUIPPED; one in the pack does nothing. If it is in your pack you are told "Equip your pickaxe first. Click it in your pack." The tool you hold is drawn in your hand (existing tool models). Tooltips say "Tool · equip it to hold it in your hand".
- A tool stored with an NPC no longer works by itself: take it out and equip it. Seeds are still planted straight from a leprechaun's storage.
- Fighting with a tool in hand = bare-handed speed (fixed a speed bug for items without a speed).
- **NPC storage rearranged.** The Storage tab now sorts things into kinds (Tools: gathering / fishing / farming / crafting / fire, Seeds, Hides, Cloth, Bows, Arrows, Staves, Runes, one group per robe set). Only kinds you actually have something of are shown, each row with Keep 1 / 10 / All for your pack and Take 1 / 10 / All for what is kept. "Everything I can keep" folds out a grouped picture list.
- Guide text updated to say "click it to hold it". New tests (equipped-tool rules, message), many old tests now equip tools (`test/helpers.js`), `tools_ui_test.py`. Server suite 164 pass.
- Heads up: old characters keep their tools in the pack, so they must equip them once.

## v0.47.1 — Held tool orientation
- Hatchet turned 180° so the blade edge faces away from the player's face.
- Smithing hammer head turned 90° in the hand.

## v0.47.2 — Natural fishing
- Rod is held angled out in front; no more line pointing at the sky.
- A real line runs from the rod tip to a bobber on the water. The bobber bobs, and dunks when a fish is caught.
- Arm stays steady while fishing, with a small tug on a catch (other gathering still swings).
- New test: rod_ui_test.py.

## v0.48.0 — Chopping and mining wear
- Each swing at a tree takes a chunk out: chips fly, a notch appears, leaves fall away. When it falls it leaves a stump.
- Each swing at a rock adds cracks and chips. When it breaks it leaves a lump of gravel that cannot be mined.
- Arms no longer swing non-stop while chopping, mining or crafting: the tool is held ready and swings once per real hit.
- Server sends a `nodeHit` event for each gather attempt. New test: wear_ui_test.py.

## v0.49.0 — Guild houses
- Outside: guild houses are taller; the sign now sits above the door (no more overlap or flicker).
- Inside: the wall block in front of the way out is gone. Only the floor you stand on is drawn.
- Every floor has its own rug colours and themed decor (chop blocks, mine carts, nets and a boat, cauldrons, campfires, planters, archery targets, cloth rolls, trophies, cape stands and more).
- 5 new helpers: Magnus (Smithing), Pip (Cooking), Ember (Firemaking), Robin (Fletching), Tilda (Crafting). Their items and guide chapters moved from Brokk, Elowen, Fergus, Cletus and Zephyr.
- New test: guild_look_ui_test.py. Server tests updated for the new helpers.

## v0.50.0 — Skilling outfits
- 9 outfits (Lumberjack, Prospector, Angler, Blacksmith, Chef, Pyro, Harvester, Archer, Tailor), 5 pieces each: boots L40, legs L45, top L50, gloves L55, hat L60.
- Each worn piece adds 10% XP for its skill (`outfitPct` in items.json; set 5 pieces = +50%).
- Sold by that skill's guild helper. Prices: 800 / 1,600 / 3,200 / 6,000 / 10,000 Gold (21,600 for a set).
- Tooltip shows the bonus. Pieces use the normal armour slots (no combat stats).
- New tests: skill_outfit.test.js, outfit_ui_test.py.

## v0.51.0 — Legendary skilling bags
- Ore and gem sack (Mining), Log bag (Woodcutting), Fish barrel (Fishing). Each is a Legendary item with its own extra 28-slot pack (27 usable pack slots + 28 bag slots).
- Click the bag in your pack (or right-click > Open) to move items with the pack on the left, bag on the right. Shift moves every one. "Put everything in / Take everything out" buttons.
- When your pack is full, gathered items of that skill go into the bag so you keep working.
- Bram sells each for 25,000,000 Gold (new Bags tab). Much better: a 1 in 5,000 chance on every gather action of that skill to drop it (`skillBags` in config.json).
- One per hero per skill. Bags cannot be dropped, sold to Marla, or put inside a bag. Bag contents are saved with the hero (`bags`).
- New tests: skill_bags.test.js, bag_ui_test.py. (Server messages are `sbag*` / `skillBag` so they do not clash with the Lootbag.)

## v0.52.0 — Bags hold only their own material
- Four bags now: Ore sack (mined ore), Gem sack (new; uncut and cut gems), Log bag (logs), Fish barrel (raw fish). Each only accepts its own kind; everything else is refused and shown faded in the bag screen.
- The legendary drop follows what you gather: ore drops the Ore sack (1 in 5,000), gem rocks drop the Gem sack (1 in 2,500). Gem sack also sells at Bram for 25,000,000 Gold.
- Overflow goes into whichever bag takes the item.

## v0.53.0 — Rune essence bags
- Rare **Runic cloth** can drop each time you bind runes at an altar (Runecrafting 19+, about 1 in 25).
- Sew it at the workbench (needle equipped) into five essence bags: Small (lvl 20, holds 8), Medium (35, 12), Large (50, 17), Huge (65, 22), Colossal (80, 28). Each tier needs the previous bag plus more cloth; the old bag is used up and its essence carries over.
- Only one essence bag per hero, any tier. Cannot be dropped or sold.
- Open from the pack to fill or empty. Mined essence overflows into the bag when the pack is full; altars use bag essence too.
- Tests: `essence_bags.test.js` (4), UI `ebag_ui_test.py`.

## v0.53.1 — Sticky panel headers, tile shops
- Pop-up panel headers (title and ✕) now stay at the top while you scroll.
- Shops (Marla and every helper's shop) show only icon + name tiles. Click a tile for a detail panel: icon, level needed, description, stats and the shop price, with Buy buttons.
- UI test: `shop_tiles_ui_test.py`.

## v0.53.2 — Every shop is tiles; Skills tab matches the profile
- Guild Master rewards and Bags tab, and Slayer rewards, now use the same icon + name tiles and detail panel as the other shops. Prices show in Gold, Marks or Points.
- The in-game Skills tab uses the website profile's tiles: colored top edge, icon, name, big level, XP and a progress bar. Tap a tile as before.
- UI test: `shop_tiles2_ui_test.py`.

## v0.53.3 — Skill tiles show level progress
- Skill tiles (website profile, in-game Skills tab, Android home-screen widget): the colored bar is now at the bottom and shows progress through the current level.
- Website skill pop-up: "Road to 99" heading removed; the ring and bar show progress to the next level. The panel now closes with the Android back button (and Esc) before the page goes back.
- The widget needs a rebuild of the Android app to pick this up (`SkillsWidget.java` changed; not compiled here).
