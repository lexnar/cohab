-- CoHab: month-by-month tracking for bills that are behind, scheduled payments, and bill
-- deadlines (like extending a deferment) with a reminder a week before and the day before.
-- Paste into the Supabase SQL Editor and click Run (once), after 0006-0009.

alter table public.bill_payments
  add column if not exists scheduled boolean not null default false;  -- set up to go out on paid_on

alter table public.bills
  add column if not exists deadline date,
  add column if not exists deadline_note text not null default '' check (char_length(deadline_note) <= 120),
  add column if not exists deadline_if_behind boolean not null default true;

create or replace function public.push_due(p_secret text)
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
           coalesce(p.catch_up, true) as catch_up, coalesce(p.catch_up_hour, 21) as catch_up_hour,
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

    -- End of day: nobody logged anything today. It may all have happened; this is the chance
    -- to put it in. Never sent if anyone checked off anything today.
    if r.catch_up and h >= r.catch_up_hour then
      k := 'catchup:' || today;
      if not exists (select 1 from public.push_log l where l.user_id = r.user_id and l.key = k)
         and not exists (select 1 from public.completions x where x.home_id = r.home_id
                         and (x.done_at at time zone 'America/New_York')::date = today) then
        insert into out_rows values (r.user_id, 'Anything get done today?',
          'Nothing''s been logged yet. If it happened, tap to catch it up.', '/catchup', 'catchup');
        insert into public.push_log (user_id, key) values (r.user_id, k);
      end if;
    end if;

    -- Bill deadlines (like extending a deferment): a week before and the day before. With
    -- "only while behind", skipped once the bill is caught up.
    if r.bills and h >= r.am_hour then
      insert into out_rows
        select r.user_id,
               b.name || ': ' || coalesce(nullif(b.deadline_note, ''), 'deadline coming up'),
               case when b.deadline = today + 1 then 'That''s tomorrow.' else 'By ' || to_char(b.deadline, 'Dy, Mon FMDD') || '.' end,
               '/bill/' || b.id, 'deadline-' || b.id
        from public.bills b
        where b.home_id = r.home_id and not b.archived and b.deadline is not null
          and (b.deadline - today) in (7, 1)
          and (not b.deadline_if_behind or (b.next_due is not null and b.next_due <= today))
          and not exists (select 1 from public.push_log l where l.user_id = r.user_id
                          and l.key = 'deadline:' || b.id || ':' || b.deadline || ':' || (b.deadline - today));
      insert into public.push_log (user_id, key)
        select r.user_id, 'deadline:' || b.id || ':' || b.deadline || ':' || (b.deadline - today)
        from public.bills b
        where b.home_id = r.home_id and not b.archived and b.deadline is not null
          and (b.deadline - today) in (7, 1)
          and (not b.deadline_if_behind or (b.next_due is not null and b.next_due <= today))
        on conflict do nothing;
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
