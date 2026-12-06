-- CoHab fix 1: paste into the Supabase SQL Editor and click Run (once). Safe to run again.
--
-- 1. Every account needs a profile row. Accounts made before the first SQL ran (or if the
--    sign-up step missed it) didn't get one, and setting up a home fails without it.
insert into public.profiles (id, display_name)
select id, split_part(coalesce(email, ''), '@', 1) from auth.users
on conflict (id) do nothing;

-- 2. Newer Supabase projects don't always open new tables to signed-in people. The privacy
--    rules still decide which rows anyone sees; this just lets the app ask.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
