# Setting up the Runetism online database (Supabase) — step by step

**What this does.** Your game keeps working from its normal save files. Once this is set up, the server *also* copies every player's profile (skills, kills, achievements, look, XP history) to Supabase. That copy is what a "Runetism Wise Old Man" website will read, and later it is what lets the phone app and PC share one character.

**What you need:** your Supabase project (already made) and about 10 minutes. Nothing here changes how the game is played.

## 1. Create the tables
1. Open your project at supabase.com → left menu **SQL Editor** → **New query**.
2. Open `07-Infrastructure/supabase/schema.sql` from this folder, copy ALL of it, paste it in, click **Run**. You should see "Success. No rows returned". (It is safe to run again later, e.g. after an update.)
3. Left menu **Table Editor**: you should now see `players`, `player_skills`, `player_monsters`, `player_achievements`, `xp_snapshots`, `characters`.

## 2. Get your two secrets
Supabase → **Project Settings** (gear) → **API** (or "API Keys"):
* **Project URL** — looks like `https://abcdxyz.supabase.co`.
* **service_role key** (a long secret). This is the *server's* key. It can read and write everything.
  * ⚠ Never put it in the game client, a website, a chat, or a zip file. If it leaks, press "Reset" for it on the same page.
* The **anon / public key** is the safe one. A website will use that later. The game server does not need it.

## 3. Tell the server (Windows)
1. In `03-Game_Servers/proto-server` copy `.env.example` to a new file named `.env` (Windows may hide the ending; make sure it is just `.env`).
2. Open `.env` in Notepad, replace the two placeholder values with your URL and service_role key. Save.
3. Start the game with **`npm run start:cloud`** (instead of `npm start`). The first lines should say: `Online database (Supabase) sync: ON`.
   (`npm start` still works and simply does not sync.)

## 4. Check that it works
Log in, kill something, then log out. In Supabase **Table Editor → players** your character appears with its level and XP. `player_monsters` shows kill counts, `player_achievements` the unlock dates, `xp_snapshots` a first XP snapshot. If the table stays empty, look at the server window: it prints one line like `[cloud sync] players: HTTP 401 ...` (wrong key) or `HTTP 404` (schema not run). The game itself is never affected by a sync problem; it retries on the next save.

## What gets stored
| Table | Contents | Public? |
|---|---|---|
| `players` | name, online, combat, total level/XP, look, gear, slayer, playtime, sessions | yes, if "Let others see my profile" is on |
| `player_skills` | XP and level per skill | same |
| `player_monsters` | per monster: killed, kill count, personal best (fastest kill, seconds), kills in latest session, sessions, last kill | same |
| `player_achievements` | which achievements and when | same |
| `player_bones` | bones buried per kind (Prayer), with the XP each gives | same |
| `xp_snapshots` | XP at log-out and about hourly | same |
| `characters` | the whole save (pack, storage, farm, ...) | **never public** |

Passwords are NOT in the database yet: accounts and logins still live in the local `accounts.json`. Moving logins (Supabase Auth) is the step that lets the phone app log in; it is planned next, not done.

## Wise-Old-Man style queries (try them in the SQL Editor)
* XP gained in the last 7 days: `select * from player_gains('bender', now() - interval '7 days');`
* Top 10 Blade gainers today: `select * from top_gains('blade', now() - interval '1 day', 10);`
* Top 10 overall this month: `select * from top_gains('total', now() - interval '30 days', 10);`

## Next phase (not built yet): the public profile website
A small static page (hosted free, e.g. Cloudflare Pages / GitHub Pages / Supabase) that uses the **anon** key to read these tables: player search, the character portrait redrawn from `look` + `equip` with the same `art.js` the game uses, skills, kill counts and bests, achievements with dates, XP gains (`player_gains`), leaderboards (`top_gains`). Because the data and the safety rules (row level security) are already in place, that page needs no server of its own.

## Data model notes
* The save file is now version 4: it adds `monsters`, `achievements` (id → unlock time), `sessions`, `playMs`, `created`, `total_hp`. Old saves upgrade themselves at the next login (existing achievements are backfilled with the login time).
* A *session* = one login to logout. `kc4lastsession` is the number of kills in the latest session that killed that monster.
* `pb` = fastest kill in seconds, from the player's first hit on that monster to its death (only measured when you started the fight).

## Updating an existing database to schema version 2 (game 0.18, Prayer)
You do not need to start over. In Supabase > SQL Editor, paste and run `07-Infrastructure/supabase/schema.sql` again (or the shorter `migrate_v1_to_v2.sql`). It adds `players.bones_buried` and the new `player_bones` table and keeps all your data. Do this before (or right after) you start the 0.18 server; until then the server just logs a "[cloud sync]" warning and the game is unaffected.


## Updating to schema v5 (game 0.42: kills per day + Server stats page)
Paste `07-Infrastructure/supabase/migrate_v4_to_v5.sql` into Supabase > SQL Editor > Run (safe to run again). Until you do, the game keeps syncing (without kills) and the website Server stats page shows totals only.

## Updating to schema v6 (0.43: phone push notifications)
Paste `07-Infrastructure/supabase/migrate_v5_to_v6.sql` into Supabase > SQL Editor > Run (safe to run again). Then follow `01-Documentation/PUSH_SETUP.md`.

## Admin Dashboard (build 0.84.0)

The website and Android app have an **Admin** page (menu, or `#/admin`) for game staff (admins and mods).

1. In the Supabase SQL Editor run `07-Infrastructure/supabase/migrate_v11_to_v12.sql` (new installs: `schema.sql` already has it).
2. Start the game server with `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` set. The server polls for dashboard requests every 2 seconds and uploads its logs every 3 seconds.
3. Open the website, go to Admin, and sign in with your in-game staff name and password.

Notes: the dashboard cannot use Go to / Bring / Tele / Spawn (they need a character standing in the world). Sessions last a limited time and expire by themselves. Five wrong passwords lock the name for 10 minutes. Passwords are checked by the game server and wiped from the database as soon as they are read.
