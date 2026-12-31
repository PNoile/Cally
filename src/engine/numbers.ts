import { Decimal } from "decimal.js";
import { CalcError } from "./errors";

/**
 * Two-level numbers: an exact fraction for as long as possible, then a decimal of
 * 50 digits once a root, logarithm or angle makes the value irrational.
 */
const D = Decimal.clone({ precision: 50, rounding: Decimal.ROUND_HALF_UP });

export type Num =
  | { readonly exact: true; readonly n: bigint; readonly d: bigint }
  | { readonly exact: false; readonly v: Decimal };

/** Fractions beyond this size become decimals, which keeps every operation fast. */
const MAX_BITS = 4096;
const LIMIT = 1n << BigInt(MAX_BITS);

const abs = (a: bigint) => (a < 0n ? -a : a);
const bits = (a: bigint) => abs(a).toString(16).length * 4;

function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return a;
}

export function real(v: Decimal): Num {
  if (v.isNaN()) throw new CalcError("This has no real answer");
  if (!v.isFinite()) throw new CalcError("This is too large to work out");
  return { exact: false, v };
}

export function frac(n: bigint, d: bigint = 1n): Num {
  if (d === 0n) throw new CalcError("Can't divide by zero");
  if (d < 0n) [n, d] = [-n, -d];
  if (abs(n) > LIMIT || d > LIMIT) return real(new D(n.toString()).div(d.toString()));
  const g = gcd(abs(n), d);
  return { exact: true, n: n / g, d: d / g };
}

export const int = (n: number) => frac(BigInt(n));
export const ZERO = int(0);
export const ONE = int(1);

/** Reads plain digits such as "12.5" or "1e-3". */
export function parseNum(text: string): Num {
  const [mantissa, exponent = "0"] = text.toLowerCase().split("e");
  const [whole, decimals = ""] = mantissa.split(".");
  const shift = Number(exponent) - decimals.length;
  if (Math.abs(shift) > 1000) return real(new D(text));
  const digits = BigInt(whole + decimals || "0");
  return shift >= 0 ? frac(digits * 10n ** BigInt(shift)) : frac(digits, 10n ** BigInt(-shift));
}

export const dec = (a: Num): Decimal => (a.exact ? new D(a.n.toString()).div(a.d.toString()) : a.v);
/** Undoes the rounding dust of a trip through π and back, as in 10 rad shown in rad. */
export function snap(a: Num): Num {
  if (a.exact || a.v.isZero()) return a;
  const short = a.v.toSignificantDigits(20);
  return Math.abs(a.v.e) < 100 && a.v.minus(short).abs().lt(a.v.abs().times("1e-45")) ? parseNum(short.toFixed()) : a;
}
export const isZero = (a: Num) => (a.exact ? a.n === 0n : a.v.isZero());
export const isNeg = (a: Num) => (a.exact ? a.n < 0n : a.v.isNegative() && !a.v.isZero());
export const isInt = (a: Num): a is Num & { exact: true } => a.exact && a.d === 1n;

export const neg = (a: Num): Num => (a.exact ? { ...a, n: -a.n } : real(a.v.neg()));
export const absNum = (a: Num): Num => (isNeg(a) ? neg(a) : a);

export function add(a: Num, b: Num): Num {
  if (a.exact && b.exact) return frac(a.n * b.d + b.n * a.d, a.d * b.d);
  return real(dec(a).plus(dec(b)));
}
export const sub = (a: Num, b: Num) => add(a, neg(b));

export function mul(a: Num, b: Num): Num {
  if (a.exact && b.exact) return frac(a.n * b.n, a.d * b.d);
  if (isZero(a) || isZero(b)) return ZERO;
  return real(dec(a).times(dec(b)));
}

export function div(a: Num, b: Num): Num {
  if (isZero(b)) throw new CalcError("Can't divide by zero");
  if (a.exact && b.exact) return frac(a.n * b.d, a.d * b.n);
  return real(dec(a).div(dec(b)));
}

export const cmp = (a: Num, b: Num): number =>
  a.exact && b.exact ? Number(a.n * b.d > b.n * a.d) - Number(a.n * b.d < b.n * a.d) : dec(a).cmp(dec(b));

export function floor(a: Num): Num {
  if (!a.exact) {
    if (a.v.e > 45) return a;
    return frac(BigInt(a.v.floor().toFixed(0)));
  }
  const q = a.n / a.d;
  return frac(a.n % a.d !== 0n && a.n < 0n ? q - 1n : q);
}
export const ceil = (a: Num) => neg(floor(neg(a)));

/** The remainder takes the divisor's sign, so −7 mod 3 is 2. */
export function mod(a: Num, b: Num): Num {
  if (isZero(b)) throw new CalcError("Can't divide by zero");
  if (!isZero(a) && dec(a).e - dec(b).e > 40) throw new CalcError("This is too large for mod");
  return sub(a, mul(b, floor(div(a, b))));
}

/** Rounds halves away from zero, as taught in school. */
export function round(a: Num, places = 0): Num {
  if (Math.abs(places) > 40) throw new CalcError("Can't round to that many places");
  const scale = places >= 0 ? frac(10n ** BigInt(places)) : frac(1n, 10n ** BigInt(-places));
  const rounded = div(floor(add(mul(absNum(a), scale), frac(1n, 2n))), scale);
  return isNeg(a) ? neg(rounded) : rounded;
}

