# Runetism Hiscores website

A static, read-only "Wise Old Man" style site. It reads the public tables your game server already syncs to Supabase.

## What it shows
- Home: top players, biggest XP gains (day / week / month, any skill), recently seen
- Player page: character portrait redrawn from saved look + gear, combat, total level, XP, play time, skills (with XP gained), monsters (kills, best kill), achievements with dates
- Search by name. Players who turned "Let others see my profile" off never appear (Supabase row security enforces it).

## New in 0.42
- **Hamburger menu** (top right) holds every page: Account, Calendar (placeholder, "Competitions will be here"), Compare Players, Map, Wiki, Server stats.
- **Account**: set your character name (stored on this device). It is the default player for Compare Players and for alerts, and will be used for Clans.
- **XP over time**: tap a skill on a player page; the pop-up has a graph from the hourly `xp_snapshots` (24h / 7 days / 30 days / All).
- **Follow**: press ☆ Follow on a player page. **My Friends** (tab on the home page) shows each followed player's online status and XP gained.
- **Compare Players**: two players side by side, with level and XP differences for every skill.
- **Server stats**: total players, online now, total XP, kills per day, most-trained skill. Needs the database update `07-Infrastructure/supabase/migrate_v4_to_v5.sql` (adds kills to snapshots and the `server_stats` function); without it the page still shows totals.
- **Alerts** (Account page): a notification when a followed player levels up or someone passes you on the total-XP leaderboard. The site/app checks every 5 minutes while it is open. It uses the phone's notifications if the app has the Capacitor *Local Notifications* plugin (`npm i @capacitor/local-notifications`, then `npx cap sync`), otherwise the browser's notifications, and always lists them on the Account page. **Phone push when the app is closed** is built too (Firebase Cloud Messaging + a job in the game server): follow `01-Documentation/PUSH_SETUP.md` once to turn it on.
- **Android home-screen widget** "Runetism Skills" (5x5 by default, resizable): your skills as tiles like the website profile (colour edge, pixel icon, name, level, rank). Make it taller to see more skills. Refreshed about every 30 minutes and when you save your name. Press and hold the home screen > Widgets > Runetism Skills. Files: `android/app/src/main/java/com/osdevscape/runetism/{SkillsWidget,WidgetBridge,MainActivity}.java`, `res/layout/widget_skills.xml`, `res/xml/skills_widget_info.xml`.

## Set up
1. `cd 14-Website`
2. `npm run build` (copies art code + game data into `www/`, creates `www/config.js`)
3. Edit `www/config.js`: paste your Supabase **anon / public** key (Supabase > Project Settings > API Keys > `anon`). NEVER the service_role key here.
4. `npm run serve` and open http://localhost:8090
Put the `www/` folder on any static host (GitHub Pages, Netlify, Cloudflare Pages) to make it public.

## Android APK (project is included, ready to build)
The finished Android project is in `14-Website/android/` (Capacitor already added; icons + splash already installed; back button wired up).
1. Put your Supabase **anon** key in `www/config.js` (once).
2. Open the `android` folder in Android Studio and wait for Gradle to finish.
3. Build > Build Bundle(s) / APK(s) > Build APK(s).
Every build copies `www/` into the app automatically, so there is nothing to sync and no commands to run. (`node_modules/@capacitor` is included because the Android project points at it; do not delete it.)

Android back button: handled in app.js via the Capacitor App plugin (`npm i @capacitor/app`, then `npx cap sync`). Back goes through pages and exits only from home.

Tests: `python3 08-Quality_Assurance/website_ui_test.py /tmp/out` (mocks Supabase).

## Logo / app icon
`10-Marketing/logo/` holds the SVG + PNG logos (re-render with `python3 render.py`). `npm run build` copies the Hiscores mark into `www/` and the 1024 px icon to `resources/icon.png`. After adding Android: `npm i -D @capacitor/assets && npx capacitor-assets generate --android` makes all the launcher icon sizes.


## If the APK build runs out of memory
`java.lang.OutOfMemoryError` in `mergeExtDexDebug` (D8) means Gradle's memory limit was too small. `android/gradle.properties` now allows 4 GB (`-Xmx4096m`). If your PC has under 8 GB free RAM, lower it to `-Xmx3072m`. After changing it, stop the old Gradle process once (`android\gradlew --stop`, or File > Invalidate Caches / Restart in Android Studio) and build again.
