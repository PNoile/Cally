import { CalcError } from "./errors";
import { E, type Num, PI, absNum, acosDeg, asinDeg, atanDeg, ceil, cmp, cosDeg, exp, floor, isInt, ln, log, round, sinDeg, tanDeg } from "./numbers";

/**
 * The one table of functions. The parser, the suggestions and the feature list all read it,
 * so a function added here can never be hidden.
 */
export interface FunctionDef {
  name: string;
  /** Other words people might type when looking for it. */
  search: string[];
  title: string;
  example: string;
  min: number;
  max: number;
  /**
   * What happens to units. "plain": inputs must be plain numbers. "angle": the input is an
   * angle. "keep": works on the number shown and keeps its unit. "same": all inputs share a unit.
   * "root": handled by the evaluator, because the unit changes too.
   */
  units: "plain" | "angle" | "keep" | "same" | "root";
  /** Results of inverse functions are angles in degrees. */
  givesAngle?: boolean;
  run: (args: Num[]) => Num;
}

const smallInt = (a: Num | undefined, fallback: number) => {
  if (!a) return fallback;
  if (!isInt(a) || a.n > 1000n || a.n < -1000n) throw new CalcError("This needs a small whole number");
  return Number(a.n);
};
const pick = (sign: number) => (args: Num[]) => args.reduce((a, b) => (cmp(b, a) * sign > 0 ? b : a));
const viaRoot = () => { throw new Error("Roots are worked out by the evaluator"); };

export const FUNCTIONS: readonly FunctionDef[] = [
  { name: "sqrt", search: ["root", "square root", "sq", "√", "wurzel"], title: "Square root", example: "√16", min: 1, max: 1, units: "root", run: viaRoot },
  { name: "cbrt", search: ["cube root", "third root"], title: "Cube root", example: "cbrt(27)", min: 1, max: 1, units: "root", run: viaRoot },
  { name: "root", search: ["nth root"], title: "Any root", example: "root(32; 5)", min: 1, max: 2, units: "root", run: viaRoot },
  { name: "sin", search: ["sine"], title: "Sine, in degrees", example: "sin(30)", min: 1, max: 1, units: "angle", run: ([a]) => sinDeg(a) },
  { name: "cos", search: ["cosine"], title: "Cosine, in degrees", example: "cos(60)", min: 1, max: 1, units: "angle", run: ([a]) => cosDeg(a) },
  { name: "tan", search: ["tangent"], title: "Tangent, in degrees", example: "tan(45)", min: 1, max: 1, units: "angle", run: ([a]) => tanDeg(a) },
  { name: "asin", search: ["arcsin", "inverse sine"], title: "Angle from a sine", example: "asin(0.5)", min: 1, max: 1, units: "plain", givesAngle: true, run: ([a]) => asinDeg(a) },
  { name: "acos", search: ["arccos", "inverse cosine"], title: "Angle from a cosine", example: "acos(0.5)", min: 1, max: 1, units: "plain", givesAngle: true, run: ([a]) => acosDeg(a) },
  { name: "atan", search: ["arctan", "inverse tangent"], title: "Angle from a tangent", example: "atan(1)", min: 1, max: 1, units: "plain", givesAngle: true, run: ([a]) => atanDeg(a) },
  { name: "log", search: ["logarithm", "log10"], title: "Logarithm, base 10 or your own", example: "log(8; 2)", min: 1, max: 2, units: "plain", run: ([a, base]) => log(a, base) },
  { name: "ln", search: ["natural logarithm"], title: "Natural logarithm", example: "ln(e)", min: 1, max: 1, units: "plain", run: ([a]) => ln(a) },
  { name: "exp", search: ["exponential"], title: "e to a power", example: "exp(2)", min: 1, max: 1, units: "plain", run: ([a]) => exp(a) },
  { name: "abs", search: ["absolute", "positive"], title: "Size without the sign", example: "abs(-5)", min: 1, max: 1, units: "keep", run: ([a]) => absNum(a) },
  { name: "round", search: ["rounding"], title: "Round, to any number of places", example: "round(2.345; 2)", min: 1, max: 2, units: "keep", run: ([a, p]) => round(a, smallInt(p, 0)) },
  { name: "floor", search: ["round down"], title: "Round down", example: "floor(2.7)", min: 1, max: 1, units: "keep", run: ([a]) => floor(a) },
  { name: "ceil", search: ["round up", "ceiling"], title: "Round up", example: "ceil(2.1)", min: 1, max: 1, units: "keep", run: ([a]) => ceil(a) },
  { name: "min", search: ["smallest", "minimum"], title: "Smallest", example: "min(3; 5)", min: 2, max: 99, units: "same", run: pick(-1) },
  { name: "max", search: ["largest", "maximum", "biggest"], title: "Largest", example: "max(3; 5)", min: 2, max: 99, units: "same", run: pick(1) },
];

const functions = new Map(FUNCTIONS.map((f) => [f.name, f]));
export const findFunction = (name: string) => functions.get(name) ?? functions.get(name.toLowerCase());

export const CONSTANTS: Readonly<Record<string, Num>> =
  // No prototype, so that a word such as "constructor" is not mistaken for a constant.
  Object.assign(Object.create(null), { pi: PI, "π": PI, e: E });

/** Words with a fixed meaning inside a calculation. */
export const KEYWORDS: ReadonlySet<string> = new Set(["to", "in", "as", "of", "mod", "ans"]);
