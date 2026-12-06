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
