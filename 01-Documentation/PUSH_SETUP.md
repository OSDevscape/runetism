# Phone push notifications: setup (about 15 minutes, one time)

What you get: your phone buzzes (even when the app is closed) when a player you follow gains a level, or when someone passes you on the total-XP leaderboard.

How it works: the Android app gives Firebase a "token" for your phone and saves it in your Supabase database (table `push_devices`), together with who you follow. A small job inside the game server checks every 5 minutes and asks Firebase to send the notifications.

1. **Database.** Supabase > SQL Editor > paste `07-Infrastructure/supabase/migrate_v5_to_v6.sql` > Run.
2. **Firebase project.** Go to https://console.firebase.google.com > Add project (free; Analytics can be off).
3. **Add the app.** In the project: Add app > Android. Package name: `com.osdevscape.runetism`. Download `google-services.json` and put it in `14-Website/android/app/`. (Nothing else to change; the build already uses it when the file is there.)
4. **Server key.** Project settings (gear) > Service accounts > **Generate new private key**. Save the file as `firebase-service-account.json` in `03-Game_Servers/proto-server/` (next to `.env`). This file is a secret: never share it and never put it in a zip (the packaging skips it).
5. **Turn it on.** In `proto-server/.env` add the line `FCM_SERVICE_ACCOUNT_FILE=firebase-service-account.json` (the online database lines `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` must already be there). Restart the server. The console says `Phone push notifications (Firebase): ON`.
6. **Rebuild the app.** Android Studio > Build APK (the folder `14-Website/android` is already set up). Install it.
7. **In the app:** menu > Account > set your character name > Alerts: turn on, tick "Also send them as phone push notifications". Allow notifications when Android asks. Follow a few players.

If something does not work:
- Account page says "Push setup failed ... google-services.json": step 3 was skipped or the file is in the wrong folder.
- Server console says `[push] ...`: it prints what went wrong (wrong key file, Firebase API disabled: in Google Cloud console enable "Firebase Cloud Messaging API").
- Phones that uninstall the app are forgotten automatically.
- The server must stay running; the check runs inside it. It uses almost nothing (a few small database reads every 5 minutes).
