-- Timing: how long things really take. A completion can carry the minutes it took, either
-- picked after the fact ("about 15 min") or measured with a timer (tap the tag again, or
-- Stop, to end it). The data teaches each chore its real size and rhythm over time.
alter table public.completions add column if not exists minutes numeric(6, 1) check (minutes > 0 and minutes <= 1440);
alter table public.completions add column if not exists timer_started_at timestamptz;
create index if not exists completions_timer_idx on public.completions (user_id) where timer_started_at is not null;

-- You can add or change the time on your own entries.
drop policy if exists "time your own" on public.completions;
create policy "time your own" on public.completions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (minutes, timer_started_at, done_at) on public.completions to authenticated;
