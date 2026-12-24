import { describe, expect, it } from "vitest";
import { fitText } from "@/lib/art/fitText";

// Every character is half as wide as it is tall.
const measure = (text: string, size: number) => text.length * size * 0.5;
const type = { max: 80, min: 20, lineHeight: 1.4 };
const box = { width: 800, height: 700 };
const verse =
  "Porque de tal manera amó Dios al mundo, que ha dado á su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.";

describe("fitText", () => {
  it("uses the largest size for a short text", () => {
    expect(fitText(measure, "Jesús lloró.", box, type)).toEqual({ size: 80, lines: ["Jesús lloró."] });
  });

  it("shrinks a long text until it fits, without losing a word", () => {
    const { size, lines } = fitText(measure, verse.repeat(3), box, type);
    expect(size).toBeLessThan(80);
    expect(lines.length * size * 1.4).toBeLessThanOrEqual(700);
    for (const l of lines) expect(measure(l, size)).toBeLessThanOrEqual(800);
    expect(lines.join(" ")).toBe(verse.repeat(3));
  });

  it("evens out the lines so the last one is not a leftover", () => {
    const { lines } = fitText(measure, "uno dos tres cuatro cinco seis", { width: 520, height: 700 }, { ...type, max: 40 });
    // Filling the first line would give "uno dos tres cuatro cinco" and "seis".
    expect(lines).toEqual(["uno dos tres", "cuatro cinco seis"]);
  });

  it("never goes below the smallest size", () => {
    expect(fitText(measure, verse.repeat(40), box, type).size).toBe(20);
  });
});