/** The whole k-th root of n, or null when there is none. */
function wholeRoot(n: bigint, k: number): bigint | null {
  if (n < 2n) return n;
  const K = BigInt(k);
  let x = 1n << BigInt(Math.ceil(bits(n) / k) + 1);
  for (;;) {
    const next = ((K - 1n) * x + n / x ** (K - 1n)) / K;
    if (next >= x) break;
    x = next;
  }
  return x ** K === n ? x : null;
}

export function root(a: Num, k: number): Num {
  if (!Number.isInteger(k) || k < 1 || k > 1000) throw new CalcError("Can't take that root");
  if (isNeg(a)) {
    if (k % 2 === 0) throw new CalcError("A negative number has no real root");
    return neg(root(neg(a), k));
  }
  if (a.exact && k <= 64) {
    const n = wholeRoot(a.n, k);
    const d = n === null ? null : wholeRoot(a.d, k);
    if (n !== null && d !== null) return frac(n, d);
  }
  if (isZero(a)) return ZERO;
  return real(k === 2 ? dec(a).sqrt() : k === 3 ? dec(a).cbrt() : dec(a).pow(new D(1).div(k)));
}

export function pow(a: Num, b: Num): Num {
  if (isZero(b)) return ONE;
  if (isZero(a)) {
    if (isNeg(b)) throw new CalcError("Can't divide by zero");
    return ZERO;
  }
  if (isInt(b)) {
    if (a.exact && abs(b.n) * BigInt(Math.max(bits(a.n), bits(a.d))) <= BigInt(MAX_BITS)) {
      const p = abs(b.n);
      return b.n > 0n ? frac(a.n ** p, a.d ** p) : frac(a.d ** p, a.n ** p);
    }
  } else if (b.exact && b.d <= 64n && (b.d === 2n || isNeg(a) || a.exact)) {
    // A power such as 8^(1/3): try for an exact root first.
    return pow(root(a, Number(b.d)), frac(b.n));
  } else if (isNeg(a)) {
    throw new CalcError("This has no real answer");
  }
  return real(dec(a).pow(dec(b)));
}

export const PI = real(D.acos(-1));
export const E = real(D.exp(1));
const RAD_PER_DEG = div(PI, int(180));
export const DEG_PER_RAD = div(int(180), PI);

/** Removes the dust left when an irrational value should have been zero. */
const clean = (v: Decimal): Num => (v.abs().lt("1e-40") ? real(new D(0)) : real(v));

/** Sine of an angle in degrees, exact where the true value is a simple fraction. */
export function sinDeg(a: Num): Num {
  const turn = mod(a, int(360));
  if (isInt(turn)) {
    const exact = new Map([[0, ZERO], [30, frac(1n, 2n)], [90, ONE], [150, frac(1n, 2n)], [180, ZERO],
      [210, frac(-1n, 2n)], [270, int(-1)], [330, frac(-1n, 2n)]]).get(Number(turn.n));
    if (exact) return exact;
  }
  return clean(dec(mul(turn, RAD_PER_DEG)).sin());
}
export const cosDeg = (a: Num) => sinDeg(add(a, int(90)));

export function tanDeg(a: Num): Num {
  const half = mod(a, int(180));
  if (isInt(half)) {
    if (half.n === 90n) throw new CalcError("tan has no value at 90°");
    if (half.n === 45n) return ONE;
    if (half.n === 135n) return int(-1);
  }
  const c = cosDeg(a);
  if (isZero(c)) throw new CalcError("tan has no value at 90°");
  return div(sinDeg(a), c);
}

function inverse(a: Num, fn: "asin" | "acos" | "atan", known: [Num, number][]): Num {
  for (const [value, degrees] of known) if (cmp(a, value) === 0) return int(degrees);
  if (fn !== "atan" && cmp(absNum(a), ONE) > 0) throw new CalcError(`${fn} needs a number from −1 to 1`);
  return mul(clean(dec(a)[fn]()), DEG_PER_RAD);
}
const HALF = frac(1n, 2n);
export const asinDeg = (a: Num) =>
  inverse(a, "asin", [[ZERO, 0], [HALF, 30], [ONE, 90], [neg(HALF), -30], [int(-1), -90]]);
export const acosDeg = (a: Num) =>
  inverse(a, "acos", [[ZERO, 90], [HALF, 60], [ONE, 0], [neg(HALF), 120], [int(-1), 180]]);
export const atanDeg = (a: Num) => inverse(a, "atan", [[ZERO, 0], [ONE, 45], [int(-1), -45]]);

export function log(a: Num, base: Num = int(10)): Num {
  if (cmp(a, ZERO) <= 0) throw new CalcError("log needs a number above zero");
  if (cmp(base, ZERO) <= 0 || cmp(base, ONE) === 0) throw new CalcError("log can't use that base");
  const v = dec(a).ln().div(dec(base).ln());
  const whole = v.round();
  if (a.exact && base.exact && whole.abs().lt(5000)) {
    const n = int(whole.toNumber());
    const back = pow(base, n);
    if (back.exact && cmp(back, a) === 0) return n;
  }
  return real(v);
}

export function ln(a: Num): Num {
  if (cmp(a, ZERO) <= 0) throw new CalcError("ln needs a number above zero");
  return cmp(a, ONE) === 0 ? ZERO : real(dec(a).ln());
}
export const exp = (a: Num): Num => (isZero(a) ? ONE : real(dec(a).exp()));
