// What the reading voice needs, kept free of browser APIs: how a citation is
// said, how a long text is cut, and how long the pause to recite lasts.

import { bookName } from "@/lib/bible/reference";

type Lang = "es" | "en";

const ORDINALS: Record<Lang, Record<string, string>> = {
  es: { "1": "Primera de", "2": "Segunda de", "3": "Tercera de" },
  en: { "1": "First", "2": "Second", "3": "Third" },
};
// A psalm is cited in the singular.
const PSALM: Record<Lang, string> = { es: "Salmo", en: "Psalm" };

// "1CO.13.4-1CO.13.7" -> "Primera de Corintios 13, versos 4 al 7". Read as
// written, "13:4-7" comes out as a time of day.
export function spokenRef(canonical: string, lang: Lang): string {
  const [from = "", to] = canonical.split("-");
  const [book = "", chapter = "", verse = ""] = from.split(".");
  const name =
    book === "PSA"
      ? PSALM[lang]
      : bookName(book, lang).replace(/^[123]/, (n) => ORDINALS[lang][n]!);
  const [one, many, until] = lang === "es" ? ["verso", "versos", "al"] : ["verse", "verses", "to"];
  if (!to) return `${name} ${chapter}, ${one} ${verse}`;
  const [, endChapter, endVerse] = to.split(".");
  return endChapter === chapter
    ? `${name} ${chapter}, ${many} ${verse} ${until} ${endVerse}`
    : `${name} ${chapter}, ${one} ${verse}, ${until} ${endChapter}, ${one} ${endVerse}`;
}

export type Segment = { start: number; text: string };

// Cuts a text into pieces of at most `max` characters, at the strongest
// punctuation available. Some browsers go silent in the middle of a long
// utterance, and pausing resumes from the start of a piece.
export function splitForSpeech(text: string, max = 180): Segment[] {
  const out: Segment[] = [];
  let start = 0;
  while (start < text.length) {
    let end = text.length;
    if (end - start > max) {
      const reach = text.slice(start, start + max);
      const cut = [/[.;:!?]\S*\s+/g, /,\S*\s+/g, /\s+/g]
        .map((re) => [...reach.matchAll(re)].at(-1))
        .find((m) => m);
      end = start + (cut ? cut.index + cut[0].length : max);
    }
    const piece = text.slice(start, end);
    if (piece.trim()) out.push({ start, text: piece });
    start = end;
  }
  return out;
}

// Time to say the verse from memory: an unhurried reading pace plus a
// moment to think, within reason.
export function recallPause(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.min(45_000, Math.max(5_000, 2_500 + words * 480));
}
