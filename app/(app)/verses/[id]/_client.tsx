"use client";

// Card View client — owns flip state, hint visibility, lazy text fetch, and
// post-reveal grading per specs.md §16.4 + AC-4. Grading a card here POSTs
// to /api/practice/sessions just like the Classic session does (mode:
// 'classic'), so SRS state and streak update consistently regardless of
// whether the user is in a session or browsing a single card from Library.

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isCardColor, isVerseIcon, COLLECTION_COLORS } from "@/lib/catalog";
import { formatDisplay } from "@/lib/bible/reference";
import { VerseIcon } from "@/components/icons/VerseIcons";
import { useToast } from "@/components/ui/Toast";
import { QualityButtons } from "@/components/practice/QualityButtons";
import { VerseArtSheet } from "@/components/verse/VerseArtSheet";
import type { ArtVerse } from "@/lib/art/verseArt";
import { FEATURES } from "@/lib/i18n/features";
import { play } from "@/lib/sounds/player";
import { Pencil, Trash, Eye, Refresh, Bulb, Check, Picture, Sparkles } from "@/components/icons/UiIcons";
import type { Quality } from "@/lib/srs/sm2";
import type { Verse } from "@/db/schema";
import { T } from "@/lib/i18n/strings";
import { MobileLanguageToggle } from "@/components/i18n/LanguageToggle";

type Strings = {
  back: string;
  edit: string;
  delete: string;
  deleted: string;
  undo: string;
  revealVerse: string;
  showHint: string;
  hint: string;
  practiceNow: string;
  copyrightFallback: string;
  recite: string;
  loading: string;
  howWell: string;
  again: string;
  hard: string;
  good: string;
  easy: string;
  saveFailed: string;
  graded: string;
};

type LoadedText = { text: string; copyright: string | null };

type CollectionLink = { id: string; name: string; colorKey: string };

type Props = {
  verse: Verse;
  initialText: string | null;
  copyrightAttribution: string | null;
  collections: CollectionLink[];
  locale: "es" | "en";
  strings: Strings;
};

