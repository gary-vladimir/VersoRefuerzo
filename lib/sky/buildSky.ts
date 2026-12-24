// Turns a user's library into the data the sky draws: one star per verse and
// one constellation per collection. Pure, so Home and /sky share it and the
// tests can cover it without a database.

import type { SrsState } from "@/db/schema";
import { chapterIndexOf, CHAPTERS } from "@/lib/bible/chapters";
import { compareRefs, formatDisplay } from "@/lib/bible/reference";
import { isCardColor, type CardColorId } from "@/lib/catalog";
import { isUnpracticed, retention } from "@/lib/srs/retention";
import { starPoint } from "./layout";

export type Star = {
  id: string;
  label: string;
  x: number;
  y: number;
  chapter: number; // index into CHAPTERS
  color: CardColorId;
  memory: number; // 0..1, estimated recall right now
  mastery: number; // 0..1
  isNew: boolean; // saved but never practiced
  isDue: boolean;
  order: number; // 0-based order in which it was added
  text: string | null;
};

export type Constellation = { id: string; name: string; colorKey: string; starIds: string[] };

export type SkyVerse = {
  id: string;
  canonicalRef: string;
  color: string;
  srsState: SrsState;
  mastery: number;
  createdAt: Date;
  isDue: boolean;
  text: string | null;
};

export function buildStars(verses: readonly SkyVerse[], locale: "es" | "en", now: number): Star[] {
  const addedOrder = new Map(
    [...verses]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((v, i) => [v.id, i]),
  );
  const perChapter = new Map<number, number>();
  const stars: Star[] = [];
  for (const v of [...verses].sort((a, b) => compareRefs(a.canonicalRef, b.canonicalRef))) {
    const chapter = chapterIndexOf(v.canonicalRef);
    if (chapter === null) continue;
    const nth = perChapter.get(chapter) ?? 0;
    perChapter.set(chapter, nth + 1);
    stars.push({
      id: v.id,
      label: formatDisplay(v.canonicalRef, locale),
      ...starPoint(chapter, nth),
      chapter,
      color: isCardColor(v.color) ? v.color : "indigo",
      memory: retention(v.srsState, now),
      mastery: v.mastery,
      isNew: isUnpracticed(v.srsState),
      isDue: v.isDue,
      order: addedOrder.get(v.id)!,
      text: v.text,
    });
  }
  return stars;
}

// `lit` counts only the chapters with a verse that has been practiced.
export function skyTotals(stars: readonly Star[]): { chapters: number; books: number; lit: number } {
  const chapters = new Set(stars.map((s) => s.chapter));
  const books = new Set([...chapters].map((c) => CHAPTERS[c]!.book));
  const lit = new Set(stars.filter((s) => !s.isNew).map((s) => s.chapter));
  return { chapters: chapters.size, books: books.size, lit: lit.size };
}
