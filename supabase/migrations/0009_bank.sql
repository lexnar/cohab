-- CoHab: connecting a bank through Plaid. What comes from the bank (the connection, the
-- transactions, the recurring charges found) is visible only to the person who connected it.
-- Only bills they choose to add are shared with the home.
-- Paste into the Supabase SQL Editor and click Run (once).

create table public.bank_links (
  id          uuid primary key default gen_random_uuid(),
  home_id     uuid not null references public.homes (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  item_id     text not null unique,
  institution text not null default '',
  token_enc   text not null,            -- encrypted by the app; useless without the Plaid secret
  cursor      text,
  last_sync   timestamptz,
  status      text not null default 'ok',
  created_at  timestamptz not null default now()
);
alter table public.bank_links enable row level security;
create policy "own" on public.bank_links for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.is_member(home_id));
grant select, insert, update, delete on public.bank_links to authenticated;

create table public.bank_txns (
  id       text primary key,              -- Plaid's transaction id
  link_id  uuid not null references public.bank_links (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  date     date not null,
  amount   numeric(12, 2) not null,       -- positive = money out
  name     text not null default '',
  merchant text not null default '',
  pending  boolean not null default false,
  stream   text                           -- Plaid's recurring stream, when it's part of one
);
create index bank_txns_link_idx on public.bank_txns (link_id, date desc);
alter table public.bank_txns enable row level security;
create policy "own" on public.bank_txns for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.bank_txns to authenticated;

create table public.bank_suggestions (
  id        uuid primary key default gen_random_uuid(),
  home_id   uuid not null references public.homes (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  link_id   uuid not null references public.bank_links (id) on delete cascade,
  key       text not null,                -- 'stream:<id>' or 'name:<normalized name>'
  norm      text not null default '',
  name      text not null,
  amount    numeric(12, 2),
  varies    boolean not null default false,
  cadence   text not null default 'monthly',
  next_due  date,
  last_date date,
  seen      int not null default 0,
  status    text not null default 'new' check (status in ('new', 'added', 'dismissed')),
  bill_id   uuid references public.bills (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (link_id, key)
);
alter table public.bank_suggestions enable row level security;
create policy "own" on public.bank_suggestions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.bank_suggestions to authenticated;

-- A bill can be tied to a recurring charge, so it marks itself paid when the charge posts.
alter table public.bills
  add column if not exists match_link uuid references public.bank_links (id) on delete set null,
  add column if not exists match_key  text,
  add column if not exists match_norm text;
