// Chapter counts for the 66 books, and a single running index over all 1189
// chapters of the Bible (Genesis 1 is 0, Revelation 22 is 1188). The sky
// (lib/sky) places one point per chapter using this index.

import { BOOK_CODES } from "./reference";

export const CHAPTER_COUNTS: Record<string, number> = {
  GEN: 50, EXO: 40, LEV: 27, NUM: 36, DEU: 34, JOS: 24, JDG: 21, RUT: 4,
  "1SA": 31, "2SA": 24, "1KI": 22, "2KI": 25, "1CH": 29, "2CH": 36,
  EZR: 10, NEH: 13, EST: 10, JOB: 42, PSA: 150, PRO: 31, ECC: 12, SNG: 8,
  ISA: 66, JER: 52, LAM: 5, EZK: 48, DAN: 12, HOS: 14, JOL: 3, AMO: 9,
  OBA: 1, JON: 4, MIC: 7, NAM: 3, HAB: 3, ZEP: 3, HAG: 2, ZEC: 14, MAL: 4,
  MAT: 28, MRK: 16, LUK: 24, JHN: 21, ACT: 28, ROM: 16, "1CO": 16, "2CO": 13,
  GAL: 6, EPH: 6, PHP: 4, COL: 4, "1TH": 5, "2TH": 3, "1TI": 6, "2TI": 4,
  TIT: 3, PHM: 1, HEB: 13, JAS: 5, "1PE": 5, "2PE": 3, "1JN": 5, "2JN": 1,
  "3JN": 1, JUD: 1, REV: 22,
};

export type BibleChapter = { book: string; chapter: number };

// Every chapter in Bible order.
export const CHAPTERS: readonly BibleChapter[] = BOOK_CODES.flatMap((book) =>
  Array.from({ length: CHAPTER_COUNTS[book]! }, (_, i) => ({ book, chapter: i + 1 })),
);

const FIRST_CHAPTER_INDEX = new Map<string, number>();
CHAPTERS.forEach((c, i) => {
  if (c.chapter === 1) FIRST_CHAPTER_INDEX.set(c.book, i);
});

// Index of the chapter a canonical ref starts in ("GEN.1.1" is 0). A chapter
// number past the end of the book is clamped to its last chapter; an unknown
// book returns null.
export function chapterIndexOf(canonicalRef: string): number | null {
  const [book = "", chapter = "1"] = canonicalRef.split("-")[0]!.split(".");
  const first = FIRST_CHAPTER_INDEX.get(book);
  if (first === undefined) return null;
  const n = Math.min(Math.max(Number(chapter) || 1, 1), CHAPTER_COUNTS[book]!);
  return first + n - 1;
}
