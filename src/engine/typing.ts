import { CONSTANTS, FUNCTIONS, KEYWORDS } from "./catalog";
import { splitLine } from "./notepad";
import { type IsName, WORD, isKnown, unitWord } from "./tokenizer";

/** The keys that need no Shift on a US keyboard, what they become, and the usual way to type it. */
export const REPLACEMENTS = [
  { key: "=", symbol: "+", title: "Plus", usual: "Shift =", detail: "After a name at the start of a line, = stays =", example: "3 + 4" },
  { key: "-", symbol: "−", title: "Minus", usual: "-", detail: "", example: "7 − 2" },
  { key: "x", symbol: "×", title: "Multiply", usual: "Shift 8", detail: "Works after a number, unit, name or bracket, and at the start of a line to use the answer above", example: "3 × 4" },
  { key: "/", symbol: "÷", title: "Divide", usual: "/", detail: "Between units it stays /", example: "12 ÷ 4" },
  { key: "[", symbol: "(", title: "Open bracket", usual: "Shift 9", detail: "", example: "(3 + 4) × 2" },
  { key: "]", symbol: ")", title: "Close bracket", usual: "Shift 0", detail: "Can be left out at the end", example: "(3 + 4) × 2" },
  { key: "'", symbol: "²", title: "Squared", usual: "Shift 6, then 2", detail: "", example: "5²" },
  { key: "\\", symbol: "√", title: "Square root", usual: "type sqrt", detail: "Covers the next number or bracket", example: "√16" },
] as const;

const LAST_WORD = /([\p{L}_][\p{L}\p{Nd}_]*)$/u;

/**
 * Whether an x at the start of a line means "times the answer above", now that the next key is known.
 * "x2" may still become a name, as in "x2 = 5", so it waits for a key that rules that out.
 */
export function startsWithTimes(before: string, key: string, isName: IsName): boolean {
  const [, word, space] = /^\s*([xX]\d*)(\s*)$/.exec(before) ?? [];
  if (!word || isName(word)) return false;
  if (word.length > 1) return /^[-+*/xX'^%.,[(\\√×÷−]$/.test(key);
  return /^[[(\\√]$/.test(key) || (space !== "" && /^[\d.,]$/.test(key));
}

/**
 * Decides what a typed character should become, given the line up to the cursor.
 * Returns null to leave it alone. Ordinary writing is never touched.
 */
export function replaceKey(before: string, key: string, isName: IsName): string | null {
  const { labelEnd, end } = splitLine(before);
  if (end < before.length || /^\s*#/.test(before)) return null;
  const maths = before.slice(labelEnd).replace(/^\s*[\p{L}_][\p{L}\p{Nd}_]*\s*=/u, "");
  const words = maths.match(new RegExp(WORD.source, "gu")) ?? [];
  if (words.some((w) => !isKnown(w, isName) && !/^[xX]\d*$/.test(w) && !/\dx/i.test(w))) return null;

  const trimmed = maths.trimEnd();
  const word = LAST_WORD.exec(trimmed)?.[1];
  const lead = word ? trimmed.slice(0, -word.length) : "";
  const isValue = word
    ? isName(word) || word in CONSTANTS || word === "ans" || (!!unitWord(word) && /[\d/·×*(]\s*$|\b(to|in|as)\s+$/.test(lead))
    : /[\d.,)\]²³%°⁰¹⁴-⁹]$/.test(trimmed);
  const adjacent = maths === trimmed;

  switch (key) {
    case "[": return "(";
    case "]": return ")";
    case "\\": return "√";
    case "'": return isValue && adjacent ? "²" : null;
    case "=":
      // After a name at the start of a line, = gives that name a value.
      if (/^\s*[\p{L}_][\p{L}\p{Nd}_]*\s*$/u.test(before.slice(labelEnd))) return null;
      return isValue || !word ? "+" : null;
    case "x": case "X": {
      if (!isValue) return null;
      // "ma" may be on its way to "max".
      if (word && adjacent && (isName(word + "x") || [...KEYWORDS, ...FUNCTIONS.map((f) => f.name)].some((n) => n.startsWith(word + "x")))) return null;
      return "×";
    }
    case "*": return isValue ? "×" : null;
    case "-":
      if (/\d[eE]$/.test(maths) || (word && !isValue)) return null;
      return "−";
    case "/":
      if (!isValue || (word && adjacent && !isName(word) && unitWord(word))) return null;
      return "÷";
    default: return null;
  }
}
