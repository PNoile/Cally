import { superscript } from "./format";
import { type Num, ONE, PI, DEG_PER_RAD, ZERO, dec, div, int, mul, parseNum, pow } from "./numbers";

/** Powers of length, mass, time, current, temperature, amount and angle. */
export type Dims = readonly number[];
const DIM = { L: 0, M: 1, T: 2, I: 3, K: 4, N: 5, A: 6 } as const;
const NONE: Dims = [0, 0, 0, 0, 0, 0, 0];

export interface UnitDef {
  symbol: string;
  names: string[];
  title: string;
  kind: string;
  dims: Dims;
  /** Size in base units: metre, kilogram, second, ampere, kelvin, mole, degree. */
  factor: Num;
  /** Where zero sits in base units. Only °C and °F have one. */
  offset: Num;
  prefixes: boolean;
}

/** A unit with its prefix, such as kΩ. */
export interface Unit {
  def: UnitDef;
  symbol: string;
  factor: Num;
}
export interface UnitPower {
  unit: Unit;
  power: number;
}
/** A product of units, such as km/h. */
export type UnitExpr = readonly UnitPower[];

const defs: UnitDef[] = [];
let group: { kind: string; dims: Dims };

function kind(name: string, dims: Partial<Record<keyof typeof DIM, number>>) {
  const list = [...NONE];
  for (const [key, power] of Object.entries(dims)) list[DIM[key as keyof typeof DIM]] = power;
  group = { kind: name, dims: list };
}
function unit(symbol: string, names: string, factor: string | Num, options: { prefixes?: boolean; offset?: Num } = {}) {
  const all = names.split(" ").map((n) => n.replace(/_/g, " "));
  defs.push({
    ...group, symbol, names: all, title: all[0], offset: options.offset ?? ZERO, prefixes: options.prefixes ?? false,
    factor: typeof factor === "string" ? factor.split("/").map(parseNum).reduce(div) : factor,
  });
}
const P = { prefixes: true };

// The first name is shown in the feature list; the rest are other ways to type it.
kind("length", { L: 1 });
unit("m", "metre meter metres meters", "1", P);
unit("in", "inch inches", "0.0254");
unit("ft", "foot feet", "0.3048");
unit("yd", "yard yards", "0.9144");
unit("mi", "mile miles", "1609.344");
unit("nmi", "nautical_mile", "1852");
kind("area", { L: 2 });
unit("ha", "hectare hectares", "10000");
unit("acre", "acre acres", "4046.8564224");
kind("volume", { L: 3 });
unit("L", "litre liter litres liters l", "0.001", P);
unit("gal", "US_gallon gallon gallons", "0.003785411784");
kind("mass", { M: 1 });
unit("g", "gram grams", "0.001", P);
unit("t", "tonne tonnes", "1000");
unit("lb", "pound pounds lbs", "0.45359237");
unit("oz", "ounce ounces", "0.028349523125");
kind("time", { T: 1 });
unit("s", "second seconds sec", "1", P);
unit("min", "minute minutes", "60");
unit("h", "hour hours hr hrs", "3600");
unit("d", "day days", "86400");
unit("week", "week weeks", "604800");
kind("speed", { L: 1, T: -1 });
unit("km/h", "kilometre_per_hour kmh kph", "5/18");
unit("mph", "mile_per_hour", "0.44704");
unit("kn", "knot knots", "1852/3600");
kind("temperature", { K: 1 });
unit("K", "kelvin", "1", P);
unit("°C", "degree_Celsius degC celsius", "1", { offset: parseNum("273.15") });
unit("°F", "degree_Fahrenheit degF fahrenheit", "5/9", { offset: div(parseNum("459.67"), parseNum("1.8")) });
kind("force", { M: 1, L: 1, T: -2 });
unit("N", "newton newtons", "1", P);
unit("lbf", "pound_force", "4.4482216152605");
kind("energy", { M: 1, L: 2, T: -2 });
unit("J", "joule joules", "1", P);
unit("Wh", "watt_hour", "3600", P);
unit("cal", "calorie calories", "4.184", P);
unit("eV", "electronvolt", "1.602176634e-19", P);
kind("power", { M: 1, L: 2, T: -3 });
unit("W", "watt watts", "1", P);
unit("PS", "metric_horsepower", "735.49875");
unit("hp", "horsepower", "745.69987158227022");
kind("pressure", { M: 1, L: -1, T: -2 });
unit("Pa", "pascal pascals", "1", P);
unit("bar", "bar bars", "100000", P);
unit("atm", "atmosphere atmospheres", "101325");
unit("psi", "pound_per_square_inch", "6894.757293168361");
unit("mmHg", "millimetre_of_mercury", "133.322387415");
kind("current", { I: 1 });
unit("A", "ampere amp amps amperes", "1", P);
kind("voltage", { M: 1, L: 2, T: -3, I: -1 });
unit("V", "volt volts", "1", P);
kind("resistance", { M: 1, L: 2, T: -3, I: -2 });
unit("Ω", "ohm ohms Ohm", "1", P);
kind("conductance", { M: -1, L: -2, T: 3, I: 2 });
unit("S", "siemens", "1", P);
kind("charge", { I: 1, T: 1 });
unit("C", "coulomb coulombs", "1", P);
unit("Ah", "ampere_hour", "3600", P);
kind("capacitance", { M: -1, L: -2, T: 4, I: 2 });
unit("F", "farad farads", "1", P);
kind("inductance", { M: 1, L: 2, T: -2, I: -2 });
unit("H", "henry", "1", P);
kind("magnetic field", { M: 1, T: -2, I: -1 });
unit("T", "tesla", "1", P);
kind("magnetic flux", { M: 1, L: 2, T: -2, I: -1 });
unit("Wb", "weber", "1", P);
kind("frequency", { T: -1 });
unit("Hz", "hertz", "1", P);
kind("rotation speed", { A: 1, T: -1 });
unit("rpm", "revolution_per_minute", "6");
kind("amount", { N: 1 });
unit("mol", "mole moles", "1", P);
kind("angle", { A: 1 });
unit("°", "degree deg degrees", "1");
unit("rad", "radian radians", DEG_PER_RAD);

