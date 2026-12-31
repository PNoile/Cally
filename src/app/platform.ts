import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Storage } from "./store";

/** What differs between the Windows app and a page in the browser. */
export interface Platform {
  storage: Storage;
  /** Extra abilities of the Windows app. Missing in a browser. */
  app?: {
    /** Shows the window. Resolves to false when the global shortcut could not be set as asked. */
    ready: (shortcut: boolean) => Promise<boolean>;
    setShortcut: (on: boolean) => Promise<boolean>;
    quit: () => Promise<void>;
    /** Writes a file, asking where when no path is given. Resolves to the path, or null when cancelled. */
    saveFile: (text: string, suggestedName: string, path?: string) => Promise<string | null>;
    openFile: () => Promise<{ file: string | null; text: string } | null>;
    paintTitleBar: () => void;
    startsWithWindows: () => boolean;
    setStartsWithWindows: (on: boolean) => Promise<void>;
    onShown: (run: () => void) => void;
  };
}

/** Sends saves to disk one at a time. While one is running, only the newest text waits. */
export class DiskStorage implements Storage {
  private waiting = new Map<string, string>();
  private running: Promise<void> | null = null;

  constructor(
    private loaded: string | null,
    private write: (name: string, text: string) => Promise<unknown>,
    private onError: () => void,
  ) {}

  getItem() { return this.loaded; }

  setItem(name: string, text: string) {
    this.waiting.set(name, text);
    this.running ??= this.drain();
  }

  private async drain() {
    // Starts after the current keystroke is done, so typing never waits for the disk.
    await Promise.resolve();
    while (this.waiting.size) {
      const [name, text] = this.waiting.entries().next().value!;
      this.waiting.delete(name);
      try { await this.write(name, text); } catch { this.onError(); }
    }
    this.running = null;
  }

  /** Resolves once everything is on disk. */
  async flush() { await this.running; }
}

const rgb = (value: string) => (value.match(/\d+/g) ?? []).slice(0, 3).map(Number);

export async function connect(onSaveError: () => void): Promise<Platform> {
  if (!isTauri()) return { storage: localStorage };

  const [loaded, autostart] = await Promise.all([
    invoke<string | null>("load", { name: "cally" }), invoke<boolean>("starts_with_windows"),
  ]).catch(async (error) => {
    // Without this the window would never appear. Nothing is saved, so the pages stay as they are.
    document.body.textContent = `Cally can't read its saved pages, so it has not opened them. Nothing was changed. Quit Cally with the icon near the clock and try again. (${error})`;
    await invoke("ready", { shortcut: true });
    throw error;
  });
  const storage = new DiskStorage(loaded, (name, text) => invoke("save", { name, text }), onSaveError);
  let starts = autostart;
  const quit = async () => {
    await storage.flush();
    await invoke("quit");
  };
  void listen("quit", quit);
  return {
    storage,
    app: {
      quit,
      saveFile: (text, suggestedName, path) => invoke("save_file", { text, suggestedName, path }),
      openFile: () => invoke("open_file"),
      ready: (shortcut) => invoke<boolean>("ready", { shortcut }),
      setShortcut: (on) => invoke<boolean>("set_shortcut", { on }),
      paintTitleBar() {
        const style = getComputedStyle(document.body);
        const dark = getComputedStyle(document.documentElement).colorScheme === "dark";
        void invoke("paint_title_bar", { background: rgb(style.backgroundColor), text: rgb(style.color), dark });
      },
      startsWithWindows: () => starts,
      async setStartsWithWindows(on) {
        await invoke("set_starts_with_windows", { on });
        starts = on;
      },
      onShown: (run) => void listen("shown", run),
    },
  };
}
