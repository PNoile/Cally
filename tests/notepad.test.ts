import { describe, expect, it } from "vitest";
import { evaluatePage, sourcesOf } from "../src/engine";
import { show } from "./helpers";

const kinds = (text: string) => evaluatePage(text.split("\n")).map((l) => l.kind);

describe("R1 notepad", () => {
  it("gives every line its own answer and follows changes", () => {
    const at = (width: string) => show(`width = ${width}\nheight = 2 m\narea = width × height\narea × 3`);
    expect(at("5 m")).toBe("30 m²");
    expect(at("6 m")).toBe("36 m²");
  });
  it("continues from the answer above, but a minus starts a negative number", () => {
    expect(show("10\n+ 5")).toBe("15");
    expect(show("10\n* 5")).toBe("50");
    expect(show("10\nsome note\n\n÷ 4")).toBe("2.5");
    expect(show("10\n- 5")).toBe("−5");
    expect(show("10\nx5")).toBe("50");
    expect(show("x2 = 3\n10\nx2")).toBe("3");
    expect(show("10\nx2 = 3")).toBe("3");
    expect(show("x5")).toBe("(note)");
    expect(show("10\nans × 2")).toBe("20");
    expect(show("+ 5")).toBe("! There is no answer above to continue from");
    expect(show("10\n1/0\n+ 5")).toBe("! There is no answer above to continue from");
  });
  it.each(["Groceries for the week", "Buy 5 apples", "Lunch at 12:30", "don't forget", "- milk", "well-known", "Version 1.2.3", "in 5 min", "day 1",
    "max", "constructor", "Rent for 2 - 3 people", "3 people", "and/or", "What is this?", "e.g. this (or that)", "I need 2 m of cable", "Note: bring 5 apples"])(
    "treats “%s” as a note", (text) => expect(kinds(text)).toEqual(["note"]));
  it.each(["12*(3+", "5+", "√(", "2^", "5 km to", "width =", "max(3;", "3 x", "sin(30"])("stays quiet about “%s”", (text) => {
    expect(evaluatePage([text])[0].message).toBeUndefined();
  });
  it("counts missing closing brackets", () => {
    expect(evaluatePage(["12*(3+"])[0].missingClose).toBe(1);
    expect(evaluatePage(["2*(3+(4"])[0]).toMatchObject({ missingClose: 2, answer: { copy: "14" } });
  });
  it("allows labels, headings and remarks", () => {
    expect(show("Lunch: 12.50 + 3")).toBe("15.5");
    expect(show("5 km # to school")).toBe("5 km");
    expect(kinds("# Physics 2")).toEqual(["heading"]);
  });
  it("explains names", () => {
    expect(show("2 * widht")).toBe("! “widht” has no value yet");
    expect(show("total area = 5")).toBe("! Names are one word, like total_area");
    expect(show("pi = 3")).toBe("! “pi” already has a meaning. Try another name");
    expect(evaluatePage(["2 * a", "a = 5"])[0].message).toBe("a only gets its value further down");
    expect(show("a = 1/0\na + 1")).toBe("! a has no value yet");
    expect(show("a = 1\na = a + 1\na")).toBe("2");
  });
  it("knows which lines an answer came from", () => {
    const lines = evaluatePage(["a = 2", "b = a + 1", "7", "b * 2"]);
    expect(lines[3].uses).toEqual([1]);
    expect([...sourcesOf(lines, 3)].sort()).toEqual([0, 1]);
  });
});
