-- Needed for PUSH notifications to phones (game/website 0.43). Paste into Supabase > SQL Editor > Run. Safe to run again.
-- Phones register themselves through the two functions below. Nobody can read this table with the public (anon) key: only the push worker
-- inside the game server (service key) reads it.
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
