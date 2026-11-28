-- Needed for the "Server stats" page of the website (game 0.42): kills per day. Paste into Supabase > SQL Editor > Run. Safe to run again.
-- Run it BEFORE (or soon after) updating the game server; until then the server takes XP snapshots without the kills column.
alter table xp_snapshots add column if not exists kills bigint not null default 0;

-- Server-wide numbers for the website. Only public players count (row security applies because this runs as the caller).
-- p_since = the start of the period (kills and XP gained are measured from the snapshot at or just before it).
create or replace function server_stats(p_since timestamptz)
returns jsonb
language sql stable as $$
  with pl as (select slug, total_xp, online from players where public),
  bs as (
    select pl.slug,
      coalesce(
        (select to_jsonb(x) from (select s.kills, s.skills from xp_snapshots s where s.player = pl.slug and s.taken_at <= p_since order by s.taken_at desc limit 1) x),
        (select to_jsonb(x) from (select s.kills, s.skills from xp_snapshots s where s.player = pl.slug order by s.taken_at asc limit 1) x),
        '{}'::jsonb) as j
    from pl),
  ck as (select player, sum(kc) as kc from player_monsters group by player),
  sg as (select k.skill, sum(k.xp - coalesce((bs.j -> 'skills' ->> k.skill)::numeric, 0)) as gained
         from player_skills k join bs on bs.slug = k.player group by k.skill),
  kg as (select coalesce(sum(greatest(0, coalesce(ck.kc, 0) - coalesce((bs.j ->> 'kills')::numeric, 0))), 0) as kills
         from bs left join ck on ck.player = bs.slug)
  select jsonb_build_object(
    'players',      (select count(*) from pl),
    'online',       (select count(*) from pl where online),
    'total_xp',     (select coalesce(sum(total_xp), 0) from pl),
    'kills_gained', (select kills from kg),
    'skills',       (select coalesce(jsonb_agg(jsonb_build_object('skill', skill, 'gained', gained) order by gained desc), '[]'::jsonb) from sg));
$$;
grant execute on function server_stats(timestamptz) to anon;
