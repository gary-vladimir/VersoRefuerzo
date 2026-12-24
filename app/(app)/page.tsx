// Home (specs.md §16.1, §16.6, §17.2).
//
// Compact header with greeting + streak chip, the "X versos para hoy" hero
// CTA that goes straight into Classic, then a recent-verses list using the
// same VerseRow component the Library uses. Empty states cover both
// "no verses at all" and "no verses due today" per §17.2.

import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getServerUser } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { sweepDeletedVerses } from "@/lib/softDelete";
import { buildStars } from "@/lib/sky/buildSky";
import { loadConstellations } from "@/lib/sky/loadConstellations";
import { verses as versesTable, bibleTextCache } from "@/db/schema";
import { T } from "@/lib/i18n/strings";
import { firstVerseHref } from "@/lib/bible/defaults";
import {
  deriveEffectiveStreak,
  isDueToday,
  localHour,
  localDayNumber,
} from "@/lib/streak/streak";
import { StreakChip } from "@/components/home/StreakChip";
import { TodayCTA } from "@/components/home/TodayCTA";
import { SkyCard } from "@/components/home/SkyCard";
import { PathsLink } from "@/components/home/PathsLink";
import { VerseOfTheDay } from "@/components/home/VerseOfTheDay";
import { VerseRow } from "@/components/verse/VerseRow";
import { HeaderAvatar } from "@/components/layout/HeaderAvatar";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { HowItWorksCard } from "@/components/home/HowItWorksCard";
import { GUIDE } from "@/lib/i18n/guide";
import { MobileLanguageToggle } from "@/components/i18n/LanguageToggle";

