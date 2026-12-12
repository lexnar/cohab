-- Google Calendar, two-way. Each of you can connect your own Google account; the calendars
-- you choose to show appear for both of you (finances and plans are shared in this home).
-- Tokens are encrypted by the server and only the server (secret key) can read these tables.

create table if not exists public.calendar_links (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  google_email text not null default '',
  refresh_sealed text not null,
  access_sealed text,
  access_expires timestamptz,
  broken boolean not null default false,   -- Google stopped accepting it: reconnect
  created_at timestamptz not null default now(),
  unique (user_id, google_email)
);

create table if not exists public.calendar_sources (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes(id) on delete cascade,
  link_id uuid not null references public.calendar_links(id) on delete cascade,
  google_id text not null,
  name text not null default '',
  color text not null default '',
  shown boolean not null default false,
  can_write boolean not null default false,
  is_primary boolean not null default false,
  unique (link_id, google_id)
);

alter table public.calendar_links enable row level security;
alter table public.calendar_sources enable row level security;
revoke all on public.calendar_links, public.calendar_sources from anon, authenticated;
grant all on public.calendar_links, public.calendar_sources to service_role;

-- Where the weather comes from.
alter table public.homes add column if not exists weather_place text;
alter table public.homes add column if not exists weather_lat double precision;
alter table public.homes add column if not exists weather_lon double precision;
