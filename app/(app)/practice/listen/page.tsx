// /practice/listen: "Escuchar", the selected pool read aloud by the browser.

import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/auth/session";
import { compareRefs } from "@/lib/bible/reference";
import { isCardColor, isVerseIcon, textLocaleForVersion } from "@/lib/catalog";
import { T } from "@/lib/i18n/strings";
import { loadMiniGameVerses } from "@/lib/practice/loadMiniGameVerses";
import { parsePracticeSource, type RawSearchParams } from "@/lib/practice/source";
import { ListenPlayer, type ListenItem } from "@/components/practice/ListenPlayer";
import { PracticeEmptyState } from "@/components/practice/PracticeEmptyState";

const MAX_VERSES = 50;

export default async function ListenPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const user = await getServerUser();
  if (!user) redirect("/login");
  const locale: "es" | "en" = user.locale === "en" ? "en" : "es";
  const t = T[locale];

  const source = parsePracticeSource(await searchParams);
  const { verses } = await loadMiniGameVerses(user.id, MAX_VERSES, source);

  if (verses.length === 0) {
    return source.kind === "all" ? (
      <PracticeEmptyState message={t.practiceEmptyLibrary} ctaLabel={t.addVerse} ctaHref="/verses/new" />
    ) : (
      <PracticeEmptyState message={t.practiceEmptyPool} ctaLabel={t.practicePickAnother} ctaHref="/practice" />
    );
  }

  // The whole library comes shuffled, like a playlist. A chosen group is
  // heard in Bible order: a psalm verse by verse makes sense that way.
  if (source.kind !== "all") {
    verses.sort((a, b) => compareRefs(a.verse.canonicalRef, b.verse.canonicalRef));
  }

  const queue: ListenItem[] = verses.map(({ verse, text, copyright }) => ({
    id: verse.id,
    ref: verse.canonicalRef,
    version: verse.version,
    lang: textLocaleForVersion(verse.version),
    color: isCardColor(verse.color) ? verse.color : "indigo",
    icon: isVerseIcon(verse.icon) ? verse.icon : "bible",
    text,
    copyright,
  }));

  return <ListenPlayer queue={queue} locale={locale} />;
}