export const UNITS: readonly UnitDef[] = defs;

const PREFIXES: [symbol: string, name: string, exponent: number][] = [
  ["p", "pico", -12], ["n", "nano", -9], ["µ", "micro", -6], ["u", "", -6], ["m", "milli", -3], ["c", "centi", -2],
  ["d", "deci", -1], ["h", "hecto", 2], ["k", "kilo", 3], ["M", "mega", 6], ["G", "giga", 9], ["T", "tera", 12],
];

const byName = new Map<string, Unit>();
const power10 = (e: number) => pow(int(10), int(e));
const plain = (def: UnitDef): Unit => ({ def, symbol: def.symbol, factor: def.factor });
const prefixed = (def: UnitDef, symbol: string, exponent: number): Unit => ({
  def, symbol: (symbol === "u" ? "µ" : symbol) + def.symbol, factor: mul(def.factor, power10(exponent)),
});

// Plain symbols win over prefixed ones, so "min" is a minute and "ft" a foot.
for (const def of defs) for (const name of [def.symbol, ...def.names]) if (!byName.has(name)) byName.set(name, plain(def));
for (const def of defs) {
  if (!def.prefixes) continue;
  for (const [symbol, name, exponent] of PREFIXES) {
    const made = prefixed(def, symbol, exponent);
    for (const n of [def.symbol, ...def.names]) {
      // Short names take short prefixes (kohm, kΩ, ml); written-out names take both.
      for (const full of [symbol + n, name && n.length > 2 ? name + n : ""]) {
        if (full && !byName.has(full)) byName.set(full, made);
      }
    }
  }
}

/** The unit for a word, or undefined. Case matters: mW and MW differ by a billion. */
export function findUnit(word: string): Unit | undefined {
  return byName.get(word) ?? (word.length > 3 ? byName.get(word.toLowerCase()) : undefined);
}
const known = (symbol: string) => byName.get(symbol)!;

export const isPlain = (dims: Dims) => dims.every((d) => d === 0);
export const sameDims = (a: Dims, b: Dims) => a.every((d, i) => d === b[i]);
export const isAngle = (dims: Dims) => dims.every((d, i) => d === (i === DIM.A ? 1 : 0));

export const dimsOf = (expr: UnitExpr): Dims =>
  NONE.map((_, i) => expr.reduce((sum, { unit, power }) => sum + unit.def.dims[i] * power, 0));
export const factorOf = (expr: UnitExpr): Num =>
  expr.reduce((product, { unit, power }) => mul(product, pow(unit.factor, int(power))), ONE);
/** °C and °F only have a zero point when they stand alone. */
export const offsetOf = (expr: UnitExpr): Num =>
  expr.length === 1 && expr[0].power === 1 ? expr[0].unit.def.offset : ZERO;
export const hasOffset = (expr: UnitExpr) => offsetOf(expr) !== ZERO;

export const KELVIN: UnitExpr = [{ unit: known("K"), power: 1 }];
export const DEGREE: UnitExpr = [{ unit: known("°"), power: 1 }];

