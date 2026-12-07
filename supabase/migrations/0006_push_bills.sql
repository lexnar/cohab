-- CoHab: push notifications (gentle reminders and note alerts) and bills.
-- Paste into the Supabase SQL Editor and click Run (once). Safe to run after 0001-0005.

-- Notifications ---------------------------------------------------------------------------

-- Each phone or tablet that said yes to notifications.
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  device     text not null default '' check (char_length(device) <= 80),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "own" on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- What each person wants to hear about, and when to keep quiet. Hours are in the home's time.
create table public.notify_prefs (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  must_dos    boolean not null default true,
  notes       boolean not null default true,
  bills       boolean not null default true,
  am_hour     int not null default 9  check (am_hour between 5 and 11),
  pm_hour     int not null default 19 check (pm_hour between 13 and 23),
  quiet_start int not null default 22 check (quiet_start between 0 and 23),
  quiet_end   int not null default 8  check (quiet_end between 0 and 23)
);
alter table public.notify_prefs enable row level security;
create policy "own" on public.notify_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.notify_prefs to authenticated;

-- One nudge per thing: remembers what was already sent so nobody gets nagged twice.
create table public.push_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_log enable row level security; -- no policies: only the functions below touch it

-- A private schema the API can't see, holding the secret the scheduler uses.
create schema if not exists cohab_private;
revoke all on schema cohab_private from public, anon, authenticated;
create table if not exists cohab_private.settings (name text primary key, value text not null);
insert into cohab_private.settings (name, value)
  values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (name) do nothing;

create function cohab_private.quiet_now(p public.notify_prefs, h int)
returns boolean language sql immutable as $$
  select case when p.quiet_start = p.quiet_end then false
              when p.quiet_start < p.quiet_end then h >= p.quiet_start and h < p.quiet_end
              else h >= p.quiet_start or h < p.quiet_end end;
$$;

-- Devices of housemates who want this kind of alert and aren't in quiet hours.
-- Called by the app when you do something someone else should hear about (a note).
create function public.push_targets(p_users uuid[], p_kind text)
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.endpoint, s.p256dh, s.auth
  from public.push_subscriptions s
  left join public.notify_prefs p on p.user_id = s.user_id
  where s.user_id = any (p_users)
    and public.shares_home(s.user_id)
    and case p_kind when 'notes' then coalesce(p.notes, true)
                    when 'test' then s.user_id = (select auth.uid())
                    else false end
    and (p_kind = 'test' or not coalesce(cohab_private.quiet_now(p, extract(hour from now() at time zone 'America/New_York')::int),
                                          extract(hour from now() at time zone 'America/New_York')::int not between 8 and 21));
$$;
revoke all on function public.push_targets(uuid[], text) from public, anon;
grant execute on function public.push_targets(uuid[], text) to authenticated;

