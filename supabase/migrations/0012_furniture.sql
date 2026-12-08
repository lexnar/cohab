-- CoHab: furniture, appliances, litter boxes, tanks and beds on the floor plan, at real size
-- (inches, like the rooms). An item can open a page in the app (a chore, a tank, a pet).
-- Paste into the Supabase SQL Editor and click Run (once).

create table public.furniture (
  id       uuid primary key default gen_random_uuid(),
  home_id  uuid not null references public.homes (id) on delete cascade,
  floor_id uuid not null references public.floors (id) on delete cascade,
  kind     text not null default 'furniture'
           check (kind in ('furniture', 'appliance', 'litter', 'tank', 'bed', 'storage', 'plant', 'other')),
  label    text not null default '' check (char_length(label) <= 60),
  x        int not null,
  y        int not null,
  w        int not null check (w between 2 and 3000),
  h        int not null check (h between 2 and 3000),
  link     text not null default '' check (char_length(link) <= 200),   -- a page in the app, e.g. /tank/<id>
  notes    text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index furniture_floor_idx on public.furniture (floor_id);
alter table public.furniture enable row level security;
create policy "members" on public.furniture for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.furniture to authenticated;
