-- Tags you can set up in place. A tag holds /tag/<id>; until someone says what happens there
-- it's "blank", and the first tap (or Set up a tag in the app) asks. After that, a tap logs
-- the chore it points to. Re-point a tag anytime without rewriting it.
create table if not exists public.tags (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  chore_id   uuid references public.chores (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists tags_home_idx on public.tags (home_id);
alter table public.tags enable row level security;
drop policy if exists "members" on public.tags;
create policy "members" on public.tags for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.tags to authenticated;
