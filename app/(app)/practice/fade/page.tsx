// /practice/fade: "Desvanecer", for learning a verse before being quizzed on
// it. Takes the least known verse of the selected pool, or a given one
// (`?source=custom&verses=ID`, the link on the verse card).

import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/auth/session";
import { T } from "@/lib/i18n/strings";
import { primeVerseText } from "@/lib/practice/primeVerseText";
import { loadMiniGameVerses } from "@/lib/practice/loadMiniGameVerses";
import { newSeed } from "@/lib/random";
import { parsePracticeSource, type RawSearchParams } from "@/lib/practice/source";
import { pickToLearn, textToLearn } from "@/lib/srs/fade";
import { FadeSession } from "@/components/practice/FadeSession";
import { PracticeEmptyState } from "@/components/practice/PracticeEmptyState";

export default async function FadePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const user = await getServerUser();
  if (!user) redirect("/login");
  const locale: "es" | "en" = user.locale === "en" ? "en" : "es";
  const t = T[locale];

  const source = parsePracticeSource(await searchParams);
  const single = source.kind === "custom" && source.verseIds.length === 1 ? source.verseIds[0]! : null;
  let { verses } = await loadMiniGameVerses(user.id, Infinity, source);
  // The pool only holds verses whose text is stored. For one chosen verse
  // that is a dead end, so its text is fetched first.
  if (verses.length === 0 && single && (await primeVerseText(user.id, single))) {
    ({ verses } = await loadMiniGameVerses(user.id, Infinity, source));
  }
  const pick = pickToLearn(verses);

  if (!pick) {
    return source.kind === "all" ? (
      <PracticeEmptyState message={t.practiceEmptyLibrary} ctaLabel={t.addVerse} ctaHref="/verses/new" />
    ) : (
      <PracticeEmptyState message={t.practiceEmptyPool} ctaLabel={t.practicePickAnother} ctaHref="/practice" />
    );
  }

  return (
    <FadeSession
      // "Another verse" refreshes this page; a fresh key starts a new round.
      key={crypto.randomUUID()}
      verse={pick.verse}
      text={textToLearn(pick.text, pick.verse.srsState.repetitions)}
      copyright={pick.copyright}
      seed={newSeed()}
      single={single !== null}
      locale={locale}
    />
  );
}
