-- Item pop-ups on the website profile show how many of an item a hero carries (game/website 0.56). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- PRIVACY: this stores the hero's pack as counts, e.g. {"iron_sword": 1, "logs": 120}. It is readable by anyone who can read the hero's public
-- profile (same rule as skills and equipment). If a hero turns "Let others see my profile" off, the game sends an empty pack instead.
alter table players add column if not exists inv jsonb not null default '{}';
