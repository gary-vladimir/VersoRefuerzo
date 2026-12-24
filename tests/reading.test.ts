import { describe, expect, it } from "vitest";
import { recallPause, splitForSpeech, spokenRef } from "@/lib/speech/reading";

describe("spokenRef", () => {
  it("says a citation the way people do", () => {
    expect(spokenRef("JHN.3.16", "es")).toBe("Juan 3, verso 16");
    expect(spokenRef("JHN.3.16", "en")).toBe("John 3, verse 16");
    expect(spokenRef("PSA.23.1", "es")).toBe("Salmo 23, verso 1");
    expect(spokenRef("1CO.13.4-1CO.13.7", "es")).toBe("Primera de Corintios 13, versos 4 al 7");
    expect(spokenRef("2TI.1.7", "en")).toBe("Second Timothy 1, verse 7");
    expect(spokenRef("ROM.8.38-ROM.9.1", "en")).toBe("Romans 8, verse 38, to 9, verse 1");
  });
});

describe("splitForSpeech", () => {
  const psalm =
    "Jehová es mi pastor; nada me faltará. En lugares de delicados pastos me hará yacer: " +
    "Junto á aguas de reposo me pastoreará. Confortará mi alma; Guiárame por sendas de justicia " +
    "por amor de su nombre. Aunque ande en valle de sombra de muerte, No temeré mal alguno.";

  it("loses nothing and keeps every piece within the limit", () => {
    const pieces = splitForSpeech(psalm, 90);
    expect(pieces.length).toBeGreaterThan(2);
    expect(pieces.map((p) => p.text).join("")).toBe(psalm);
    for (const p of pieces) {
      expect(p.text.length).toBeLessThanOrEqual(90);
      expect(psalm.slice(p.start, p.start + p.text.length)).toBe(p.text);
    }
  });

  it("cuts after punctuation when there is any", () => {
    for (const p of splitForSpeech(psalm, 90).slice(0, -1)) expect(p.text.trim()).toMatch(/[.;:,]$/);
  });

  it("leaves a short verse in one piece, and copes with text without spaces", () => {
    expect(splitForSpeech("Jesús lloró.")).toEqual([{ start: 0, text: "Jesús lloró." }]);
    expect(splitForSpeech("a".repeat(25), 10).map((p) => p.text.length)).toEqual([10, 10, 5]);
    expect(splitForSpeech("")).toEqual([]);
  });
});

describe("recallPause", () => {
  it("grows with the verse, between five and forty five seconds", () => {
    expect(recallPause("Jesús lloró.")).toBe(5000);
    expect(recallPause("palabra ".repeat(20))).toBe(12100);
    expect(recallPause("palabra ".repeat(300))).toBe(45000);
  });
});
