// Estimated memory strength, from 0 (gone) to 1 (fresh).
//
// The scheduler plans each review for the moment recall is expected to drop
// to about 90 percent. Running the same exponential curve backwards gives an
// estimate for any other moment: 0.9 ^ (days since review / interval). It is
// used for display only (the brightness of a star in the sky) and never
// feeds back into scheduling.

import type { SrsState } from "@/db/schema";

const DAY_MS = 86_400_000;
const RECALL_WHEN_DUE = 0.9;
// A verse that was just failed has no interval to measure against.
const LAPSED = 0.4;

export function isUnpracticed(srs: SrsState): boolean {
  return srs.repetitions === 0 && srs.interval === 0;
}

export function retention(srs: SrsState, now: number): number {
  if (isUnpracticed(srs)) return 0;
  if (srs.interval <= 0) return LAPSED;
  const reviewedAt = new Date(srs.dueAt).getTime() - srs.interval * DAY_MS;
  const elapsedDays = Math.max(0, now - reviewedAt) / DAY_MS;
  return Math.pow(RECALL_WHEN_DUE, elapsedDays / srs.interval);
}
