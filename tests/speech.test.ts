import { describe, it, expect } from "vitest";
import { gradeFromHeard, heardMask, soundsLike } from "@/lib/speech/align";

const VERSE = "Todo lo puedo en Cristo que me fortalece.";
const count = (m: boolean[]) => m.filter(Boolean).length;

describe("soundsLike", () => {
  it("allows one letter of difference in long words only", () => {
    expect(soundsLike("fortalece", "fortalese")).toBe(true);
    expect(soundsLike("fortalece", "fortaleces")).toBe(true);
    expect(soundsLike("ortalece", "fortalece")).toBe(true);
    expect(soundsLike("fortalece", "fortaleza")).toBe(false);
    expect(soundsLike("que", "qué")).toBe(false);
    expect(soundsLike("en", "el")).toBe(false);
  });
});

describe("heardMask", () => {
  it("lights every word of a perfect recitation, without accents or punctuation", () => {
    expect(heardMask("todo lo puedo en cristo que me fortalece", VERSE)).toEqual(Array(8).fill(true));
    expect(count(heardMask("jehova es mi pastor", "Jehová es mi pastor;"))).toBe(4);
  });

  it("lights words as they arrive", () => {
    expect(heardMask("todo lo puedo", VERSE)).toEqual([true, true, true, false, false, false, false, false]);
    expect(count(heardMask("", VERSE))).toBe(0);
  });

  it("keeps going past a skipped or misheard word", () => {
    const mask = heardMask("todo lo puedo con cristo que me fortalece", VERSE);
    expect(mask).toEqual([true, true, true, false, true, true, true, true]);
  });

  it("ignores repeated phrases and extra words", () => {
    expect(count(heardMask("todo todo lo todo lo puedo eh en cristo que me fortalece amén", VERSE))).toBe(8);
  });

  it("does not reward the right words in the wrong order", () => {
    expect(count(heardMask("fortalece me que cristo en puedo lo todo", VERSE))).toBe(1);
  });
});

describe("gradeFromHeard", () => {
  it("maps the share of words heard to the four grades", () => {
    expect([1, 0.9, 0.6, 0.2].map(gradeFromHeard)).toEqual([5, 4, 3, 1]);
  });
});
