-- Sign a display (like the wall frame) in from your phone.
-- The display shows a short code; you type it on your phone; the display signs in as you.
-- Only the server touches this table (with the secret key), so the app's public
-- connection can't read or write it at all.
create table if not exists public.display_pairs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  secret text not null,            -- only the display that asked knows this
  token_hash text,                 -- one-time sign-in, filled in when a phone approves
  user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table public.display_pairs enable row level security;
revoke all on public.display_pairs from anon, authenticated;
grant all on public.display_pairs to service_role;
