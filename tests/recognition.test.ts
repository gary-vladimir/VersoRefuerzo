import { afterEach, describe, expect, it, vi } from "vitest";
import { listen } from "@/lib/speech/recognition";

class FakeRecognition {
  static last: FakeRecognition;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  start = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
}

function begin() {
  vi.stubGlobal("window", { webkitSpeechRecognition: FakeRecognition });
  const calls = { onStart: vi.fn(), onHeard: vi.fn(), onError: vi.fn() };
  const stop = listen({ lang: "es-MX", ...calls });
  return { ...calls, stop, rec: FakeRecognition.last };
}

describe("listen", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("ignores a start that arrives after stopping", () => {
    const { rec, stop, onStart } = begin();
    rec.onstart!();
    expect(onStart).toHaveBeenCalledTimes(1);
    stop();
    rec.onstart!();
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("starts again after a silence, but not once stopped", () => {
    const { rec, stop } = begin();
    rec.onend!();
    expect(rec.start).toHaveBeenCalledTimes(2);
    stop();
    rec.onend!();
    expect(rec.start).toHaveBeenCalledTimes(2);
  });

  it("reports a refused microphone once", () => {
    const { rec, onError } = begin();
    rec.onerror!({ error: "not-allowed" });
    rec.onerror!({ error: "not-allowed" });
    expect(onError.mock.calls).toEqual([["denied"]]);
  });
});
