import { describe, expect, it } from "vitest";
import { fromMarkdown, toMarkdown } from "../src/engine";
import { EXAMPLE } from "../src/app/store";

describe("saving as Markdown", () => {
  it("keeps notes as text and puts the answers beside the calculations", () => {
    expect(toMarkdown("# Lab\nFirst note\nSecond note\n\nU = 12 V\n\nU / 4.7 kohm\n5 m + 3 s\nDone").replace(/[\u00a0\u202f]/g, " ")).toBe(
      "# Lab\nFirst note  \nSecond note\n\n```cally\nU = 12 V      → 12 V\n\nU / 4.7 kohm  → ≈ 2.553191489 mA\n5 m + 3 s\n```\nDone\n");
  });
  it.each([
    EXAMPLE, "", "1+1", "\n\n1\n\n\n2\n\nnote\n\n", "5 km  → m", "5 km → m", "3 +  →", "1\n```\n2\n````cally\n3", "~~~\n5", "note `code`\n2*3",
    "5 km # to  → school", "Lunch: 3 + 4\n- milk\n- 2 eggs", "12*(3+\n1.2.3",
  ])("opens again exactly as it was: %j", (text) => expect(fromMarkdown(toMarkdown(text))).toBe(text));
  it("uses the chosen decimal sign", () => expect(toMarkdown("1/2", ",")).toContain("→ 0,5"));
  it("opens files from other programs", () => {
    expect(fromMarkdown("\uFEFF# Hi\r\n\r\n2+3\r\n")).toBe("# Hi\n\n2+3");
    expect(fromMarkdown("```js\nlet a  → b\n```")).toBe("```js\nlet a  → b\n```");
  });
});
