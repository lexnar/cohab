-- Countdowns: a chore can start a timer when it's logged (the washer: 55 minutes). When it runs
-- out, everyone gets a nudge, and the next step (move it to the dryer) is offered. Logging the
-- next step clears it. Undo on the chore removes its countdown too.
alter table public.chores add column if not exists timer_minutes int check (timer_minutes between 1 and 600);
alter table public.chores add column if not exists timer_label text not null default '';
alter table public.chores add column if not exists then_chore_id uuid references public.chores (id) on delete set null;

create table if not exists public.countdowns (
  id            uuid primary key default gen_random_uuid(),
  home_id       uuid not null references public.homes (id) on delete cascade,
  chore_id      uuid references public.chores (id) on delete cascade,
  completion_id uuid references public.completions (id) on delete cascade,
  label         text not null default '',
  started_by    uuid references public.profiles (id) on delete set null,
  started_at    timestamptz not null default now(),
  ends_at       timestamptz not null,
  then_chore_id uuid references public.chores (id) on delete set null,
  notified_at   timestamptz,
  cleared_at    timestamptz
);
create index if not exists countdowns_live on public.countdowns (home_id) where cleared_at is null;
alter table public.countdowns enable row level security;
drop policy if exists "members" on public.countdowns;
create policy "members" on public.countdowns for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.countdowns to authenticated;

-- Per person: timer nudges on or off.
alter table public.notify_prefs add column if not exists timers boolean not null default true;

-- What's due to send. The person who started it always hears; others unless it's their quiet hours.
create or replace function public.timers_due(p_secret text)
returns table (endpoint text, p256dh text, auth text, title text, body text, url text, tag text)
language plpgsql security definer set search_path = '' as $$
declare
  h int := extract(hour from now() at time zone 'America/New_York')::int;
begin
  if p_secret is null or p_secret <> (select value from cohab_private.settings where name = 'cron_secret') then
    raise exception 'not allowed';
  end if;
  return query
  with due as (
    update public.countdowns c set notified_at = now()
    where c.ends_at <= now() and c.notified_at is null and c.cleared_at is null
    returning c.*
  )
  select s.endpoint, s.p256dh, s.auth,
         (coalesce(nullif(d.label, ''), ch.name) || ' is done')::text,
         (case when nx.name is not null then 'Next: ' || nx.name else 'All done.' end)::text,
         '/'::text,
         ('timer-' || d.id)::text
  from due d
  join public.chores ch on ch.id = d.chore_id
  left join public.chores nx on nx.id = d.then_chore_id
  join public.home_members m on m.home_id = d.home_id
  join public.push_subscriptions s on s.user_id = m.user_id
  left join public.notify_prefs p on p.user_id = m.user_id
  where coalesce(p.timers, true)
    and (m.user_id = d.started_by or not coalesce(cohab_private.quiet_now(p, h), h >= 22 or h < 8));
end $$;
revoke all on function public.timers_due(text) from public;
grant execute on function public.timers_due(text) to anon, authenticated;

-- Check every minute; only call the app when something has actually run out.
do $do$
begin
  perform cron.unschedule('cohab-timers') where exists (select 1 from cron.job where jobname = 'cohab-timers');
  perform cron.schedule('cohab-timers', '* * * * *', $job$
    select net.http_post(
      url := 'https://cohabapp.vercel.app/api/remind?timers=1',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cohab-cron', (select value from cohab_private.settings where name = 'cron_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    )
    where exists (select 1 from public.countdowns where ends_at <= now() and notified_at is null and cleared_at is null);
  $job$);
exception when others then
  raise notice 'Timer schedule not set up: %. Turn on Cron in Supabase and run this block again.', sqlerrm;
end $do$;
