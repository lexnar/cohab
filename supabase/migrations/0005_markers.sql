-- CoHab: things marked on the floor plan (cameras, switches, the water shutoff, the meds
-- cabinet, NFC tags). Paste into the Supabase SQL Editor and click Run (once).

create table public.markers (
  id       uuid primary key default gen_random_uuid(),
  home_id  uuid not null references public.homes (id) on delete cascade,
  floor_id uuid not null references public.floors (id) on delete cascade,
  kind     text not null default 'other',
  label    text not null default '' check (char_length(label) <= 60),
  notes    text not null default '' check (char_length(notes) <= 1000),
  target   text not null default '',   -- for NFC tags: what tapping it opens (a page in the app)
  x        numeric not null,
  y        numeric not null,
  created_at timestamptz not null default now()
);
create index markers_floor_idx on public.markers (floor_id);
alter table public.markers enable row level security;
create policy "members" on public.markers for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.markers to authenticated;
