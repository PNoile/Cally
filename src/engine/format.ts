import { type Num, dec, isNeg } from "./numbers";

export type DecimalStyle = "." | ",";

export interface NumberText {
  /** For the screen: grouped, with a true minus sign. */
  text: string;
  /** For the clipboard: digits only. */
  plain: string;
  /** True when the text is not the full value, which the screen marks with ≈. */
  approx: boolean;
}

const DIGITS = 10;
/** A narrow space that never breaks across lines. */
export const THIN = "\u202f";
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";

export const superscript = (n: number | string) =>
  String(n).replace(/-/g, "⁻").replace(/\d/g, (d) => SUPERSCRIPT[Number(d)]);

/** True when the fraction can be written out in full as a decimal. */
function terminates(d: bigint): boolean {
  for (const p of [10n, 5n, 2n]) while (d % p === 0n) d /= p;
  return d === 1n;
}

function finish(digits: string, negative: boolean, exponent: number | null, approx: boolean, style: DecimalStyle): NumberText {
  const [whole, decimals] = digits.split(".");
  const tail = decimals ? style + decimals : "";
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, THIN);
  return {
    text: (negative ? "−" : "") + grouped + tail + (exponent === null ? "" : `×10${superscript(exponent)}`),
    plain: (negative ? "-" : "") + whole + tail + (exponent === null ? "" : `e${exponent}`),
    approx,
  };
}

export function formatNum(a: Num, style: DecimalStyle = "."): NumberText {
  const negative = isNeg(a);
  const v = dec(a).abs();
  if (v.isZero()) return finish("0", false, null, !a.exact, style);

  if (a.exact && a.d === 1n) {
    const whole = (negative ? -a.n : a.n).toString();
    if (whole.length <= 21) return finish(whole, negative, null, false, style);
  }
  const full = a.exact && terminates(a.d);
  if (full && v.e >= -6 && v.e < 21 && v.precision() <= 15) return finish(v.toFixed(), negative, null, false, style);

  if (v.e < -6 || v.e >= 15) {
    const short = v.toSignificantDigits(DIGITS);
    const [mantissa, exponent] = short.toExponential().split("e");
    return finish(mantissa, negative, Number(exponent), !full || !short.eq(v), style);
  }
  // Ten digits, but never fewer than two decimals.
  const short = v.toDecimalPlaces(Math.max(DIGITS - 1 - v.e, 2));
  return finish(short.toFixed(), negative, null, !full || !short.eq(v), style);
}
