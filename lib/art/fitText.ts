// Finds the largest type size at which a text fits a box. Pure: the caller
// says how wide a string is at a given size, so tests need no canvas.

type Measure = (text: string, size: number) => number;

export type FittedText = { size: number; lines: string[] };

function wrap(measure: Measure, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && measure(`${last} ${word}`, size) <= width) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

export function fitText(
  measure: Measure,
  text: string,
  box: { width: number; height: number },
  type: { max: number; min: number; lineHeight: number },
): FittedText {
  let size = type.max;
  let lines = wrap(measure, text, size, box.width);
  const fits = () =>
    lines.length * size * type.lineHeight <= box.height &&
    lines.every((l) => measure(l, size) <= box.width);
  while (size > type.min && !fits()) {
    size -= 2;
    lines = wrap(measure, text, size, box.width);
  }

  // Even out the lines: use the narrowest width that needs no extra line,
  // so the last one is not left with a single word.
  let narrow = box.width / 2;
  let wide = box.width;
  for (let i = 0; i < 8; i++) {
    const middle = (narrow + wide) / 2;
    if (wrap(measure, text, size, middle).length <= lines.length) wide = middle;
    else narrow = middle;
  }
  return { size, lines: wrap(measure, text, size, wide) };
}
