-- Trading cards on the profile page (game/website 0.82). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- PRIVACY: stores which cards a hero owns, their sleeve and binder colours. Readable like the rest of the public players row;
-- the game sends an empty value when a hero turns "Let others see my profile" off.
alter table players add column if not exists tcg jsonb not null default '{}';
