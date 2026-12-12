-- CoHab: the household sign dictionary. Signs a pet knows (Prophet is deaf, so these are
-- his whole vocabulary) and signs the people are learning. Each sign can carry a photo or a
-- short clip of one of you doing it, the ASL word it comes from, and how well the pet knows it.
-- Paste into the Supabase SQL Editor and click Run (once).

create table public.signs (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  pet_id     uuid references public.pets (id) on delete set null,      -- null: ours (people learning ASL)
  kind       text not null default 'sign' check (kind in ('sign', 'cue')), -- cue: getting attention, waking, touch
  meaning    text not null check (char_length(meaning) between 1 and 60),
  origin     text not null default 'asl' check (origin in ('asl', 'adapted', 'ours', 'gesture')),
  asl_word   text not null default '' check (char_length(asl_word) <= 40), -- the ASL word it's based on, e.g. TOILET for "potty"
  how        text not null default '' check (char_length(how) <= 600),
  status     text check (status in ('learning', 'sometimes', 'home', 'anywhere')),
  media_path text,                                                       -- in the private "signs" bucket
  media_kind text check (media_kind in ('photo', 'clip')),
  ref_url    text not null default '' check (char_length(ref_url) <= 300),
  position   int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index signs_home_idx on public.signs (home_id, pet_id);
alter table public.signs enable row level security;
create policy "members" on public.signs for all to authenticated
  using (public.is_member(home_id)) with check (public.is_member(home_id));
grant select, insert, update, delete on public.signs to authenticated;

-- Photos and short clips: files live under <home id>/..., members only. Up to 40 MB, so a
-- few seconds of phone video fits.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signs', 'signs', false, 41943040, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;
create policy "home members read sign media" on storage.objects for select to authenticated
  using (bucket_id = 'signs' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "home members add sign media" on storage.objects for insert to authenticated
  with check (bucket_id = 'signs' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "home members remove sign media" on storage.objects for delete to authenticated
  using (bucket_id = 'signs' and public.is_member(((storage.foldername(name))[1])::uuid));

-- Prophet's first two: his yes marker and potty.
insert into public.signs (home_id, pet_id, kind, meaning, origin, asl_word, how, ref_url, position)
select p.home_id, p.id, 'sign', 'Yes / good boy', 'gesture', '',
       'Thumbs up, held where he can see it. His yes marker: it means he got it right and a treat or praise is coming.',
       '', 0
from public.pets p where p.slug = 'prophet';

insert into public.signs (home_id, pet_id, kind, meaning, origin, asl_word, how, ref_url, position)
select p.home_id, p.id, 'sign', 'Potty', 'asl', 'TOILET',
       'ASL TOILET (also BATHROOM): make a T (thumb tucked between your pointer and middle fingers), palm facing out, and give it a small shake side to side.',
       'https://www.lifeprint.com/asl101/pages-signs/t/toilet.htm', 1
from public.pets p where p.slug = 'prophet';

-- Sit, stand and lay down: ASL, one-handed so he can read them from across the room.
insert into public.signs (home_id, pet_id, kind, meaning, origin, asl_word, how, ref_url, position)
select p.home_id, p.id, 'sign', v.meaning, 'adapted', v.word, v.how, v.ref, v.pos
from public.pets p
cross join (values
  ('Sit', 'SIT', 'ASL SIT, one hand only: pointer and middle fingers together and curled over, like legs sitting on the edge of a bench. (Full ASL sets them on the other hand''s two fingers; we skip the bottom hand.)',
   'https://www.lifeprint.com/asl101/pages-signs/s/sit.htm', 2),
  ('Stand', 'STAND', 'Pointer and middle fingers straight and spread in a V, pointed at the ground, like legs standing. (Full ASL stands them on the other palm; we skip it.)',
   'https://www.lifeprint.com/asl101/pages-signs/s/stand.htm', 3),
  ('Lay down', 'LIE-DOWN', 'The same V (pointer and middle fingers straight and spread), turned palm up, like legs lying down. (Full ASL lays the back of the V in the other palm, like legs on a bed; we skip the bottom hand.)',
   'https://www.lifeprint.com/asl101/pages-signs/l/lie-down.htm', 4)
) as v(meaning, word, how, ref, pos)
where p.slug = 'prophet';

insert into public.signs (home_id, pet_id, kind, meaning, origin, asl_word, how, ref_url, position)
select p.home_id, p.id, 'sign', 'Outside', 'asl', 'OUTSIDE',
       'ASL OUTSIDE: one hand, open, pulls up and away while the fingers close to the thumb, done twice (once means go out).',
       'https://www.lifeprint.com/asl101/pages-signs/o/outside.htm', 5
from public.pets p where p.slug = 'prophet';

insert into public.signs (home_id, pet_id, kind, meaning, origin, asl_word, how, ref_url, position)
select p.home_id, p.id, 'sign', 'See you later', 'asl', 'SEE-YOU-LATER',
       'ASL SEE YOU LATER. It''s its own sign, not SEE plus LATER, so add a clip of how you do it.',
       '', 6
from public.pets p where p.slug = 'prophet';
