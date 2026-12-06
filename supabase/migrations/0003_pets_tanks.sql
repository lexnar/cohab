-- CoHab: pets, tanks and growth, for bringing Tankside over.
-- Paste into the Supabase SQL Editor and click Run (once), before the Tankside import.

create table public.pets (
  id       uuid primary key default gen_random_uuid(),
  home_id  uuid not null references public.homes (id) on delete cascade,
  slug     text not null default '',
  name     text not null check (char_length(name) between 1 and 60),
  species  text not null default 'Pet',   -- Dog, Cat, Group ("All cats")
  born     date,
  notes    text not null default '',
  spot     text not null default '',      -- where they eat
  bowl     text not null default '',
  photo    text,                          -- a small picture, kept as a data: URI
  extra    jsonb not null default '{}',   -- littermates, chart colors and the like
  position int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.pets enable row level security;
create policy "members" on public.pets for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));

-- area: the room name the tank lives in ("Living room"). It links to a room on the map once
-- a room with that name exists, so nothing needs re-entering.
create table public.tanks (
  id        uuid primary key default gen_random_uuid(),
  home_id   uuid not null references public.homes (id) on delete cascade,
  slug      text not null default '',
  name      text not null check (char_length(name) between 1 and 60),
  area      text not null default '',
  gallons   numeric,
  length_in numeric,
  height_in numeric,
  shape     text not null default 'rect',
  level     int not null default 0,       -- on a rack: 0 floor/bottom, 1 above
  stand     text not null default '',
  stock     text[] not null default '{}',
  notes     text not null default '',
  position  int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.tanks enable row level security;
create policy "members" on public.tanks for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));

-- Weights and heights, for Prophet and his littermates (or anyone).
create table public.measures (
  id      uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  pet_id  uuid references public.pets (id) on delete cascade,  -- whose chart it's on
  dog     text not null,                                         -- whose measurement it is
  date    date not null,
  kg      numeric,
  inches  numeric,
  note    text not null default '',
  orig    text not null default '',
  by_id   uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index measures_pet_idx on public.measures (pet_id, date);
alter table public.measures enable row level security;
create policy "members" on public.measures for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));

-- Chores can belong to a pet or a tank, carry details (amount, where it's kept, pill color),
-- and happen twice a day (morning and evening).
alter table public.chores add column pet_id uuid references public.pets (id) on delete cascade;
alter table public.chores add column tank_id uuid references public.tanks (id) on delete cascade;
alter table public.chores add column details jsonb not null default '{}';
alter table public.chores add column twice boolean not null default false;

-- History brought over from Tankside may name someone who hasn't joined yet (by_name).
-- slot: 'am' or 'pm' for twice-a-day chores.
alter table public.completions alter column user_id drop not null;
alter table public.completions add column by_name text not null default '';
alter table public.completions add column slot text check (slot in ('am', 'pm'));

grant select, insert, update, delete on public.pets, public.tanks, public.measures to authenticated;
