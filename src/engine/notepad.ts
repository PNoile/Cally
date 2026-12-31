import { CONSTANTS, KEYWORDS, findFunction } from "./catalog";
import { CalcError } from "./errors";
import { type Context, type Quantity, evaluate, readBack, shown, unitGap } from "./evaluator";
import { type DecimalStyle, formatNum } from "./format";
import { type Node, Unfinished, parse } from "./parser";
import { type Token, isKnown, tokenize, unitWord } from "./tokenizer";
import { findUnit, unitText } from "./units";

export type SpanKind = "number" | "unit" | "operator" | "name" | "function" | "label" | "comment" | "marker";
export interface Span {
  start: number;
  end: number;
  kind: SpanKind;
  /** For units: what they measure, so a look can colour lengths and times differently. */
  measure?: string;
}

export interface Answer {
  number: string;
  unit: string;
  gap: string;
  measure?: string;
  approx: boolean;
  /** The plain number for the clipboard. */
  copy: string;
}

export interface Line {
  /** "quiet" is an unfinished line: no answer yet, and no complaint. */
  kind: "blank" | "note" | "heading" | "value" | "quiet" | "message";
  answer?: Answer;
  /** How the line was read, when that is not obvious. */
  reading?: string;
  message?: string;
  /** Closing brackets still to be typed. */
  missingClose: number;
  /** Lines this one takes its values from. */
  uses: number[];
  spans: Span[];
}

const ASSIGN = /^(\s*)([\p{L}_][\p{L}\p{Nd}_]*)(\s*)=(?!=)/u;
const LABEL = /^[^:]*\p{L}[^:]*:(?=\s)/u;
const MAX_LENGTH = 2000;

/** Splits off a trailing "# comment" and a leading "Label:". */
export function splitLine(text: string): { labelEnd: number; end: number } {
  const hash = /(^|\s)#/.exec(text);
  const end = hash ? hash.index : text.length;
  const label = LABEL.exec(text.slice(0, end));
  return { labelEnd: label ? label[0].length : 0, end };
}

type Entry = { quantity: Quantity | null; line: number };

