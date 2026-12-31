import { describe, expect, it } from "vitest";
import { type Storage, Store, titleOf } from "../src/app/store";

function memory(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  const storage: Storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  return { data, storage };
}

describe("R2 nothing gets lost", () => {
  it("brings back pages, order, settings and closed pages", () => {
    const { storage } = memory();
    const first = new Store(storage);
    first.write(first.state.active, "1+1");
    first.open();
    first.write(first.state.active, "2+2");
    first.set("look", "terminal");
    const gone = first.state.tabs[0].id;
    first.close(gone);

    const second = new Store(storage);
    expect(second.state.tabs.map((t) => t.text)).toEqual(["2+2"]);
    expect(second.state.look).toBe("terminal");
    expect(second.reopen()).toBe(true);
    expect(second.state.tabs.map((t) => t.text)).toEqual(["1+1", "2+2"]);
    expect(second.active.text).toBe("1+1");
    expect(second.reopen()).toBe(false);
  });
  it("welcomes new people only", () => {
    const { storage } = memory();
    const store = new Store(storage);
    expect(store.state.welcomed).toBe(false);
    store.save();
    expect(new Store(storage).state.welcomed).toBe(false);
    store.set("welcomed", true);
    expect(new Store(storage).state.welcomed).toBe(true);

    const older = memory({ cally: JSON.stringify({ tabs: [{ id: "a", text: "1" }] }) });
    expect(new Store(older.storage).state).toMatchObject({ welcomed: true, shortcut: true });
    const broken = new Store(memory({ cally: "{broken" }).storage);
    expect(broken.damaged).toBe(true);
    expect(broken.state.welcomed).toBe(true);
  });
  it("always leaves one page open", () => {
    const store = new Store(memory().storage);
    store.close(store.state.active);
    expect(store.state.tabs).toHaveLength(1);
    expect(store.active.text).toBe("");
  });
  it("keeps a copy of data it can't read", () => {
    const { data, storage } = memory({ cally: "{broken" });
    new Store(storage).save();
    expect([...data].find(([k]) => k.startsWith("cally-unreadable"))?.[1]).toBe("{broken");
  });
  it("takes over changes from another window without losing its place", () => {
    const { data, storage } = memory();
    const a = new Store(storage);
    a.save();
    const b = new Store(storage);
    b.open();
    b.write(b.state.active, "from b");
    const place = a.state.active;
    a.adopt(data.get("cally")!);
    expect(a.state.tabs).toHaveLength(2);
    expect(a.state.active).toBe(place);
  });
  it("reports a failed save", () => {
    const store = new Store({ getItem: () => null, setItem: () => { throw new Error("full"); } });
    let failed = false;
    store.onSaveError = () => { failed = true; };
    store.save();
    expect(failed).toBe(true);
  });
  it("names a page after its first line", () => {
    expect(titleOf({ id: "", text: "\n# Physics\n1" })).toBe("Physics");
    expect(titleOf({ id: "", text: "" })).toBe("New page");
  });
});
