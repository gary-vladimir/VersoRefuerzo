"use client";

// A small wrapper over the browser's reading voice.

import { speechLang } from "./recognition";

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function voicesFor(lang: "es" | "en"): SpeechSynthesisVoice[] {
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
}

// Chrome forgets an utterance nobody holds on to, and then never says it
// has ended.
let current: SpeechSynthesisUtterance | null = null;

// Says one piece of text. Resolves when it ends or is cancelled; rejects
// when the browser cannot say it.
export function say(
  text: string,
  opts: {
    lang: "es" | "en";
    voice?: string;
    rate: number;
    onWord?: (charIndex: number) => void;
  },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text);
    current = u;
    const voice = voicesFor(opts.lang).find((v) => v.voiceURI === opts.voice);
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? speechLang(opts.lang);
    u.rate = opts.rate;
    // Some voices never report the end. Move on after a generous wait.
    const giveUp = setTimeout(resolve, 6_000 + (text.length * 160) / opts.rate);
    u.onboundary = (e) => opts.onWord?.(e.charIndex);
    u.onend = () => {
      clearTimeout(giveUp);
      resolve();
    };
    u.onerror = (e) => {
      clearTimeout(giveUp);
      if (e.error === "canceled" || e.error === "interrupted") resolve();
      else reject(new Error(e.error));
    };
    speechSynthesis.speak(current);
  });
}
