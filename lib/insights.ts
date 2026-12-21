// What the logs teach about a chore: how long it really takes, how that changes when it's
// been left a while versus kept up, and how often it actually happens. Plain medians, so a
// single odd day doesn't swing it.

export type Entry = { done_at: string; minutes: number | null };

const DAY = 86_400_000;
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const fmtMinutes = (m: number) => {
  if (m < 60) return `${Math.round(m)} min`;
  const h = Math.floor(m / 60);
  const r = Math.round(m - h * 60);
  return r ? `${h} hr ${r} min` : `${h} hr`;
};

export const sizeFromMinutes = (m: number) => (m <= 5 ? 1 : m <= 15 ? 2 : m <= 45 ? 3 : 4);
export const SIZE_WORD = ["", "Quick", "Small", "Medium", "Big"];

export type Insight = {
  count: number;
  timed: number;
  typical: number | null; // minutes
  lastTook: number | null;
  rhythm: number | null; // days between, typically
  regular: number | null; // minutes when kept up
  aWhile: number | null; // minutes when it's been a while
  aWhileAfter: number | null; // days: what "a while" means for this chore
  suggestSize: number | null;
  suggestEvery: number | null;
};

export function learn(entries: Entry[], everyDays: number | null, level: number): Insight {
  const list = [...entries].sort((a, b) => a.done_at.localeCompare(b.done_at));
  const gaps = list.slice(1).map((e, i) => (Date.parse(e.done_at) - Date.parse(list[i].done_at)) / DAY);
  const rhythm = list.length >= 3 ? median(gaps.filter((g) => g > 0.1)) : null;

  const timedList = list.map((e, i) => ({ m: e.minutes, gap: i ? gaps[i - 1] : null })).filter((x): x is { m: number; gap: number | null } => x.m != null && x.m > 0);
  const typical = median(timedList.map((x) => x.m));
  // "Kept up" is measured against how often it really happens, falling back to the set schedule.
  const expected = rhythm ?? everyDays;
  const cut = expected ? Math.max(expected * 1.5, expected + 1) : null;
  const regularList = cut ? timedList.filter((x) => x.gap != null && x.gap <= cut).map((x) => x.m) : [];
  const whileList = cut ? timedList.filter((x) => x.gap != null && x.gap > cut).map((x) => x.m) : [];

  const suggestSize = timedList.length >= 3 && typical != null && sizeFromMinutes(typical) !== level ? sizeFromMinutes(typical) : null;
  let suggestEvery: number | null = null;
  if (rhythm != null && list.length >= 4) {
    const r = rhythm < 1.5 ? 1 : Math.round(rhythm);
    if (everyDays == null || Math.abs(r - everyDays) / everyDays > 0.5) suggestEvery = Math.min(365, Math.max(1, r));
  }

  return {
    count: list.length,
    timed: timedList.length,
    typical,
    lastTook: timedList.length ? timedList[timedList.length - 1].m : null,
    rhythm,
    regular: regularList.length >= 2 ? median(regularList) : null,
    aWhile: whileList.length >= 2 ? median(whileList) : null,
    aWhileAfter: cut ? Math.round(cut) : null,
    suggestSize,
    suggestEvery,
  };
}

export const everyWords = (d: number) => (d <= 1 ? "every day" : d === 7 ? "every week" : d === 14 ? "every 2 weeks" : d >= 28 && d <= 31 ? "every month" : `every ${d} days`);
