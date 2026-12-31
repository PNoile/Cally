import { describe, expect, it } from "vitest";
import { FEATURES, replaceKey, searchFeatures, startsWithTimes, suggest } from "../src/engine";
import { show } from "./helpers";

const names = new Set(["width", "ma"]);
/** Types a line key by key, the way the editor does. */
const type = (keys: string) => [...keys].reduce((line, key) => line + (replaceKey(line, key, (w) => names.has(w)) ?? key), "");

describe("R3 typing without Shift", () => {
  it.each([
    ["[3,5=4,25]x[12-7,6]/2", "(3,5+4,25)×(12−7,6)÷2", "17.05"], ["3'=4'", "3²+4²", "25"], ["\\[3'=4']", "√(3²+4²)", "5"], ["\\16", "√16", "4"],
    ["72 km/h to m/s", "72 km/h to m/s", "20 m/s"], ["5 mx3 m", "5 m×3 m", "15 m²"], ["5m x 3m", "5m × 3m", "15 m²"], ["12 V / 4 ohm", "12 V ÷ 4 ohm", "3 A"],
    ["max[3;5]", "max(3;5)", "5"], ["2=max[3;5]", "2+max(3;5)", "7"], ["1e-3", "1e-3", "0.001"], ["5 m'", "5 m²", "5 m²"], ["2*3", "2×3", "6"],
  ])("%s", (keys, text, answer) => {
    expect(type(keys)).toBe(text);
    expect(show(text)).toBe(answer);
  });
  it("keeps = after a name at the start of a line", () => {
    expect(type("rent = 5=3")).toBe("rent = 5+3");
    expect(type("2xwidth=1")).toBe("2×width+1");
    expect(type("=5")).toBe("+5");
    expect(type("total area = 5")).toBe("total area = 5");
  });
  it("leaves words alone", () => {
    for (const text of ["max", "exp", "tax", "box 5", "don't", "well-known", "and/or", "x = 5", "the mix", "# a-b [x]", "it's 5x"]) expect(type(text)).toBe(text);
  });
  it("reads x at the start of a line as times once it can't be a name", () => {
    const is = (before: string, key: string) => startsWithTimes(before, key, (w) => w === "x3");
    for (const [before, key] of [["x ", "2"], ["x", "["], ["x", "\\"], ["x2", "-"], ["x2", "'"], ["x2", "."], ["x2", "x"]]) expect(is(before, key), before + key).toBe(true);
    for (const [before, key] of [["x", "2"], ["x2", "="], ["x2 ", "="], ["x ", "="], ["x", "y"], ["x2", "a"], ["x3", "-"], ["2x", "["], ["max", "["]]) expect(is(before, key), before + key).toBe(false);
  });
  it("offers to multiply inside labels", () => expect(type("Lunch: 3x4")).toBe("Lunch: 3×4"));
});

describe("finding features", () => {
  it.each(["sqrt", "root", "sq", "square ro"])("“%s” leads to √", (word) => expect(suggest(word)[0]).toMatchObject({ label: "√", insert: "√" }));
  it("suggests functions, units and names", () => {
    expect(suggest("cos").map((s) => s.label)).toContain("cos");
    expect(suggest("kelv").map((s) => s.insert)).toContain("K");
    expect(suggest("cels").map((s) => s.insert)).toContain("°C");
    expect(suggest("wid", ["width"])[0].insert).toBe("width");
  });
  it("lists only examples that work", () => {
    for (const f of FEATURES) if (f.example && !f.example.startsWith("#")) expect(show(`10\n${f.example}`), f.example).not.toMatch(/^[!(]/);
  });
  it("searches everything", () => {
    expect(searchFeatures(FEATURES, "square root").some((f) => f.label === "√")).toBe(true);
    expect(searchFeatures(FEATURES, "pressure").map((f) => f.label)).toContain("bar");
  });
});
