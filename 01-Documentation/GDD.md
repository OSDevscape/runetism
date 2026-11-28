# Game Design Document — v0.1 (Draft for approval)

## 1. Identity
- **Name:** Runetism (trademark search required before commitment — see Risks).
- **Pitch:** A persistent fantasy world where every skill feeds another. Mine it, smelt it, forge it, fight with it, cook for it, trade the surplus.
- **Pillars:** (1) Independent, incremental skill progression. (2) Tick-based tactical combat. (3) Interlocking skill economy. (4) Player-driven market. (5) Readable stylized visuals.
- **IP rule:** All names, places, creatures, quests, art and audio are original. OSRS is a gameplay reference only. No OSRS terminology is reused (e.g. "Coins" → **Marks**, "Bank" → **Vault**, "Grand Exchange" → **Concourse**).

## 2. World: Runetism
Setting: a continent broken by an ancient event called **the Sundering**, which split a once-unified arcane civilization (the Veyrani) into rival successor realms. Magic leaks from fault lines ("seams").

First region — **The Hollowmere Basin** (levels 1–30):
- **Hollowmere** — starting town on a lake shore; vault, general store, forge, kitchen, trainers.
- **Thornwick Wood** — woodcutting, small game, low-level creatures.
- **Cinderpick Hills** — copper/tin/iron mining.
- **Mirrowater Shallows** — fishing.
- **The Drowned Cellars** — first dungeon beneath old Veyrani ruins.

Later regions (design only, not in first milestone): Saltglass Coast, Ashen Reach (desert), Greywell Fen (swamp), Stormspine Peaks, Veyrani Deepworks (endgame).

Factions (initial): **Lantern Wardens** (guards/explorers), **Ironvow Guild** (smiths/miners), **Tidecallers** (fishers/alchemists).

## 3. Skills (initial 24 → first milestone ships 8)
Terminology avoids OSRS-protected naming where practical; mechanics are our own.

| Group | Skills |
|---|---|
| Combat | Blade (melee accuracy), Might (melee damage), Guard (defence), Vigor (HP), Marksmanship (ranged), Arcana (magic), Devotion (prayer-equivalent) |
| Gathering | Mining, Woodcutting, Fishing, Trapping, Herbalism |
| Production | Smithing, Crafting, Cooking, Alchemy, Fletching, Building |
| Utility | Agility, Pilfering, Farming, Survival, Pathfinding (exploration) |

**First milestone (8 skills):** Blade, Might, Guard, Vigor, Mining, Woodcutting, Fishing, Smithing. (Cooking is the first post-milestone addition since food is needed for survivable combat; flagged in backlog.)

### XP curve
Level cap 99 (configurable per skill). Curve is data-driven; default formula (original parameters, tunable):
`xp(L) = floor( sum_{n=1}^{L-1} floor( a·n + b·r^(n/c) ) / d )` with defaults a=1, b=300, r=2, c=7, d=4 — i.e. exponential late curve with gentle early levels. Final constants set by simulation in tool `12-Tools_and_Automation/xp-sim` (backlog P2-03). Overall level = sum of skill levels; total XP tracked.

## 4. Combat (summary — detailed formulas in TDD §6)
- **Tick:** 600 ms default, config `combat.tickMs`.
- **Styles:** Melee (Slash/Stab/Crush), Ranged, Magic; stances modify XP split and bonuses.
- **Weapon speed** in ticks (dagger 4, sword 5, great weapon 7, etc.).
- **Hit resolution:** accuracy roll vs. defence roll from levels + equipment bonuses → hit chance; damage uniform 0..maxHit.
- **Aggression, retreat, death:** death drops items except 3 protected (configurable); recovery at a respawn shrine with a reclaim window.
- Elemental/status interactions: data-driven (e.g. Wet + Shock amplifies).

## 5. Items & equipment
11 slots as specified. Tiers: Copper → Iron → Steel → Bronzewrought → Mithril-equivalent **Veyrite** → higher (post-milestone). Items are data definitions (`06-Game_Data/items/*.json`) with requirement levels, bonuses, tradeability, stack rules. Item instances are server-created only.

## 6. Economy
Currency: **Marks**. Sinks: shop buy prices, vault fees (none initially), market tax (default 2%), repair-free design (no degradation initially), death costs. Marketplace "Concourse": asynchronous buy/sell offers, price history (post Phase 5).

## 7. Interface
Classic side-panel layout: Skills, Inventory (28 slots default, configurable), Equipment, Combat, Quests, Social, Settings; minimap; chat. Scalable, rebindable keys. Accessibility: colorblind-safe palettes, text scaling, subtitle options.

## 8. First Playable Milestone ("M1") scope — fixed
Controllable 3D character · adjustable camera · walk/run · 8 skills · XP · inventory · equipment · basic combat · 3–5 monsters · mining/woodcutting/fishing/smithing · Hollowmere + surrounding wilderness · persistent characters · 2+ simultaneous players.

M1 monsters: **Marsh Skitter** (L2), **Thornhide Boar** (L6), **Cellar Gnawer** (L10), **Ashbone Walker** (L18), **Hollow Warden** (mini-boss, L30).

M1 loop: mine ore → smelt bars → smith weapon → equip → kill monsters → loot → sell/stash → level up.

## 9. Out of scope until M1 verified
Other regions, remaining skills, marketplace, guilds, Steam, launcher polish, final art/audio.
