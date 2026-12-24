// "Desvanecer": learning a new verse by reading it several times while its
// words disappear. Each step hides a larger share, and a word that is gone
// stays gone, so what is left is always a subset of what was just read.

import { seededShuffle } from "@/lib/random";
import { planChunks, stageForReps } from "@/lib/srs/chunk";

export type FadeStep = {
  hidden: number; // how many words are missing
  prompt: number; // which of the five instructions goes with it
};

const SHARES = [0, 0.25, 0.5, 0.75, 1];

export function fadeSteps(words: number): FadeStep[] {
  const steps = SHARES.map((share, prompt) => ({ hidden: Math.ceil(words * share), prompt }));
  // In a verse of two or three words, some steps would hide nothing new.
  return steps.filter((s, i) => s.hidden !== steps[i + 1]?.hidden);
}

// The order in which word positions disappear.
export function fadeOrder(words: number, seed: number): number[] {
  return seededShuffle(
    Array.from({ length: words }, (_, i) => i),
    seed,
  );
}

// The part of a long verse that Classic will ask for next, so Fade teaches
// exactly what comes right after it.
export function textToLearn(text: string, repetitions: number): string {
  const plan = planChunks(text);
  return plan.visibleAtStage(stageForReps(repetitions, plan.chunks.length));
}

type Learnable = {
  verse: { srsState: { repetitions: number }; lastPracticedAt: Date | null };
};

// The verse that needs learning most: fewest successful reviews first and,
// among those, the one left alone the longest. That way "Another verse"
// moves on instead of offering the same one again.
export function pickToLearn<T extends Learnable>(pool: readonly T[]): T | undefined {
  return [...pool].sort(
    (a, b) =>
      a.verse.srsState.repetitions - b.verse.srsState.repetitions ||
      (a.verse.lastPracticedAt?.getTime() ?? 0) - (b.verse.lastPracticedAt?.getTime() ?? 0),
  )[0];
}
