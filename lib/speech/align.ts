// Matches what a speech recognizer heard against the verse.
//
// The recognizer is a stranger to Bible vocabulary: it swaps a letter, drops
// a word, repeats a phrase, and never writes punctuation. So words are
// aligned in order (longest common subsequence) with a little tolerance per
// word, and anything extra that was heard is ignored rather than punished.

import { normalizeTokens } from "@/lib/bible/compare";
import type { Quality } from "@/lib/srs/sm2";

// Same word, or for words of five letters and up, one letter apart.
export function soundsLike(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i += 1;
  const rest = short.length === long.length ? i + 1 : i;
  return short.slice(rest) === long.slice(i + 1);
}

// For each word of the verse, whether it was heard in its place.
export function heardMask(heard: string, verse: string): boolean[] {
  const a = normalizeTokens(heard);
  const b = normalizeTokens(verse);
  const mask = new Array<boolean>(b.length).fill(false);
  // len[i][j]: most words that a[i..] and b[j..] can share in order.
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      len[i]![j] = soundsLike(a[i]!, b[j]!)
        ? 1 + len[i + 1]![j + 1]!
        : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (soundsLike(a[i]!, b[j]!)) {
      mask[j] = true;
      i += 1;
      j += 1;
    } else if (len[i + 1]![j]! >= len[i]![j + 1]!) i += 1;
    else j += 1;
  }
  return mask;
}

// A shade more forgiving than typed recall, because some misses belong to
// the recognizer and not to the person. The grade is only a suggestion.
export function gradeFromHeard(ratio: number): Quality {
  if (ratio >= 0.97) return 5;
  if (ratio >= 0.85) return 4;
  if (ratio >= 0.5) return 3;
  return 1;
}
