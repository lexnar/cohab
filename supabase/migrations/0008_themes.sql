-- CoHab: full themes (two new ones, Cream and Rose) and a light/dark choice per person.
-- Paste into the Supabase SQL Editor and click Run (once).

alter table public.profiles drop constraint if exists profiles_color_check;
alter table public.profiles add constraint profiles_color_check
  check (color in ('teal', 'cream', 'purple', 'rose', 'rust', 'blue', 'charcoal'));
alter table public.profiles add column if not exists mode text not null default 'auto'
  check (mode in ('auto', 'light', 'dark'));
