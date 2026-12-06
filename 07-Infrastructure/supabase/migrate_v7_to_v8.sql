-- Website: the default hero's profile can show their storage chest ("bank") and the items in it (game/website 0.66).
-- Paste into Supabase > SQL Editor > Run. Safe to run again.
-- PRIVACY: this stores the chest as counts, e.g. {"logs": 400, "coins": 5000}. Like the pack counts, it sits on the hero's public
-- players row, so anyone who can read that profile could read it. The website only SHOWS it on your own default hero.
-- If a hero turns "Let others see my profile" off, the game sends an empty chest instead.
alter table players add column if not exists bank jsonb not null default '{}';
