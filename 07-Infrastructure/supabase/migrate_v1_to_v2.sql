-- Only needed if you set up the database with the OLD schema (before game 0.18). Paste into Supabase > SQL Editor > Run.
-- (Running the new schema.sql does the same thing and is also safe; this file is just the short version.)
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'players' and column_name = 'bones_buried') then
    alter table players add column bones_buried integer not null default 0;
  end if;
end $$;
create table if not exists player_bones (
  player   text references players(slug) on delete cascade,
  bone     text not null,
  buried   integer not null default 0,
  xp_each  numeric not null default 0,
  primary key (player, bone)
);
alter table player_bones enable row level security;
drop policy if exists "public bones" on player_bones;
create policy "public bones" on player_bones for select to anon using (exists (select 1 from players p where p.slug = player and p.public));
grant select on player_bones to anon;
