// Daily streak (specs.md §6.6).
//
// Streak rolls over at midnight in the user's timezone. Completing any
// practice session — Classic, First-letter, Typed, Scramble, Match, Gap —
// counts. A "day" is a calendar date in the user's tz; UTC dates are not
// used because a user in Asia would otherwise see their streak reset
// mid-evening.
//
// Logic:
//   - Same tz-day as `lastStreakAt`: no change.
//   - One tz-day after `lastStreakAt`: current += 1, best = max(best, current).
//   - Two or more tz-days after: streak resets to 1 (today).
//   - First ever session (lastStreakAt = null): current = 1, best = 1.
//
// The user's timezone is captured at sign-in (lib/auth/session.ts) and
// stored as an IANA string. If it's missing we fall back to UTC.

import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

export type StreakState = {
  currentStreak: number;
  bestStreak: number;
  // Stored as a Postgres `date` — no time component. We pass it in as the
  // Date Drizzle returns for date columns OR the ISO string we'd insert.
  lastStreakAt: string | null;
};

export type StreakInputs = {
  state: StreakState;
  tz: string | null;
  now?: Date;
};

export function applyPracticeForStreak({
  state,
  tz,
  now = new Date(),
}: StreakInputs): StreakState {
  const zone = tz?.trim() ? tz : "UTC";
  const today = dayjs(now).tz(zone).format("YYYY-MM-DD");

  if (!state.lastStreakAt) {
    return {
      currentStreak: 1,
      bestStreak: Math.max(state.bestStreak, 1),
      lastStreakAt: today,
    };
  }

  const last = dayjs.tz(state.lastStreakAt, zone).format("YYYY-MM-DD");
  if (last === today) return state;

  const yesterday = dayjs(now).tz(zone).subtract(1, "day").format("YYYY-MM-DD");
  if (last === yesterday) {
    const next = state.currentStreak + 1;
    return {
      currentStreak: next,
      bestStreak: Math.max(state.bestStreak, next),
      lastStreakAt: today,
    };
  }

  // Gap of 2+ days — start over.
  return {
    currentStreak: 1,
    bestStreak: Math.max(state.bestStreak, 1),
    lastStreakAt: today,
  };
}

// Display-time streak. The persisted `currentStreak` only changes when the
// user practices again, so a user who misses a day and reloads Home before
// practicing would otherwise see yesterday's stale streak (M4 review #6).
// This helper returns 0 when the last practice is older than yesterday in
// the user's tz; the persisted value is left unchanged so the next session
// can still reset it from the original gap.
export function deriveEffectiveStreak({
  state,
  tz,
  now = new Date(),
}: StreakInputs): number {
  if (!state.lastStreakAt) return 0;
  const zone = tz?.trim() ? tz : "UTC";
  const today = dayjs(now).tz(zone).format("YYYY-MM-DD");
  const yesterday = dayjs(now).tz(zone).subtract(1, "day").format("YYYY-MM-DD");
  const last = dayjs.tz(state.lastStreakAt, zone).format("YYYY-MM-DD");
  if (last === today || last === yesterday) return state.currentStreak;
  return 0;
}

// Same-tz-day check used by the queue / stats / Home routes to suppress
// verses that have already been practiced today (specs.md §15.4 second
// clause: recognition modes should reset the due-today indicator). We
// compare in the user's own timezone so a verse practiced after midnight
// UTC but still "yesterday" locally doesn't get incorrectly hidden.
export function isSameTzDay(
  when: Date | string | null | undefined,
  tz: string | null,
  now: Date = new Date(),
): boolean {
  if (!when) return false;
  const zone = tz?.trim() ? tz : "UTC";
  const today = dayjs(now).tz(zone).format("YYYY-MM-DD");
  const day = dayjs(when).tz(zone).format("YYYY-MM-DD");
  return day === today;
}

// Epoch-ms cutoff for the END of today in the user's tz. Everything that
// answers "is this verse due today?" — the practice queue, the Classic
// loader, the Home hero count — compares `srsState.dueAt` against this.
//
// It must be the user's midnight, not UTC's. A user in UTC-10 asking at
// 20:00 local is already 06:00 UTC *tomorrow*; a UTC end-of-day cutoff
// would sit at 14:00 their time and hide every verse scheduled for the
// rest of their evening. Symmetrically, a UTC cutoff leaks tomorrow's
// verses into today for users east of UTC.
export function endOfTzDay(tz: string | null, now: Date = new Date()): number {
  const zone = tz?.trim() ? tz : "UTC";
  const [y, m, d] = dayjs(now).tz(zone).format("YYYY-MM-DD").split("-").map(Number);
  // Increment the calendar date with plain UTC arithmetic — no DST rules are
  // involved in "what is tomorrow's date". The zone is applied once, at the
  // final parse, which is where it actually matters.
  const tomorrow = new Date(Date.UTC(y!, m! - 1, d!) + 86400000)
    .toISOString()
    .slice(0, 10);
  return dayjs.tz(`${tomorrow}T00:00:00`, zone).valueOf() - 1;
}

// Whether a verse belongs to today's review: scheduled for today or earlier
// and not practiced yet today (specs.md §15.4).
export function isDueToday(
  verse: { srsState: { dueAt: string }; lastPracticedAt: Date | null },
  tz: string | null,
  now: Date = new Date(),
): boolean {
  return (
    new Date(verse.srsState.dueAt).getTime() <= endOfTzDay(tz, now) &&
    !isSameTzDay(verse.lastPracticedAt, tz, now)
  );
}

// Current local hour (0-23) in the user's tz — drives the time-of-day
// greeting on Home.
export function localHour(tz: string | null, now: Date = new Date()): number {
  const zone = tz?.trim() ? tz : "UTC";
  return dayjs(now).tz(zone).hour();
}

// A sequential day number (days since the Unix epoch) for the user's LOCAL
// date. Increments by exactly 1 each calendar day in their tz, so callers can
// rotate a daily pick with `n % count` and get a new item every day.
export function localDayNumber(tz: string | null, now: Date = new Date()): number {
  const zone = tz?.trim() ? tz : "UTC";
  const [y, m, d] = dayjs(now).tz(zone).format("YYYY-MM-DD").split("-").map(Number);
  return Math.floor(Date.UTC(y!, m! - 1, d!) / 86400000);
}
