-- CoHab beta: the whole database in one go.
-- Paste this whole file into the Supabase SQL Editor and click Run (once).
--
-- How sharing works: everything belongs to a home. You see a home's rooms, chores and
-- history only if you are a member of it. A few things are private on top of that:
-- your chore ratings stay hidden from the others until everyone has rated that chore,
-- and a note can only be read by the two people it's between.

-- People ---------------------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null default '' check (char_length(display_name) <= 40),
  color         text not null default 'teal' check (color in ('teal', 'purple', 'rust', 'blue', 'charcoal')),
  big_text      boolean not null default false,
  one_at_a_time boolean not null default false,
  show_heat     boolean not null default true,
  show_streak   boolean not null default true,
  created_at    timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- A profile row for every new account.
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (new.id, split_part(coalesce(new.email, ''), '@', 1));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Homes ----------------------------------------------------------------------------------

create table public.homes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  join_code  text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.homes enable row level security;

create table public.home_members (
  home_id   uuid not null references public.homes (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (home_id, user_id)
);
alter table public.home_members enable row level security;

-- True if you belong to this home. security definer so policies can call it without
-- tripping over home_members' own policy.
create function public.is_member(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.home_members m where m.home_id = h and m.user_id = (select auth.uid()));
$$;

-- True if the two people share a home (so you can see each other's names and colors).
create function public.shares_home(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.home_members a join public.home_members b on a.home_id = b.home_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

create policy "see yourself and housemates" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.shares_home(id));
create policy "edit yourself" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "members see their home" on public.homes
  for select to authenticated using (public.is_member(id));
create policy "members rename their home" on public.homes
  for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

create policy "members see who's in the home" on public.home_members
  for select to authenticated using (public.is_member(home_id));
create policy "you can leave" on public.home_members
  for delete to authenticated using (user_id = (select auth.uid()));

-- Start a home: makes it and adds you. Returns the new home's id.
create function public.create_home(home_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  insert into public.homes (name, created_by) values (home_name, (select auth.uid())) returning id into h;
  insert into public.home_members (home_id, user_id) values (h, (select auth.uid()));
  return h;
end;
$$;

-- Join with the six-letter code someone in the home shares. Returns the home's id, or null.
create function public.join_home(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  select id into h from public.homes where join_code = upper(trim(code));
  if h is null then return null; end if;
  insert into public.home_members (home_id, user_id) values (h, (select auth.uid())) on conflict do nothing;
  return h;
end;
$$;

-- The house ------------------------------------------------------------------------------

create table public.floors (
  id       uuid primary key default gen_random_uuid(),
  home_id  uuid not null references public.homes (id) on delete cascade,
  name     text not null check (char_length(name) between 1 and 40),
  position int not null default 0,
  width    int not null default 350,
  height   int not null default 377
);
alter table public.floors enable row level security;

-- Rooms are rectangles on their floor's grid. kind 'room' can hold chores; 'stairs',
-- 'entry' and 'roof' are drawn but stay quiet.
create table public.rooms (
  id       uuid primary key default gen_random_uuid(),
  home_id  uuid not null references public.homes (id) on delete cascade,
  floor_id uuid not null references public.floors (id) on delete cascade,
  number   int,
  name     text not null default '' check (char_length(name) <= 40),
  kind     text not null default 'room' check (kind in ('room', 'stairs', 'entry', 'roof')),
  x int not null, y int not null, w int not null, h int not null
);
alter table public.rooms enable row level security;

-- Chores ---------------------------------------------------------------------------------

-- kind: 'obligation' (pets, meds: must happen, never part of rewards) or 'chore'.
-- every_days: how often it comes due; null means "whenever needed".
-- level: the size you start with (1 quick, 2 small, 3 medium, 4 big). Ratings replace it.
-- settled_level: what the home agreed on when ratings were far apart.
create table public.chores (
  id            uuid primary key default gen_random_uuid(),
  home_id       uuid not null references public.homes (id) on delete cascade,
  room_id       uuid references public.rooms (id) on delete set null,
  name          text not null check (char_length(name) between 1 and 80),
  kind          text not null default 'chore' check (kind in ('chore', 'obligation')),
  every_days    int check (every_days between 1 and 365),
  level         int not null default 2 check (level between 1 and 4),
  custom_value  int check (custom_value between 1 and 40),
  settled_level numeric(3, 1) check (settled_level between 1 and 4),
  talk_in_person boolean not null default false,
  archived      boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index chores_home_idx on public.chores (home_id) where not archived;
alter table public.chores enable row level security;

create table public.completions (
  id       uuid primary key default gen_random_uuid(),
  home_id  uuid not null references public.homes (id) on delete cascade,
  chore_id uuid not null references public.chores (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  credits  int not null default 0 check (credits between 0 and 100),
  done_at  timestamptz not null default now()
);
create index completions_home_idx on public.completions (home_id, done_at desc);
create index completions_chore_idx on public.completions (chore_id, done_at desc);
alter table public.completions enable row level security;

-- How much a chore takes out of each person: 1 easy, 2 fine, 3 draining, 4 dread it.
create table public.ratings (
  chore_id   uuid not null references public.chores (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  home_id    uuid not null references public.homes (id) on delete cascade,
  level      int not null check (level between 1 and 4),
  reason     text not null default '' check (char_length(reason) <= 140),
  updated_at timestamptz not null default now(),
  primary key (chore_id, user_id)
);
alter table public.ratings enable row level security;

-- True once everyone in the home has rated this chore. Until then ratings stay private.
create function public.everyone_rated(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.ratings r where r.chore_id = c)
       >= (select count(*) from public.home_members m join public.chores ch on ch.home_id = m.home_id where ch.id = c);
$$;

-- What each person would settle on, for chores rated far apart.
create table public.proposals (
  chore_id   uuid not null references public.chores (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  home_id    uuid not null references public.homes (id) on delete cascade,
  level      numeric(3, 1) not null check (level between 1 and 4),
  updated_at timestamptz not null default now(),
  primary key (chore_id, user_id)
);
alter table public.proposals enable row level security;

-- Short back-and-forth on a chore you see differently.
create table public.chore_comments (
  id         uuid primary key default gen_random_uuid(),
  chore_id   uuid not null references public.chores (id) on delete cascade,
  home_id    uuid not null references public.homes (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.chore_comments enable row level security;

-- "Bugging me right now". Cleared when the chore gets done; fades after two weeks.
create table public.flags (
  chore_id   uuid not null references public.chores (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  home_id    uuid not null references public.homes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (chore_id, user_id)
);
alter table public.flags enable row level security;

-- Notes and rewards ----------------------------------------------------------------------

-- cost: how many credits the recipient earns (after it was sent) before it opens.
-- image_path: a drawing or photo in the private "notes" storage bucket.
create table public.notes (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  from_id    uuid not null references public.profiles (id) on delete cascade,
  to_id      uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('text', 'drawing', 'photo', 'coupon')),
  body       text not null default '' check (char_length(body) <= 1000),
  image_path text,
  cost       int not null default 2 check (cost between 0 and 40),
  opened_at  timestamptz,
  created_at timestamptz not null default now()
);
create index notes_to_idx on public.notes (to_id, created_at desc);
alter table public.notes enable row level security;

-- Beta feedback ---------------------------------------------------------------------------

create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  page       text not null default '',
  body       text not null check (char_length(body) between 1 and 2000),
  status     text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;

-- Policies for everything a home shares ---------------------------------------------------

create policy "members" on public.floors for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
create policy "members" on public.rooms for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
create policy "members" on public.chores for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
create policy "members" on public.chore_comments for select to authenticated using (public.is_member(home_id));
create policy "write your own" on public.chore_comments for insert to authenticated
  with check (public.is_member(home_id) and user_id = (select auth.uid()));
create policy "members" on public.feedback for select to authenticated using (public.is_member(home_id));
create policy "send your own" on public.feedback for insert to authenticated
  with check (public.is_member(home_id) and user_id = (select auth.uid()));
create policy "mark done" on public.feedback for update to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));

create policy "members see" on public.completions for select to authenticated using (public.is_member(home_id));
create policy "log your own" on public.completions for insert to authenticated
  with check (public.is_member(home_id) and user_id = (select auth.uid()));
create policy "undo your own" on public.completions for delete to authenticated using (user_id = (select auth.uid()));

-- Ratings: yours always; others' only once everyone has rated that chore.
create policy "see ratings" on public.ratings for select to authenticated
  using (user_id = (select auth.uid()) or (public.is_member(home_id) and public.everyone_rated(chore_id)));
create policy "rate" on public.ratings for insert to authenticated
  with check (public.is_member(home_id) and user_id = (select auth.uid()));
create policy "change your rating" on public.ratings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "members see" on public.proposals for select to authenticated using (public.is_member(home_id));
create policy "propose" on public.proposals for insert to authenticated
  with check (public.is_member(home_id) and user_id = (select auth.uid()));
create policy "change your proposal" on public.proposals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "members see" on public.flags for select to authenticated using (public.is_member(home_id));
create policy "flag" on public.flags for insert to authenticated
  with check (public.is_member(home_id) and user_id = (select auth.uid()));
create policy "unflag" on public.flags for delete to authenticated using (public.is_member(home_id));

-- Notes: only the two people they're between.
create policy "between the two of you" on public.notes for select to authenticated
  using (from_id = (select auth.uid()) or to_id = (select auth.uid()));
create policy "send" on public.notes for insert to authenticated
  with check (public.is_member(home_id) and from_id = (select auth.uid()) and public.shares_home(to_id));
create policy "open yours" on public.notes for update to authenticated
  using (to_id = (select auth.uid())) with check (to_id = (select auth.uid()));
create policy "take back what you sent" on public.notes for delete to authenticated
  using (from_id = (select auth.uid()));

-- Storage for drawings and photos: files live under <home id>/..., members only.
insert into storage.buckets (id, name, public) values ('notes', 'notes', false) on conflict do nothing;
create policy "home members read note images" on storage.objects for select to authenticated
  using (bucket_id = 'notes' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "home members add note images" on storage.objects for insert to authenticated
  with check (bucket_id = 'notes' and public.is_member(((storage.foldername(name))[1])::uuid));
