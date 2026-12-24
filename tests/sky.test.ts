import { describe, it, expect } from "vitest";
import { CHAPTERS, CHAPTER_COUNTS, chapterIndexOf } from "@/lib/bible/chapters";
import { BOOK_CODES } from "@/lib/bible/reference";
import {
  BOOK_ANCHORS,
  CHAPTER_POINTS,
  CHAPTER_SECTIONS,
  CHAPTER_SPACING,
  SECTIONS,
  constellationLines,
  starPoint,
} from "@/lib/sky/layout";
import { buildStars, skyTotals, type SkyVerse } from "@/lib/sky/buildSky";
import { isUnpracticed, retention } from "@/lib/srs/retention";
import { INITIAL_SRS_STATE, type SrsState } from "@/db/schema";

const NOW = Date.UTC(2026, 0, 31);
const DAY = 86_400_000;

function srs(over: Partial<SrsState>): SrsState {
  return { ...INITIAL_SRS_STATE, repetitions: 3, interval: 10, ...over };
}
const dueIn = (days: number) => new Date(NOW + days * DAY).toISOString();

describe("chapters", () => {
  it("covers the 1189 chapters of the 66 books", () => {
    expect(Object.keys(CHAPTER_COUNTS).sort()).toEqual([...BOOK_CODES].sort());
    expect(CHAPTERS).toHaveLength(1189);
    const matthew = chapterIndexOf("MAT.1.1")!;
    expect(matthew).toBe(929);
    expect(CHAPTERS.length - matthew).toBe(260);
  });

  it("finds the chapter a reference starts in", () => {
    expect(chapterIndexOf("GEN.1.1")).toBe(0);
    expect(chapterIndexOf("REV.22.21")).toBe(1188);
    expect(CHAPTERS[chapterIndexOf("ROM.8.28-ROM.8.30")!]).toEqual({ book: "ROM", chapter: 8 });
    expect(CHAPTERS[chapterIndexOf("PSA.999.1")!]).toEqual({ book: "PSA", chapter: 150 });
    expect(chapterIndexOf("XXX.1.1")).toBeNull();
  });
});

describe("sky layout", () => {
  it("places every chapter inside the unit disc, Genesis inside and Revelation outside", () => {
    expect(CHAPTER_POINTS).toHaveLength(1189);
    const r = CHAPTER_POINTS.map((p) => Math.hypot(p.x, p.y));
    expect(Math.max(...r)).toBeLessThanOrEqual(1);
    expect(r[0]!).toBeLessThan(0.08);
    expect(r[1188]!).toBeGreaterThan(0.9);
  });

  it("never stacks two chapters on the same spot", () => {
    let min = Infinity;
    for (let i = 0; i < CHAPTER_POINTS.length; i++) {
      for (let j = i + 1; j < CHAPTER_POINTS.length; j++) {
        const a = CHAPTER_POINTS[i]!;
        const b = CHAPTER_POINTS[j]!;
        min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y));
      }
    }
    expect(min).toBeGreaterThan(CHAPTER_SPACING * 0.1);
  });

  it("assigns every section and anchors every book", () => {
    expect(new Set(CHAPTER_SECTIONS)).toEqual(new Set(SECTIONS));
    expect(CHAPTER_SECTIONS[chapterIndexOf("DEU.34.1")!]).toBe("law");
    expect(CHAPTER_SECTIONS[chapterIndexOf("JOS.1.1")!]).toBe("history");
    expect(CHAPTER_SECTIONS[chapterIndexOf("ACT.1.1")!]).toBe("gospels");
    expect(CHAPTER_SECTIONS[chapterIndexOf("ROM.1.1")!]).toBe("letters");
    expect(CHAPTER_SECTIONS[1188]).toBe("revelation");
    expect(BOOK_ANCHORS.map((a) => a.book)).toEqual([...BOOK_CODES]);
    for (const a of BOOK_ANCHORS) expect(CHAPTERS[a.index]!.book).toBe(a.book);
  });

  it("keeps extra verses of a chapter near its star without covering it", () => {
    const base = starPoint(100, 0);
    for (let n = 1; n < 12; n++) {
      const p = starPoint(100, n);
      const d = Math.hypot(p.x - base.x, p.y - base.y);
      expect(d).toBeGreaterThan(CHAPTER_SPACING * 0.4);
      expect(d).toBeLessThan(CHAPTER_SPACING);
    }
  });
});

describe("constellationLines", () => {
  it("joins every star with the shortest tree", () => {
    const line = [0, 3, 1, 2].map((x) => ({ x, y: 0 }));
    const lines = constellationLines(line);
    expect(lines).toHaveLength(3);
    const length = lines.reduce((n, [a, b]) => n + Math.abs(line[a]!.x - line[b]!.x), 0);
    expect(length).toBe(3);
  });

  it("needs at least two stars", () => {
    expect(constellationLines([])).toEqual([]);
    expect(constellationLines([{ x: 0, y: 0 }])).toEqual([]);
  });
});

describe("retention", () => {
  it("is 1 right after a review, 0.9 when due, and keeps fading", () => {
    expect(retention(srs({ dueAt: dueIn(10) }), NOW)).toBeCloseTo(1);
    expect(retention(srs({ dueAt: dueIn(0) }), NOW)).toBeCloseTo(0.9);
    expect(retention(srs({ dueAt: dueIn(-10) }), NOW)).toBeCloseTo(0.81);
  });

  it("handles verses that were never practiced or were just failed", () => {
    expect(isUnpracticed(INITIAL_SRS_STATE)).toBe(true);
    expect(retention(INITIAL_SRS_STATE, NOW)).toBe(0);
    expect(retention(srs({ interval: 0, dueAt: dueIn(0) }), NOW)).toBe(0.4);
  });
});

describe("buildStars", () => {
  const verse = (id: string, canonicalRef: string, day: number): SkyVerse => ({
    id,
    canonicalRef,
    color: "sky",
    srsState: INITIAL_SRS_STATE,
    mastery: 0,
    createdAt: new Date(NOW + day * DAY),
    isDue: true,
    text: null,
  });

  it("keeps Bible order, remembers the order added, and counts what is lit", () => {
    const stars = buildStars(
      [verse("a", "JHN.3.16", 0), verse("b", "GEN.1.1", 2), verse("c", "JHN.3.17", 1)],
      "es",
      NOW,
    );
    expect(stars.map((s) => s.id)).toEqual(["b", "a", "c"]);
    expect(stars.map((s) => s.order)).toEqual([2, 0, 1]);
    expect(stars[0]!.label).toBe("Génesis 1:1");
    expect(stars[1]!.chapter).toBe(stars[2]!.chapter);
    expect(stars[1]!.x).not.toBe(stars[2]!.x);
    expect(skyTotals(stars)).toEqual({ chapters: 2, books: 2, lit: 0 });
    const practiced = stars.map((s) => ({ ...s, isNew: s.id !== "a" }));
    expect(skyTotals(practiced).lit).toBe(1);
  });

  it("ignores references it cannot place", () => {
    expect(buildStars([verse("a", "???", 0)], "en", NOW)).toEqual([]);
  });
});
