// Fetches and stores the text of one of the user's verses when it never
// reached the cache (API.Bible was down when it was saved). Returns whether
// the text is now available.

import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { verses } from "@/db/schema";
import { getVerseText, type VersionKey } from "@/lib/bible/apibible";

export async function primeVerseText(userId: string, verseId: string): Promise<boolean> {
  const [verse] = await getDb()
    .select({ ref: verses.canonicalRef, version: verses.version })
    .from(verses)
    .where(and(eq(verses.id, verseId), eq(verses.userId, userId), isNull(verses.deletedAt)))
    .limit(1);
  if (!verse) return false;
  try {
    await getVerseText(verse.ref, verse.version as VersionKey);
    return true;
  } catch (err) {
    console.warn("verse text prime failed (non-blocking)", err);
    return false;
  }
}
