"use client";

// "Recitarlo" inside Classic: the verse is hidden behind one blank per word
// and each word lights up as the browser hears it. When every word is in, or
// the person taps Finish, the misses are shown and a grade is suggested; as
// with typed recall, any of the four buttons can be chosen.
//
// Only the resulting grade is sent to the server. Audio and transcript never
// leave this component (the browser does the speech recognition itself).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tokenize } from "@/lib/bible/tokenize";
import { textLocaleForVersion } from "@/lib/catalog";
import { FEATURES } from "@/lib/i18n/features";
import { play } from "@/lib/sounds/player";
import { gradeFromHeard, heardMask } from "@/lib/speech/align";
import { listen, speechLang, type ListenError } from "@/lib/speech/recognition";
import type { Quality } from "@/lib/srs/sm2";
import type { SrsState } from "@/db/schema";
import { Mic, Refresh } from "@/components/icons/UiIcons";
import { QualityButtons } from "./QualityButtons";

type Props = {
  text: string;
  version: string;
  srs: SrsState;
  locale: "es" | "en";
  disabled?: boolean;
  gradeLabels: { again: string; hard: string; good: string; easy: string };
  onCancel: () => void;
  onGrade: (q: Quality) => void;
};

export function SpokenRecall({
  text,
  version,
  srs,
  locale,
  disabled,
  gradeLabels,
  onCancel,
  onGrade,
}: Props) {
  const t = FEATURES[locale].recite;
  const words = useMemo(() => tokenize(text), [text]);
  const [mask, setMask] = useState<boolean[]>(() => words.map(() => false));
  const [phase, setPhase] = useState<"starting" | "listening" | "done">("starting");
  const [error, setError] = useState<ListenError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const stopRef = useRef<() => void>(() => {});
  const heard = mask.filter(Boolean).length;
  const ratio = heard / Math.max(words.length, 1);

  const finish = useCallback(() => {
    stopRef.current();
    setPhase("done");
  }, []);

  useEffect(() => {
    setMask(words.map(() => false));
    setPhase("starting");
    setError(null);
    const stop = listen({
      lang: speechLang(textLocaleForVersion(version)),
      onStart: () => setPhase("listening"),
      // A word stays lit once heard, even if the recognizer changes its mind.
      onHeard: (transcript) => {
        const now = heardMask(transcript, text);
        setMask((before) => before.map((was, i) => was || !!now[i]));
      },
      onError: setError,
    });
    stopRef.current = stop;
    return stop;
  }, [text, version, words, attempt]);

  useEffect(() => {
    if (phase === "listening" && heard === words.length) finish();
  }, [phase, heard, words.length, finish]);

  useEffect(() => {
    if (phase === "done") play(gradeFromHeard(ratio) >= 3 ? "chime" : "thud");
    // The ratio is final once the phase is done.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (error) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, textAlign: "center" }}>
        <p role="alert" style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.5 }}>
          {error === "denied" ? t.denied : t.failed}
        </p>
        <div className="vr-recite-actions">
          <button type="button" onClick={onCancel} className="vr-press vr-recite-quiet">
            {t.cancel}
          </button>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="vr-press vr-recite-main">
            {t.retry}
          </button>
        </div>
      </div>
    );
  }

  const done = phase === "done";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {done ? (
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <span
            className="vr-count-pop"
            style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 20, whiteSpace: "nowrap" }}
          >
            {t.result(Math.round(ratio * 100))}
          </span>
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--c-muted)", textAlign: "right" }}>
            {t.suggested}
          </span>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span aria-hidden className="vr-recite-mic" data-live={phase === "listening"}>
            <Mic size={20} />
          </span>
          <span role="status" style={{ flex: 1, fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 14 }}>
            {phase === "listening" ? t.listening : t.starting}
          </span>
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--c-muted)", whiteSpace: "nowrap" }}>
            {t.heard(heard, words.length)}
          </span>
        </div>
      )}

      <p className="vr-recite-verse" lang={textLocaleForVersion(version)}>
        {words.map((w, i) => (
          <span key={i}>
            <span
              className="vr-recite-word"
              data-state={mask[i] ? "heard" : done ? "missed" : "hidden"}
              // Blanks keep the word's width but not its text for assistive
              // technology, which would otherwise read the answer aloud.
              aria-hidden={!mask[i] && !done}
            >
              {w.raw}
            </span>{" "}
          </span>
        ))}
      </p>

      {done ? (
        <>
          <QualityButtons
            srs={srs}
            locale={locale}
            disabled={disabled}
            onGrade={onGrade}
            highlightQuality={gradeFromHeard(ratio)}
            labels={gradeLabels}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setAttempt((n) => n + 1)}
            className="vr-press vr-recite-quiet"
          >
            <Refresh size={14} /> {t.retry}
          </button>
        </>
      ) : (
        <>
          <div className="vr-recite-actions">
            <button type="button" onClick={onCancel} className="vr-press vr-recite-quiet">
              {t.cancel}
            </button>
            <button type="button" onClick={finish} className="vr-press vr-recite-main">
              {t.finish}
            </button>
          </div>
          <p style={{ margin: 0, fontSize: 11, lineHeight: 1.45, color: "var(--c-muted)", textAlign: "center" }}>
            {t.privacy}
          </p>
        </>
      )}
    </div>
  );
}
