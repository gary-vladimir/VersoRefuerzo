"use client";

// "Desvanecer": read the verse, hide some words, read it again, until none
// are left (lib/srs/fade.ts). A blank can be tapped to peek at its word.
// Finishing is recorded as a light, recognition-type practice; the real
// recall comes right after, in Classic.

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Verse } from "@/db/schema";
import { tokenize } from "@/lib/bible/tokenize";
import { formatDisplay } from "@/lib/bible/reference";
import { isCardColor, isVerseIcon, textLocaleForVersion } from "@/lib/catalog";
import { FEATURES } from "@/lib/i18n/features";
import { T } from "@/lib/i18n/strings";
import { play } from "@/lib/sounds/player";
import { fadeOrder, fadeSteps } from "@/lib/srs/fade";
import { VerseIcon } from "@/components/icons/VerseIcons";
import { Chevron, Close } from "@/components/icons/UiIcons";
import { MobileLanguageToggle } from "@/components/i18n/LanguageToggle";

type Props = {
  verse: Verse;
  text: string;
  copyright: string | null;
  // Server-picked so the same words vanish in the server and client HTML.
  seed: number;
  // The page was opened for this one verse, so "another" needs a new pool.
  single: boolean;
  locale: "es" | "en";
};

export function FadeSession({ verse, text, copyright, seed, single, locale }: Props) {
  const t = FEATURES[locale].fade;
  const router = useRouter();
  const color = isCardColor(verse.color) ? verse.color : "indigo";
  const words = useMemo(() => tokenize(text), [text]);
  const steps = useMemo(() => fadeSteps(words.length), [words]);
  const order = useMemo(() => fadeOrder(words.length, seed), [words, seed]);
  const [step, setStep] = useState(0);
  const [peeked, setPeeked] = useState<ReadonlySet<number>>(new Set());
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState<"busy" | "saved" | "failed">("busy");
  const usedHint = useRef(false);
  const startedAt = useRef(Date.now());

  const { hidden, prompt } = steps[step]!;
  const gone = new Set(order.slice(0, hidden));
  const last = step === steps.length - 1;

  function go(to: number) {
    play("pluck");
    setStep(to);
    setPeeked(new Set());
  }

  function peek(i: number) {
    usedHint.current = true;
    setPeeked((before) => new Set(before).add(i));
  }

  async function save() {
    setSaving("busy");
    const ok = await fetch("/api/practice/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        verseId: verse.id,
        mode: "fade",
        // Peeking during the last step means it was not said from memory.
        outcome: peeked.size === 0 ? "correct" : "partial",
        durationMs: Math.min(Date.now() - startedAt.current, 60 * 60 * 1000),
        usedHint: usedHint.current,
      }),
    }).then(
      (res) => res.ok,
      () => false,
    );
    setSaving(ok ? "saved" : "failed");
  }

  function finish() {
    play("chime");
    setDone(true);
    void save();
  }

  return (
    <main
      className="vr-fade"
      style={{ background: `linear-gradient(180deg, var(--card-${color}-tint) 0%, var(--c-bg) 55%)` }}
    >
      <header className="vr-session-head">
        <Link href="/practice" aria-label={FEATURES[locale].listen.exit} className="vr-press vr-session-exit">
          <Close size={18} />
        </Link>
        <div
          className="vr-session-card"
          style={{
            background: `var(--card-${color}-bg)`,
            boxShadow: `0 8px 22px rgb(var(--card-${color}-rgb) / 0.4)`,
          }}
        >
          <VerseIcon
            id={isVerseIcon(verse.icon) ? verse.icon : "bible"}
            size={26}
            color="#fff"
            strokeWidth={2.2}
          />
          <div>
            <h1>{formatDisplay(verse.canonicalRef, locale)}</h1>
            <span>{verse.version}</span>
          </div>
        </div>
        <MobileLanguageToggle />
      </header>

      <div className="vr-fade-steps" role="img" aria-label={t.step(step + 1, steps.length)}>
        {steps.map((s, i) => (
          <span
            key={s.prompt}
            style={{ background: i <= step ? `var(--card-${color}-solid)` : "var(--c-line)" }}
          />
        ))}
      </div>

      <p role="status" className="vr-fade-prompt">
        {done ? t.doneTitle : t.prompts[prompt]}
      </p>

      <section
        className="vr-fade-verse"
        lang={textLocaleForVersion(verse.version)}
        style={{ fontSize: text.length > 260 ? 18 : text.length > 130 ? 21 : 25 }}
      >
        {words.map((w, i) => {
          const blank = !done && gone.has(i) && !peeked.has(i);
          return (
            <span key={i}>
              {/* One element for both states, so hiding a word can animate. */}
              <span
                className="vr-fade-word"
                data-state={blank ? "gone" : !done && gone.has(i) ? "peeked" : "shown"}
                style={{ animationDelay: `${(order.indexOf(i) % 7) * 70}ms` }}
                {...(blank && {
                  role: "button",
                  tabIndex: 0,
                  "aria-label": t.hidden,
                  onClick: () => peek(i),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    peek(i);
                  },
                })}
              >
                {w.raw}
              </span>{" "}
            </span>
          );
        })}
      </section>

      <footer className="vr-fade-foot">
        {done ? (
          <>
            <p className="vr-fade-note">{t.doneBody}</p>
            {saving === "failed" && (
              <p role="alert" className="vr-fade-note" style={{ color: "var(--tag-red-fg)" }}>
                {T[locale].saveFailedRetry}{" "}
                <button type="button" onClick={save} className="vr-text-button">
                  {locale === "es" ? "Reintentar" : "Retry"}
                </button>
              </p>
            )}
            <div className="vr-recite-actions">
              {single ? (
                <Link href="/practice/fade" className="vr-press vr-recite-quiet">
                  {t.another}
                </Link>
              ) : (
                <button
                  type="button"
                  // The next pick depends on this practice being on record.
                  disabled={saving === "busy"}
                  onClick={() => router.refresh()}
                  className="vr-press vr-recite-quiet"
                >
                  {t.another}
                </button>
              )}
              <Link
                href={{ pathname: "/practice/classic", query: { verse: verse.id } }}
                className="vr-press vr-recite-main"
              >
                {t.recite}
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className="vr-fade-note" style={{ visibility: hidden > 0 ? "visible" : "hidden" }}>
              {t.peek}
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => go(step - 1)}
                  aria-label={t.back}
                  title={t.back}
                  className="vr-press vr-session-exit"
                  style={{ width: 52, height: 52, borderRadius: "50%" }}
                >
                  <span aria-hidden style={{ display: "inline-flex", transform: "rotate(180deg)" }}>
                    <Chevron size={20} />
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => (last ? finish() : go(step + 1))}
                className="vr-press vr-recite-main"
                style={{ flex: 1, minHeight: 52, fontSize: 16 }}
              >
                {last ? t.finish : t.next}
              </button>
            </div>
          </>
        )}
        {copyright && <p className="vr-session-copyright">{copyright}</p>}
      </footer>
    </main>
  );
}
