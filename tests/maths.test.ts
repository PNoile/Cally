import { describe, expect, it } from "vitest";
import { page, show } from "./helpers";

const reading = (text: string) => page(text).at(-1)!.reading?.replace(/[\u00a0\u202f]/g, " ");
const table = (rows: [string, string][]) => it.each(rows)("%s → %s", (input, output) => expect(show(input)).toBe(output));

describe("R4 rules", () => table([
  ["2+3*4", "14"], ["-2^2", "−4"], ["100+10%", "110"], ["6/2(2+1)", "9"], ["0.1+0.2", "0.3"],
  ["100-10%", "90"], ["64.50 + 18%", "76.11"], ["20% of 50", "10"], ["50*10%", "5"], ["10%+5%", "0.15"], ["10%", "0.1"],
  ["2^3^2", "512"], ["2^-2", "0.25"], ["0^0", "1"], ["-7 mod 3", "2"], ["1/3*3", "1"], ["1/3", "≈ 0.3333333333"],
  ["3²+4²", "25"], ["√(3²+4²)", "5"], ["√16+9", "13"], ["√2", "≈ 1.414213562"], ["√4-2", "0"], ["sqrt(16)", "4"], ["sqrt 16", "4"],
  ["√0.25", "0.5"], ["8^(1/3)", "2"], ["cbrt(-27)", "−3"], ["root(32;5)", "2"], ["2*-3", "−6"], ["2--3", "5"],
  ["sin(30)", "0.5"], ["cos 60", "0.5"], ["tan(45)", "1"], ["sin(pi rad)", "≈ 0"], ["cos(0 rad)", "1"], ["10 rad", "10 rad"], ["sin(30°)", "0.5"],
  ["asin(0.5)", "30°"], ["atan(1) to rad", "≈ 0.7853981634 rad"], ["log(1000)", "3"], ["log(8;2)", "3"], ["log 0.01", "−2"], ["ln(1)", "0"],
  ["pi", "≈ 3.141592654"], ["2pi", "≈ 6.283185307"], ["e", "≈ 2.718281828"], ["exp(0)", "1"],
  ["round(2.5)", "3"], ["round(-2.5)", "−3"], ["round(2.345;2)", "2.35"], ["floor(-2.5)", "−3"], ["ceil(2.1)", "3"], ["abs(-5)", "5"],
  ["max(3;5)", "5"], ["min(3;5)", "3"], ["2**3", "8"], ["2×3÷4−1", "0.5"], ["2 x 3", "6"], ["3x4", "12"], ["[1+2]*3", "9"], ["2+3=", "5"],
]));

describe("rounding is always marked", () => table([
  ["2/3", "≈ 0.6666666667"], ["1.005*1000", "1 005"], ["2^64", "18 446 744 073 709 551 616"], ["2^100", "≈ 1.2676506×10³⁰"],
  ["10^30", "1×10³⁰"], ["1e-9", "1×10⁻⁹"], ["1.23456789012345678", "≈ 1.23456789"], ["123456789.123456789", "≈ 123 456 789.12"],
]));

describe("assumed brackets are shown", () => {
  it.each([
    ["6/2(2+1)", "(6 ÷ 2) × (2 + 1)"], ["-2^2", "−(2²)"], ["2^3^2", "2^(3²)"], ["100+10%", "100 + 10% of 100"],
    ["sin(30)", "sin(30°)"], ["1/2 m", "1 ÷ (2 m)"], ["2+3*4", undefined], ["5 km + 300 m", undefined],
  ])("%s", (input, output) => expect(reading(input)).toBe(output));
});

describe("trouble is calm", () => {
  table([
    ["1/0", "! Can't divide by zero"], ["5/(3-3)", "! Can't divide by zero"], ["√-4", "! A negative number has no real root"],
    ["tan(90)", "! tan has no value at 90°"], ["5 3", "! Is a sign missing before 3?"], ["(2+3))", "! There is a ) too many here"],
    ["max(3,5)", "! Use ; between inputs, as in max(3; 5)"], ["max(3, 5)", "! Use ; between inputs, because , is a decimal sign"],
  ]);
  it("never freezes on huge input", () => {
    const start = performance.now();
    expect(show("9^9^9")).toMatch(/^≈ 4\.281247732×10³⁶⁹⁶⁹³⁰⁹⁹$/);
    for (const text of ["9^9^9^9", "9^9^9^9^9", "sin(9^9^9)", "1/9^9^9^9", "1e999999999", "1e99999999999999999999", "round(9^9^9)", "9^9^9 mod 7",
      "(1/3)^9999", "exp(9^9)", "log(9^9^9)", "0.5^9^9", "9^9^9 to km", "(".repeat(1900), "√".repeat(1900) + "2", "-".repeat(1900) + "2", "9".repeat(1999)]) show(text);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("R5 comma and dot", () => {
  table([
    ["1,5", "1.5"], ["1.5", "1.5"], ["1,234", "1.234"], ["1.234", "1.234"], ["1.234,56", "1 234.56"], ["1,234.56", "1 234.56"],
    ["1.234.567,89", "1 234 567.89"], ["1,234,567", "1 234 567"], [",5+.5", "1"], ["1\u202f234 + 1", "1 235"],
    ["1.2.3", "! 1.2.3 is unclear. Use one decimal sign"], ["1,2.3,4", "! 1,2.3,4 is unclear. Use one decimal sign"],
    ["12.34,5", "! 12.34,5 is unclear. Use one decimal sign"], ["(3,5+4,25)x(12-7,6)/2", "17.05"],
  ]);
  it("shows results in the chosen style and copies a plain number", () => {
    expect(show("1234567,5", ",")).toBe("1 234 567,5");
    expect(page("1234567.5")[0].answer!.copy).toBe("1234567.5");
    expect(page("0-1234567.5", ",")[0].answer!.copy).toBe("-1234567,5");
  });
  it("can read its own results back", () => {
    for (const text of ["2^64", "2^100", "1234567.25", "-12/7"]) {
      const { number, copy } = page(text)[0].answer!;
      expect(show(copy).replace("≈ ", "")).toBe(show(text).replace("≈ ", ""));
      expect(show(number).replace("≈ ", "")).toBe(show(text).replace("≈ ", ""));
    }
  });
});
