"use client";

// Classic / First-letter / Typed-recall session runtime (specs.md §6.4.1,
// §15.1, §15.2, §16.4).
//
// One component drives all three RECALL modes — the spec calls them
// variants of the Classic shell. `sessionMode` toggles what the front face
// shows:
//
//   classic       → reference + icon + recite copy + Reveal + Escribirlo
//   first_letter  → reference + first-letter rendering + Reveal
//
// Inside `classic`, tapping `Escribirlo` or `Recitarlo` enters a sub-flow
// (typed or spoken recall) that records its session row with `mode: 'typed'`
// or `mode: 'spoken'`. First-letter sessions expose neither because the spec
// keeps typed-recall scoped to the Classic flow.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isCardColor, isVerseIcon, type CardColorId, type VerseIconId } from "@/lib/catalog";
import { formatDisplay } from "@/lib/bible/reference";
import { firstLetterRender } from "@/lib/bible/tokenize";
import { VerseIcon } from "@/components/icons/VerseIcons";
import { Close, Eye, Mic, Pencil, Bulb } from "@/components/icons/UiIcons";
import type { SrsState } from "@/db/schema";
import { play } from "@/lib/sounds/player";
import { QualityButtons } from "./QualityButtons";
import { HintButton } from "./HintButton";
import { SkipLink } from "./SkipLink";
import { TypedRecall } from "./TypedRecall";
import { SpokenRecall } from "./SpokenRecall";
import { canListen } from "@/lib/speech/recognition";
import { FEATURES } from "@/lib/i18n/features";
import { T } from "@/lib/i18n/strings";
import type { Quality } from "@/lib/srs/sm2";
import { CornerLanguageToggle, MobileLanguageToggle } from "@/components/i18n/LanguageToggle";

export type QueueItem = {
  id: string;
  canonicalRef: string;
  version: string;
  icon: string;
  color: string;
  hint: string | null;
  text: string;
  copyright: string | null;
  srsState: SrsState;
  chunk: { stage: number; text: string; total: number };
};

type Strings = {
  recall: string;
  reciteAloud: string;
  reveal: string;
  writeIt: string;
  howWell: string;
  again: string;
  hard: string;
  good: string;
  easy: string;
  showHint: string;
  hint: string;
  skip: string;
  exit: string;
  aloudTip: string;
  aloudTipOk: string;
  copyrightFallback: string;
  emptyQueue: string;
  emptyQueueCta: string;
  saveFailed: string;
  // Typed-recall sub-flow strings (used inside Classic mode).
  typedPrompt: string;
  typedPlaceholder: string;
  typedSubmit: string;
  typedCancel: string;
  typedYourEntry: string;
  typedCanonical: string;
  typedAutoGraded: string;
};

export type SessionMode = "classic" | "first_letter";

type Props = {
  initialQueue: QueueItem[];
  locale: "es" | "en";
  sessionMode?: SessionMode;
  showAloudTip: boolean;
  // Where the summary's "practice again" link should lead: the same mode
  // and source pool this session was started with.
  againHref: string;
  strings: Strings;
};

