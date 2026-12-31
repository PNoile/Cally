import { CONSTANTS, FUNCTIONS, KEYWORDS } from "./catalog";
import { splitLine } from "./notepad";
import { type IsName, WORD, isKnown, unitWord } from "./tokenizer";

/** The keys that need no Shift on a US keyboard, and what they become. */
export const REPLACEMENTS = [
  { key: "=", symbol: "+", title: "Plus", detail: "stays = after a name at the start of a line" },
  { key: "x", symbol: "×", title: "Multiply", detail: "after a number, unit, name or bracket" },
  { key: "[", symbol: "(", title: "Open bracket", detail: "" },
  { key: "]", symbol: ")", title: "Close bracket", detail: "" },
  { key: "'", symbol: "²", title: "Squared", detail: "after a number, unit, name or bracket" },
  { key: "\\", symbol: "√", title: "Square root", detail: "of the next number or bracket" },
  { key: "-", symbol: "−", title: "Minus", detail: "" },
  { key: "/", symbol: "÷", title: "Divide", detail: "stays / between units" },
] as const;

const LAST_WORD = /([\p{L}_][\p{L}\p{Nd}_]*)$/u;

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
