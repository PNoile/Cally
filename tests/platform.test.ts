import { describe, expect, it } from "vitest";
import { DiskStorage } from "../src/app/platform";

describe("saving to disk", () => {
  it("writes one at a time, skips outdated text and finishes before quitting", async () => {
    const written: string[] = [];
    let busy = 0;
    const disk = new DiskStorage(null, async (_, text) => {
      expect(++busy).toBe(1);
      await new Promise((done) => setTimeout(done, 5));
      busy--;
      written.push(text);
    }, () => {});
    disk.setItem("cally", "1");
    await new Promise((done) => setTimeout(done, 1));
    for (const text of ["2", "3", "4"]) disk.setItem("cally", text);
    await disk.flush();
    expect(written).toEqual(["1", "4"]);
  });
  it("reports a failed save and keeps working", async () => {
    let errors = 0;
    const written: string[] = [];
    const disk = new DiskStorage(null, async (_, text) => { if (text === "bad") throw new Error("full"); written.push(text); }, () => errors++);
    disk.setItem("cally", "bad");
    await disk.flush();
    disk.setItem("cally", "good");
    await disk.flush();
    expect([errors, written]).toEqual([1, ["good"]]);
  });
});
