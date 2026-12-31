import type { DecimalStyle } from "../engine";

export const LOOKS = ["paper", "precision", "terminal"] as const;
export type Look = (typeof LOOKS)[number];

export interface Tab {
  id: string;
  text: string;
  /** Where Ctrl+S saves this page, once it has been saved or opened. */
  file?: string;
}
export interface Saved {
  tabs: Tab[];
  active: string;
  /** Closed tabs, newest last, with the place they came from. */
  closed: { tab: Tab; index: number }[];
  look: Look;
  decimal: DecimalStyle;
  replaceKeys: boolean;
  /** Whether Ctrl+Alt+C shows and hides the Windows app. */
  shortcut: boolean;
  /** Whether the welcome guide has been closed once. */
  welcomed: boolean;
}

/** The part of localStorage that is used, so tests can pass their own. */
export type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

const KEY = "cally";
const MAX_CLOSED = 30;

export const EXAMPLE = `# Welcome to Cally
Type on any line. The answer appears beside it.

3² + 4²
√(3² + 4²)
100 + 10%

width = 5 m
height = 3.2 m
width × height

72 km/h to m/s
12 V / 4.7 kΩ

Lunch: 12.50 + 3.80
÷ 2

Alt+K lists everything Cally can do
Alt+L changes the look
Alt+X clears this page`;

const newTab = (text = ""): Tab => ({ id: Math.random().toString(36).slice(2, 10), text });

/** Checks saved data piece by piece, so one damaged value never costs the rest. */
function restore(raw: string | null): Saved | null {
  if (!raw) return null;
  const data = JSON.parse(raw) as Partial<Saved>;
  const isTab = (t: unknown): t is Tab =>
    typeof (t as Tab)?.id === "string" && typeof (t as Tab)?.text === "string";
  const tabs = Array.isArray(data.tabs) ? data.tabs.filter(isTab) : [];
  if (!tabs.length) throw new Error("No pages in the saved data");
  return {
    tabs,
    active: tabs.some((t) => t.id === data.active) ? data.active! : tabs[0].id,
    closed: Array.isArray(data.closed) ? data.closed.filter((c) => isTab(c?.tab) && Number.isInteger(c.index)) : [],
    look: LOOKS.includes(data.look as Look) ? data.look! : "paper",
    decimal: data.decimal === "," ? "," : ".",
    replaceKeys: data.replaceKeys !== false,
    shortcut: data.shortcut !== false,
    // Pages from before there was a guide belong to someone who knows Cally already.
    welcomed: data.welcomed !== false,
  };
}

/** Holds every page and setting, and writes each change to storage. */
export class Store {
  state: Saved;
  /** Whether saved pages were found but could not be read. A copy of them was kept. */
  damaged = false;
  /** Called when saving fails, for example because storage is full. */
  onSaveError: () => void = () => {};

  constructor(private storage: Storage) {
    let saved: Saved | null = null;
    const raw = storage.getItem(KEY);
    try {
      saved = restore(raw);
    } catch {
      // Keep what could not be read, rather than overwriting it.
      this.damaged = true;
      try { storage.setItem(`${KEY}-unreadable-${Date.now()}`, raw!); } catch { /* storage is full */ }
    }
    const first = newTab(EXAMPLE);
    this.state = saved ?? { tabs: [first], active: first.id, closed: [], look: "paper", decimal: ".", replaceKeys: true, shortcut: true, welcomed: this.damaged };
  }

  get active(): Tab {
    return this.state.tabs.find((t) => t.id === this.state.active)!;
  }

  save() {
    try {
      this.storage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      this.onSaveError();
    }
  }

  set<K extends "look" | "decimal" | "replaceKeys" | "shortcut" | "welcomed">(key: K, value: Saved[K]) {
    this.state[key] = value;
    this.save();
  }

  write(id: string, text: string) {
    const tab = this.state.tabs.find((t) => t.id === id);
    if (!tab || tab.text === text) return;
    tab.text = text;
    this.save();
  }

  setFile(id: string, file: string) {
    const tab = this.state.tabs.find((t) => t.id === id);
    if (tab) tab.file = file;
    this.save();
  }

  open(text = "", file?: string) {
    const tab: Tab = { ...newTab(text), file };
    this.state.tabs.splice(this.state.tabs.indexOf(this.active) + 1, 0, tab);
    this.select(tab.id);
  }

  select(id: string) {
    if (!this.state.tabs.some((t) => t.id === id)) return;
    this.state.active = id;
    this.save();
  }

  /** Moves to the next (1) or previous (-1) tab, wrapping around. */
  step(by: 1 | -1) {
    const { tabs } = this.state;
    this.select(tabs[(tabs.indexOf(this.active) + by + tabs.length) % tabs.length].id);
  }

  close(id: string) {
    const { tabs, closed } = this.state;
    const index = tabs.findIndex((t) => t.id === id);
    if (index < 0) return;
    const [tab] = tabs.splice(index, 1);
    if (tab.text.trim()) closed.push({ tab, index });
    if (closed.length > MAX_CLOSED) closed.shift();
    if (!tabs.length) tabs.push(newTab());
    if (this.state.active === id) this.state.active = tabs[Math.min(index, tabs.length - 1)].id;
    this.save();
  }

  /** Brings back the tab closed last. Returns false when there is none. */
  reopen(): boolean {
    const last = this.state.closed.pop();
    if (!last) return false;
    this.state.tabs.splice(Math.min(last.index, this.state.tabs.length), 0, last.tab);
    this.select(last.tab.id);
    return true;
  }

  /**
   * Takes over what another window just saved, so two windows never overwrite each other.
   * Each window keeps its own active tab. Returns false when nothing could be read.
   */
  adopt(raw: string | null): boolean {
    let saved: Saved | null = null;
    try { saved = restore(raw); } catch { /* leave this window as it is */ }
    if (!saved) return false;
    const active = this.state.active;
    this.state = saved;
    if (saved.tabs.some((t) => t.id === active)) saved.active = active;
    return true;
  }
}

/** A tab is named after its first line with any writing on it. */
export function titleOf(tab: Tab): string {
  const line = tab.text.split("\n").find((l) => l.trim());
  return line?.replace(/^\s*#+\s*/, "").trim().slice(0, 40) || "New page";
}
