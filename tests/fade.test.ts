import { describe, expect, it } from "vitest";
import { fadeOrder, fadeSteps, pickToLearn, textToLearn } from "@/lib/srs/fade";

describe("fadeSteps", () => {
  it("goes from the whole verse to nothing in five steps", () => {
    expect(fadeSteps(20).map((s) => s.hidden)).toEqual([0, 5, 10, 15, 20]);
    expect(fadeSteps(20).map((s) => s.prompt)).toEqual([0, 1, 2, 3, 4]);
  });

  it("drops the steps that would change nothing in a very short verse", () => {
    for (const words of [1, 2, 3, 4]) {
      const hidden = fadeSteps(words).map((s) => s.hidden);
      expect(new Set(hidden).size).toBe(hidden.length);
      expect(hidden[0]).toBe(0);
      expect(hidden.at(-1)).toBe(words);
    }
  });

  it("always ends on the last instruction", () => {
    for (const words of [1, 2, 3, 30]) expect(fadeSteps(words).at(-1)!.prompt).toBe(4);
  });
});

describe("fadeOrder", () => {
  it("covers every word once, in the same order for the same seed", () => {
    const order = fadeOrder(12, 7);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i));
    expect(fadeOrder(12, 7)).toEqual(order);
  });
});

describe("textToLearn", () => {
  const long = Array.from({ length: 60 }, (_, i) => `palabra${i}`).join(" ");

  it("gives a short verse whole", () => {
    expect(textToLearn("Jehová es mi pastor; nada me faltará.", 0)).toBe("Jehová es mi pastor; nada me faltará.");
  });

  it("starts a long verse with its first part and grows with practice", () => {
    const first = textToLearn(long, 0);
    expect(first.split(" ")).toHaveLength(20);
    expect(textToLearn(long, 9)).toBe(long);
  });
});

describe("pickToLearn", () => {
  const verse = (id: string, repetitions: number, practiced: string | null) => ({
    id,
    verse: { srsState: { repetitions }, lastPracticedAt: practiced ? new Date(practiced) : null },
  });

  it("prefers the least known verse, then the one left alone the longest", () => {
    const pool = [
      verse("known", 6, null),
      verse("today", 0, "2026-01-02"),
      verse("never", 0, null),
      verse("yesterday", 0, "2026-01-01"),
    ];
    expect(pickToLearn(pool)?.id).toBe("never");
    expect(pickToLearn(pool.filter((v) => v.id !== "never"))?.id).toBe("yesterday");
  });

  it("has nothing to offer from an empty pool", () => {
    expect(pickToLearn([])).toBeUndefined();
  });
});
