// The value system: how much a chore is worth, how flags change that, which rooms need
// the most help, and when a note opens. Pure functions only, so they can be tested.
// None of these numbers are shown in daily use; people see meters and words instead.

export const DAY = 24 * 60 * 60 * 1000;

// How much a chore takes out of someone, from the rating scale.
export const LEVELS = [
  { level: 1, name: "Easy", hint: "I barely notice it" },
  { level: 2, name: "Fine", hint: "A normal chore" },
  { level: 3, name: "Draining", hint: "I have to work up to it" },
  { level: 4, name: "I dread it", hint: "It sits on my mind" },
] as const;

export const SIZE_NAMES: Record<number, string> = { 1: "Quick", 2: "Small", 3: "Medium", 4: "Big" };

// Each step up the scale doubles the credits: 1, 2, 4, 8. Half steps land in between.
const CREDITS: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 8 };
export function creditsForLevel(level: number): number {
  const l = Math.min(4, Math.max(1, level));
  const lo = Math.floor(l);
  const hi = Math.ceil(l);
  if (lo === hi) return CREDITS[lo];
  return Math.round(CREDITS[lo] + (CREDITS[hi] - CREDITS[lo]) * (l - lo));
}

export type ChoreLike = {
  kind: "chore" | "obligation";
  every_days: number | null;
  level: number;
  custom_value: number | null;
  settled_level: number | null;
};

// Rounds to the nearest half step, so "between Fine and Draining" stays possible.
const half = (n: number) => Math.round(n * 2) / 2;

// The level a chore counts as, and whether the people in the home see it very differently.
// ratings: every rating that exists for the chore. members: how many people live there.
export function baseLevel(chore: ChoreLike, ratings: number[], members: number) {
  const everyone = members > 0 && ratings.length >= members;
  const spread = ratings.length ? Math.max(...ratings) - Math.min(...ratings) : 0;
  const farApart = everyone && spread >= 2;
  if (chore.settled_level != null) return { level: Number(chore.settled_level), farApart: false, settled: true };
  // Ratings only count once everyone has rated, so the value is the same whoever looks.
  if (!everyone) return { level: chore.level, farApart: false, settled: false };
  // Until it's settled, a chore rated far apart counts as the middle.
  const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  return { level: half(avg), farApart, settled: false };
}

export function baseValue(chore: ChoreLike, ratings: number[], members: number): number {
  if (chore.custom_value != null) return chore.custom_value;
  return creditsForLevel(baseLevel(chore, ratings, members).level);
}

// "Bugging me": one of two people flagging it makes it worth half again; everyone
// flagging it doubles it. Never more than double.
export function flagBoost(flaggers: number, members: number): number {
  if (flaggers <= 0 || members <= 0) return 1;
  return Math.min(2, 1 + flaggers / members);
}

// Flags fade on their own after two weeks, so old stress doesn't hang around.
export const FLAG_LIFETIME = 14 * DAY;
export const FLAGS_EACH = 3;
export const flagIsLive = (createdAt: string | Date, now: number) => now - new Date(createdAt).getTime() < FLAG_LIFETIME;

// A chore is due when it hasn't been done within its interval. "Whenever needed" chores
// (no interval) are never due by the clock. A couple of hours of slack so "daily" at 8 PM
// counts as due again the next evening.
export function isDue(chore: Pick<ChoreLike, "every_days">, lastDone: string | Date | null, now: number): boolean {
  if (chore.every_days == null) return false;
  if (!lastDone) return true;
  return now - new Date(lastDone).getTime() >= chore.every_days * DAY - 2 * 60 * 60 * 1000;
}

// What a completion earns.
// - Obligations (pets, meds) always earn 1, so they count toward the together total, but
//   they're never boosted and never part of the game.
// - Catching up never pays more than keeping up: a chore earns its value once, however
//   long it waited.
// - Doing it again soon pays less: a second time the same day (or before half its interval
//   has passed) earns half, a third time the same day earns nothing.
export function earnedCredits(args: {
  chore: ChoreLike;
  base: number;
  flaggers: number;
  members: number;
  timesToday: number; // completions of this chore already logged today, by anyone
  lastDone: string | Date | null;
  now: number;
}): number {
  const { chore, base, flaggers, members, timesToday, lastDone, now } = args;
  if (chore.kind === "obligation") return 1;
  const full = Math.round(base * flagBoost(flaggers, members));
  if (timesToday >= 2) return 0;
  if (timesToday === 1) return Math.max(1, Math.round(full / 2));
  if (lastDone && chore.every_days && chore.every_days > 1 && now - new Date(lastDone).getTime() < (chore.every_days * DAY) / 2) {
    return Math.max(1, Math.round(full / 2));
  }
  return full;
}

// Heat: where help matters most. Each room scores the current value of its chores that
// are due or flagged. Obligations never count. The top room is "most", any other room
// with something waiting is "a little", the rest are calm.
export type Heat = "calm" | "little" | "most";
export function roomHeat(scores: Record<string, number>): Record<string, Heat> {
  const top = Math.max(0, ...Object.values(scores));
  const out: Record<string, Heat> = {};
  for (const [id, s] of Object.entries(scores)) out[id] = s <= 0 ? "calm" : s >= top ? "most" : "little";
  return out;
}

// Notes open in the order they were sent. Credits earned after the oldest waiting note was
// sent go to it first; whatever's left over goes to the next one.
export type PendingNote = { id: string; cost: number; created_at: string };
export function noteQueue(pending: PendingNote[], earnings: { credits: number; done_at: string }[]) {
  const sorted = [...pending].sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (!sorted.length) return { open: [] as string[], next: null as null | { id: string; remaining: number; cost: number } };
  const since = sorted[0].created_at;
  let pool = earnings.filter((e) => e.done_at > since).reduce((a, e) => a + e.credits, 0);
  const open: string[] = [];
  for (const n of sorted) {
    if (pool >= n.cost) {
      open.push(n.id);
      pool -= n.cost;
    } else {
      return { open, next: { id: n.id, remaining: n.cost - pool, cost: n.cost } };
    }
  }
  return { open, next: null };
}

// The home's streak: days in a row where someone did at least one chore. Today doesn't
// break it until today is over. Missing one day a week is forgiven, BeReal style: the
// streak keeps going, and the app says so kindly.
export function streak(doneDays: Set<string>, today: string) {
  let days = 0;
  let savesUsed: string[] = [];
  let d = today;
  const todayDone = doneDays.has(today);
  for (let i = 0; i < 400; i++) {
    if (doneDays.has(d)) days++;
    else if (d !== today) {
      const recentSave = savesUsed.some((s) => daysBetween(d, s) < 7);
      if (recentSave) break;
      savesUsed = [...savesUsed, d];
    }
    d = addDays(d, -1);
  }
  // "Don't lose your streak": yesterday was missed but the day before wasn't, so doing one
  // thing today keeps it going.
  const yesterdayMissed = !doneDays.has(addDays(today, -1));
  const keepAlive = yesterdayMissed && doneDays.has(addDays(today, -2));
  return { days, todayDone, keepAlive };
}

export function addDays(day: string, n: number): string {
  const t = new Date(`${day}T12:00:00Z`).getTime() + n * DAY;
  return new Date(t).toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.abs(new Date(`${a}T12:00:00Z`).getTime() - new Date(`${b}T12:00:00Z`).getTime()) / DAY;
