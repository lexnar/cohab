-- CoHab: the bank connection is shared by the home (merged finances), and transactions keep
-- their category for the Transactions page. Paste into the Supabase SQL Editor and click Run (once),
-- after 0009.

alter table public.bank_txns add column if not exists home_id uuid references public.homes (id) on delete cascade;
alter table public.bank_txns add column if not exists category text not null default '';
alter table public.bank_txns add column if not exists account text not null default '';
update public.bank_txns t set home_id = l.home_id from public.bank_links l where l.id = t.link_id and t.home_id is null;
create index if not exists bank_txns_home_idx on public.bank_txns (home_id, date desc);

drop policy if exists "own" on public.bank_links;
create policy "home" on public.bank_links for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));

drop policy if exists "own" on public.bank_txns;
create policy "home" on public.bank_txns for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));

drop policy if exists "own" on public.bank_suggestions;
create policy "home" on public.bank_suggestions for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));

-- Fetch everything once more so older transactions get their categories.
update public.bank_links set cursor = null, last_sync = null;