/** Rewrites °C and °F inside a product as kelvin, which has no zero point to worry about. */
export const absolute = (expr: UnitExpr): UnitExpr =>
  expr.map((u) => (u.unit.def.offset === ZERO ? u : { unit: known("K"), power: u.power }));

const BASE = ["m", "kg", "s", "A", "K", "mol", "°"];
const inBase = (dims: Dims): UnitExpr =>
  dims.flatMap((power, i) => (power ? [{ unit: known(BASE[i]), power }] : []));

const NAMED = ["N", "J", "W", "Pa", "V", "A", "Ω", "C", "F", "H", "Hz", "T", "Wb"].map(known);

/** Picks the prefix that keeps the number between 1 and 1000. */
function autoPrefix(base: Unit, value: Num): UnitExpr {
  const size = dec(div(value, base.factor)).abs();
  const steps = [-12, -9, -6, -3, 0, 3, 6, 9, 12];
  const exponent = size.isZero() ? 0 : steps.findLast((e) => size.gte(`1e${e}`)) ?? -12;
  const prefix = PREFIXES.find(([, name, e]) => name && e === exponent);
  return [{ unit: prefix ? prefixed(base.def, prefix[0], exponent) : base, power: 1 }];
}

/** Tidies the units of a product or quotient: V/kΩ becomes mA, km/h·h becomes km. */
export function simplify(expr: UnitExpr, value: Num): UnitExpr {
  const merged: UnitPower[] = [];
  for (const { unit, power } of absolute(expr)) {
    const same = merged.find((m) => sameDims(m.unit.def.dims, unit.def.dims));
    if (same) same.power += power;
    else merged.push({ unit, power });
  }
  const left = merged.filter((m) => m.power !== 0);
  const dims = dimsOf(left);
  if (isPlain(dims)) return [];
  if (left.length === 1 && left[0].power > 0) return left;
  if (left.length === 1 && left[0].unit.def.symbol === "Hz") return inBase(dims);

  // kW × h stays in watt-hours and A × h in ampere-hours, as on a bill or a battery.
  if (left.length === 2 && left.every((u) => u.power === 1) && left.some((u) => u.unit.def.symbol === "h")) {
    for (const [rate, total] of [["W", "Wh"], ["A", "Ah"]]) {
      if (left.some((u) => u.unit.def.symbol === rate)) return autoPrefix(known(total), value);
    }
  }
  const named = NAMED.find((u) => sameDims(u.def.dims, dims));
  if (named) return autoPrefix(named, value);
  return left.length > dims.filter(Boolean).length ? inBase(dims) : left;
}

/** Raises a unit to a power, or returns null when a dimension would become a fraction. */
export function unitPower(expr: UnitExpr, numerator: number, denominator: number): UnitExpr | null {
  const scale = (units: UnitExpr) => {
    const out = units.map((u) => ({ unit: u.unit, power: (u.power * numerator) / denominator }));
    return out.every((u) => Number.isInteger(u.power)) ? out.filter((u) => u.power) : null;
  };
  const clean = absolute(expr);
  return scale(clean) ?? scale(inBase(dimsOf(clean)));
}

/** Text such as km/h, m² or kJ/(kg·K). */
export function unitText(expr: UnitExpr): string {
  const part = (list: UnitExpr, sign: number) =>
    list.map((u) => u.unit.symbol + (u.power * sign === 1 ? "" : superscript(u.power * sign))).join("·");
  const top = expr.filter((u) => u.power > 0);
  const bottom = expr.filter((u) => u.power < 0);
  if (!top.length) return part(bottom, 1);
  if (!bottom.length) return part(top, 1);
  return `${part(top, 1)}/${bottom.length > 1 ? `(${part(bottom, -1)})` : part(bottom, -1)}`;
}

/** What a unit measures, in words: "length", "speed". */
export function describe(dims: Dims): string | null {
  if (isPlain(dims)) return "a plain number";
  return defs.find((d) => sameDims(d.dims, dims))?.kind ?? null;
}

/**
 * Treats angles as plain radians, so that rad/s × m can become m/s. Against a pure
 * frequency one full turn counts as one cycle, so 3000 rpm is 50 Hz.
 */
export function withoutAngle(value: Num, dims: Dims, target: Dims): Num | null {
  const difference = dims[DIM.A] - target[DIM.A];
  if (!difference || !dims.every((d, i) => i === DIM.A || d === target[i])) return null;
  const perUnit = describe(target) === "frequency" || describe(dims) === "frequency" ? int(360) : div(int(180), PI);
  return div(value, pow(perUnit, int(difference)));
}
