-- Skill of the Week (game/website 0.75). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- Stores how much XP each hero gained in the week's skill (one row per hero per week). Only heroes whose profile is public can be read.
create table if not exists comp_scores (
  week       integer not null,                 -- week number (Monday-based, see 03-Game_Servers/proto-server/src/competition.js)
  slug       text    not null references players(slug) on delete cascade,
  name       text    not null,
  skill      text    not null,
  gained     bigint  not null default 0,
  updated_at timestamptz not null default now(),
  primary key (week, slug)
);
create index if not exists comp_scores_rank on comp_scores (week, gained desc);
alter table comp_scores enable row level security;
drop policy if exists "public comp scores" on comp_scores;
create policy "public comp scores" on comp_scores for select to anon using (exists (select 1 from players p where p.slug = comp_scores.slug and p.public));
grant select on comp_scores to anon;