export function ClassicSession({
  initialQueue,
  locale,
  sessionMode = "classic",
  showAloudTip,
  againHref,
  strings: t,
}: Props) {
  const router = useRouter();

  type Phase = "front" | "revealed" | "submitting" | "done";

  const [queue, setQueue] = useState<QueueItem[]>(initialQueue);
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<Phase>(
    initialQueue.length === 0 ? "done" : "front",
  );
  // Which recall sub-flow is open, if any. Tracked separately from `phase`
  // so its panel stays mounted across the submit POST (otherwise a failed
  // save unmounts it and the user loses what they typed or recited).
  const [subFlow, setSubFlow] = useState<"typed" | "spoken" | null>(null);
  // Only the browser knows whether it can listen, so the button appears
  // after mount to keep the server and client HTML equal.
  const [voiceReady, setVoiceReady] = useState(false);
  useEffect(() => setVoiceReady(canListen()), []);
  const [hintShown, setHintShown] = useState(false);
  const [aloudTipOpen, setAloudTipOpen] = useState(showAloudTip);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Per-session aggregates for the summary screen. A verse graded `Otra vez`
  // comes back later in the session, so "reviewed" counts distinct verses
  // and "correct" only credits a verse's first grade.
  const sessionStartRef = useRef<number>(Date.now());
  const reviewedIdsRef = useRef<Set<string>>(new Set());
  const correctRef = useRef<number>(0);
  const cardStartRef = useRef<number>(Date.now());
  const aloudOkRef = useRef<HTMLButtonElement | null>(null);

  const current = queue[pos] ?? null;

  useEffect(() => {
    cardStartRef.current = Date.now();
    setHintShown(false);
  }, [pos]);

  // Keyboard shortcuts for desktop power users (no effect on touch). Space or
  // Enter reveals; 1/2/3/4 grade Otra vez / Difícil / Bien / Fácil (quality
  // 1/3/4/5); S skips; Esc exits. Inert while typing or the tip is open.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (aloudTipOpen || subFlow) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (phase === "submitting") return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)
      ) {
        return;
      }
      if (phase === "front") {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          reveal();
        } else if (e.key === "s" || e.key === "S") {
          e.preventDefault();
          skipCard();
        } else if (e.key === "Escape") {
          e.preventDefault();
          exit();
        }
      } else if (phase === "revealed") {
        const map: Record<string, Quality> = { "1": 1, "2": 3, "3": 4, "4": 5 };
        const q = map[e.key];
        if (q !== undefined) {
          e.preventDefault();
          grade(q);
        } else if (e.key === "Escape") {
          e.preventDefault();
          exit();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, subFlow, aloudTipOpen, pos, queue, hintShown]);

  // Aloud-tip dialog: focus the OK button on open and close on Escape.
  useEffect(() => {
    if (!aloudTipOpen) return;
    aloudOkRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        dismissAloudTip();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aloudTipOpen]);

  // Session finished: hand the totals to the summary screen. Navigation is
  // a side effect, so it lives here rather than in render.
  useEffect(() => {
    if (phase !== "done" || initialQueue.length === 0) return;
    const params = new URLSearchParams({
      reviewed: String(reviewedIdsRef.current.size),
      correct: String(correctRef.current),
      elapsedMs: String(Date.now() - sessionStartRef.current),
      again: againHref,
    });
    router.replace(`/practice/summary?${params.toString()}`);
  }, [phase, initialQueue.length, againHref, router]);

  // Empty-state — nothing due.
  if (initialQueue.length === 0) {
    return (
      <main
        style={{
          minHeight: "100dvh",
          background: "var(--c-bg)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          position: "relative",
        }}
      >
        <CornerLanguageToggle mobileOnly />
        <div
          style={{
            background: "#fff",
            borderRadius: "var(--r-2xl)",
            padding: "28px 24px",
            textAlign: "center",
            boxShadow: "var(--shadow-sm)",
            maxWidth: 420,
          }}
        >
          <p
            style={{
              fontFamily: "var(--font-serif)",
              fontStyle: "italic",
              fontSize: 16,
              color: "var(--c-muted)",
              margin: "0 0 18px",
            }}
          >
            {t.emptyQueue}
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            style={{
              background: "var(--brand-primary)",
              color: "#fff",
              border: "none",
              borderRadius: "var(--r-full)",
              padding: "12px 22px",
              fontFamily: "var(--font-display)",
              fontWeight: 700,
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {t.emptyQueueCta}
          </button>
        </div>
      </main>
    );
  }

  if (phase === "done" || !current) return null;

  const color: CardColorId = isCardColor(current.color) ? current.color : "indigo";
  const icon: VerseIconId = isVerseIcon(current.icon) ? current.icon : "bible";
  const refDisplay = formatDisplay(current.canonicalRef, locale);
  // The verse stays on screen while its grade saves; flipping back to the
  // front for that moment looked like the card had been reset.
  const showBack = phase === "revealed" || phase === "submitting";

  function dismissAloudTip() {
    if (!aloudTipOpen) return;
    setAloudTipOpen(false);
    fetch("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hasSeenAloudTip: true }),
    }).catch(() => {});
  }

  function reveal() {
    dismissAloudTip();
    play("flip");
    setPhase("revealed");
  }

  function openSubFlow(which: "typed" | "spoken") {
    dismissAloudTip();
    setSubmitError(null);
    setSubFlow(which);
  }

  function closeSubFlow() {
    setSubmitError(null);
    setSubFlow(null);
  }

  async function grade(q: Quality, modeOverride?: "typed" | "spoken") {
    if (!current || phase === "submitting") return;
    setSubmitError(null);
    setPhase("submitting");
    const durationMs = Date.now() - cardStartRef.current;
    const outcome = q >= 4 ? "correct" : q === 3 ? "partial" : "incorrect";
    // Mode column on practice_sessions: the sub-flows log as
    // 'typed' or 'spoken', otherwise we use the session-level mode (classic or
    // first_letter). Both classic and first_letter still apply the same
    // SM-2 update server-side because they're both RECALL.
    const apiMode = modeOverride ?? sessionMode;
    let ok = false;
    let nextSrs: SrsState | null = null;
    try {
      const res = await fetch("/api/practice/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          verseId: current.id,
          mode: apiMode,
          quality: q,
          outcome,
          durationMs,
          usedHint: hintShown,
        }),
      });
      ok = res.ok;
      if (ok) {
        const body = (await res.json().catch(() => null)) as {
          verse?: { srsState?: SrsState };
        } | null;
        nextSrs = body?.verse?.srsState ?? null;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      // Hold the user on this card with an error banner (M4 review #2).
      // The sub-flow stays open so its result panel survives the failed
      // POST.
      setSubmitError(t.saveFailed);
      setPhase(subFlow ? "front" : "revealed");
      return;
    }
    // §6.9 audio cues: pluck on a passing grade, thud on Otra vez.
    play(q >= 3 ? "pluck" : "thud");
    const firstGrade = !reviewedIdsRef.current.has(current.id);
    reviewedIdsRef.current.add(current.id);
    if (firstGrade && q >= 4) correctRef.current += 1;
    // `Otra vez` promises "<1 min": the verse is failed for today, and it
    // is marked practiced so no later queue load would bring it back. Put
    // it at the end of this session instead (a relearning step), carrying
    // the post-lapse state so the next interval preview is accurate.
    let nextQueue = queue;
    if (q < 3) {
      nextQueue = [...queue, { ...current, srsState: nextSrs ?? current.srsState }];
      setQueue(nextQueue);
    }
    setSubFlow(null);
    advance(nextQueue.length);
  }

  function advance(queueLength: number = queue.length) {
    if (pos + 1 >= queueLength) {
      setPhase("done");
    } else {
      setPos(pos + 1);
      setPhase("front");
      setSubFlow(null);
    }
  }

  function skipCard() {
    // Nothing left behind this card to defer it past: skipping the last
    // remaining card ends the session (it would otherwise swap in itself).
    if (pos >= queue.length - 1) {
      exit();
      return;
    }
    // Pull current to the end without recording a session.
    const rest = [...queue.slice(0, pos), ...queue.slice(pos + 1), current!];
    setQueue(rest);
    // pos stays where it is; the next card slides in naturally.
    setPhase("front");
    setSubFlow(null);
  }

  function exit() {
    if (reviewedIdsRef.current.size === 0) {
      router.push("/");
      return;
    }
    setPhase("done");
  }

  return (
    <main
      style={{
        width: "100%",
        minHeight: "100dvh",
        background: "var(--c-bg)",
        fontFamily: "var(--font-sans)",
        position: "relative",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header style={{ padding: "32px 16px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <button
            type="button"
            onClick={exit}
            aria-label={t.exit}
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
              color: "var(--c-text)",
              cursor: "pointer",
            }}
          >
            <Close size={18} />
          </button>
          <div
            style={{
              flex: 1,
              height: 6,
              borderRadius: 999,
              background: "var(--c-card-soft)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${((pos + (phase === "revealed" || phase === "submitting" ? 0.5 : 0)) / Math.max(1, queue.length)) * 100}%`,
                background: "var(--brand-primary)",
                transition: "width .3s",
              }}
            />
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--c-text)" }}>
            {pos + 1}/{queue.length}
          </div>
          <MobileLanguageToggle />
        </div>
        <div
          style={{
            fontSize: 11,
            color: "var(--c-muted)",
            fontWeight: 600,
            textAlign: "center",
          }}
        >
          {locale === "es" ? "Repetición espaciada" : "Spaced repetition"}
        </div>
      </header>

      <section
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 24px",
          position: "relative",
        }}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            width: 280,
            height: 360,
            borderRadius: "var(--r-3xl)",
            background: "var(--c-indigo-100)",
            opacity: 0.5,
            transform: "translateY(-12px) scale(0.95)",
          }}
        />

        {subFlow ? (
          <div
            className="vr-card-rise"
            style={{
              width: "100%",
              maxWidth: 360,
              padding: 16,
              borderRadius: "var(--r-3xl)",
              background: "var(--c-card-soft)",
              boxShadow: "var(--shadow-xl)",
            }}
          >
            {submitError && (
              <p
                role="alert"
                style={{
                  margin: "0 0 10px",
                  textAlign: "center",
                  color: "#B91C1C",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {submitError}
              </p>
            )}
            {subFlow === "spoken" ? (
              <SpokenRecall
                text={current.chunk.text}
                version={current.version}
                srs={current.srsState}
                locale={locale}
                disabled={phase === "submitting"}
                gradeLabels={{ again: t.again, hard: t.hard, good: t.good, easy: t.easy }}
                onCancel={closeSubFlow}
                onGrade={(q) => grade(q, "spoken")}
              />
            ) : (
              <TypedRecall
                canonicalText={current.chunk.text}
                srs={current.srsState}
                locale={locale}
                disabled={phase === "submitting"}
                onCancel={closeSubFlow}
                onGrade={(q) => grade(q, "typed")}
                strings={{
                  prompt: t.typedPrompt,
                  placeholder: t.typedPlaceholder,
                  submit: t.typedSubmit,
                  cancel: t.typedCancel,
                  yourEntry: t.typedYourEntry,
                  canonical: t.typedCanonical,
                  autoGraded: t.typedAutoGraded,
                  matchPercent: T[locale].typedMatchPercent,
                  again: t.again,
                  hard: t.hard,
                  good: t.good,
                  easy: t.easy,
                }}
              />
            )}
          </div>
        ) : (
          <div
            key={`${pos}:${current.id}:${showBack ? "back" : "front"}`}
            className="vr-card-rise"
            style={{
              width: "100%",
              maxWidth: 320,
              minHeight: 360,
              borderRadius: "var(--r-3xl)",
              background:
                showBack ? "#fff" : `var(--card-${color}-bg)`,
              boxShadow: "var(--shadow-xl)",
              padding: 24,
              color: showBack ? "var(--c-text)" : "#fff",
              position: "relative",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {!showBack ? (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "var(--r-full)",
                      background: "rgba(255,255,255,0.22)",
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: 0.5,
                      textTransform: "uppercase",
                    }}
                  >
                    {t.recall}
                  </span>
                  <span style={{ fontSize: 10, opacity: 0.8, fontWeight: 600 }}>
                    {current.version}
                  </span>
                </div>
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 18,
                  }}
                >
                  <VerseIcon id={icon} size={70} color="#fff" strokeWidth={1.6} />
                  <div
                    style={{
                      fontFamily: "var(--font-display)",
                      fontWeight: 800,
                      fontSize: 32,
                      letterSpacing: "-1px",
                      textAlign: "center",
                      lineHeight: 1.1,
                    }}
                  >
                    {refDisplay}
                  </div>
                  {sessionMode === "first_letter" ? (
                    <p
                      lang={locale}
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontWeight: 600,
                        fontSize: 18,
                        textAlign: "center",
                        lineHeight: 1.6,
                        margin: 0,
                        letterSpacing: "0.5px",
                      }}
                    >
                      {firstLetterRender(current.chunk.text, { thin: false })}
                    </p>
                  ) : (
                    <p
                      style={{
                        fontSize: 13,
                        opacity: 0.85,
                        textAlign: "center",
                        fontStyle: "italic",
                        maxWidth: 220,
                        lineHeight: 1.4,
                        margin: 0,
                      }}
                    >
                      {t.reciteAloud}
                    </p>
                  )}
                </div>

                {hintShown && current.hint && (
                  <div
                    className="vr-hint-appear"
                    style={{
                      marginBottom: 12,
                      padding: "8px 12px",
                      borderRadius: "var(--r-md)",
                      background: "rgba(255,255,255,0.22)",
                      fontSize: 12,
                      fontStyle: "italic",
                      lineHeight: 1.4,
                    }}
                  >
                    <Bulb size={13} /> {current.hint}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                  <HintButton
                    hint={current.hint}
                    shown={hintShown}
                    onToggle={() => setHintShown((s) => !s)}
                    label={t.showHint}
                  />
                </div>
              </>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 14,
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
                    <VerseIcon id={icon} size={20} color="#fff" strokeWidth={2.3} />
                  </div>
                  <div>
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 800,
                        fontSize: 16,
                      }}
                    >
                      {refDisplay}
                    </div>
                    <div
                      style={{
                        fontSize: 9,
                        color: "var(--c-muted)",
                        fontWeight: 700,
                        letterSpacing: 0.8,
                        textTransform: "uppercase",
                      }}
                    >
                      {current.version}
                    </div>
                  </div>
                </div>
                <p
                  style={{
                    flex: 1,
                    margin: 0,
                    fontFamily: "var(--font-serif)",
                    fontSize: 17,
                    lineHeight: 1.5,
                  }}
                >
                  {current.chunk.text || "—"}
                </p>
                {current.chunk.total > 1 && (
                  <p
                    style={{
                      fontSize: 10,
                      color: "var(--c-soft)",
                      margin: "10px 0 0",
                      fontWeight: 600,
                      letterSpacing: 0.4,
                      textTransform: "uppercase",
                    }}
                  >
                    {locale === "es" ? "Fragmento" : "Section"} {current.chunk.stage + 1}/
                    {current.chunk.total}
                  </p>
                )}
                {hintShown && current.hint && (
                  <div
                    className="vr-hint-appear"
                    style={{
                      marginTop: 10,
                      padding: "8px 12px",
                      borderRadius: "var(--r-md)",
                      background: `var(--card-${color}-tint)`,
                      fontSize: 12,
                      fontStyle: "italic",
                      lineHeight: 1.4,
                    }}
                  >
                    <Bulb size={13} /> {current.hint}
                  </div>
                )}
                <p
                  style={{
                    margin: "10px 0 0",
                    fontSize: 9,
                    color: "var(--c-soft)",
                    fontStyle: "italic",
                  }}
                >
                  {current.copyright ?? t.copyrightFallback}
                </p>
              </>
            )}
          </div>
        )}
      </section>

      <footer style={{ padding: "20px 16px max(32px, calc(20px + env(safe-area-inset-bottom)))" }}>
        {subFlow ? null : phase === "front" ? (
          <>
            <button
              type="button"
              onClick={reveal}
              className="vr-press"
              style={{
                width: "100%",
                height: 56,
                background: "var(--brand-primary)",
                color: "#fff",
                border: "none",
                borderRadius: "var(--r-full)",
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: 17,
                cursor: "pointer",
                boxShadow:
                  "0 8px 20px rgb(var(--card-indigo-rgb) / 0.35), inset 0 1px 0 rgba(255,255,255,0.2)",
                marginBottom: 12,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Eye size={20} /> {t.reveal}
            </button>
            {sessionMode === "classic" && (
              <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                {voiceReady && (
                  <button
                    type="button"
                    onClick={() => openSubFlow("spoken")}
                    className="vr-press"
                    style={secondaryActionStyle}
                  >
                    <Mic size={17} /> {FEATURES[locale].recite.button}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openSubFlow("typed")}
                  className="vr-press"
                  style={secondaryActionStyle}
                >
                  <Pencil size={16} /> {t.writeIt}
                </button>
              </div>
            )}
            <div style={{ textAlign: "center" }}>
              <SkipLink onSkip={skipCard} label={t.skip} />
            </div>
          </>
        ) : (
          <>
            <p
              style={{
                fontSize: 11,
                color: "var(--c-muted)",
                textAlign: "center",
                margin: "0 0 10px",
                fontWeight: 600,
              }}
            >
              {t.howWell}
            </p>
            {submitError && (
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
                {submitError}
              </p>
            )}
            <QualityButtons
              srs={current.srsState}
              locale={locale}
              disabled={phase === "submitting"}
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
      </footer>

      {aloudTipOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={dismissAloudTip}
          style={{
            position: "fixed",
            inset: 0,
            background: "var(--scrim)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            zIndex: "var(--z-modal)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="vr-card-rise"
            style={{
              background: "#fff",
              borderRadius: "var(--r-2xl)",
              padding: "22px 24px",
              maxWidth: 360,
              boxShadow: "var(--shadow-xl)",
              textAlign: "center",
            }}
          >
            <p
              style={{
                margin: "0 0 16px",
                fontFamily: "var(--font-serif)",
                fontSize: 15,
                color: "var(--c-text)",
                lineHeight: 1.4,
              }}
            >
              {t.aloudTip}
            </p>
            <button
              ref={aloudOkRef}
              type="button"
              onClick={dismissAloudTip}
              className="vr-press"
              style={{
                background: "var(--brand-primary)",
                color: "#fff",
                border: "none",
                borderRadius: "var(--r-full)",
                padding: "12px 24px",
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {t.aloudTipOk}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

const secondaryActionStyle: React.CSSProperties = {
  flex: 1,
  height: 46,
  background: "#fff",
  color: "var(--c-indigo-700)",
  border: "none",
  borderRadius: "var(--r-full)",
  fontFamily: "var(--font-display)",
  fontWeight: 700,
  fontSize: 14,
  cursor: "pointer",
  boxShadow: "var(--shadow-xs)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
};
