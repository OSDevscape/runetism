-- Admin Dashboard on the website / Android app (game/website 0.84). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- SECURITY: these three tables are locked (nobody on the website can read or write them directly). The website only uses the four
-- functions at the bottom; staff passwords are checked by the GAME SERVER, wiped from the database as soon as it reads them, and
-- the browser only keeps a random session token whose hash is stored here.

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