-- A device that's gone (app removed, permission taken back): forget it.
create function public.push_forget(p_endpoint text, p_secret text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is not null and p_secret = (select value from cohab_private.settings where name = 'cron_secret') then
    delete from public.push_subscriptions where endpoint = p_endpoint;
  elsif (select auth.uid()) is not null then
    delete from public.push_subscriptions s where s.endpoint = p_endpoint and (s.user_id = (select auth.uid()) or public.shares_home(s.user_id));
  end if;
end $$;
revoke all on function public.push_forget(text, text) from public;
grant execute on function public.push_forget(text, text) to anon, authenticated;

-- Bills ------------------------------------------------------------------------------------

create table public.bills (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  amount     numeric(10, 2) check (amount >= 0),      -- usual amount; a guess if it varies
  varies     boolean not null default false,
  cadence    text not null default 'monthly' check (cadence in ('weekly', 'biweekly', 'monthly', 'every2months', 'quarterly', 'twiceyearly', 'yearly', 'once')),
  next_due   date,                                     -- null once a one-time bill is paid
  autopay    boolean not null default false,
  pocket     text not null default '' check (char_length(pocket) <= 60),   -- where the money comes from, e.g. a Crew pocket
  category   text not null default '' check (char_length(category) <= 40),
  payer      uuid references public.profiles (id) on delete set null,      -- null = shared
  split      jsonb not null default '{}'::jsonb,                           -- {user_id: percent}; empty = even
  link       text not null default '' check (char_length(link) <= 300),
  notes      text not null default '' check (char_length(notes) <= 1000),
  remind_days int not null default 2 check (remind_days between 0 and 14),
  archived   boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index bills_home_idx on public.bills (home_id) where not archived;
alter table public.bills enable row level security;
create policy "members" on public.bills for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.bills to authenticated;

create table public.bill_payments (
  id        uuid primary key default gen_random_uuid(),
  home_id   uuid not null references public.homes (id) on delete cascade,
  bill_id   uuid not null references public.bills (id) on delete cascade,
  due       date not null,
  amount    numeric(10, 2),
  paid_on   date not null default (now() at time zone 'America/New_York')::date,
  paid_by   uuid references public.profiles (id) on delete set null,
  auto      boolean not null default false,  -- logged by autopay, not by a person
  note      text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (bill_id, due)
);
create index bill_payments_home_idx on public.bill_payments (home_id, paid_on desc);
alter table public.bill_payments enable row level security;
create policy "members" on public.bill_payments for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.bill_payments to authenticated;

-- How a home budgets: how often each person gets paid, and a cushion for bills that vary.
create table public.money_prefs (
  home_id  uuid primary key references public.homes (id) on delete cascade,
  paydays  jsonb not null default '{}'::jsonb,   -- {user_id: 'weekly'|'biweekly'|'semimonthly'|'monthly'}
  cushion  int not null default 10 check (cushion between 0 and 50)   -- percent extra on bills that vary
);
alter table public.money_prefs enable row level security;
create policy "members" on public.money_prefs for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.money_prefs to authenticated;

create function public.next_bill_date(d date, cadence text)
returns date language sql immutable as $$
  select case cadence
    when 'weekly' then d + 7
    when 'biweekly' then d + 14
    when 'monthly' then (d + interval '1 month')::date
    when 'every2months' then (d + interval '2 months')::date
    when 'quarterly' then (d + interval '3 months')::date
    when 'twiceyearly' then (d + interval '6 months')::date
    when 'yearly' then (d + interval '1 year')::date
    else null end;
$$;

-- Autopay bills whose day has passed get logged as paid and roll forward on their own.
create function public.bills_catch_up(p_home uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  b record;
  n int := 0;
begin
  if (select auth.uid()) is not null and not public.is_member(p_home) then return 0; end if;
  for b in select * from public.bills where home_id = p_home and autopay and not archived and next_due is not null and next_due < today loop
    while b.next_due is not null and b.next_due < today loop
      insert into public.bill_payments (home_id, bill_id, due, amount, paid_on, auto)
        values (b.home_id, b.id, b.next_due, b.amount, b.next_due, true) on conflict (bill_id, due) do nothing;
      b.next_due := public.next_bill_date(b.next_due, b.cadence);
      n := n + 1;
    end loop;
    update public.bills set next_due = b.next_due, archived = (b.next_due is null) where id = b.id;
  end loop;
  return n;
end $$;
revoke all on function public.bills_catch_up(uuid) from public, anon;
grant execute on function public.bills_catch_up(uuid) to authenticated;

-- The scheduled nudges ----------------------------------------------------------------------

-- Run every 15 minutes by the scheduler (through the app, which does the sending). Returns the
-- notifications that are due right now and remembers them, so each goes out once:
--   * morning: twice-a-day must-dos whose morning half is still open
--   * evening: must-dos still open (evening halves, daily ones, monthly ones that came due)
--   * bills: a heads-up a couple of days before a bill that isn't on autopay
create function public.push_due(p_secret text)
returns table (endpoint text, p256dh text, auth text, title text, body text, url text, tag text)
language plpgsql security definer set search_path = '' as $$
declare
  now_local timestamp := now() at time zone 'America/New_York';
  h int := extract(hour from now_local)::int;
  today date := now_local::date;
  r record;
  items text[];
  more int;
  k text;
begin
  if p_secret is null or p_secret <> (select value from cohab_private.settings where name = 'cron_secret') then
    raise exception 'not allowed';
  end if;

  -- Roll autopay bills forward for every home.
  perform public.bills_catch_up(id) from public.homes;

  create temp table out_rows (user_id uuid, title text, body text, url text, tag text) on commit drop;

  for r in
    select m.user_id, m.home_id,
           coalesce(p.must_dos, true) as must_dos, coalesce(p.bills, true) as bills,
           coalesce(p.am_hour, 9) as am_hour, coalesce(p.pm_hour, 19) as pm_hour,
           coalesce(cohab_private.quiet_now(p, h), h >= 22 or h < 8) as quiet
    from public.home_members m
    left join public.notify_prefs p on p.user_id = m.user_id
    where exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
  loop
    continue when r.quiet;

    -- Morning: open morning halves of twice-a-day must-dos.
    if r.must_dos and h >= r.am_hour and h < 12 then
      k := 'am:' || today;
      if not exists (select 1 from public.push_log l where l.user_id = r.user_id and l.key = k) then
        select array_agg(distinct coalesce(pt.name, c.name)) into items
        from public.chores c left join public.pets pt on pt.id = c.pet_id
        where c.home_id = r.home_id and not c.archived and c.kind = 'obligation' and c.twice
          and not exists (select 1 from public.completions x where x.chore_id = c.id and x.slot = 'am'
                          and (x.done_at at time zone 'America/New_York')::date = today);
        if items is not null then
          more := greatest(array_length(items, 1) - 3, 0);
          insert into out_rows values (r.user_id, 'Morning must-dos',
            'Still open: ' || array_to_string(items[1:3], ', ') || case when more > 0 then ' and ' || more || ' more' else '' end,
            '/', 'must-am');
          insert into public.push_log (user_id, key) values (r.user_id, k);
        end if;
      end if;
    end if;

    -- Evening: anything must-do that's still open.
    if r.must_dos and h >= r.pm_hour then
      k := 'pm:' || today;
      if not exists (select 1 from public.push_log l where l.user_id = r.user_id and l.key = k) then
        select array_agg(distinct coalesce(pt.name, c.name)) into items
        from public.chores c left join public.pets pt on pt.id = c.pet_id
        where c.home_id = r.home_id and not c.archived and c.kind = 'obligation'
          and ((c.twice and not exists (select 1 from public.completions x where x.chore_id = c.id and x.slot = 'pm'
                                         and (x.done_at at time zone 'America/New_York')::date = today))
            or (not c.twice and c.every_days is not null and not exists (
                  select 1 from public.completions x where x.chore_id = c.id
                  and x.done_at > now() - make_interval(days => c.every_days) + interval '2 hours')));
        if items is not null then
          more := greatest(array_length(items, 1) - 3, 0);
          insert into out_rows values (r.user_id, 'Evening must-dos',
            'Still open: ' || array_to_string(items[1:3], ', ') || case when more > 0 then ' and ' || more || ' more' else '' end,
            '/', 'must-pm');
          insert into public.push_log (user_id, key) values (r.user_id, k);
        end if;
      end if;
    end if;

    -- Bills coming up (not on autopay), once per bill per due date, in the morning or later.
    if r.bills and h >= r.am_hour then
      insert into out_rows
        select r.user_id,
               case when b.next_due = today then b.name || ' is due today'
                    when b.next_due = today + 1 then b.name || ' is due tomorrow'
                    else b.name || ' is due ' || to_char(b.next_due, 'Dy, Mon FMDD') end,
               coalesce('$' || to_char(b.amount, 'FM999,990.00') || case when b.varies then ' (about)' else '' end, 'Amount varies')
                 || case when b.pocket <> '' then ' · from ' || b.pocket else '' end,
               '/bill/' || b.id, 'bill-' || b.id
        from public.bills b
        where b.home_id = r.home_id and not b.archived and not b.autopay and b.next_due is not null
          and b.next_due between today and today + b.remind_days
          and (b.payer is null or b.payer = r.user_id)
          and not exists (select 1 from public.push_log l where l.user_id = r.user_id and l.key = 'bill:' || b.id || ':' || b.next_due);
      insert into public.push_log (user_id, key)
        select r.user_id, 'bill:' || b.id || ':' || b.next_due
        from public.bills b
        where b.home_id = r.home_id and not b.archived and not b.autopay and b.next_due is not null
          and b.next_due between today and today + b.remind_days
          and (b.payer is null or b.payer = r.user_id)
        on conflict do nothing;
    end if;
  end loop;

  delete from public.push_log where sent_at < now() - interval '60 days';

  return query
    select s.endpoint, s.p256dh, s.auth, o.title, o.body, o.url, o.tag
    from out_rows o join public.push_subscriptions s on s.user_id = o.user_id;
end $$;
revoke all on function public.push_due(text) from public;
grant execute on function public.push_due(text) to anon, authenticated;

-- The scheduler: every 15 minutes, ask the app to send whatever is due. The app passes the
-- secret straight back to push_due, so the secret never needs to be copied anywhere.
do $do$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  create extension if not exists pg_net with schema extensions;
  perform cron.unschedule('cohab-reminders') where exists (select 1 from cron.job where jobname = 'cohab-reminders');
  perform cron.schedule('cohab-reminders', '*/15 * * * *', $job$
    select net.http_post(
      url := 'https://cohabapp.vercel.app/api/remind',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cohab-cron', (select value from cohab_private.settings where name = 'cron_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    );
  $job$);
exception when others then
  raise notice 'Reminder schedule not set up: %. Everything else is in; turn on Cron in Supabase and run this block again.', sqlerrm;
end $do$;
