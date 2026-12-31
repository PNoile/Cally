import { type DecimalStyle, evaluatePage } from "../src/engine";

export const page = (text: string, style?: DecimalStyle) => evaluatePage(text.split("\n"), style);

/** The last line as a person sees it, with ordinary spaces. */
export function show(text: string, style?: DecimalStyle): string {
  const line = page(text, style).at(-1)!;
  if (!line.answer) return line.message ? `! ${line.message}` : `(${line.kind})`;
  const { approx, number, gap, unit } = line.answer;
  return ((approx ? "≈ " : "") + number + gap + unit).replace(/[\u00a0\u202f]/g, " ");
}
