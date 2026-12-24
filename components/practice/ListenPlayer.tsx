"use client";

// "Escuchar": hears the selected verses one after another, hands free. For
// each one: the citation, an optional silence to say it from memory, then
// the text, with the words lighting up as they are read.
//
// Everything happens in the browser's own voice; nothing is recorded as
// practice, because hearing a verse does not prove it is remembered.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatDisplay } from "@/lib/bible/reference";
import type { CardColorId, VerseIconId } from "@/lib/catalog";
import { FEATURES } from "@/lib/i18n/features";
import { recallPause, splitForSpeech, spokenRef } from "@/lib/speech/reading";
import { canSpeak, say, voicesFor } from "@/lib/speech/say";
import { VerseIcon } from "@/components/icons/VerseIcons";
import { Chevron, Close, Mic, Pause, Play, Refresh } from "@/components/icons/UiIcons";
import { MobileLanguageToggle } from "@/components/i18n/LanguageToggle";

export type ListenItem = {
  id: string;
  ref: string;
  version: string;
  lang: "es" | "en";
  color: CardColorId;
  icon: VerseIconId;
  text: string;
  copyright: string | null;
};

const RATES = [0.75, 1, 1.25];
const voiceKey = (lang: string) => `vr-voice-${lang}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function ListenPlayer({ queue: initial, locale }: { queue: ListenItem[]; locale: "es" | "en" }) {
  const t = FEATURES[locale].listen;
  // Kept from the first render: switching language refreshes the page,
  // which would deal the verses again in another order.
  const [queue] = useState(initial);
  const [at, setAt] = useState(0);
  const [part, setPart] = useState<"idle" | "reference" | "recall" | "verse">("idle");
  // Reading position, in characters: start of the piece being read, and of
  // the word when the voice reports words.
  const [piece, setPiece] = useState({ start: 0, end: 0 });
  const [word, setWord] = useState<number | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [failed, setFailed] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [rate, setRate] = useState(1);
  const [recall, setRecall] = useState(true);
  const [repeat, setRepeat] = useState(false);
  const [voice, setVoice] = useState<Record<string, string>>({});

  // The running loop reads the latest settings at every step.
  const settings = useRef({ rate, recall, repeat, voice });
  settings.current = { rate, recall, repeat, voice };
  // Each start gets a number; a loop that no longer holds it stops.
  const run = useRef(0);
  // The piece to continue from after a pause; null starts the verse over.
  const resumeAt = useRef<number | null>(null);
  // Ends the silence to recite before its time.
  const endPause = useRef<() => void>(() => {});

  const item = queue[at]!;
  const playing = part !== "idle";

  useEffect(() => {
    if (!canSpeak()) {
      setUnsupported(true);
      return;
    }
    setVoice({
      es: localStorage.getItem(voiceKey("es")) ?? "",
      en: localStorage.getItem(voiceKey("en")) ?? "",
    });
    return () => {
      run.current += 1;
      speechSynthesis.cancel();
    };
  }, []);

  // The voice list arrives late in some browsers.
  useEffect(() => {
    if (!canSpeak()) return;
    const load = () => setVoices(voicesFor(item.lang));
    load();
    speechSynthesis.addEventListener?.("voiceschanged", load);
    return () => speechSynthesis.removeEventListener?.("voiceschanged", load);
  }, [item.lang]);

  // A phone that locks its screen also goes quiet. The browser drops the lock
  // whenever the page is hidden, so it is asked for again on the way back.
  useEffect(() => {
    if (!playing || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const request = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (l) => {
          if (over) void l.release();
          else lock = l;
        },
        () => {},
      );
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [playing]);

  function stop() {
    run.current += 1;
    speechSynthesis.cancel();
    setPart("idle");
    setWord(null);
  }

  async function start(from: number, fromPiece: number | null = null) {
    const mine = ++run.current;
    const over = () => mine !== run.current;
    setFailed(false);
    if (speechSynthesis.speaking) speechSynthesis.cancel();
    let i = from;
    let first = fromPiece;
    try {
      while (true) {
        const verse = queue[i]!;
        const speak = (text: string, onWord?: (c: number) => void) =>
          say(text, {
            lang: verse.lang,
            voice: settings.current.voice[verse.lang],
            rate: settings.current.rate,
            onWord: (c) => !over() && onWord?.(c),
          });
        setAt(i);
        setWord(null);
        if (first === null) {
          setPart("reference");
          await speak(spokenRef(verse.ref, verse.lang));
          if (over()) return;
          if (settings.current.recall) {
            setPart("recall");
            await Promise.race([
              wait(recallPause(verse.text)),
              new Promise<void>((resolve) => (endPause.current = resolve)),
            ]);
            if (over()) return;
          }
        }
        setPart("verse");
        const pieces = splitForSpeech(verse.text);
        for (let p = first ?? 0; p < pieces.length; p++) {
          const { start: offset, text } = pieces[p]!;
          resumeAt.current = p;
          setPiece({ start: offset, end: offset + text.length });
          setWord(null);
          await speak(text, (c) => setWord(offset + c));
          if (over()) return;
        }
        resumeAt.current = null;
        first = null;
        await wait(1200);
        if (over()) return;
        if (!settings.current.repeat) i += 1;
        if (i >= queue.length) break;
      }
      stop();
      setAt(0);
    } catch {
      // Often a voice that needs a connection: keep the controls, so play
      // tries again from the same place.
      if (over()) return;
      stop();
      setFailed(true);
    }
  }

  function toggle() {
    if (playing) {
      // Pausing is a stop that remembers its place: the browsers' own pause
      // does not work on Android.
      if (part !== "verse") resumeAt.current = null;
      stop();
    } else {
      void start(at, resumeAt.current);
    }
  }

  function jump(to: number) {
    resumeAt.current = null;
    if (playing) void start(to);
    else setAt(to);
  }

  const veiled = recall && (part === "reference" || part === "recall");

  return (
    <main className="vr-listen">
      <header className="vr-session-head">
        <Link href="/practice" aria-label={t.exit} className="vr-press vr-session-exit vr-listen-glass">
          <Close size={18} />
        </Link>
        <h1 className="vr-listen-title">{t.title}</h1>
        <span className="vr-listen-count">
          {at + 1} / {queue.length}
        </span>
        <MobileLanguageToggle tone="dark" />
      </header>

      <div className="vr-listen-stage">
        <div className="vr-listen-cover" data-playing={playing} style={{ background: `var(--card-${item.color}-bg)` }}>
          <VerseIcon id={item.icon} size={84} color="#fff" strokeWidth={1.6} />
        </div>
        <h2>{formatDisplay(item.ref, locale)}</h2>
        <span className="vr-listen-version">{item.version}</span>

        <div className="vr-listen-text">
          {veiled ? (
            <div role="status" className="vr-listen-turn">
              {part === "recall" && (
                <>
                  <Mic size={20} />
                  <span>{t.recall}</span>
                  <span className="vr-listen-timer">
                    <span key={at} style={{ animationDuration: `${recallPause(item.text)}ms` }} />
                  </span>
                </>
              )}
            </div>
          ) : (
            <p lang={item.lang}>
              {[...item.text.matchAll(/\S+/g)].map((m) => {
                const from = m.index;
                const state =
                  part !== "verse" || (word !== null && from + m[0].length <= word)
                    ? "read"
                    : word !== null && from <= word
                      ? "now"
                      : from >= piece.start && from < piece.end
                        ? "near"
                        : from < piece.start
                          ? "read"
                          : "ahead";
                return (
                  <span key={from}>
                    <span data-state={state}>{m[0]}</span>{" "}
                  </span>
                );
              })}
            </p>
          )}
        </div>
      </div>

      <footer className="vr-listen-foot">
        {unsupported ? (
          <p role="alert" className="vr-listen-alert">
            {t.unsupported}
          </p>
        ) : (
          <>
            {failed && (
              <p role="alert" className="vr-listen-alert">
                {t.failed}
              </p>
            )}
            <div className="vr-listen-controls">
              <button
                type="button"
                onClick={() => jump(Math.max(0, at - 1))}
                disabled={at === 0}
                aria-label={t.previous}
                className="vr-press vr-listen-glass"
              >
                <span aria-hidden style={{ display: "inline-flex", transform: "rotate(180deg)" }}>
                  <Chevron size={22} />
                </span>
              </button>
              <button
                type="button"
                onClick={toggle}
                aria-label={playing ? t.pause : t.play}
                className="vr-press vr-listen-play"
              >
                {playing ? <Pause size={30} /> : <Play size={30} />}
              </button>
              <button
                type="button"
                onClick={() => jump(at + 1)}
                disabled={at === queue.length - 1}
                aria-label={t.next}
                className="vr-press vr-listen-glass"
              >
                <Chevron size={22} />
              </button>
            </div>

            <div className="vr-listen-options">
              <button
                type="button"
                aria-pressed={recall}
                onClick={() => {
                  setRecall(!recall);
                  if (recall) endPause.current();
                }}
                className="vr-press vr-listen-glass"
              >
                <Mic size={14} /> {t.recallOption}
              </button>
              <button
                type="button"
                aria-pressed={repeat}
                onClick={() => setRepeat(!repeat)}
                className="vr-press vr-listen-glass"
              >
                <Refresh size={14} /> {t.repeat}
              </button>
              <button
                type="button"
                aria-label={`${t.speed} ${rate}x`}
                onClick={() => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length]!)}
                className="vr-press vr-listen-glass"
              >
                {rate}x
              </button>
              {voices.length > 1 && (
                <select
                  aria-label={t.voice}
                  value={voice[item.lang] ?? ""}
                  onChange={(e) => {
                    localStorage.setItem(voiceKey(item.lang), e.target.value);
                    setVoice({ ...voice, [item.lang]: e.target.value });
                  }}
                  className="vr-listen-glass"
                >
                  <option value="">{t.voice}</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </>
        )}
        {item.copyright && (
          <p className="vr-session-copyright" style={{ color: "rgba(255,255,255,0.5)" }}>
            {item.copyright}
          </p>
        )}
      </footer>
    </main>
  );
}
