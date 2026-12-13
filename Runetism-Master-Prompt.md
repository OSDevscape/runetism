# RUNETISM — MASTER PROMPT (current state of the game)

Paste this at the start of a new chat so Claude knows exactly what Runetism is today. It describes only the game as it is now (build 0.94.1). Where something is unverified it says so under "Known limits".

---

## 1. WHAT THIS IS

**Runetism** is an original, Old-School-RuneScape-inspired 3D browser MMORPG made by **OSDevscape Games** (one developer, "OSMays") to play with his **8-year-old son**. A web prototype (Node.js server + three.js client) is the real, playable game today. A companion **Hiscores website / Android app** (Capacitor) shows player stats, a wiki, maps, trading cards and an admin dashboard. The long-term plan on paper (Unreal Engine 5, ASP.NET Core, PostgreSQL, Steam) is parked; everything below is the prototype.

The game was formerly called Tessarune. The town is **Hollowmere**. The studio name is OSDevscape Games.

### Non-negotiable design rules
- **Young-reader rule:** all in-game text stays easy: **max 18 words per page, max 14 words per sentence, words of 9 letters or fewer** (existing proper nouns such as Hollowmere, Barrowmoor, Sunmeadow, Zephyr are exempt). A test lints quest text against this. NPC dialog and guides are short, simple and read-aloud capable.
- **Server-authoritative:** the server owns every rule (requirements, damage, drops, prices, quests). The client only shows and sends intents.
- **Data-driven:** content lives in `06-Game_Data/*.json` and generator scripts; most new content needs no engine change.
- OSRS-flavoured, but original names, art and lore. No audio yet.

---

## 2. REPOSITORY LAYOUT (`OSDevscape-MMORPG/`)

