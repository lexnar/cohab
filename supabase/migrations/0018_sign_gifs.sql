-- CoHab: GIFs for signs (like the ones on sign sites). They upload as they are, so they keep moving.
-- Paste into the Supabase SQL Editor and click Run (once).

update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'image/gif')
where id = 'signs' and not ('image/gif' = any (allowed_mime_types));