export default async function Home() {
  const user = await getServerUser();
  if (!user) redirect("/login");

  const locale: "es" | "en" = user.locale === "en" ? "en" : "es";
  const t = T[locale];
  const guide = GUIDE[locale];
  const firstName = user.displayName.split(" ")[0] ?? user.displayName;
  const db = getDb();

  // Sweep before reading so the visible counts match what the queue route
  // would return.
  await sweepDeletedVerses(db, user.id);

  const [allVerses, constellations] = await Promise.all([
    db
      .select()
      .from(versesTable)
      .where(and(eq(versesTable.userId, user.id), isNull(versesTable.deletedAt)))
      .orderBy(asc(versesTable.createdAt)),
    loadConstellations(db, user.id),
  ]);

  const dueVerses = allVerses.filter((v) => isDueToday(v, user.timezone));
  const dueIds = new Set(dueVerses.map((v) => v.id));
  const stars = buildStars(
    allVerses.map((v) => ({ ...v, isDue: dueIds.has(v.id), text: null })),
    locale,
    Date.now(),
  );
  const countStatus = (status: string) => allVerses.filter((v) => v.status === status).length;

  const recent = [...allVerses]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 6);

  const hour = localHour(user.timezone);
  const effStreak = deriveEffectiveStreak({
    state: {
      currentStreak: user.currentStreak,
      bestStreak: user.bestStreak,
      lastStreakAt: (user.lastStreakAt ?? null) as string | null,
    },
    tz: user.timezone,
  });
  // Deterministic daily rotation through the whole library.
  const verseOfDay = allVerses.length
    ? allVerses[localDayNumber(user.timezone) % allVerses.length]!
    : null;

  const refs = Array.from(
    new Set([
      ...recent.map((r) => r.canonicalRef),
      ...(verseOfDay ? [verseOfDay.canonicalRef] : []),
    ]),
  );
  const cached = refs.length
    ? await db
        .select({
          ref: bibleTextCache.canonicalRef,
          version: bibleTextCache.version,
          text: bibleTextCache.text,
        })
        .from(bibleTextCache)
        .where(inArray(bibleTextCache.canonicalRef, refs))
    : [];
  const textByKey = new Map<string, string>();
  for (const c of cached) textByKey.set(`${c.ref}|${c.version}`, c.text);

  const isLibraryEmpty = allVerses.length === 0;
  const heroPrimary = t.versesForToday(dueVerses.length);
  const heroSecondary = t.keepStreakSubline;

  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "var(--c-bg)",
        paddingBottom: 80,
      }}
    >
      <header
        style={{
          padding: "32px 20px 14px",
          background: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {/* Phones have no sidebar, so the brand mark sits here. */}
          <span className="vr-mobile-only" style={{ alignItems: "center" }}>
            <BrandLogo size={36} priority />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, color: "var(--c-muted)", fontWeight: 600 }}>
              {t.greeting(hour)}
            </div>
            <div
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: 22,
                color: "var(--c-text)",
                letterSpacing: "-0.5px",
                marginTop: 1,
                // One line next to the language switch; a long name trails off.
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {t.helloName(firstName)}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <MobileLanguageToggle />
          <StreakChip current={effStreak} ariaLabel={t.streakLabel(effStreak)} />
          <HeaderAvatar user={user} />
        </div>
      </header>

      {/* What the app is and how to use it, until the user dismisses it. */}
      <section style={{ padding: "14px 20px 0" }}>
        <HowItWorksCard
          strings={{
            title: guide.cardTitle,
            steps: guide.cardSteps,
            cta: guide.cardCta,
            dismiss: guide.cardDismiss,
          }}
        />
      </section>

      {/* Hero / empty states (§17.2 + §16.1) */}
      <section style={{ padding: "14px 20px 0" }}>
        {isLibraryEmpty ? (
          <EmptyHero
            body={t.emptyHomeNoVerses}
            cta={t.addFirstVerse}
            href={firstVerseHref(locale) as Route}
          />
        ) : dueVerses.length === 0 ? (
          <EmptyHero
            body={t.emptyHomeNoneDue}
            cta={t.practiceRandom}
            href="/practice/classic?random=1"
          />
        ) : (
          <TodayCTA
            dueToday={dueVerses.length}
            sample={dueVerses.map((v) => ({ id: v.id, color: v.color, icon: v.icon }))}
            primaryLine={heroPrimary}
            secondaryLine={heroSecondary}
          />
        )}
      </section>

      {isLibraryEmpty && (
        <section style={{ padding: "12px 20px 0" }}>
          <PathsLink locale={locale} />
        </section>
      )}

      {/* The sky with the progress counts, the verse of the day and the
          curated paths, only with a non-empty library. */}
      {!isLibraryEmpty && (
        <section
          style={{
            padding: "16px 20px 0",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <SkyCard
            stars={stars}
            constellations={constellations}
            counts={{
              new: countStatus("new"),
              learning: countStatus("learning"),
              mastered: countStatus("mastered"),
            }}
            locale={locale}
          />
          {verseOfDay && (
            <VerseOfTheDay
              verse={verseOfDay}
              textPreview={
                textByKey.get(`${verseOfDay.canonicalRef}|${verseOfDay.version}`) ?? null
              }
              locale={locale}
            />
          )}
          <PathsLink locale={locale} />
        </section>
      )}

      {/* Recent verses (§6.7 — "X verses today" hero plus recent list).
          The slim row list re-uses the Library's VerseRow so undo behavior
          is identical here. */}
      {!isLibraryEmpty && (
        <section style={{ padding: "20px 20px 0" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 10,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--c-muted)",
                letterSpacing: 0.6,
                textTransform: "uppercase",
              }}
            >
              {t.versesCount(allVerses.length)}
            </div>
            <div style={{ display: "flex", gap: 12 }}>
              <Link
                href="/practice"
                style={{
                  fontSize: 11,
                  color: "var(--c-muted)",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {t.practice} →
              </Link>
              <Link
                href="/library"
                style={{
                  fontSize: 11,
                  color: "var(--c-muted)",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {t.library} →
              </Link>
            </div>
          </div>
          <div className="vr-stagger" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {recent.map((v) => (
              <VerseRow
                key={v.id}
                verse={v}
                textPreview={textByKey.get(`${v.canonicalRef}|${v.version}`) ?? null}
                locale={locale}
                strings={{
                  edit: t.edit,
                  delete: t.delete,
                  deleted: t.verseDeleted,
                  undo: t.undo,
                  more: t.moreActions,
                  loading: t.loadingText,
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Mobile FAB for New Verse — replaces the header `+` button now
          that the avatar slot is taken by ProfileSheet. Hidden on desktop
          where the sidebar already shows Agregar verso. */}
      <Link
        href="/verses/new"
        aria-label={t.addVerse}
        className="vr-mobile-only vr-press"
        style={{
          position: "fixed",
          right: 20,
          bottom: "calc(var(--tabbar-h) + 16px)",
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: "var(--brand-primary)",
          color: "#fff",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          fontSize: 28,
          textDecoration: "none",
          boxShadow:
            "0 14px 30px rgb(var(--card-indigo-rgb) / 0.45), inset 0 1px 0 rgba(255,255,255,0.25)",
          zIndex: "var(--z-fab)",
        }}
      >
        +
      </Link>
    </main>
  );
}

function EmptyHero({ body, cta, href }: { body: string; cta: string; href: Route }) {
  return (
    <div
      style={{
        background: "#fff",
        borderRadius: "var(--r-2xl)",
        padding: "20px 18px",
        boxShadow: "var(--shadow-sm)",
        textAlign: "center",
      }}
    >
      <p
        style={{
          margin: "0 0 14px",
          fontFamily: "var(--font-serif)",
          fontStyle: "italic",
          color: "var(--c-muted)",
          fontSize: 14,
          lineHeight: 1.4,
        }}
      >
        {body}
      </p>
      <Link
        href={href}
        className="vr-press"
        style={{
          display: "inline-block",
          padding: "11px 20px",
          borderRadius: 999,
          background: "var(--brand-primary)",
          color: "#fff",
          fontFamily: "var(--font-display)",
          fontWeight: 600,
          fontSize: 13,
          textDecoration: "none",
          boxShadow: "0 8px 20px rgb(var(--card-indigo-rgb) / 0.35)",
        }}
      >
        {cta}
      </Link>
    </div>
  );
}
