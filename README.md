# CoHab (beta)

A shared home app for Alex and Jenn: chores by room on the real floor plan, a heat map of
where help matters most, private chore ratings you settle together, "bugging me" flags,
and notes, drawings, photos and coupons that open after chores. Built to never feel like
another chore. The design notes live in the claude.ai project ("CoHab design notes").

Next.js 16 + Supabase + Vercel, same setup as Karaoke Passport.

## Setting it up (once)

1. **Supabase**: in the project (region East US, North Virginia), open **SQL Editor**,
   paste all of `supabase/migrations/0001_cohab.sql`, and click **Run**. That creates every
   table, the privacy rules, and the private `notes` storage bucket.
2. **Supabase → Authentication → URL Configuration**: set **Site URL** to your Vercel
   address (for example `https://cohab.vercel.app`) and add
   `https://cohab.vercel.app/auth/callback` under **Redirect URLs**.
3. **Vercel**: Add New → Project → import `cohab`. Under Environment Variables add:
   - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the publishable (anon) key

   Then Deploy. Functions run in Washington, D.C. (`vercel.json`), next to the database.
4. **First sign-in**: Alex signs in with email, picks "Start a home" with the traced floor
   plan. The home screen shows a six-letter code; Jenn signs in and picks "Join a home".
5. **Install it**: open the site on each phone or tablet. iPhone/iPad: Share → Add to Home
   Screen. Android: menu → Install app.

## Notifications and bills (0006)

1. Run `supabase/migrations/0006_push_bills.sql` in the SQL Editor. It also turns on Supabase Cron and schedules
   `cohab-reminders` (every 15 minutes). If it prints "Reminder schedule not set up", turn on the Cron
   integration in Supabase and run the last block of the file again.
2. In Vercel, add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (Settings → Environment Variables, all environments),
   then redeploy. Make new ones with `npx web-push generate-vapid-keys` if they're ever lost; everyone then turns
   notifications on again.
3. Run `supabase/migrations/0007_catch_up.sql` (the end-of-day "anything get done today?" nudge).
4. Run `supabase/migrations/0008_themes.sql` (full themes, Cream and Rose, and the light/dark choice).
5. Each person turns notifications on per device in Settings. iPhone/iPad: only from the home-screen app (iOS 16.4+).

The scheduler calls `/api/remind` with a secret that lives only in the database (`cohab_private.settings`); the
route hands it back to `push_due()`, which checks it, works out what's due, and remembers what it sent.

## How the beta works

- **Must-dos** (pets, meds) are always listed first and never part of rewards.
- **Chores** have a size to start (quick, small, medium, big). Once everyone rates a chore
  under **Tune**, the ratings decide its value. Values stay hidden in daily use.
- **Bugging me**: three flags each. A flagged chore counts for more until it's done; flags
  fade after two weeks.
- **Heat map**: rooms are tinted by what's waiting there. It can be turned off per person.
- **Notes** open after the recipient earns enough by doing chores. Sending is always free.
- **Suggest a tweak**: on every screen. Settings → Tweaks → "Copy all for Claude" gives a
  list to paste back to Claude.

## Working on it

```
npm install
npm run dev      # needs .env.local with the two variables above
npm test         # the value system's rules
npm run lint
```

`lib/value.ts` holds every rule about values, flags, heat, notes and streaks, with tests in
`tests/value.test.ts`.
