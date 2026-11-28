-- Needed for the pet leaderboard (game 0.23). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- Run it BEFORE (or soon after) updating the game server; until then the server syncs everything else without pets.
alter table players add column if not exists pets jsonb not null default '[]';
alter table players add column if not exists pet_count integer not null default 0;
create index if not exists players_pet_count on players (pet_count desc);
