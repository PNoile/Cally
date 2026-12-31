import { FUNCTIONS } from "./catalog";
import { REPLACEMENTS } from "./typing";
import { UNITS } from "./units";

export interface Feature {
  group: "Functions" | "Units" | "Keys" | "Writing";
  /** What is shown on the left: the symbol or name. */
  label: string;
  title: string;
  example?: string;
  /** What choosing it types. Missing when there is nothing to type. */
  insert?: string;
  /** Lower-case words that find it. */
  search: string[];
}

const unitExample = (symbol: string) => (symbol === "°" ? "30°" : `5 ${symbol}`);

/** Everything Cally can do, built from the same tables the maths uses. */
export const FEATURES: readonly Feature[] = [
  ...FUNCTIONS.map((f): Feature => ({
    group: "Functions", label: f.name === "sqrt" ? "√" : f.name, title: f.title, example: f.example,
    insert: f.name === "sqrt" ? "√" : `${f.name}(`, search: [f.name, ...f.search],
  })),
  { group: "Functions", label: "²", title: "Squared", example: "5²", insert: "²", search: ["squared", "square", "power of two"] },
  { group: "Functions", label: "^", title: "To a power", example: "2^10", insert: "^", search: ["power", "exponent"] },
  { group: "Functions", label: "%", title: "Percent, added or taken off", example: "100 + 10%", insert: "%", search: ["percent", "percentage"] },
  { group: "Functions", label: "mod", title: "Remainder", example: "17 mod 5", insert: "mod ", search: ["mod", "modulo", "remainder"] },
  { group: "Functions", label: "π", title: "Pi", example: "2 π", insert: "π", search: ["pi"] },
  { group: "Functions", label: "e", title: "Euler's number", example: "ln(e)", insert: "e", search: ["euler"] },
  ...UNITS.map((u): Feature => ({
    group: "Units", label: u.symbol, title: `${u.title[0].toUpperCase()}${u.title.slice(1)}, ${u.kind}`,
    example: unitExample(u.symbol), insert: u.symbol, search: [u.symbol, ...u.names, u.kind],
  })),
  { group: "Units", label: "p n µ m c d h k M G T", title: "Prefixes, from pico to tera", example: "4.7 kΩ", search: ["prefix", "kilo", "milli", "mega", "micro", "giga"] },
  { group: "Units", label: "to", title: "Convert to another unit", example: "72 km/h to m/s", insert: "to ", search: ["convert", "conversion"] },
  ...REPLACEMENTS.map((r): Feature => ({
    group: "Keys", label: r.key, title: `Types ${r.symbol}${r.detail ? `, ${r.detail}` : ""}`, insert: r.symbol,
    search: [r.key, r.symbol, r.title.toLowerCase(), "replacement"],
  })),
  { group: "Writing", label: "name =", title: "Give a value a name, then use it below", example: "width = 5 m", search: ["name", "variable", "store", "assign"] },
  { group: "Writing", label: "ans", title: "The answer above. Starting with +, × or ÷ uses it too", example: "ans × 2", insert: "ans", search: ["ans", "previous", "last answer"] },
  { group: "Writing", label: "Label:", title: "Text before a colon is a label", example: "Lunch: 12.50 + 3", search: ["label"] },
  { group: "Writing", label: "#", title: "A heading, or a remark after a calculation", example: "# Physics", insert: "# ", search: ["heading", "comment", "remark"] },
  { group: "Writing", label: ";", title: "Goes between inputs, because the comma is a decimal sign", example: "max(3; 5)", insert: "; ", search: ["separator", "semicolon"] },
];

export interface Suggestion {
  label: string;
  detail: string;
  insert: string;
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
    if (!f.insert || f.insert === word || f.group === "Keys" || f.group === "Writing") continue;
    const at = f.search.findIndex((s) => s.toLowerCase().startsWith(lower));
    if (at < 0) continue;
    // Matching what a unit measures ("length") ranks below matching its name.
    const weak = f.group === "Units" && at === f.search.length - 1;
    found.push({ label: f.label, detail: f.title, insert: f.insert, rank: f.group === "Functions" ? 1 : weak ? 3 : 2 });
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
