"use client";

// A small wrapper over the browser's speech recognition (Chrome, Edge and
// Safari ship it with the webkit prefix; Firefox does not have it).
//
// It keeps listening until told to stop: browsers end a session after a
// short silence, which is exactly when someone is trying to remember the
// next line, so the session is quietly restarted and its words kept.

type RecognitionResult = { 0: { transcript: string }; isFinal: boolean };
type RecognitionEvent = { results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function canListen(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as RecognitionWindow;
  return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

// The regional variant of the verse's language the device already uses.
export function speechLang(textLocale: "es" | "en"): string {
  const own = navigator.languages?.find((l) => l.toLowerCase().startsWith(`${textLocale}-`));
  return own ?? (textLocale === "es" ? "es-MX" : "en-US");
}

export type ListenError = "denied" | "failed";

// Starts listening and reports everything heard so far on every change.
// Returns the function that stops it.
export function listen(opts: {
  lang: string;
  onStart: () => void;
  onHeard: (transcript: string) => void;
  onError: (e: ListenError) => void;
}): () => void {
  const w = window as RecognitionWindow;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    opts.onError("failed");
    return () => {};
  }
  let stopped = false;
  let earlier = ""; // words from sessions that already ended
  let current = "";
  let startedAt = 0;
  let quickEnds = 0;

  const rec = new Ctor();
  rec.lang = opts.lang;
  rec.continuous = true;
  rec.interimResults = true;

  const fail = (e: ListenError) => {
    if (stopped) return;
    stopped = true;
    rec.abort();
    opts.onError(e);
  };
  const start = () => {
    startedAt = Date.now();
    try {
      rec.start();
    } catch {
      fail("failed");
    }
  };

  rec.onstart = () => {
    if (!stopped) opts.onStart();
  };
  rec.onresult = (e) => {
    if (stopped) return;
    current = Array.from(e.results, (r) => r[0].transcript).join(" ");
    opts.onHeard(`${earlier} ${current}`);
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") fail("denied");
    else if (e.error === "audio-capture" || e.error === "network" || e.error === "language-not-supported") {
      fail("failed");
    }
    // "no-speech" and "aborted" are part of normal use; onend restarts.
  };
  rec.onend = () => {
    if (stopped) return;
    earlier = `${earlier} ${current}`;
    current = "";
    // A browser that keeps ending at once will never work; do not spin.
    quickEnds = Date.now() - startedAt < 400 ? quickEnds + 1 : 0;
    if (quickEnds >= 3) fail("failed");
    else start();
  };

  start();
  return () => {
    stopped = true;
    rec.abort();
  };
}
