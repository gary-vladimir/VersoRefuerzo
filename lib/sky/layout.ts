// Geometry of the sky: the whole Bible as a spiral galaxy.
//
// Each of the 1189 chapters is one point on a spiral that starts at the
// center with Genesis 1 and ends at the rim with Revelation 22. Points are
// evenly spaced along the arm and between turns, so every book is a
// continuous arc and the sections of the Bible read as rings. Coordinates
// live in the unit disc and are fully deterministic: a verse is always in
// the same place in the sky.

import { CHAPTERS } from "@/lib/bible/chapters";

export type Point = { x: number; y: number };

export const SECTIONS = ["law", "history", "poetry", "prophets", "gospels", "letters", "revelation"] as const;
export type Section = (typeof SECTIONS)[number];

const SECTION_ENDS: Array<[lastBook: string, section: Section]> = [
  ["DEU", "law"],
  ["EST", "history"],
  ["SNG", "poetry"],
  ["MAL", "prophets"],
  ["ACT", "gospels"],
  ["JUD", "letters"],
  ["REV", "revelation"],
];

// Cheap repeatable noise in [-0.5, 0.5) so the spiral looks like a night sky
// and not like graph paper.
function noise(n: number): number {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s) - 0.5;
}

const JITTER = 0.55;

function buildChapterPoints(): { points: Point[]; spacing: number } {
  // Unit spacing first, then scaled so the last chapter lands on the rim.
  const raw: Point[] = [];
  let theta = 2.2;
  for (let i = 0; i < CHAPTERS.length; i++) {
    const r = theta / (2 * Math.PI);
    raw.push({
      x: r * Math.cos(theta) + noise(i) * JITTER,
      y: r * Math.sin(theta) + noise(i + 5000) * JITTER,
    });
    theta += 1 / r;
  }
  const rim = Math.max(...raw.map((p) => Math.hypot(p.x, p.y)));
  return { points: raw.map((p) => ({ x: p.x / rim, y: p.y / rim })), spacing: 1 / rim };
}

const built = buildChapterPoints();
export const CHAPTER_POINTS: readonly Point[] = built.points;
// Average distance between neighbouring chapters, in unit-disc coordinates.
export const CHAPTER_SPACING = built.spacing;

export const CHAPTER_SECTIONS: readonly Section[] = (() => {
  let s = 0;
  return CHAPTERS.map((c, i) => {
    const section = SECTION_ENDS[s]![1];
    const isLastOfBook = CHAPTERS[i + 1]?.book !== c.book;
    if (isLastOfBook && c.book === SECTION_ENDS[s]![0]) s += 1;
    return section;
  });
})();

// Where to write each book's name: its middle chapter.
export const BOOK_ANCHORS: ReadonlyArray<{ book: string; index: number }> = (() => {
  const out: { book: string; index: number }[] = [];
  let start = 0;
  CHAPTERS.forEach((c, i) => {
    if (CHAPTERS[i + 1]?.book === c.book) return;
    out.push({ book: c.book, index: Math.floor((start + i) / 2) });
    start = i + 1;
  });
  return out;
})();

// Position of the nth verse (0-based) the user has in one chapter. The first
// sits on the chapter's own point; the rest circle around it.
export function starPoint(chapterIndex: number, nth: number): Point {
  const p = CHAPTER_POINTS[chapterIndex]!;
  if (nth === 0) return p;
  const angle = nth * 2.4;
  const r = CHAPTER_SPACING * Math.min(0.42 + nth * 0.05, 0.9);
  return { x: p.x + Math.cos(angle) * r, y: p.y + Math.sin(angle) * r };
}

// Lines of a constellation: the shortest set of segments that joins every
// star (a minimum spanning tree, Prim's algorithm). It gives the branching
// shapes real constellations have and never crosses the sky needlessly.
export function constellationLines(points: readonly Point[]): Array<[number, number]> {
  if (points.length < 2) return [];
  const lines: Array<[number, number]> = [];
  const best = points.map((p) => ({ from: 0, d: dist(p, points[0]!) }));
  const joined = new Set([0]);
  while (joined.size < points.length) {
    let next = -1;
    for (let i = 0; i < points.length; i++) {
      if (!joined.has(i) && (next < 0 || best[i]!.d < best[next]!.d)) next = i;
    }
    lines.push([best[next]!.from, next]);
    joined.add(next);
    for (let i = 0; i < points.length; i++) {
      const d = dist(points[i]!, points[next]!);
      if (!joined.has(i) && d < best[i]!.d) best[i] = { from: next, d };
    }
  }
  return lines;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
