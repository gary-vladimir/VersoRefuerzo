// /sky: "Mi verso universo". The user's library drawn on a map of the whole Bible.
// Loads the verses, their cached text and the collections; everything about
// where a star goes and how bright it is comes from lib/sky.

import { redirect } from "next/navigation";
import { and, eq, getTableColumns, isNull } from "drizzle-orm";
import { getServerUser } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { bibleTextCache, verses as versesTable } from "@/db/schema";
import { sweepDeletedCollections, sweepDeletedVerses } from "@/lib/softDelete";
import { isDueToday } from "@/lib/streak/streak";
import { buildStars } from "@/lib/sky/buildSky";
import { loadConstellations } from "@/lib/sky/loadConstellations";
import { SkyView } from "@/components/sky/SkyView";

export default async function SkyPage() {
  const user = await getServerUser();
  if (!user) redirect("/login");
  const locale: "es" | "en" = user.locale === "en" ? "en" : "es";
  const db = getDb();
  await sweepDeletedVerses(db, user.id);
  await sweepDeletedCollections(db, user.id);

  const [rows, constellations] = await Promise.all([
    db
      .select({ ...getTableColumns(versesTable), text: bibleTextCache.text })
      .from(versesTable)
      .leftJoin(
        bibleTextCache,
        and(
          eq(bibleTextCache.canonicalRef, versesTable.canonicalRef),
          eq(bibleTextCache.version, versesTable.version),
        ),
      )
      .where(and(eq(versesTable.userId, user.id), isNull(versesTable.deletedAt))),
    loadConstellations(db, user.id),
  ]);

  const stars = buildStars(
    rows.map((v) => ({ ...v, isDue: isDueToday(v, user.timezone) })),
    locale,
    Date.now(),
  );
  return <SkyView stars={stars} constellations={constellations} locale={locale} />;
}
