-- Needed for the Adventurers' Guild rank leaderboard and the guild section on player pages (game 0.38). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- Run it BEFORE (or soon after) updating the game server; until then the server syncs everything else without the guild columns.
alter table players add column if not exists guild_rank integer not null default 1;
alter table players add column if not exists guild_xp integer not null default 0;
alter table players add column if not exists guild jsonb not null default '{}';
create index if not exists players_guild_xp on players (guild_xp desc);
