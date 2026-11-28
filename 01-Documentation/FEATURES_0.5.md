# Build 0.5.0: storage, cooking, firemaking, farming

## Storage
- **Storage Chest** (town, south plaza): one private instance per player. First open asks you to **choose a 4-digit PIN**; every later open asks for it. PIN is scrypt-hashed (never stored in plaintext); 3 wrong tries lock the chest for 60 s (the lockout survives relogging). Walking away closes it. Forgotten PIN: an admin runs `/resetpin <player>`.
- Starts at 40 slots. Each upgrade adds 8 slots and costs more than the last (500, 750, 1000 ... Marks) up to 160 slots. Marks are paid from your pack.
- **Community Chest** (next to it): 250 slots, shared by everyone, no PIN, no upgrades. Every deposit/withdrawal is logged to `saves/community.log` (admins: `/commlog`).
- Tunable in `06-Game_Data/config.json` -> `storage`.

## New skills
Cooking, Firemaking, Farming (trained like the others; admin level/xp commands cover them automatically).

## Tools and gear
- Start kit now includes a **tinderbox** (with pickaxe, hatchet, small net, hammer).
- Iron pickaxe / hatchet (tier 2: higher success rate), iron dagger, greaves, shield (smith them at the anvil from iron bars). Fine-mesh net (tier 2) and **fishing rod** are sold by Marla.
- New fish: sardine (net, 5), trout (rod, 15), pike (rod, 30). Boars drop raw boar meat.

## Firemaking and cooking
- Right-click logs -> **Light** (or click them). Fires burn 72 s (Thornwood) / 132 s (Greyoak), max 3 per player; click a fire or the Cooking Range to cook.
- Grilled food can burn (chance falls with Cooking level). **7 dishes**, healing 6 / 8 / 10 / 15 / 18 / 24 / 30: Hearth loaf, Mirepotato mash, Fish soup, Boar meat sammich, Trout & onion plate, Pike & mint pie, Hearty warden stew. Cooked fish/boar heal 6-18.

## Farming
- 12 plots north of town; **6 are yours from the start**, the rest are bought one at a time (400, 700, 1000 ... Marks). Plots are per player.
- Trowel plants (shop), watering can speeds a crop by 25 % (shop). Crops: mirepotato, bog onion, hearthwheat, sunberry, marshmint. Seeds from Marla (x10 button). Growth uses the **wall clock**, so crops ripen while you are logged out.
- Data: `crops.json`, `recipes.json`, `items.json`.
