# Runetism 0.23.1 – Pet leaderboard

- Website home page: **Pet collectors** (top 10 public players by pets found, e.g. 3/12). Player page lists every pet and marks the one that follows them.
- **Schema v3:** run `07-Infrastructure/supabase/migrate_v2_to_v3.sql` once in Supabase > SQL Editor (adds `players.pets`, `players.pet_count`; safe to rerun). `schema.sql` is updated too.
- Until you run it, the server keeps syncing everything else and logs one warning; the leaderboard shows "not available yet".