/** Works out a whole page, top to bottom. */
export function evaluatePage(lines: readonly string[], style: DecimalStyle = "."): Line[] {
  const names = new Map<string, Entry>();
  const isName = (word: string) => names.has(word);
  let previous: Entry | null = null;

  return lines.map((text, index) => {
    const line: Line = { kind: "note", missingClose: 0, uses: [], spans: [] };
    if (!text.trim()) return { ...line, kind: "blank" };
    const heading = /^\s*#+/.exec(text);
    if (heading) return { ...line, kind: "heading", spans: [{ start: 0, end: heading[0].length, kind: "marker" }] };
    if (text.length > MAX_LENGTH) return { ...line, kind: "message", message: "This line is too long" };

    const { labelEnd, end } = splitLine(text);
    if (end < text.length) line.spans.push({ start: end, end: text.length, kind: "comment" });
    const assign = ASSIGN.exec(text.slice(labelEnd, end));
    const name = assign?.[2];
    const start = labelEnd + (assign?.[0].length ?? 0);
    // A trailing "=" is habit from other calculators.
    const body = text.slice(start, end).replace(/=\s*$/, "");
    const tokens = tokenize(body, isName);
    // "x2" alone on a line multiplies the answer above, unless x2 is a name.
    if (!name && !labelEnd && tokens.length === 1 && /^[xX]\d+$/.test(tokens[0].text) && !isName(tokens[0].text) && (previous as Entry | null)?.quantity) {
      const { start: at, end: to, text: word } = tokens[0];
      tokens.splice(0, 1, { type: "op", text: "*", start: at, end: at + 1 }, { type: "num", text: word.slice(1), start: at + 1, end: to });
    }

    const settle = (result: Partial<Line>, quantity: Quantity | null = null): Line => {
      const done = { ...line, ...result };
      if (name && (done.kind !== "note" || isName(name))) names.set(name, { quantity, line: index });
      if (done.kind !== "note") {
        previous = { quantity, line: index };
        if (labelEnd) line.spans.push({ start: 0, end: labelEnd, kind: "label" });
        if (name) {
          const at = labelEnd + assign[1].length;
          line.spans.push({ start: at, end: at + name.length, kind: "name" }, { start: start - 1, end: start, kind: "operator" });
        }
        line.spans.push(...tokens.flatMap((t) => spanOf(t, start, isName)));
        line.spans.sort((a, b) => a.start - b.start);
      }
      return done;
    };
    const complain = (message: string) => settle({ kind: "message", message });

    if (name && (name in CONSTANTS || KEYWORDS.has(name) || findFunction(name)?.name === name)) {
      return complain(`“${name}” already has a meaning. Try another name`);
    }
    if (!tokens.length) return settle({ kind: name ? "quiet" : "note" });

    const strangers = tokens.filter((t) => t.type === "word" && !isKnown(t.text, isName)).map((t) => t.text);
    if (!name && !looksLikeMaths(tokens, isName)) return settle({ kind: "note" });
    const spaced = /^\s*(\p{L}+(?:\s+[\p{L}\p{Nd}]+)+)\s*=\s*[\d(√]/u.exec(text.slice(labelEnd, end));
    if (!name && spaced) return complain(`Names are one word, like ${spaced[1].replace(/\s+/g, "_")}`);

    // An operator at the start carries on from the answer above. A minus is a negative number.
    const continues = !name && tokens[0].type === "op" && /^[+*/^]/.test(tokens[0].text);
    if (continues) tokens.unshift({ type: "word", text: "ans", start: 0, end: 0 });

    const context: Context = {
      lookup(word) {
        const entry = names.get(word);
        if (!entry?.quantity) throw new CalcError(`${word} has no value yet`);
        return entry.quantity;
      },
      previous() {
        if (!previous?.quantity) throw new CalcError("There is no answer above to continue from");
        return previous.quantity;
      },
    };
    try {
      const parsed = parse(tokens, isName, body);
      line.missingClose = parsed.missingClose;
      if (parsed.unknown.length) {
        if (parsed.prose || (tokens.length < 2 && !name)) return settle({ kind: "note", missingClose: 0 });
        const word = parsed.unknown[0];
        const later = lines.slice(index).some((l) => ASSIGN.exec(l)?.[2] === word);
        return complain(later ? `${word} only gets its value further down` : `“${word}” has no value yet`);
      }
      line.uses = usedLines(parsed.node, names, previous);
      const quantity = evaluate(parsed.node, context);
      const number = formatNum(shown(quantity), style);
      const unit = unitText(quantity.unit);
      const shadow = parsed.shadowed[0];
      return settle({
        kind: "value",
        answer: {
          number: number.text, approx: number.approx, copy: number.plain, unit, gap: unitGap(unit),
          measure: quantity.unit[0]?.unit.def.kind,
        },
        reading: shadow ? `${shadow} is ${findUnit(shadow)?.def.title ?? "a unit"} here, not your ${shadow}`
          : parsed.assumed || continues ? readBack(parsed.node, context, style) : undefined,
      }, quantity);
    } catch (error) {
      if (strangers.length && !(name && error instanceof CalcError && tokens.length > 1 && strangers.length < 2)) {
        return settle({ kind: "note", missingClose: 0 });
      }
      if (error instanceof Unfinished) {
        const open = tokens.filter((t) => t.text === "(").length - tokens.filter((t) => t.text === ")").length;
        return settle({ kind: "quiet", missingClose: Math.max(open, 0) });
      }
      if (error instanceof CalcError) return complain(error.message);
      throw error;
    }
  });
}

/** Ordinary writing has no numbers or names in it, or starts with a word such as "in" or "day". */
function looksLikeMaths(tokens: Token[], isName: (word: string) => boolean): boolean {
  const has = (test: (t: Token) => boolean) => tokens.some(test);
  const word = (t: Token) => t.type === "word";
  const first = tokens[0];
  if (word(first) && !isName(first.text) && (KEYWORDS.has(first.text) ? first.text !== "ans" : !!unitWord(first.text)
    && !(findFunction(first.text) && tokens[1]?.text === "("))) return false;
  return has((t) => t.type === "num" || t.type === "bad" && !!t.message) || first.text === "√"
    || has((t) => word(t) && (isName(t.text) || t.text in CONSTANTS || t.text === "ans"));
}

function usedLines(node: Node, names: Map<string, Entry>, previous: Entry | null): number[] {
  const found = new Set<number>();
  const visit = (n: Node) => {
    if (n.type === "name" && names.has(n.name)) found.add(names.get(n.name)!.line);
    if (n.type === "previous" && previous) found.add(previous.line);
    if ("arg" in n) visit(n.arg);
    if ("left" in n) { visit(n.left); visit(n.right); }
    if ("base" in n) { visit(n.base); visit(n.exponent); }
    if ("args" in n) n.args.forEach(visit);
  };
  visit(node);
  return [...found].sort((a, b) => a - b);
}

function spanOf(token: Token, offset: number, isName: (word: string) => boolean): Span[] {
  if (token.end === token.start || token.type === "bad") return [];
  const at = { start: token.start + offset, end: token.end + offset };
  if (token.type === "num") return [{ ...at, kind: "number" }];
  if (token.type === "op") return [{ ...at, kind: "operator" }];
  if (isName(token.text)) return [{ ...at, kind: "name" }];
  const unit = unitWord(token.text);
  if (unit) return [{ ...at, kind: "unit", measure: findUnit(unit.word)!.def.kind }];
  if (KEYWORDS.has(token.text)) return [{ ...at, kind: "operator" }];
  return [{ ...at, kind: token.text in CONSTANTS ? "name" : findFunction(token.text) ? "function" : "name" }];
}

/** Every line a line depends on, directly or through others. */
export function sourcesOf(lines: readonly Line[], index: number): Set<number> {
  const found = new Set<number>();
  const visit = (i: number) => {
    for (const used of lines[i]?.uses ?? []) if (!found.has(used)) { found.add(used); visit(used); }
  };
  visit(index);
  return found;
}
