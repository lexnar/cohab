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
5. Run `supabase/migrations/0010_behind_deadlines.sql` (month-by-month tracker, scheduled payments, bill deadlines).
6. Run `supabase/migrations/0012_furniture.sql` (furniture on the floor plan).
7. Run `supabase/migrations/0013_display_pair.sql`, and add `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API Keys → secret key) to Vercel, marked Sensitive. It lets a phone sign in a display (Settings → Sign in a display).
8. Run `supabase/migrations/0014_signs.sql` (the sign dictionary: Prophet's signs, ASL you're learning, photos and clips of each sign).
9. Google Calendar (two-way): run `supabase/migrations/0015_calendar.sql`. In Google Cloud Console make a project,
   enable the Google Calendar API, set up the OAuth consent screen (External; add the two calendar scopes; then
   "Publish app" so sign-ins don't expire after 7 days), and create an OAuth client ID (Web application) with the
   redirect URI `https://cohabapp.vercel.app/api/calendar/callback`. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
   to Vercel (secret marked Sensitive) and redeploy. Then Calendar → Connect Google Calendar.
10. Timing (how long things really take): run `supabase/migrations/0016_timing.sql`.
11. Tags set up in place: run `supabase/migrations/0017_tags.sql`. (Merging chores uses SUPABASE_SECRET_KEY.)
12. GIFs on signs: run `supabase/migrations/0018_sign_gifs.sql`.
13. Countdowns (washer, dryer): run `supabase/migrations/0020_countdowns.sql` (it also schedules a once-a-minute check, which only calls the app when a countdown has run out).
14. Each person turns notifications on per device in Settings. iPhone/iPad: only from the home-screen app (iOS 16.4+).

The scheduler calls `/api/remind` with a secret that lives only in the database (`cohab_private.settings`); the
route hands it back to `push_due()`, which checks it, works out what's due, and remembers what it sent.

## Bank connection (0009, Plaid)

1. Run `supabase/migrations/0009_bank.sql`.
2. In Vercel: `PLAID_CLIENT_ID` and `PLAID_SECRET` (the Production secret from the Plaid dashboard). Optional:
   `PLAID_ENV=sandbox` to test with Plaid's fake banks.
3. Bills tab → Connect Crew. Plaid's own window handles the bank sign-in.

Run `0011_bank_shared.sql` too: the connection, transactions and the "Found in Crew" list are shared by everyone in the
home (finances are merged). The Transactions page is under Bills. CoHab checks the bank when anyone opens it, at most
once an hour. The bank token is stored encrypted with a key made from `PLAID_SECRET`,
so changing that secret means connecting again (which uses one of the free plan's 10 connections). CoHab only reads;
it can't move money. Recurring charges come from Plaid's recurring detection when the plan has it, otherwise from
CoHab's own look at the last year of transactions.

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
