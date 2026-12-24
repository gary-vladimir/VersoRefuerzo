// POST /api/paths/[id]: start (or complete) a curated path.
//
// Adds the path's verses the user does not have yet, in their usual version,
// and files all of them in a collection named after the path. Verses already
// in the library are reused as they are, in whatever version, so nothing is
// duplicated and no progress is lost. Safe to call again: a second call only
// adds what is missing.

import { NextResponse } from "next/server";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getServerUser } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { collections, INITIAL_SRS_STATE, verseCollections, verses } from "@/db/schema";
import { availableVersions, getVerseText, type VersionKey } from "@/lib/bible/apibible";
import { defaultColorForIndex } from "@/lib/bible/defaults";
import { defaultVersionFor } from "@/lib/catalog";
import { findPath, releaseDates } from "@/lib/paths/catalog";
import { isUnpracticed } from "@/lib/srs/retention";
import { localDayNumber } from "@/lib/streak/streak";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const path = findPath((await params).id);
  if (!path) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const locale: "es" | "en" = user.locale === "en" ? "en" : "es";
  const version = defaultVersionFor(
    locale,
    availableVersions().map((v) => v.key),
    user.lastVersion,
  ) as VersionKey | undefined;
  if (!version) return NextResponse.json({ error: "version_unavailable" }, { status: 400 });

  const db = getDb();
  const [library, named] = await Promise.all([
    db
      .select({ id: verses.id, canonicalRef: verses.canonicalRef, srsState: verses.srsState })
      .from(verses)
      .where(and(eq(verses.userId, user.id), isNull(verses.deletedAt))),
    // Either language's title counts, so switching languages does not make a
    // second copy. Soft-deleted rows are included because they still reserve
    // the name; starting the path again brings the collection back.
    db
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(
          eq(collections.userId, user.id),
          inArray(sql`lower(${collections.name})`, [
            path.title.es.toLowerCase(),
            path.title.en.toLowerCase(),
          ]),
        ),
      )
      .limit(1),
  ]);

  const owned = new Map(library.map((v) => [v.canonicalRef, v.id]));
  const now = new Date();
  const missing = path.verses.filter((v) => !owned.has(v.ref));
  const today = localDayNumber(user.timezone, now);
  const taken = library
    .filter((v) => isUnpracticed(v.srsState))
    .map((v) => Math.max(0, localDayNumber(user.timezone, new Date(v.srsState.dueAt)) - today));
  const dates = releaseDates(missing.length, now, taken);
  const added = missing.map((v, i) => ({
    id: crypto.randomUUID(),
    userId: user.id,
    canonicalRef: v.ref,
    version,
    icon: v.icon,
    color: defaultColorForIndex(library.length + i),
    srsState: { ...INITIAL_SRS_STATE, dueAt: dates[i]!.toISOString() },
    // Keeps the path's own order wherever verses are listed by age.
    createdAt: new Date(now.getTime() + i),
  }));

  const collectionId = named[0]?.id ?? crypto.randomUUID();
  const memberIds = path.verses.map((v) => owned.get(v.ref) ?? added.find((a) => a.canonicalRef === v.ref)!.id);

  // One transactional round trip: a path is never left half added.
  await db.batch([
    named[0]
      ? db
          .update(collections)
          .set({ deletedAt: null, updatedAt: now })
          .where(eq(collections.id, collectionId))
      : db.insert(collections).values({
          id: collectionId,
          userId: user.id,
          name: path.title[locale],
          colorKey: path.collectionColor,
        }),
    ...(added.length > 0 ? [db.insert(verses).values(added)] : []),
    db
      .insert(verseCollections)
      .values(memberIds.map((verseId) => ({ verseId, collectionId })))
      .onConflictDoNothing(),
  ]);

  // Load the texts now so the cards open instantly. A miss is not fatal: the
  // practice queue and the card fetch a missing text on demand.
  const primed = await Promise.allSettled(added.map((v) => getVerseText(v.canonicalRef, version)));
  for (const r of primed) {
    if (r.status === "rejected") console.warn("path text prime failed (non-blocking)", r.reason);
  }

  return NextResponse.json({ collectionId, added: added.length }, { status: 201 });
}
