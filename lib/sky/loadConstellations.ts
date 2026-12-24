// The user's collections as constellations. Collections with fewer than two
// stars have no lines to draw and are left out.

import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { getDb } from "@/db/client";
import { collections, verseCollections, verses } from "@/db/schema";
import type { Constellation } from "./buildSky";

export async function loadConstellations(
  db: ReturnType<typeof getDb>,
  userId: string,
): Promise<Constellation[]> {
  const rows = await db
    .select({
      id: collections.id,
      name: collections.name,
      colorKey: collections.colorKey,
      verseId: verseCollections.verseId,
    })
    .from(collections)
    .innerJoin(verseCollections, eq(verseCollections.collectionId, collections.id))
    .innerJoin(verses, eq(verses.id, verseCollections.verseId))
    .where(
      and(eq(collections.userId, userId), isNull(collections.deletedAt), isNull(verses.deletedAt)),
    )
    .orderBy(asc(collections.name));

  const byId = new Map<string, Constellation>();
  for (const r of rows) {
    const c = byId.get(r.id) ?? { id: r.id, name: r.name, colorKey: r.colorKey, starIds: [] };
    c.starIds.push(r.verseId);
    byId.set(r.id, c);
  }
  return [...byId.values()].filter((c) => c.starIds.length > 1);
}
