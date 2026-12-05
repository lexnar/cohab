import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, baseLevel, baseValue, creditsForLevel, DAY, earnedCredits, flagBoost, isDue, noteQueue, roomHeat, streak, type ChoreLike } from "../lib/value.ts";

const chore = (o: Partial<ChoreLike> = {}): ChoreLike => ({ kind: "chore", every_days: 1, level: 2, custom_value: null, settled_level: null, ...o });
const now = new Date("2026-12-05T20:00:00Z").getTime();

test("sizes double: quick 1, small 2, medium 4, big 8, half steps in between", () => {
  assert.deepEqual([1, 2, 3, 4].map(creditsForLevel), [1, 2, 4, 8]);
  assert.equal(creditsForLevel(2.5), 3);
  assert.equal(creditsForLevel(3.5), 6);
});

test("far-apart ratings count as the middle until settled", () => {
  const b = baseLevel(chore(), [2, 4], 2);
  assert.deepEqual(b, { level: 3, farApart: true, settled: false });
  assert.equal(baseLevel(chore({ settled_level: 4 }), [2, 4], 2).level, 4);
  assert.equal(baseLevel(chore(), [3, 3], 2).farApart, false);
  // Only one person has rated: not flagged yet, uses what's there.
  assert.equal(baseLevel(chore(), [4], 2).farApart, false);
  assert.equal(baseValue(chore({ custom_value: 5 }), [1, 1], 2), 5);
});

test("flags boost value, capped at double", () => {
  assert.equal(flagBoost(0, 2), 1);
  assert.equal(flagBoost(1, 2), 1.5);
  assert.equal(flagBoost(2, 2), 2);
  assert.equal(flagBoost(5, 2), 2);
});

test("keeping up beats catching up", () => {
  // Dishwasher daily (small, 2) for a week vs a full sink once (big, 8).
  const daily = 7 * earnedCredits({ chore: chore({ level: 2 }), base: 2, flaggers: 0, members: 2, timesToday: 0, lastDone: new Date(now - DAY), now });
  const pile = earnedCredits({ chore: chore({ level: 4, every_days: 7 }), base: 8, flaggers: 0, members: 2, timesToday: 0, lastDone: new Date(now - 30 * DAY), now });
  assert.ok(daily > pile);
});

test("repeats the same day pay half, then nothing", () => {
  const args = { chore: chore(), base: 4, flaggers: 0, members: 2, lastDone: null, now };
  assert.equal(earnedCredits({ ...args, timesToday: 0 }), 4);
  assert.equal(earnedCredits({ ...args, timesToday: 1 }), 2);
  assert.equal(earnedCredits({ ...args, timesToday: 2 }), 0);
});

test("obligations always earn 1 and are never boosted", () => {
  assert.equal(earnedCredits({ chore: chore({ kind: "obligation" }), base: 8, flaggers: 2, members: 2, timesToday: 0, lastDone: null, now }), 1);
});

test("due by interval, whenever-needed never due", () => {
  assert.equal(isDue({ every_days: 7 }, null, now), true);
  assert.equal(isDue({ every_days: 7 }, new Date(now - 3 * DAY), now), false);
  assert.equal(isDue({ every_days: 1 }, new Date(now - 23 * 60 * 60 * 1000), now), true);
  assert.equal(isDue({ every_days: null }, null, now), false);
});

test("heat: top room is most, others with something waiting are a little", () => {
  assert.deepEqual(roomHeat({ a: 0, b: 3, c: 8 }), { a: "calm", b: "little", c: "most" });
  assert.deepEqual(roomHeat({ a: 0 }), { a: "calm" });
});

test("notes open in order as credits come in", () => {
  const pending = [
    { id: "n1", cost: 2, created_at: "2026-12-01T00:00:00Z" },
    { id: "n2", cost: 5, created_at: "2026-12-02T00:00:00Z" },
  ];
  const earned = [
    { credits: 1, done_at: "2026-11-30T00:00:00Z" }, // before: doesn't count
    { credits: 4, done_at: "2026-12-03T00:00:00Z" },
  ];
  const q = noteQueue(pending, earned);
  assert.deepEqual(q.open, ["n1"]);
  assert.deepEqual(q.next, { id: "n2", remaining: 3, cost: 5 });
});

test("streak forgives one missed day a week", () => {
  const today = "2026-12-05";
  const days = new Set([today, addDays(today, -1), addDays(today, -3), addDays(today, -4)]);
  assert.equal(streak(days, today).days, 4); // -2 was forgiven
  const twoMisses = new Set([today, addDays(today, -2), addDays(today, -4)]);
  assert.equal(streak(twoMisses, today).days, 2); // -1 forgiven, -3 breaks it
  const atRisk = streak(new Set([addDays(today, -2), addDays(today, -3)]), today);
  assert.equal(atRisk.keepAlive, true);
  assert.equal(atRisk.todayDone, false);
});
