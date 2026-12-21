-- The Board: one shared whiteboard for the home (great on the wall frame). Whatever's drawn
-- stays up until someone clears it. Clearing keeps a copy for 30 days; Save keeps one for good.
-- Drawings live in the private "notes" bucket under <home id>/board/.
create table if not exists public.boards (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  image_path text,
  by_id      uuid references public.profiles (id) on delete set null,
  state      text not null default 'up' check (state in ('up', 'saved', 'cleared')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists boards_one_up on public.boards (home_id) where state = 'up';
create index if not exists boards_home_idx on public.boards (home_id, state, updated_at desc);
alter table public.boards enable row level security;
drop policy if exists "members" on public.boards;
create policy "members" on public.boards for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.boards to authenticated;