export function CardViewClient({
  verse,
  initialText,
  copyrightAttribution,
  collections,
  locale,
  strings: t,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const [revealed, setRevealed] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [loaded, setLoaded] = useState<LoadedText | null>(
    initialText ? { text: initialText, copyright: copyrightAttribution } : null,
  );
  const text = loaded?.text ?? null;
  const [textLoading, setTextLoading] = useState(false);
  // The request under way, shared by everyone who needs the text meanwhile.
  const pendingText = useRef<Promise<LoadedText | null> | null>(null);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [graded, setGraded] = useState(false);
  // Per-reveal start time so the recorded session has a sensible duration.
  const [revealedAt, setRevealedAt] = useState<number | null>(null);
  // What the image sheet draws; the sheet is open while this is set.
  const [art, setArt] = useState<ArtVerse | null>(null);

  const color = isCardColor(verse.color) ? verse.color : "indigo";
  const icon = isVerseIcon(verse.icon) ? verse.icon : "bible";
  const refDisplay = formatDisplay(verse.canonicalRef, locale);
  const masteryPct = Math.round((verse.mastery ?? 0) * 100);

  function ensureText(): Promise<LoadedText | null> {
    if (loaded) return Promise.resolve(loaded);
    pendingText.current ??= fetchText().finally(() => {
      pendingText.current = null;
    });
    return pendingText.current;
  }

  async function fetchText(): Promise<LoadedText | null> {
    setTextLoading(true);
    try {
      const res = await fetch(
        `/api/bible/text?ref=${encodeURIComponent(verse.canonicalRef)}&version=${encodeURIComponent(verse.version)}`,
      );
      if (res.ok) {
        const j = (await res.json()) as { text: string; copyrightAttribution: string | null };
        const fetched = { text: j.text, copyright: j.copyrightAttribution };
        setLoaded(fetched);
        return fetched;
      }
      return null;
    } catch {
      return null;
    } finally {
      setTextLoading(false);
    }
  }

  async function openArt() {
    const source = await ensureText();
    if (!source) {
      toast.show({ message: FEATURES[locale].art.failed });
      return;
    }
    setArt({
      canonicalRef: verse.canonicalRef,
      label: refDisplay,
      version: verse.version,
      text: source.text,
      color,
      copyright: source.copyright,
    });
  }

  async function reveal() {
    play("flip");
    setRevealed(true);
    setRevealedAt(Date.now());
    setGraded(false);
    setGradeError(null);
    void ensureText();
  }

  async function grade(q: Quality) {
    if (grading || graded || !text) return;
    setGrading(true);
    setGradeError(null);
    const durationMs = revealedAt != null ? Date.now() - revealedAt : 0;
    const outcome = q >= 4 ? "correct" : q === 3 ? "partial" : "incorrect";
    let ok = false;
    try {
      const res = await fetch("/api/practice/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          verseId: verse.id,
          mode: "classic",
          quality: q,
          outcome,
          durationMs,
          usedHint: hintShown,
        }),
      });
      ok = res.ok;
    } catch {
      ok = false;
    }
    setGrading(false);
    if (!ok) {
      setGradeError(t.saveFailed);
      return;
    }
    play(q >= 3 ? "pluck" : "thud");
    setGraded(true);
    // Refresh so the parent server data (next-due, mastery, status) reflects
    // the new SRS state on next visit / on Library re-renders.
    router.refresh();
  }

  async function handleDelete() {
    const res = await fetch(`/api/verses/${verse.id}`, { method: "DELETE" });
    if (!res.ok) return;
    router.push("/library");
    toast.show({
      message: t.deleted,
      actionLabel: t.undo,
      onAction: async () => {
        const r = await fetch(`/api/verses/${verse.id}/restore`, { method: "POST" });
        if (r.ok) router.push(`/verses/${verse.id}`);
      },
    });
  }

  return (
    <main
      style={{
        minHeight: "100dvh",
        background: `linear-gradient(180deg, var(--card-${color}-tint) 0%, var(--c-bg) 60%)`,
        paddingBottom: 40,
        position: "relative",
      }}
    >
      <header
        style={{
          padding: "32px 16px 12px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Link
          href="/library"
          aria-label={t.back}
          className="vr-press"
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: "#fff",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "var(--shadow-xs)",
            color: "var(--c-text)",
            textDecoration: "none",
            fontFamily: "var(--font-display)",
            fontWeight: 800,
            fontSize: 18,
          }}
        >
          ←
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <MobileLanguageToggle />
          <Link
            href={`/verses/${verse.id}/edit`}
            aria-label={t.edit}
            className="vr-press"
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: "#fff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "var(--shadow-xs)",
              color: "var(--c-text)",
              textDecoration: "none",
            }}
          >
            <Pencil size={17} />
          </Link>
          <button
            type="button"
            aria-label={t.delete}
            onClick={handleDelete}
            className="vr-press"
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: "#fff",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "var(--shadow-xs)",
              color: "#B91C1C",
              cursor: "pointer",
            }}
          >
            <Trash size={17} />
          </button>
        </div>
      </header>

      <div style={{ padding: "12px 20px 0", display: "flex", justifyContent: "center" }}>
        <button
          type="button"
          onClick={() => (revealed ? setRevealed(false) : reveal())}
          aria-label={t.revealVerse}
          aria-pressed={revealed}
          className="vr-flip-host"
          style={{
            width: 320,
            height: 380,
            background: "transparent",
            border: "none",
            padding: 0,
            cursor: "pointer",
          }}
        >
          <div className={`vr-flip-card ${revealed ? "flipped" : ""}`}>
            <FrontFace color={color} icon={icon} refDisplay={refDisplay} version={verse.version} />
            <BackFace
              color={color}
              icon={icon}
              refDisplay={refDisplay}
              version={verse.version}
              text={text}
              textLoading={textLoading}
              hint={verse.hint}
              hintShown={hintShown}
              hintLabel={t.hint}
              loadingLabel={t.loading}
              copyright={loaded?.copyright ?? t.copyrightFallback}
            />
          </div>
        </button>
      </div>

      <div style={{ padding: "24px 20px 0", maxWidth: 480, margin: "0 auto" }}>
        {!revealed ? (
          <>
            <p
              style={{
                textAlign: "center",
                fontSize: 13,
                color: "var(--c-muted)",
                margin: "0 0 14px",
                fontWeight: 500,
              }}
            >
              {t.recite}
            </p>
            <button
              type="button"
              onClick={reveal}
              className="vr-press"
              style={primaryButtonStyle}
            >
              <Eye size={18} /> {t.revealVerse}
            </button>
          </>
        ) : graded ? (
          <p
            role="status"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              fontSize: 13,
              color: "var(--c-emerald-500)",
              margin: "0 0 14px",
              fontWeight: 700,
            }}
          >
            <Check size={14} strokeWidth={3} /> {t.graded}
          </p>
        ) : (
          <>
            <p
              style={{
                textAlign: "center",
                fontSize: 12,
                color: "var(--c-muted)",
                margin: "0 0 10px",
                fontWeight: 600,
              }}
            >
              {t.howWell}
            </p>
            {gradeError && (
              <p
                role="alert"
                style={{
                  margin: "0 0 10px",
                  textAlign: "center",
                  color: "#B91C1C",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {gradeError}
              </p>
            )}
            <QualityButtons
              srs={verse.srsState}
              locale={locale}
              disabled={grading || !text}
              onGrade={grade}
              labels={{
                again: t.again,
                hard: t.hard,
                good: t.good,
                easy: t.easy,
              }}
            />
          </>
        )}

        <div
          style={{
            marginTop: 14,
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            justifyContent: "center",
          }}
        >
          {verse.hint && (
            <button
              type="button"
              onClick={() => {
                setHintShown((s) => !s);
                if (!revealed) reveal();
              }}
              aria-pressed={hintShown}
              className="vr-press"
              style={{
                ...pillStyle,
                background: hintShown ? `var(--card-${color}-tint)` : "#fff",
                color: "var(--c-text)",
              }}
            >
              <Bulb size={14} /> {t.showHint}
            </button>
          )}
          {/* §17.4 — `Repasar ahora` opens a one-card Classic session
              against this verse, recorded as a normal practice attempt. */}
          <Link
            href={{ pathname: "/practice/classic", query: { verse: verse.id } }}
            className="vr-press"
            style={pillStyle}
          >
            <Refresh size={14} /> {t.practiceNow}
          </Link>
          <Link
            href={{ pathname: "/practice/fade", query: { source: "custom", verses: verse.id } }}
            className="vr-press"
            style={pillStyle}
          >
            <Sparkles size={14} /> {FEATURES[locale].fade.learn}
          </Link>
          <button type="button" onClick={openArt} className="vr-press" style={pillStyle}>
            <Picture size={14} /> {FEATURES[locale].art.button}
          </button>
        </div>
      </div>

      <div
        style={{
          padding: "20px 20px 0",
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          justifyContent: "center",
        }}
      >
        {collections.map((c) => {
          const preset =
            COLLECTION_COLORS.find((p) => p.id === c.colorKey) ?? COLLECTION_COLORS[0]!;
          return (
            <Link
              key={c.id}
              href={`/library/collections/${c.id}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 10px",
                borderRadius: 999,
                background: preset.bg,
                color: preset.fg,
                fontSize: 11,
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: preset.dot,
                  display: "inline-block",
                }}
              />
              {c.name}
            </Link>
          );
        })}
        <span
          style={{
            background: "#fff",
            padding: "5px 10px",
            borderRadius: 999,
            fontSize: 11,
            color: "var(--c-indigo-700)",
            fontWeight: 700,
            boxShadow: "var(--shadow-xs)",
          }}
        >
          {T[locale].masteryPercent(masteryPct)}
        </span>
      </div>

      {art && <VerseArtSheet verse={art} icon={icon} locale={locale} onClose={() => setArt(null)} />}
    </main>
  );
}

const pillStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  minHeight: 40,
  padding: "10px 14px",
  border: "none",
  borderRadius: 999,
  background: "#fff",
  color: "var(--c-indigo-700)",
  boxShadow: "var(--shadow-xs)",
  fontSize: 12,
  fontWeight: 700,
  textDecoration: "none",
  cursor: "pointer",
};

const primaryButtonStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  width: "100%",
  height: 56,
  border: "none",
  borderRadius: "var(--r-full)",
  background: "var(--brand-primary)",
  color: "#fff",
  fontFamily: "var(--font-display)",
  fontWeight: 700,
  fontSize: 17,
  letterSpacing: "-0.1px",
  boxShadow: "0 8px 20px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.2)",
  cursor: "pointer",
};

function verseFontSize(text: string | null): number {
  const n = text?.length ?? 0;
  if (n > 320) return 14;
  if (n > 200) return 15.5;
  return 17;
}

function FrontFace({
  color,
  icon,
  refDisplay,
  version,
}: {
  color: string;
  icon: string;
  refDisplay: string;
  version: string;
}) {
  return (
    <div
      className="vr-flip-face"
      style={{
        borderRadius: "var(--r-3xl)",
        background: `var(--card-${color}-bg)`,
        boxShadow: "var(--shadow-xl)",
        padding: 28,
        color: "#fff",
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          top: -50,
          right: -50,
          width: 200,
          height: 200,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.15)",
        }}
      />
      <span
        aria-hidden
        style={{
          position: "absolute",
          bottom: -60,
          left: -60,
          width: 180,
          height: 180,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.08)",
        }}
      />
      {/* Centering and floating live on separate elements: the vr-float
          keyframes animate `transform`, which replaced the centering
          translate and pushed the icon into the reference text. */}
      <span
        style={{
          position: "absolute",
          top: "45%",
          left: "50%",
          transform: "translate(-50%, -50%)",
        }}
      >
        <span className="vr-float" style={{ display: "block" }}>
          <VerseIcon
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            id={icon as any}
            size={130}
            color="#fff"
            strokeWidth={1.6}
          />
        </span>
      </span>
      <div style={{ position: "relative" }}>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 800,
            fontSize: 28,
            letterSpacing: "-0.7px",
          }}
        >
          {refDisplay}
        </div>
        <div
          style={{
            fontSize: 11,
            opacity: 0.85,
            marginTop: 4,
            letterSpacing: 1,
            textTransform: "uppercase",
            fontWeight: 700,
          }}
        >
          {version}
        </div>
      </div>
    </div>
  );
}

function BackFace({
  color,
  icon,
  refDisplay,
  version,
  text,
  textLoading,
  hint,
  hintShown,
  hintLabel,
  loadingLabel,
  copyright,
}: {
  color: string;
  icon: string;
  refDisplay: string;
  version: string;
  text: string | null;
  textLoading: boolean;
  hint: string | null;
  hintShown: boolean;
  hintLabel: string;
  loadingLabel: string;
  copyright: string;
}) {
  return (
    <div
      className="vr-flip-face vr-flip-back"
      style={{
        borderRadius: "var(--r-3xl)",
        background: "#fff",
        boxShadow: "var(--shadow-xl)",
        padding: 24,
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          top: -30,
          right: -30,
          width: 140,
          height: 140,
          borderRadius: "50%",
          background: `var(--card-${color}-bg)`,
          opacity: 0.08,
        }}
      />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 16,
          position: "relative",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: `var(--card-${color}-bg)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <VerseIcon
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            id={icon as any}
            size={20}
            color="#fff"
            strokeWidth={2.3}
          />
        </div>
        <div>
          <div
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 800,
              fontSize: 16,
              color: "var(--c-text)",
            }}
          >
            {refDisplay}
          </div>
          <div
            style={{
              fontSize: 9,
              color: "var(--c-muted)",
              fontWeight: 700,
              letterSpacing: "0.8px",
              textTransform: "uppercase",
            }}
          >
            {version}
          </div>
        </div>
      </div>

      {/* The card has a fixed height (it has to, to flip), so long
          passages shrink a step and then scroll instead of being clipped. */}
      <p
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          fontFamily: "var(--font-serif)",
          fontSize: verseFontSize(text),
          lineHeight: 1.5,
          color: "var(--c-text)",
          margin: 0,
        }}
      >
        {text ?? (textLoading ? loadingLabel : "—")}
      </p>

      {hintShown && hint && (
        <div
          className="vr-hint-appear"
          style={{
            marginTop: 12,
            padding: "10px 12px",
            borderRadius: "var(--r-md)",
            background: `var(--card-${color}-tint)`,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Bulb size={16} color={`var(--card-${color}-solid)`} />
          <div>
            <div
              style={{
                fontSize: 9,
                fontWeight: 800,
                color: `var(--card-${color}-solid)`,
                letterSpacing: "0.6px",
                textTransform: "uppercase",
              }}
            >
              {hintLabel}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--c-text)",
                fontStyle: "italic",
                marginTop: 1,
              }}
            >
              {hint}
            </div>
          </div>
        </div>
      )}

      <p
        style={{
          margin: "12px 0 0",
          fontSize: 9,
          color: "var(--c-soft)",
          fontStyle: "italic",
        }}
      >
        {copyright}
      </p>
    </div>
  );
}