| Folder | Contents |
|---|---|
| `00-Project_Management` | `STATUS.md` (per-build log), `BACKLOG.md`, `RISKS_AND_OPEN_QUESTIONS.md` |
| `01-Documentation` | GDD, TDD, ADRs, `ADMIN.md`, `PLUGINS.md`, `SUPABASE_SETUP.md`, `PUSH_SETUP.md`, `FEATURES_*.md` |
| `02-Game_Client/web-prototype` | three.js client: `client.js` (main), `art.js` (the game's own drawn art and pixel icons, the fallback), `gltf_art.js` (loads the 3D `.glb` art from `art/`; the client imports this, which wraps `art.js`), `flair.js`/`flair3d.js` (armour emblems), `monster_models.js` (99 body plans), `skillicons.js`, `rankicons.js`, `bestiary.js`, `content.js`, `skillbox.js`, `tcg_ui.js`+`tcg.css`, `plugins.js`, `plugins_builtin.js`, `plugin_quests.js`, `plugin_tcg.js`, `plugin_competition.js`, `plugin_infobox.js`, `plugin_snapboxes.js`, `plugin_discord.js`, `admin_actions.js`, `index.html` |
| `03-Game_Servers/proto-server` | Node 22 ESM server. `src/`: `game.js` (core `Game`), `story.js` (story-quest mixin), `tcg_game.js` + `tcg.js` (cards), `combat.js`, `xp.js`, `inventory.js`, `world.js`, `regions.js`, `pathfind.js`, `guilds.js`, `adventurers.js`, `competition.js`, `notes.js`, `admin.js`, `admin_bridge.js`, `moderation.js`, `store.js`/`storage.js`, `sync.js`, `push.js`, `realm.js`, `logger.js`, `data.js`, `server.js`. `test/` (46 files). `saves/`, `logs/`. |
| `04-Backend`, `09-Steam…`, `11-Legal…` | placeholders for later phases |
| `05-Launcher` | Windows installer/updater/launcher (`Install-Runetism.bat`, `launcher.mjs`, `make_release.mjs`) |
| `06-Game_Data` | `config.json`, `items.json`, `monsters.json`, `regions.json`, `layers.json`, `guilds.json`, `skills.json`, `recipes.json`, `spells.json`, `resources.json`, `crops.json`, `slayer.json`, `slayer_shop.json`, `guild_shop.json`, `guild_tasks.json`, `ranks.json`, `achievements.json`, `appearance.json`, `guides.json`, `lore_npcs.json` (website only) |
| `07-Infrastructure/supabase` | `schema.sql` + `migrate_v1_to_v2.sql … migrate_v12_to_v13.sql` |
| `08-Quality_Assurance` | ~75 Playwright UI tests (`*_ui_test.py`), website tests, flair sheets |
| `10-Marketing` | logos (game rune mark, Hiscores podium mark, card back) |
| `12-Tools_and_Automation` | idempotent content generators (`gen_*.py`), `lore_src/` |
| `14-Website` | Hiscores site + wiki (`www/`, `build.mjs`, `wiki_data.mjs`, Capacitor `android/` project, `serve.mjs`) |

Version is kept in sync in `proto-server/package.json`, `14-Website/package.json` and `BUILD` in `client.js` (currently **0.93.0**). Every delivered zip bumps the version.

### Run and test
- Needs Node 20+ (22 used). `cd 03-Game_Servers/proto-server && npm install && npm start` → http://localhost:8080 (`PORT`, `SAVE_DIR`, `LOG_DIR`, `ADMIN_NAMES`, `RUNETISM_NO_QUEST_GATE=1`, `FCM_SERVICE_ACCOUNT_FILE`, `PUSH_EVERY_MS`, Supabase vars in `.env`). Windows: `05-Launcher\Install-Runetism.bat`.
- Server tests: `npm test` (**244 pass**, includes a bot playthrough, persistence, fuzzing, every NPC story line played start to finish, quest text readability lint).
- UI tests: start a server with a fresh `SAVE_DIR`, then `python3 08-Quality_Assurance/<name>_ui_test.py http://localhost:PORT outdir` (admin account must be named **Bender**). Website: `cd 14-Website && node build.mjs`, then the `website_*_test.py` files.
- Zips for delivery: `Runetism-m1-vX.Y.Z.zip`, excluding `node_modules`, `google-services.json`, `.git`, android build dirs, `*.log`.

---

## 3. ARCHITECTURE

- **Server loop:** authoritative tick of **600 ms**. WebSocket protocol; client sends intents (move, interact, craft, etc.), server sends views/events. Autosave periodically; saves are JSON per account in `saves/` (versioned with automatic migrations). Passwords scrypt-hashed; "Remember me" uses a revocable hashed token (30 days, 5 devices).
- **Game class** (`game.js`) with mixins: `tcgMethods` (cards) and `storyMethods` (story quests). Pure shared modules (`tcg.js`, `competition.js`, `notes.js`, `xp.js`) are also copied to the website by `build.mjs`.
- **World:** 512×512 tile space. **Layer 1 Surface** is the top-left 256×256; **Layer 2 Underworld** is the 256×256 below it (rows 256–511). Guild-house interiors sit off-surface (x 320+, y 40+). Pathfinding is BFS with a shared buffer and long-path support. Monster broadcast radius per player is 52 tiles.
- **Online layer (optional):** Supabase mirrors player stats for the website (schema v13). The game works fully without it. A server-side bridge (service key) also serves the website admin dashboard and player requests (sleeve/binder changes). The server checks the database on start ("Online database check: OK/…").
- **Plugin framework (client):** reusable plugin system with icon column, dock panel, settings, overlays, Alt-drag snapping.

---

## 4. THE WORLD

### Surface (256×256)
- **Hollowmere** (hometown) is dead centre at (128,128); Marla's shop at (124,130). Four **guild houses** stand around the plaza with doors facing it.
- **Twelve regions** ring the town behind walls with gates, joined to town by roads. Each region centre is a guaranteed walkable road tile (these are the story "camp stone" spots):

| Region | Camp stone tile | Region | Camp stone tile |
|---|---|---|---|
| Sunmeadow Downs | (224,96) | Gemstone Gulch | (32,224) |
| Saltwind Coast | (224,160) | Gloomwood Depths | (160,224) |
| Emberleaf Jungle | (32,96) | Ashfall Wastes | (224,32) |
| Ironback Badlands | (160,32) | Mistmarsh | (224,224) |
| Sunscar Desert | (32,160) | Stormcrag Highlands | (32,32) |
| Barrowmoor | (96,32) | Frostpeak Tundra | (96,224) |

- Gathering is balanced across the whole surface (~600 trees, rocks, fishing spots, sand pits): level 1–30 gathering in the hometown, higher tiers the farther from town (level 95 in far corners). `GATHER_SAFE` zones have no monsters. Fishing spots sit one water tile out from the shore. Monsters have reserved start tiles; town edge is kept clear of trees.
- Ground tiles and region palettes differ per region; the world map (**M**) has Surface/Underworld tabs, shows other online players, and quest markers.

### Underworld (256×256)
- **Rune Hub** in the centre; **8 coloured rune-altar rooms** ring the map with no stairs into them (reached by portals): Air, Water, Earth, Fire, Nature, Cosmic, Chaos, Wrath. Rune gateways in the four corners and middle ring. Altars give runes and XP; combo runes (Mist, Dust, Mud, Smoke, Steam, Lava, …) are made at two-altar combinations; Zephyr's portal leads to the Rune Realm.
- **The Deep Halls:** **52 dungeon floors** (maze rooms, spiral from outside in, tougher monsters deeper, last floor holds the Hollow King). Reached by the cellar stairs; floor rosters in `layers.json`. All Deep Halls monsters double as Slayer jobs.

### Guild houses (4 houses × 3 floors = 12 rooms)
Each floor is 16×12, heavily decorated with themed props, one visible spiral staircase (walk onto it for an Up/Down pop-up), its own rug colours.
- **Gatherers' Guild:** Woodcutting (Elowen), Mining (Brokk), Fishing (Cletus).
- **Makers' Guild:** Smithing (Magnus), Cooking (Pip), Firemaking (Ember).
- **Growers' Guild:** Farming (Fergus), Fletching (Robin), Crafting (Tilda).
- **Adventurers' Guild:** Adventurers' Hall (Bram), Slayers' Lounge (Vex), Hall of Capes (Quill the cape keeper and Poppy the stylist).

---

## 5. CHARACTER, SKILLS, COMBAT

- **Level cap 99**, OSRS-style XP curve. **18 skills:** Blade, Might, Guard, Ranged, Magic, Vigor, Prayer, Mining, Woodcutting, Fishing, Smithing, Cooking, Firemaking, Farming, Slayer, Fletching, Crafting, Runecrafting. (Vigor starts at 10.) Custom pixel icon for each skill.
- **Combat:** Might = hit size for Blade and Ranged; Prayer = hit size for Magic; Guard = defence; Vigor = hit points; combat level formula includes Prayer. Melee, Ranged (bows + arrows, quivers) and Magic (staffs + runes, ~53 spells incl. combo/chaos/wrath tiers). Shooting or casting at an idle monster pulls it to you. Aggro range 4, leash 12. Projectiles are tinted by arrow metal / spell element and sized by spell tier.
- **Death:** you keep your **3 most valuable stacks**, drop the rest, and respawn in town. **Quest items are never dropped.** God mode accounts cannot die.
- **Run energy:** drains per step, regenerates faster standing still and slowly while walking; max energy scales with Might + Guard (about ×2 at 20+20, ×6 at 99+99).
- **Pack:** 28 slots. **Tools are equipped in the main hand** (pickaxe, hatchet, net, rod, harpoon, tinderbox, hammer, knife, needle, chisel, moulds, trowel, watering can) and only work while equipped. Tools are drawn in the character's hand; fishing has a real line and bobber; trees and rocks visibly wear and leave stumps/gravel.
- **Gear:** 10 metal tiers (Bronze, Iron, Steel, Cinder, Gloom, Emberite, Voidsteel, Starsteel, Dawnsteel, Aether) including **boots and gauntlets**; ranged hide sets; 10 cloth/robe tiers for magic; 9 skilling outfits (+10% XP per piece for its skill, set +50%); 19 skill capes (level-99 gate); jewellery with gem rings/amulets; an **Ammo slot** (quiver, arrow kind, or fishing bait). Every set has its own emblem/trim/crest on icons and on the 3D hero model (`flair.js`, `flair3d.js`).
- **Character creator** (hair 11 styles/20 colours, eyes, skin, shirt, pants, shoes) at account creation; Poppy changes it later.
- **Level-up celebration:** fireworks, big banner at 99, unlock pop-ups.
- **Pets:** 12 skilling pets (roll on XP gain, roughly 1 in 4,000–10,000 XP) and 30 monster pets (1 in 40 to 1 in 300 kills). One follows you; list in Skills tab; shown on website.
- **Achievements:** 198, with in-game list and Discord notices. **Bestiary** book (monster entry unlocks on first kill). **Accomplishments** tab = Achievements | Quests | Account.

### Skilling systems
- Mining (ore, gems, rune essence, **sand pits**), Woodcutting, Fishing (8 shoals; net/rod/harpoon; baits), Smithing (furnace/anvil, 368 recipes overall across skills), Cooking (dishes, burnt-out fires leave **Ash**), Firemaking (log placed, player steps aside, lights from the side; max 3 fires), Farming (up to 12 plots, 14 crops, watering), Fletching, Crafting, Runecrafting (extra runes every 11 levels), Prayer (bury 13+ kinds of bones), Slayer.
- **Craft-your-own staffs:** Woodcutting → Mining sand → Smithing molten glass → Crafting glass orbs (5 tiers) → Magic *Charge* spells (Orbs tab) → Fletching staff poles → Crafting+Magic joins pole + powered orb into 20 elemental staffs.
- **Legendary bags:** Ore sack, Gem sack, Log bag, Fish barrel (each 28 slots, only its own material; ~1 in 5,000 / 2,500 drop or 25,000,000 Gold at Bram). **Rune essence bags** (Small→Colossal, 8–28 essence; from rare Runic cloth). Bags can't be dropped, sold or nested.
- **Quivers** (Scout/Ranger/Master, save 25/40/60% of arrows; made from Ranger hide, a 1-in-40 drop from any monster). **Fishing bait** (Worm…Glow) slightly raises double-catch and "next fish up" chances.
- **Skill of the Week** competition: one skill a week (Mon 00:00 – Sun 11:59 pm **UTC**), all 18 in a seeded random order per round; XP gained that week is scored; in-game plugin + website banner/lists/past champions.

---

## 6. ITEMS, ECONOMY, DROPS

- **~740 items**, **100 monsters** (every one has a hand-built 3D model and Bestiary entry), 53 spells, 14 crops. Rarity bands by value: Common, Uncommon, Rare, Epic, Legendary.
- **Currency:** **Gold** (item `gold`). **Marks** = Adventurers' Guild coin. **Slayer Points** = Vex's currency. **Card coins** = trading-card currency (§10).
- **Shops:** Marla Quillfeather **only buys** (pays 60% of value). Specialist helpers sell their skill's goods and pay **90%**. High Alchemy pays 75% (3-tick cooldown). Marla's shop screen lists everything in your pack with amount buttons and a Sell button; shops show icon+name tiles with a detail panel. Staff prices are ×3.
- **Noted items:** any non-stackable item can be a note ("Sword (noted)") that stacks with no limit; chests have a Noted toggle with a "Take as notes" quantity pop-up.
- **Storage:** PIN-protected **storage chest** = 5 bags × 60 = 300 slots, +8 slots per gold upgrade up to 420, drag-and-drop, Deposit Equipped / Deposit All Inventory buttons, custom click amount; **Community chest** (250 slots, logged). Items stack to 9,999. **Lock to slot** (only changeable with a chest open) protects an item from deposit/sale.
- **Lootbag / Loot Tracker plugin:** per-monster kills, loot value, history (browser-stored).
- **Drop tables:** per monster, always-drops (gold, bones, hides) + a 35% table roll → category by weight (weapons, armour, jewellery, runes, gems, ores & bars, food, ammo) → item by weight; only gear near the monster's level; cheap items far more common; weapons ~1 in 190 per item, armour ~1 in 290–520. Loot under a monster appears as "Take <item>" in its right-click menu. Ranger hide drops from anything.
- **Adventurers' Guild:** Bram posts daily/weekly/monthly jobs (kill or bring items), set per player from their own levels. Jobs pay **Marks + Fame**; **50 Adventurer ranks** in 5 Progression Tiers (Initiation, Recognition, Mastery, Ascendancy, Transcendence) with 50 drawn insignia, rank rewards, streak tracking; Fame gives a hidden shop perk. **Guild shop** (paid in Marks): rations, rolled slot upgrades, charms, job-size tiers, and the legendary bags (Gold).
- **Slayer (Vex):** tasks (98 monster tasks across surface and Deep Halls), streak bonuses (every 10), cancel cost 20 points; Slayer shop: Upgrades (20 buffs/20 debuffs, 5 rarities), Rations +1..+5, Boons, Unlocks (tiers 1–4).

---

## 7. NPCs (15 characters)

Marla Quillfeather (shopkeeper, town) and 14 helpers/guild masters, each with a simple-words guide that auto-opens the first time and can be re-read ("don't show again" tick box):
Fergus the Farming Leprechaun · Cletus the Fishing Hillbilly · Brokk the Mining Dwarf · Elowen the Woodcutting Elf · Zephyr the Rune Mage (runes, staffs, Rune Realm portal) · Vex the Slayer Master · Poppy the Stylist · Quill the Cape Keeper · Bram the Guildmaster · Magnus the Master Smith · Pip the Cooking Chef · Ember the Fire Keeper · Robin the Fletching Ranger · Tilda the Crafting Seamstress.
- Helpers sell/keep their skill's items; their storage tab sorts into kinds (tools, seeds, hides, cloth, bows, arrows, staves, runes, robe sets) with Keep/Take 1/10/All.
- Full lore for every NPC (400–650 word backgrounds, personality, secrets, relationships, quest ideas) is in `lore_npcs.json` and shown on the website Wiki (never loaded by the game itself). Canon: the Sundering, the Veyrani, the Hub's eight doors, Lantern Wardens, the Ironvow Guild, Tidecallers, Concourse scribes.

---

## 8. QUESTS (59 in total)

### Engine
- Quests live in `config.json → quests`, run in order of `requires`, with **Quest points** (re-counted from finished quests on login) and completion timestamps. Kinds: `meet`, `bring` (Marla's) and `story` (multi-stage, in `src/story.js`).
- **Marla's chain** (marker above her: red ! start, blue dots in progress, green arrow finished):
  1. **Friendly Faces** — meet all 14 helpers → 500 Gold + 2 Quest points. Until done, Marla's shop and every helper shop are closed (`questGate`, off in tests / `RUNETISM_NO_QUEST_GATE=1`).
  2. **Tools of the Trade** — give 1 item each to 7 masters (logs, tin ore, bronze bar, raw shrimp, cooked shrimp, arrow shaft, mirepotato) and *show* 3 things (firemaking via Ash, Leather body to Tilda, 5 Air runes to Zephyr) → 750 Gold + 2 points.
- **Story quests (57):** each of the 14 NPCs tells a multi-part line that starts at that NPC once Tools of the Trade is done; several lines can run at once. Stage types: **talk** (to a named NPC), **find** (walk within 3 tiles of a camp-stone tile; gives a quest item), **kill** (N of given monsters), **give** (hand items in), **show** (hold an item up). Stages go in order; progress saved; NPCs send you to each other; if several lines wait on one NPC each click finishes one step. A Next/Close dialogue window shows NPC speech. The giver's own shop/window only opens when the story has nothing to say.
- **Quest items** (`quest:true`, value 0, "Quest item…"): only obtainable in their quest; cannot be dropped, sold, stored in chests/bags, alchemised, or lost on death; shown locked; removed when the quest ends; excluded from trading cards and drop tables.
- **UI:** Quest-helper plugin (dock panel + floating box with the current step and a direction/distance hint for find steps); quest list **grouped by giver** (folders with done count); one marker per running line on the minimap and world map, in that NPC's own fixed colour and 1-2 letters (14 clearly different colours set in `config.json`; also a colour dot in the quest list): a diamond for camp-stone steps, a round marker for talk / hand-in / show steps (the NPC), a square marker for kill steps (the nearest place that monster lives: one spot per region or Deep Halls floor, sent by the server). Markers route you step by step: from the surface they point to the guild house door or the Deep Halls stairs / Rune Realm portal; inside a house to the NPC, the stairs or the way out; in the Deep Halls to the stairs down/up or the rope out; in the Rune Realm to the portal back. They show on the minimap and on the Surface and Underworld world-map tabs. Website Wiki → Quests lists all 59 under NPC headings with ✔/✗ for your default hero; admin `/quest <player> done|reset [quest]` handles story quests (and clears their items).

### Brokk — The Ironvow Eleven (5 parts)
Eleven lost miners each left an iron pin at a camp stone. *The Pouch That Clinks* (2 camps, ask Bram) → *Names in the Book* (Magnus, 5 basin bandits, Emberleaf + Ironback) → *The Long Road* (Vex, 4 barrow wights, Sunscar, Barrowmoor, Frostpeak) → *What the Stone Sang* (Zephyr, singing stone in Mistmarsh, Gemstone Gulch, Gloomwood, Ashfall) → *Properly* (last pin at Stormcrag Highlands, hold the stone up for Brokk; reward Voidsteel pickaxe). Quest items: **Ironvow pin**, **Singing stone**. Gold 800/1,500/2,500/4,000/7,500.

### The other 13 lines (4 parts each; gold 700/1,400/2,400/4,200; points 3/3/4/6; difficulty Easy→Very hard; item pair = collectible + special item; reward on part 4)
| NPC | Line | Collectible / special item | Final reward |
|---|---|---|---|
| Elowen | The Leaning Oaks | Oak mark / Heartwood seed | Dawnsteel hatchet |
| Vex | The Iron Key | Lantern shard / Old iron key | Ring of Dawn |
| Fergus | Three Pots of Gold | Gold clover / Founders deed | Harvester top |
| Cletus | Past the Last Buoy | Buoy rope / Shaft lantern | Angler top |
| Poppy | The Book of Faces | Face page / Mirror shard | Amulet of Stars |
| Quill | The Blank Cape | Cape thread / Blank cape | Ring of the Void |
| Bram | The Leather Bag | Job slip / Old leather bag | Dawnsteel sword |
| Magnus | The Grey Metal | Grey sliver / Cold anvil chip | Blacksmith top |
| Pip | The Forty-Year Stew | Stew spice / Old ladle | Chef top |
| Ember | The Quiet Fire | Ember coal / First spark | Pyro top |
| Robin | The Unfired Arrow | Reed feather / Unfired arrow | Archer top |
| Tilda | The Patchwork Cloak | Cloth square / Last square | Tailor top |
| Zephyr | The Ninth Door | Cosmic scrap / Ninth key | Arch air staff |

Each line's parts: (1) ask a helper, 2 camp stones in Sunmeadow/Saltwind, hand in 2; (2) ask a helper, a mid-region camp + kill step (bandits) + a camp, hand in 2; (3) ask a helper, three far camps (Desert/Barrowmoor/Frostpeak) with a barrow-wight kill step, hand in 3; (4) find the special item in Mistmarsh (or Gloomwood for Fergus), show it to a helper, find the last camp (Stormcrag, or Ashfall for Ember), hand in, hold the special item up for the giver.

---

## 9. CLIENT UI
- **Look and layout (art kit UI layer, `ui/layout.css`, `ui/theme-hearthstone.css`, `ui/theme.css`):** a "Hearthstone" parchment look made by re-colouring the game's own CSS variables; swap the look by changing the one `@import` line in `ui/theme.css`. Readable text (nothing under 12px). **Phone layout (<= 760px wide):** minimap and orbs on top, tab bar and sheet at the bottom, chat under the top bar, every pop-up a bottom sheet. Glossy HP and RUN orbs, zone plaque, level badges, a Total level and Combat header on Skills, a "Pack n / 28" header, painted guild signboards, vector skill and tab icons.
- **Account bar** at the top of the side panel: your name, **Remake** (looks; the server still needs Poppy nearby unless `out/web_client_patch/server_relook.py` is applied), **Log out** (revokes the saved login). After Log out the login screen lists the last 6 names used in this browser (names only, never passwords) and a "+ New" button. One character per account.
- **Shop window:** Buy / Sell / Quests tabs, item-card grid, detail pane with price, "You own", total, quantity stepper (-, +, All) and Buy or Sell button; a red dot on Quests when a quest can start. **Quest window:** giver line with difficulty, length and state chips, two-column checklist, reward cards, Later / Close / Start.
- **Walking that answers at once:** the client moves the player on the first frame of a key press and stops on key release (prediction at the server's pace; the server is still the authority; if it disagrees, the client drops the prediction). Click-to-move still waits for the server tick.
- **Guild houses:** the east-door houses (Gatherers, Growers) use the model as it is; the west-door houses (Makers, Adventurers) use the same model **mirrored** (not turned around), so the off-centre door and sign sit exactly where the game's door tile and sign board are.
- **Known layout limits:** floating info boxes sit under the side panel (the panel is on top), so opening a plugin panel can slide the side panel over a box; the pack panel scrolls inside itself on windows shorter than about 930px; the old Slayer/Guild boxes can sit over a dialog.

- Login/create account, remember-me, build number shown on login and bottom-right.
- **Controls:** left-click move/interact, right-click menu, right-drag/arrow keys rotate camera, wheel zoom, WASD walk (rebindable), Enter chat, Esc cancel, M world map. Camera has collision, smoothing, persisted settings. Optional faint **tile grid** + hover square; characters face their work target. Compass button (click = face North; right-click for N/E/S/W). Minimap with other players (cyan) and quest diamonds. Chat with local clock box.
- **Side tabs (5×2 icon grid):** Pack, Gear, Skills (tiles with colour edge, level, XP bar; magic sub-tabs; pets list), Magic, Prayer, Combat/Config, Accomplishments, Admin/Mod (staff only), etc.; panels fit the window.
- **Popups** close when you click out in the world; sticky headers; shop tiles with detail panels; Bestiary book; guild windows (Jobs, Ranks, Shop); pop-up guides.
- **Plugins** (icon column far right; dock panel pushes the game left; one panel at a time; 🔌 toggles the bar): **Player Lookup**, **Loot Tracker**, **Skills XP** (right-click a skill → pin a box), **Infoboxes** (Skill box, Action timer with batch "All done in", Slayer box with Deep Halls floor, Guild jobs box — on by default), **Snapboxes** (Alt+drag free-floating boxes; add/remove; vertical/horizontal), **Quest helper**, **Skill of the Week**, **Trading cards**, **Discord Notifier** (webhook embeds for Collection log, Achievements, Pets, Levels, Loot, Death, Slayer, Quests, Adventurers' Guild; per-category settings; palette colours; thumbnails; webhook URLs stay in the browser).
- All info boxes are click-through; hold Alt to grab/move.

---

## 10. TRADING CARDS (TCG; inspired by RuneLite's OSRS TCG plugin)

- A card for every item, monster, NPC, guild (4 houses + 12 guild rooms, with sets), and pet (~880 cards), each with a **foil** (~1 in 8 per pack slot) and an **Alt Art** version. 5 rarities. 58+ sets (all swords, rings, armour slots, materials, outfits, capes, pets, monster levels, townsfolk, guilds, "All guild rooms") paying a one-time coin reward on completion. Quest items are excluded.
- **Card coins:** 1 per 25 XP gained; start with 600. **Packs** of 7 (7th never common), 8 categories (Items, Armor, Weapons, Skilling Outfits, Capes, Pets, Monsters, NPC & Guilds), 5 cover styles each.
- **Grading:** every owned variant has its own grade 0.00–100.00 and tier **S/A/B/C/D/E/F** (S 95+, A 90+, B 85+, C 80+, D 75+, E 70+, F under 70; tier odds S 5, A 15, B 25, C 25, D 15, E 10, F 5%; nothing under 40). Spares roll too; you keep the best.
- **Alt art** can be bought repeatedly (×1/×5/×10, same price each) to chase a better grade.
- **Card view:** duplicates, grade+tier, **Favorite** (a star; Favorites list in search), **Set** button (choose Normal/Foil/Alt art as the version the binder shows).
- **Binder:** sleeves (12) and binders (9, tint the collection); opens on Owned, rarest first; filters All/Owned/Not owned, Normal/Foil/Alt, category, rarity, **rank S–F**, Favorites, search, Sets.
- **Selling:** pick spare cards from a panel; **Sell Single** (1 of each picked), **Sell Bulk** (all spares of picked), **Sell All**; each asks "Are you sure?". Price = rarity, then foil/alt, then grade (S ×2 … F ×0.5). You always keep one of each.
- Admin: `tcgcoins`, `tcgpack` (free packs, offline OK) for prizes.
- Guild rugs: the rug model sits 0.03 above the floor (it is 0.06 thick itself), so feet do not sink into it.
- Guild spiral stairs: each stair stands on the lowest floor point under its ring (the floor is lumpy), and every step has a stone block under it down to the floor, so nothing hangs in the air (model and drawn fallback both).
- Website profile portrait: shows the 3D hero (worn armour, held weapon) and 3D pet (skill pets and monster pets) from `www/art/` via `www/gltf_art.js`; the drawn versions show first and are swapped when the models load. Only the 30 monsters used by monster pets are shipped on the site (about 17 MB of art in all).
- App icon: the Android launcher, round and splash PNGs and the site icons are normal files in git (not LFS), so a plain checkout builds with the real icon.
- Website: collection popup (fan-of-cards icon) on public profiles; the **⚙ cog** on your own profile (Account) lets you change owned sleeve/binder after a password check by the game server.

---

## 11. WEBSITE / ANDROID APP (`14-Website`)

- **Hiscores site** (static, Capacitor-ready, works offline for non-DB pages): Home (top players, Top adventurers, Pet collectors, Skill of the Week banner/top 3, My Friends), player page (portrait + hero model with armour flair + pet, skill tiles with colour/progress, tap tile → sheet with level ring, XP to next, % to 99, XP graph from snapshots; Equipped items with item pop-ups incl. sell prices Marla 60% / High Alchemy 75% / Guild 90%, owned counts worn/pack/storage; Adventurers' Guild rank; Pets split skilling/monster; Monsters; Accomplishments tabs Achievements|Quests; Bank card on your own profile; Follow ☆; cards icon), Compare Players, Server stats, Competition, Maps (both layers with overlays), Account (default character, alerts, push toggle).
- **Wiki:** Items (every item with stats, drops, recipes, shops, sell prices), Monsters (with drop tables), NPCs (lore), Pets, Quests (59 grouped by NPC with detail pop-ups), Competitions, Gear charts (weapons/armour by level), Trading cards guide, Item categories. Light mode "Parchment & Oxblood" and dark mode (toggle in menu).
- **Navigation:** bottom bar Home | Profile | Wiki | More (Competition, Compare, Map); burger menu Account, Server stats, Admin, Light mode. Panels slide down to close (X, outside tap, Esc, Back, pull-the-pill); they float above phone back buttons.
- **Admin Dashboard** (`#/admin`, staff only): in-game Admin panel, Console for any command, Logs, Communications (all chat/announcements), searchable "?" command list. Path: website → Supabase RPCs → game server (polls every 2 s; logs every 3 s); password checked by the server, tokens stored hashed, 5 wrong tries lock a name 10 minutes.
- **Android:** Capacitor project (APK built with Android Studio JDK 21; Gradle 1.5 GB heap), native back button, **home-screen widget** "Runetism Skills" (skill tiles, ranks, time of data, gold refresh button), **FCM push notifications** (level-ups of followed players, passed-on-leaderboard) via `src/push.js`.

---

## 12. ADMIN & MODERATION

- Roles tied to the account (`Bender` is created on the server machine; `ADMIN_NAMES` env). Roles: **admin**, **mod**, player. In-game Admin tab (target player, fields, buttons) and chat `/commands`; silver **Mod** tab; role checks hardened; every command server-side; audit log.
- **Mod:** `/help /who /inspect /goto /kick /timeout /mute /unmute`.
- **Admin:** `/ban /unban /setrole /setxp /addxp /setlevel /resetskill /setall /resetall /heal /give /take /clearinv /clearequip /god [player] [on|off]` (saved with the account; protects any account including the son's) `/addfame /resetjobs /givepet /quest /tcgcoins /tcgpack /bring /tele /spawn /announce /audit`. Most stat/item commands work on offline players.
- Logs: daily files `server-`, `chat-`, `commands-` in `proto-server/logs/` (60-day cleanup, `LOG_DIR`).

---

## 13. DATABASE (Supabase, optional, schema v13)

Tables/areas: players (skills, equipment, pets, bones, quests, inv counts, bank counts, tcg/collection, guild rank, etc.), monster stats, achievements, xp snapshots (with kills), gains/leaderboard/server_stats functions, `comp_scores` (Skill of the Week), `push_devices` (via `register_push`/`unregister_push` only), admin bridge RPCs (`admin_submit/admin_poll` etc.), player-request RPCs (`plogin`/`pset`). Row-level security; the public key sees only public players. Migrations v1→v13 in `07-Infrastructure/supabase/`; the game keeps working (with a console warning) if a migration hasn't been run.

---

## 14. WORKING AGREEMENTS (how to work with OSMays)

- He wants **clean, ready-to-use deliverables** and **short, honest summaries**; he has strong visual and technical opinions.
- **Every zip contains this master prompt** (`Runetism-Master-Prompt.md` at the repo root) and it is updated to the current state before each zip.
- Keep **all tests**, add tests for new work, update old tests when behaviour intentionally changes.
- **Bump the version** for every zip (server `package.json`, website `package.json`, `BUILD` in `client.js`), append a Build entry to `STATUS.md`, rebuild the website (`node build.mjs`), deliver `Runetism-m1-vX.Y.Z.zip` (upload limit 30 MiB per file).
- State honest caveats: what was tested (server tests, Playwright UI tests) and what was not (real Supabase, real Discord, real Firebase/phone, Android Studio build, play by a real child).
- Kid-reading rules (§1) apply to every new in-game text.

---

## 15. KNOWN LIMITS AND BACKLOG

- Not tested against a real hosted Supabase project, real Discord channel, real Firebase push, or built in Android Studio (widget/push are type-checked only). Not load-tested (2–3 clients).
- No audio. The client shows the 3D art kit (`.glb` models from `art/`) where a model exists; anything without one falls back to the game's own drawn low-poly art and pixel icons. The `art/` folder is a copy of `out/` (about 92 MB), so a delivery zip with it is too big to upload in chat. Logins are local (Supabase Auth not done); no TLS/account recovery; admin password check goes through the bridge. Pack counts/bank sync sit on the public players row (UI hides, DB does not).
- Story quests: camp-stone spots are the same 12 tiles for every line; no 3D beacon yet; a kill marker points to a spawn spot, not to a live monster; the colours are not yet used on the website wiki; story text not yet tried on a real 8-year-old; not hand-played end to end by a person.
- Numbers (prices, XP, pet odds, card odds, spell/staff stats, quest rewards) are first-pass guesses, tuned in `config.json` and data files.
- Backlog ideas: Supabase Auth logins, launcher `.env` setup screen, `client_smoke.py`, widget/FCM verification, more skill quests, hooking Skill-of-the-Week prizes to card gifts, Runetism trademark check, port to a real engine later.
