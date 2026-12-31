import { FUNCTIONS } from "./catalog";
import { REPLACEMENTS } from "./typing";
import { UNITS } from "./units";

export interface Feature {
  group: "Symbols" | "Functions" | "Units" | "Writing";
  /** What is shown on the left: the symbol or name. */
  label: string;
  title: string;
  /** What to press or type to get it. */
  press: string;
  /** The same with key replacements switched off, where that differs. */
  usual?: string;
  example?: string;
  /** What choosing it types. Missing when there is nothing to type. */
  insert?: string;
  /** Lower-case words that find it. */
  search: string[];
}

/** Units whose symbol is not on the keyboard, and an easy word for them. */
const TYPED_UNITS: Record<string, string> = { "Ω": "type ohm", "°C": "type degC", "°F": "type degF", "°": "type deg" };

const SYMBOL_WORDS: Record<string, string[]> = {
  "+": ["add", "sum"], "−": ["subtract"], "×": ["times", "multiplication"], "÷": ["division"], "²": ["square", "power of two"],
  "√": ["sqrt", "root", "sq", "wurzel"],
};

/** Everything Cally can do, built from the same tables the maths uses. */
export const FEATURES: readonly Feature[] = [
  ...REPLACEMENTS.map((r): Feature => ({
    group: "Symbols", label: r.symbol, title: r.detail ? `${r.title}. ${r.detail}` : r.title, press: r.key, usual: r.usual,
    example: r.example, insert: r.symbol,
    search: [r.title.toLowerCase(), ...(SYMBOL_WORDS[r.symbol] ?? []), r.key, "replacement", "key"],
  })),
  { group: "Symbols", label: "%", title: "Percent, added or taken off", press: "Shift 5", example: "100 + 10%", insert: "%", search: ["percent", "percentage"] },
  { group: "Symbols", label: "^", title: "To a power", press: "Shift 6", example: "2^10", insert: "^", search: ["power", "exponent"] },
  { group: "Symbols", label: "π", title: "Pi", press: "type pi", example: "2 π", insert: "π", search: ["pi"] },
  { group: "Symbols", label: "e", title: "Euler's number", press: "type e", example: "ln(e)", insert: "e", search: ["euler"] },
  // The square root is a symbol above, so it is not listed twice.
  ...FUNCTIONS.filter((f) => f.name !== "sqrt").map((f): Feature => ({
    group: "Functions", label: f.name, title: f.title, press: `type ${f.name}`, example: f.example, insert: `${f.name}(`, search: [f.name, ...f.search],
  })),
  { group: "Functions", label: "mod", title: "Remainder", press: "type mod", example: "17 mod 5", insert: "mod ", search: ["mod", "modulo", "remainder"] },
  ...UNITS.map((u): Feature => ({
    group: "Units", label: u.symbol, title: `${u.title[0].toUpperCase()}${u.title.slice(1)}, ${u.kind}`,
    press: TYPED_UNITS[u.symbol] ?? `type ${u.symbol}`,
    example: u.symbol === "°" ? "30°" : `5 ${u.symbol}`, insert: u.symbol, search: [u.symbol, ...u.names, u.kind],
  })),
  { group: "Units", label: "p n µ m c d h k M G T", title: "Prefixes, from pico to tera", press: "u for µ", example: "4.7 kΩ", search: ["prefix", "kilo", "milli", "mega", "micro", "giga"] },
  { group: "Units", label: "to", title: "Convert to another unit", press: "type to", example: "72 km/h to m/s", insert: "to ", search: ["convert", "conversion"] },
  { group: "Writing", label: "name =", title: "Give a value a name, then use it below", press: "=", example: "width = 5 m", search: ["name", "variable", "store", "assign"] },
  { group: "Writing", label: "ans", title: "The answer above. Starting with +, × or ÷ uses it too", press: "type ans", example: "ans × 2", insert: "ans", search: ["ans", "previous", "last answer"] },
  { group: "Writing", label: "Label:", title: "Text before a colon is a label", press: "Shift ;", example: "Lunch: 12.50 + 3", search: ["label"] },
  { group: "Writing", label: "#", title: "A heading, or a remark after a calculation", press: "Shift 3", example: "# Physics", insert: "# ", search: ["heading", "comment", "remark"] },
  { group: "Writing", label: ";", title: "Goes between inputs, because the comma is a decimal sign", press: ";", example: "max(3; 5)", insert: "; ", search: ["separator", "semicolon"] },
];

export interface Suggestion {
  label: string;
  detail: string;
  insert: string;
  /** A single key that types it too. */
  key?: string;
}

/** Suggestions for the word being typed. The best match comes first. */
export function suggest(word: string, names: Iterable<string> = []): Suggestion[] {
  if (word.length < 2) return [];
  const lower = word.toLowerCase();
  const found: (Suggestion & { rank: number })[] = [];
  for (const name of names) {
    if (name !== word && name.toLowerCase().startsWith(lower)) found.push({ label: name, detail: "your value", insert: name, rank: 0 });
  }
  for (const f of FEATURES) {
    if (!f.insert || f.insert === word || f.group === "Writing") continue;
    const at = f.search.findIndex((s) => s.toLowerCase().startsWith(lower));
    if (at < 0) continue;
    // Matching what a unit measures ("length") ranks below matching its name.
    const weak = f.group === "Units" && at === f.search.length - 1;
    found.push({
      label: f.label, detail: f.title.split(". ")[0], insert: f.insert, key: f.usual ? f.press : undefined,
      rank: weak ? 4 : f.group === "Units" ? 3 : f.label === "√" ? 1 : 2,
    });
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, 7).map(({ rank: _, ...s }) => s);
}

/** The feature list, filtered by every word typed into the search box. */
export function searchFeatures<T extends Pick<Feature, "label" | "title" | "search">>(features: readonly T[], query: string): T[] {
  const parts = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return features.filter((f) => {
    const text = [f.label, f.title, ...f.search].join(" ").toLowerCase();
    return parts.every((p) => text.includes(p));
  });
}
