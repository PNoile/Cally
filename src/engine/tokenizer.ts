import { CONSTANTS, KEYWORDS, findFunction } from "./catalog";
import { findUnit } from "./units";

export interface Token {
  type: "num" | "word" | "op" | "bad";
  /** Normalised: "÷" becomes "/", "[" becomes "(", numbers use a dot. */
  text: string;
  start: number;
  end: number;
  /** The number was typed with a decimal comma. */
  comma?: boolean;
  /** Separators were read as digit grouping. */
  grouped?: boolean;
  message?: string;
}

export type IsName = (word: string) => boolean;

export const WORD = /[\p{L}_][\p{L}\p{Nd}_]*(?:['’]\p{L}+)*/uy;
const NUMBER = /(?:\d+(?:[\u2009\u202f\u00a0]\d{3}(?!\d))*(?:[.,]\d+)*|[.,]\d+)(?:[eE][+\-−]?\d+)?/y;
const LOOKALIKE: Record<string, string> = {
  "−": "-", "–": "-", "—": "-", "×": "*", "⋅": "*", "·": "·", "∙": "·", "÷": "/", "∶": "/",
  "[": "(", "]": ")", "→": "to", "²": "^2", "³": "^3",
};

/** A unit that may carry a plain digit as its power, such as m2 for m². */
export function unitWord(word: string): { word: string; power: number } | null {
  if (findUnit(word)) return { word, power: 1 };
  const m = /^(.*\D)([23])$/.exec(word);
  return m && findUnit(m[1]) ? { word: m[1], power: Number(m[2]) } : null;
}

export const isKnown = (word: string, isName: IsName) =>
  isName(word) || word in CONSTANTS || KEYWORDS.has(word) || !!findFunction(word) || !!unitWord(word);

/** Works out which separator is the decimal sign, or says the number is unclear. */
function readNumber(raw: string): Pick<Token, "type" | "text" | "comma" | "grouped" | "message"> {
  const spaced = /[\u2009\u202f\u00a0]/.test(raw);
  const [, digits, exponent] = /^(.*?)([eE].*)?$/.exec(raw.replace(/[\u2009\u202f\u00a0]/g, ""))!;
  const tail = (exponent ?? "").replace("−", "-");
  const separators = digits.match(/[.,]/g) ?? [];
  if (separators.length <= 1) {
    return { type: "num", text: digits.replace(",", ".") + tail, comma: separators[0] === ",", grouped: spaced };
  }
  const last = separators.at(-1)!;
  const kinds = new Set(separators);
  const unclear = { type: "bad" as const, text: raw, message: `${raw} is unclear. Use one decimal sign` };
  // With both signs the last one is the decimal; with one sign repeated, all are grouping.
  const cut = kinds.size === 2 ? digits.lastIndexOf(last) : digits.length;
  const whole = digits.slice(0, cut);
  const other = kinds.size === 2 ? (last === "." ? "," : ".") : last;
  if (!new RegExp(`^\\d{1,3}(\\${other}\\d{3})+$`).test(whole)) return unclear;
  const decimals = digits.slice(cut + 1);
  return { type: "num", text: whole.replace(/[.,]/g, "") + (decimals && `.${decimals}`) + tail, grouped: true };
}

/** Splits a line into tokens. Never throws: anything odd becomes a "bad" token. */
export function tokenize(source: string, isName: IsName = () => false): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  const push = (type: Token["type"], text: string, length: number) => {
    tokens.push({ type, text, start: at, end: at + length });
    at += length;
  };
  const afterValue = () => {
    const last = tokens.at(-1);
    if (!last) return false;
    if (last.type === "num") return true;
    if (last.type === "word") return !KEYWORDS.has(last.text) && !findFunction(last.text);
    return [")", "%", "^2", "^3"].includes(last.text);
  };

  while (at < source.length) {
    const ch = source[at];
    if (/\s/.test(ch)) { at++; continue; }

    NUMBER.lastIndex = at;
    const number = NUMBER.exec(source)?.[0];
    if (number) {
      const read = readNumber(number);
      tokens.push({ start: at, end: at + number.length, ...read });
      at += number.length;
      // "5," or "5." while the decimals are still to come.
      if (/^[.,]\s*$/.test(source.slice(at))) { tokens.at(-1)!.end++; at = source.length; }
      continue;
    }

    if (ch === "°") {
      const letter = /^°[CF](?!\p{L})/u.exec(source.slice(at));
      push("word", letter ? letter[0] : "°", letter ? 2 : 1);
      continue;
    }

    WORD.lastIndex = at;
    const raw = WORD.exec(source)?.[0];
    if (raw) {
      const word = raw.replace(/Ω/g, "Ω").replace(/μ/g, "µ");
      if (!isName(word) && !unitWord(word)) {
        // "3x4" and "5 m x 3 m": x between two values means multiply.
        const times = /^[xX](?=\d|$)/.exec(word);
        const next = source.slice(at + 1).trimStart();
        if (times && afterValue() && (word.length > 1 || next === "" || /^[\d(.,[√\p{L}+\-−]/u.test(next))) {
          push("op", "*", 1);
          continue;
        }
        const split = tokens.at(-1)?.type === "num" && /^(.+?)[xX]\d/.exec(word);
        if (split && findUnit(split[1])) { push("word", split[1], split[1].length); continue; }
      }
      push("word", word, raw.length);
      continue;
    }

    if (source.startsWith("**", at) || source.startsWith("××", at)) { push("op", "^", 2); continue; }
    const power = /^[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/.exec(source.slice(at))?.[0];
    if (power) {
      const digits = power.replace(/⁻/g, "-").replace(/[^-]/g, (c) => String("⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)));
      push("op", `^${digits}`, power.length);
      continue;
    }
    const op = LOOKALIKE[ch] ?? ch;
    if (op === "to") push("word", "to", 1);
    else push("+-*/·^()%;√".includes(op) ? "op" : "bad", op, 1);
  }
  return tokens;
}
