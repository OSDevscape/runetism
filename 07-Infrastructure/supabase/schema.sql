-- Runetism online database (Supabase / PostgreSQL), schema version 6 (0.43: + push_devices for phone notifications; game 0.42: + kills in XP snapshots and server_stats(); game 0.23: + pets for the pet leaderboard; game 0.38: + Adventurers' Guild rank).
-- Paste this whole file into Supabase > SQL Editor > Run. If you already ran version 1, running this adds what is new and keeps your data.
-- Safe to run again later: it only creates things that are missing.
-- Who writes: ONLY the game server (using the secret service key). Who reads: the public website (using the public anon key),
-- and only for players whose profile is public. The full character saves are private (nobody but the server can read them).

create table if not exists players (
  slug        text primary key,                 -- lower-case name, used everywhere as the key
  name        text not null,
  public      boolean not null default true,    -- the "Let others see my profile" switch
  online      boolean not null default false,
  last_seen   timestamptz,
  created_at  timestamptz,
  sessions    integer not null default 0,
  play_ms     bigint  not null default 0,
  combat      integer not null default 3,
  total_level integer not null default 0,
  total_xp    bigint  not null default 0,
  look        jsonb,                            -- appearance numbers: the website redraws the character from these
  equip       jsonb   not null default '{}',
  slayer      jsonb,
  bones_buried integer not null default 0,        -- total bones buried (Prayer)
  pets        jsonb   not null default '[]',      -- ids of the skilling pets the player has found
  pet_count   integer not null default 0,         -- how many (for the pet leaderboard)
  guild_rank  integer not null default 1,         -- Adventurers' Guild rank 1-50 (= Fame level)
  guild_xp    integer not null default 0,         -- Fame (Adventurer's Reputation XP), for ordering
  guild       jsonb   not null default '{}',      -- { daily|weekly|monthly: { done, best, streak } }
  updated_at  timestamptz default now()
);

-- upgrade from an older version: add the pets columns if missing
alter table players add column if not exists pets jsonb not null default '[]';
alter table players add column if not exists pet_count integer not null default 0;
create index if not exists players_pet_count on players (pet_count desc);
-- schema v7: pack counts for the item pop-ups (readable only when the profile is public, like everything else on this row)
alter table players add column if not exists inv jsonb not null default '{}';
alter table players add column if not exists bank jsonb not null default '{}';
alter table players add column if not exists quests jsonb not null default '{}';
alter table players add column if not exists tcg jsonb not null default '{}';
alter table players add column if not exists guild_rank integer not null default 1;
alter table players add column if not exists guild_xp integer not null default 0;
alter table players add column if not exists guild jsonb not null default '{}';
create index if not exists players_guild_xp on players (guild_xp desc);

create table if not exists player_skills (
  player text references players(slug) on delete cascade,
  skill  text not null,
  xp     numeric not null default 0,
  level  integer not null default 1,
  primary key (player, skill)
);

create table if not exists player_monsters (
  player          text references players(slug) on delete cascade,
  monster         text not null,
  killed          boolean not null default false,
  kc              integer not null default 0,    -- kill count
  pb              numeric,                       -- personal best: fastest kill, in seconds
  kc_last_session integer not null default 0,    -- kills in the latest session that killed it
  sessions        integer not null default 0,    -- how many sessions it was killed in
  last_kill       timestamptz,
  primary key (player, monster)
);

-- Bones buried, per kind of bone (each kind gives its own Prayer XP).
create table if not exists player_bones (
  player   text references players(slug) on delete cascade,
  bone     text not null,                          -- item id, e.g. 'boar_bones'
  buried   integer not null default 0,
  xp_each  numeric not null default 0,             -- Prayer XP one bone of this kind gives
  primary key (player, bone)
);

create table if not exists player_achievements (
  player      text references players(slug) on delete cascade,
  achievement text not null,
  unlocked_at timestamptz,
  primary key (player, achievement)
);

-- XP over time (taken when a player logs out and about once an hour while online). This is what makes "gains" possible.
create table if not exists xp_snapshots (
  id       bigint generated always as identity primary key,
  player   text references players(slug) on delete cascade,
  taken_at timestamptz not null default now(),
  total_xp bigint not null,
  skills   jsonb  not null,                      -- { "blade": 1234, ... }
  kills    bigint not null default 0              -- total kills at that moment (for kills per day)
);
alter table xp_snapshots add column if not exists kills bigint not null default 0;
create index if not exists xp_snapshots_player_time on xp_snapshots (player, taken_at desc);

-- Upgrading from version 1: players is not re-created above, so make sure the new column exists.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'players' and column_name = 'bones_buried') then
    alter table players add column bones_buried integer not null default 0;
  end if;
end $$;

-- Private: the whole character save (for cross-platform play later). No public access at all.
create table if not exists characters (
  slug       text primary key,
  data       jsonb not null,
  updated_at timestamptz default now()
);

-- ---------- security (row level security) ----------
alter table players             enable row level security;
alter table player_skills       enable row level security;
alter table player_monsters     enable row level security;
alter table player_achievements enable row level security;
alter table player_bones        enable row level security;
alter table xp_snapshots        enable row level security;
alter table characters          enable row level security;   -- no policies = nobody but the server key can touch it

drop policy if exists "public players"      on players;
drop policy if exists "public skills"       on player_skills;
drop policy if exists "public monsters"     on player_monsters;
drop policy if exists "public achievements" on player_achievements;
drop policy if exists "public bones"        on player_bones;
drop policy if exists "public snapshots"    on xp_snapshots;
create policy "public players"      on players             for select to anon using (public);
create policy "public skills"       on player_skills       for select to anon using (exists (select 1 from players p where p.slug = player and p.public));
create policy "public monsters"     on player_monsters     for select to anon using (exists (select 1 from players p where p.slug = player and p.public));
create policy "public achievements" on player_achievements for select to anon using (exists (select 1 from players p where p.slug = player and p.public));
create policy "public bones"        on player_bones        for select to anon using (exists (select 1 from players p where p.slug = player and p.public));
create policy "public snapshots"    on xp_snapshots        for select to anon using (exists (select 1 from players p where p.slug = player and p.public));

-- ---------- Wise-Old-Man style helpers ----------
-- XP gained per skill since a date. Example: select * from player_gains('bender', now() - interval '7 days');
create or replace function player_gains(p_slug text, p_since timestamptz)
returns table (skill text, start_xp numeric, current_xp numeric, gained numeric)
language sql stable as $$
  with base as (
    select coalesce(
      (select s.skills from xp_snapshots s where s.player = p_slug and s.taken_at <= p_since order by s.taken_at desc limit 1),
      (select s.skills from xp_snapshots s where s.player = p_slug order by s.taken_at asc limit 1),
      '{}'::jsonb) as skills)
  select k.skill as skill, coalesce((base.skills ->> k.skill)::numeric, 0) as start_xp, k.xp as current_xp, k.xp - coalesce((base.skills ->> k.skill)::numeric, 0) as gained
  from player_skills k, base where k.player = p_slug order by 4 desc;
$$;

-- Top XP gainers for one skill since a date ('total' = all skills). Example: select * from top_gains('blade', now() - interval '1 day', 10);
create or replace function top_gains(p_skill text, p_since timestamptz, p_limit integer default 10)
returns table (name text, gained numeric)
language sql stable as $$
  select p.name as name, coalesce(sum(g.gained), 0) as gained
  from players p
  cross join lateral player_gains(p.slug, p_since) g
  where p_skill = 'total' or g.skill = p_skill
  group by p.name order by 2 desc limit p_limit;
$$;

-- Server-wide numbers (website Server stats page)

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

-- Phone push notifications (0.43)
create table if not exists push_devices (
  token      text primary key,                         -- the phone's Firebase Cloud Messaging token
  slug       text,                                     -- the account character (lower case), for "someone passed you"
  follows    text[] not null default '{}',             -- followed players (slugs), for "level up" alerts
  state      jsonb  not null default '{}',             -- what the worker saw last time (so it only tells you what is new)
  updated_at timestamptz not null default now()
);
alter table push_devices enable row level security;     -- no policies = no direct access with the public key

create or replace function register_push(p_token text, p_slug text, p_follows text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_token is null or length(p_token) < 20 or length(p_token) > 4096 then raise exception 'bad token'; end if;
  insert into push_devices (token, slug, follows, updated_at)
  values (p_token, nullif(lower(left(coalesce(p_slug, ''), 40)), ''), coalesce((select array_agg(distinct lower(left(f, 40))) from unnest(p_follows[1:50]) f), '{}'), now())
  on conflict (token) do update set slug = excluded.slug, follows = excluded.follows, updated_at = now();
end $$;

create or replace function unregister_push(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from push_devices where token = p_token;
$$;
grant execute on function register_push(text, text, text[]), unregister_push(text) to anon;

-- ---------- Skill of the Week (v10) ----------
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

grant select on all tables in schema public to anon;
grant execute on function player_gains(text, timestamptz), top_gains(text, timestamptz, integer), server_stats(timestamptz) to anon;

-- ===== Admin Dashboard (v12) =====

create table if not exists admin_sessions (token_hash text primary key, name text not null, role text not null, expires_at timestamptz not null);
create table if not exists admin_requests (
  id uuid primary key, created_at timestamptz not null default now(),
  kind text not null check (kind in ('login', 'cmd')), admin_name text not null, secret text, line text,
  status text not null default 'pending', result jsonb);
create index if not exists admin_requests_pending on admin_requests (status, created_at);
create table if not exists admin_logs (id bigserial primary key, ts timestamptz not null default now(), kind text not null check (kind in ('log', 'chat')), level text, text text not null, meta jsonb);
create index if not exists admin_logs_kind_id on admin_logs (kind, id);

alter table admin_sessions enable row level security; alter table admin_requests enable row level security; alter table admin_logs enable row level security;
revoke all on admin_sessions, admin_requests, admin_logs from anon, authenticated;
revoke all on sequence admin_logs_id_seq from anon, authenticated;

create or replace function admin_valid(p_token text) returns admin_sessions language sql security definer set search_path = public as $$
  select * from admin_sessions where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex') and expires_at > now() limit 1 $$;

-- a login attempt (name + password) or a command (needs a session token). The game server answers within a couple of seconds.
create or replace function admin_submit(p_id uuid, p_kind text, p_name text default null, p_secret text default null, p_token text default null, p_line text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s admin_sessions;
begin
  if p_kind = 'login' then
    if coalesce(length(p_name), 0) not between 1 and 20 or coalesce(length(p_secret), 0) not between 1 and 100 then raise exception 'bad request'; end if;
    if (select count(*) from admin_requests where kind = 'login' and created_at > now() - interval '1 minute') >= 20 then raise exception 'slow down'; end if;
    insert into admin_requests (id, kind, admin_name, secret) values (p_id, 'login', p_name, p_secret);
  elsif p_kind = 'cmd' then
    select * into s from admin_valid(p_token);
    if s.name is null then raise exception 'not logged in'; end if;
    insert into admin_requests (id, kind, admin_name, line) values (p_id, 'cmd', s.name, left(coalesce(p_line, ''), 200));
  else raise exception 'bad kind'; end if;
end $$;

-- the answer to one request (only someone who knows its random id can ask); it is deleted once read
create or replace function admin_poll(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare r admin_requests;
begin
  select * into r from admin_requests where id = p_id;
  if r.id is null then return null; end if;
  if r.status = 'done' then delete from admin_requests where id = p_id; return jsonb_build_object('status', 'done', 'result', r.result); end if;
  return jsonb_build_object('status', r.status);
end $$;

-- the newest log / chat lines (after a known id for live updates)
create or replace function admin_feed(p_token text, p_kind text, p_after bigint default 0, p_limit int default 300) returns setof admin_logs
language plpgsql security definer set search_path = public as $$
begin
  if (select name from admin_valid(p_token)) is null then raise exception 'not logged in'; end if;
  return query select * from (select * from admin_logs where kind = p_kind and id > p_after order by id desc limit least(greatest(p_limit, 1), 500)) t order by id;
end $$;

create or replace function admin_logout(p_token text) returns void language sql security definer set search_path = public as $$
  delete from admin_sessions where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex') $$;

revoke all on function admin_valid(text) from public, anon, authenticated;
grant execute on function admin_submit(uuid, text, text, text, text, text), admin_poll(uuid), admin_feed(text, text, bigint, int), admin_logout(text) to anon, authenticated;
-- Runetism v12 -> v13 (build 0.85): players can change their card sleeve and binder colour on the website.
-- Run once in the Supabase SQL Editor (after migrate_v11_to_v12.sql). Safe to run again.
alter table admin_sessions add column if not exists kind text not null default 'staff';
alter table admin_requests drop constraint if exists admin_requests_kind_check;
alter table admin_requests add constraint admin_requests_kind_check check (kind in ('login', 'cmd', 'plogin', 'pset'));

-- staff sessions only (a player session can never read logs or run commands)
create or replace function admin_valid(p_token text) returns admin_sessions language sql security definer set search_path = public as $$
  select * from admin_sessions where kind = 'staff' and token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex') and expires_at > now() limit 1 $$;
create or replace function play_valid(p_token text) returns admin_sessions language sql security definer set search_path = public as $$
  select * from admin_sessions where kind = 'player' and token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex') and expires_at > now() limit 1 $$;

create or replace function admin_submit(p_id uuid, p_kind text, p_name text default null, p_secret text default null, p_token text default null, p_line text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s admin_sessions;
begin
  if p_kind in ('login', 'plogin') then
    if coalesce(length(p_name), 0) not between 1 and 20 or coalesce(length(p_secret), 0) not between 1 and 100 then raise exception 'bad request'; end if;
    if (select count(*) from admin_requests where kind in ('login', 'plogin') and created_at > now() - interval '1 minute') >= 30 then raise exception 'slow down'; end if;
    insert into admin_requests (id, kind, admin_name, secret) values (p_id, p_kind, p_name, p_secret);
  elsif p_kind = 'cmd' then
    select * into s from admin_valid(p_token);
    if s.name is null then raise exception 'not logged in'; end if;
    insert into admin_requests (id, kind, admin_name, line) values (p_id, 'cmd', s.name, left(coalesce(p_line, ''), 200));
  elsif p_kind = 'pset' then
    select * into s from play_valid(p_token);
    if s.name is null then raise exception 'not logged in'; end if;
    insert into admin_requests (id, kind, admin_name, line) values (p_id, 'pset', s.name, left(coalesce(p_line, ''), 40));
  else raise exception 'bad kind'; end if;
end $$;
revoke all on function play_valid(text) from public, anon, authenticated;
