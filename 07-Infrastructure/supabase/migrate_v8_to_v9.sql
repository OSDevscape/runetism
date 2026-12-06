-- Website: quest progress on the profile page (game/website 0.71). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- PRIVACY: stores quest names, state and which Guild Masters you met. Readable like the rest of the public players row;
-- the game sends an empty value when a hero turns "Let others see my profile" off.
alter table players add column if not exists quests jsonb not null default '{}';
