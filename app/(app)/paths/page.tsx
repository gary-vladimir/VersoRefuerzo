// /paths: "Caminos", curated sets of verses by theme (lib/paths/catalog.ts).
// Shows how much of each path is already in the user's library.

import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { getServerUser } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { collections as collectionsTable, verses as versesTable } from "@/db/schema";
import { sweepDeletedCollections, sweepDeletedVerses } from "@/lib/softDelete";
import { formatDisplay } from "@/lib/bible/reference";
import { FEATURES } from "@/lib/i18n/features";
import { PATHS } from "@/lib/paths/catalog";
import { PathCard } from "@/components/paths/PathCard";
import { MobileLanguageToggle } from "@/components/i18n/LanguageToggle";

export default async function PathsPage() {
  const user = await getServerUser();
  if (!user) redirect("/login");
  const locale: "es" | "en" = user.locale === "en" ? "en" : "es";
  const t = FEATURES[locale].paths;
  const db = getDb();
  await sweepDeletedVerses(db, user.id);
  await sweepDeletedCollections(db, user.id);

  const [library, collections] = await Promise.all([
    db
      .select({ ref: versesTable.canonicalRef })
      .from(versesTable)
      .where(and(eq(versesTable.userId, user.id), isNull(versesTable.deletedAt))),
    db
      .select({ id: collectionsTable.id, name: collectionsTable.name })
      .from(collectionsTable)
      .where(and(eq(collectionsTable.userId, user.id), isNull(collectionsTable.deletedAt))),
  ]);
  const owned = new Set(library.map((v) => v.ref));
  const collectionByName = new Map(collections.map((c) => [c.name.toLowerCase(), c.id]));

  return (
    <main style={{ minHeight: "100dvh", background: "var(--c-bg)", paddingBottom: 80 }}>
      <header
        style={{
          padding: "32px 20px 18px",
          background: "#fff",
          borderBottom: "1px solid var(--c-line)",
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-display)",
              fontWeight: 700,
              fontSize: 26,
              letterSpacing: "-0.6px",
            }}
          >
            {t.title}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.5, color: "var(--c-muted)" }}>
            {t.subtitle} {t.pace}
          </p>
        </div>
        <MobileLanguageToggle />
      </header>

      <div className="vr-path-grid vr-stagger">
        {PATHS.map((p) => (
          <PathCard
            key={p.id}
            locale={locale}
            path={{
              id: p.id,
              icon: p.icon,
              color: p.color,
              title: p.title[locale],
              body: p.body[locale],
              verses: p.verses.map((v) => ({ label: formatDisplay(v.ref, locale), owned: owned.has(v.ref) })),
              collectionId:
                collectionByName.get(p.title.es.toLowerCase()) ??
                collectionByName.get(p.title.en.toLowerCase()) ??
                null,
            }}
          />
        ))}
      </div>
    </main>
  );
}
