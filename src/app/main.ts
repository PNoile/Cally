import "@fontsource-variable/inter";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/jetbrains-mono";
import "./styles.css";
import { type Answer, fromMarkdown, toMarkdown } from "../engine";
import { Editor } from "./editor";
import { type Action, FeatureList } from "./features";
import { Guide } from "./guide";
import { connect } from "./platform";
import { LOOKS, Store, titleOf } from "./store";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let toastTimer = 0;
function toast(text: string, ms = 1600) {
  $("toast").textContent = text;
  $("toast").classList.add("shown");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $("toast").classList.remove("shown"), ms);
}
const SHORTCUT_TAKEN = "Another program uses Ctrl+Alt+C, so it can't open Cally";
let shortcutWorks = true;
const saveFailed = () => toast("Your last change could not be saved");
const { storage, app } = await connect(saveFailed);
const store = new Store(storage);
store.onSaveError = saveFailed;

async function copy(answer: Answer | undefined) {
  if (!answer) return toast("No answer to copy yet");
  try {
    await navigator.clipboard.writeText(answer.copy);
    toast(`Copied ${answer.copy}`);
  } catch {
    toast("The browser blocked copying");
  }
}

const editor = new Editor($("page"), store.state, {
  change: (id, text) => { store.write(id, text); drawTabs(); },
  copy,
});

function drawTabs() {
  const nav = $("tabs");
  const { tabs, active } = store.state;
  nav.replaceChildren(...tabs.map((tab) => {
    const item = document.createElement("div");
    item.className = "tab";
    item.classList.toggle("active", tab.id === active);
    const open = document.createElement("button");
    open.className = "name";
    open.textContent = titleOf(tab);
    if (tab.id === active) open.setAttribute("aria-current", "page");
    open.addEventListener("click", () => change(() => store.select(tab.id)));
    const close = document.createElement("button");
    close.className = "close";
    close.textContent = "×";
    close.title = "Close (Alt+W)";
    close.setAttribute("aria-label", `Close ${titleOf(tab)}`);
    close.addEventListener("click", () => closeTab(tab.id));
    item.append(open, close);
    return item;
  }));
  const add = document.createElement("button");
  add.className = "add";
  add.textContent = "+";
  add.title = "New page (Alt+N)";
  add.setAttribute("aria-label", "New page");
  add.addEventListener("click", () => change(() => store.open()));
  nav.append(add);
  nav.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  document.title = `${titleOf(store.active)} · Cally`;
}

/** Brings the screen in line with the store. */
function draw() {
  if (document.documentElement.dataset.look !== store.state.look) {
    document.documentElement.dataset.look = store.state.look;
    app?.paintTitleBar();
  }
  editor.show(store.active.id, store.active.text);
  drawTabs();
}
function change(action: () => void) {
  action();
  draw();
  editor.focus();
}
function closeTab(id: string) {
  const { text } = store.state.tabs.find((t) => t.id === id)!;
  change(() => { store.close(id); editor.forget(id); });
  if (text.trim()) toast("Closed. Alt+R brings it back");
}
function setAndApply(action: () => void, message: () => string) {
  action();
  editor.configure(store.state);
  draw();
  toast(message());
}

/** Saves the page with its answers. The first time, and for "save as", Windows asks where. */
async function saveFile(ask: boolean) {
  if (!app) return;
  const tab = store.active;
  try {
    const file = await app.saveFile(toMarkdown(tab.text, store.state.decimal), titleOf(tab), ask ? undefined : tab.file);
    if (!file) return;
    store.setFile(tab.id, file);
    toast(`Saved ${fileName(file)}`);
  } catch {
    toast("This file could not be saved");
  }
}
async function openFile() {
  if (!app) return;
  try {
    const opened = await app.openFile();
    if (!opened) return;
    const text = fromMarkdown(opened.text);
    const already = store.state.tabs.find((t) => t.file === opened.file && t.text === text);
    change(() => already ? store.select(already.id) : store.open(text, opened.file ?? undefined));
  } catch {
    toast("This file could not be opened");
  }
}
const fileName = (path: string) => path.split(/[\\/]/).at(-1)!;

const named = (word: string) => word[0].toUpperCase() + word.slice(1);
const actions: Action[] = [
  { name: "List", key: "Alt+K", title: "Open or close this list", search: ["help", "features", "find"], run: () => features.toggle() },
  { name: "Copy", key: "Alt+C", title: "Copy the answer on this line", search: ["result", "clipboard"], run: () => void copy(editor.answerAtCursor()) },
  { name: "New", key: "Alt+N", title: "New page", search: ["tab", "add"], run: () => change(() => store.open()) },
  { name: "Close", key: "Alt+W", title: "Close this page", search: ["tab"], run: () => closeTab(store.state.active) },
  { name: "Reopen", key: "Alt+R", title: "Reopen the page closed last", search: ["tab", "undo", "restore"], run: () => {
    let found = false;
    change(() => { found = store.reopen(); });
    if (!found) toast("No closed page to bring back");
  } },
  { name: "Next", key: "Alt+.", title: "Next page", search: ["tab", "switch"], run: () => change(() => store.step(1)) },
  { name: "Previous", key: "Alt+,", title: "Previous page", search: ["tab", "switch"], run: () => change(() => store.step(-1)) },
  { name: "Jump", key: "Alt+1", title: "First page, and so on up to Alt+9", search: ["tab", "switch"], run: () => goTo(0) },
  { name: "Look", key: "Alt+L", title: "Change the look", state: () => named(store.state.look), search: ["theme", "paper", "precision", "terminal", "dark"], run: () => {
    store.set("look", LOOKS[(LOOKS.indexOf(store.state.look) + 1) % LOOKS.length]);
    draw();
    toast(named(store.state.look));
  } },
  { name: "Decimal", key: "Alt+M", title: "Show answers with a comma or a dot", state: () => (store.state.decimal === "," ? "1,5" : "1.5"), search: ["decimal", "separator"], run: () =>
    setAndApply(() => store.set("decimal", store.state.decimal === "," ? "." : ","), () => `Answers look like 1${store.state.decimal}5`) },
  { name: "Typing", key: "Alt+T", title: "Key replacements on or off", state: () => (store.state.replaceKeys ? "On" : "Off"), search: ["shift", "typing"], run: () =>
    setAndApply(() => store.set("replaceKeys", !store.state.replaceKeys), () => `Key replacements ${store.state.replaceKeys ? "on" : "off"}`) },
  { name: "Guide", key: "", title: "Show the welcome guide again", search: ["help", "tour", "tutorial", "start", "welcome"], run: () => guide.open() },
  { name: "Clear", key: "Alt+X", title: "Clear this page. Ctrl+Z brings it back", search: ["empty", "delete", "example"], run: () => editor.clear() },
  ...(app ? [
    { name: "Save", key: "Ctrl+S", title: "Save this page as a Markdown file", search: ["export", "file", "markdown"], run: () => void saveFile(false) },
    { name: "Save as", key: "Ctrl+Shift+S", title: "Save this page under another name", search: ["export", "file", "markdown", "copy"], run: () => void saveFile(true) },
    { name: "Open", key: "Ctrl+O", title: "Open a saved file as a page", search: ["import", "load", "file", "markdown"], run: () => void openFile() },
    { name: "Show", key: "Ctrl+Alt+C", title: "Show or hide Cally from anywhere. Choose this to switch it on or off", state: () => (store.state.shortcut ? "On" : "Off"), search: ["global", "open", "window", "altgr"], run: () => void switchShortcut() },
    { name: "Startup", key: "", title: "Start Cally with Windows", state: () => (app.startsWithWindows() ? "On" : "Off"), search: ["autostart", "boot", "login"], run: () => {
      const on = !app.startsWithWindows();
      app.setStartsWithWindows(on).then(
        () => toast(on ? "Cally starts with Windows" : "Cally no longer starts with Windows"),
        () => toast("Windows did not allow that change"),
      );
    } },
    { name: "Quit", key: "Ctrl+Q", title: "Quit Cally completely. Closing the window only hides it", search: ["exit", "stop"], run: () => void app.quit() },
  ] : []),
];
async function switchShortcut() {
  const on = !store.state.shortcut;
  shortcutWorks = await app!.setShortcut(on);
  if (!shortcutWorks) return toast(SHORTCUT_TAKEN, 5000);
  store.set("shortcut", on);
  toast(`Ctrl+Alt+C ${on ? "on" : "off"}`);
}
const goTo = (index: number) => {
  const tab = store.state.tabs[index];
  if (tab) change(() => store.select(tab.id));
};
const features = new FeatureList($("features"), actions, () => store.state.replaceKeys, (text) => editor.insert(text), () => editor.focus());

const guide = new Guide($("guide"), {
  look: () => store.state.look,
  setLook: (look) => { store.set("look", look); draw(); },
  decimal: () => store.state.decimal,
  replaces: () => store.state.replaceKeys,
  setReplaces: (on) => { store.set("replaceKeys", on); editor.configure(store.state); },
  isApp: !!app,
  shortcutWorks: () => shortcutWorks && store.state.shortcut,
  onSeen: () => store.set("welcomed", true),
  onClose: () => editor.focus(),
});

const codes: Record<string, string> = { Period: ".", Comma: "," };
const run = (key: string) => actions.find((a) => a.key === key)!.run();
/** Familiar tab keys, which a browser would keep for itself. */
const appKeys: Record<string, () => void> = {
  "ctrl+t": () => run("Alt+N"), "ctrl+n": () => run("Alt+N"), "ctrl+w": () => run("Alt+W"), "ctrl+shift+t": () => run("Alt+R"),
  "ctrl+tab": () => run("Alt+."), "ctrl+shift+tab": () => run("Alt+,"), "ctrl+q": () => run("Ctrl+Q"),
  "ctrl+s": () => run("Ctrl+S"), "ctrl+shift+s": () => run("Ctrl+Shift+S"), "ctrl+o": () => run("Ctrl+O"),
  // Keys the built-in browser would answer with reloading, printing or searching.
  "f5": () => {}, "ctrl+r": () => {}, "ctrl+shift+r": () => {}, "ctrl+p": () => {}, "ctrl+f": () => {}, "ctrl+g": () => {}, "f3": () => {}, "f7": () => {},
};
if (app) {
  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.metaKey) return;
    const action = appKeys[`${event.ctrlKey ? "ctrl+" : ""}${event.shiftKey ? "shift+" : ""}${event.key.toLowerCase()}`];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (guide.isOpen && event.key.toLowerCase() !== "q") return;
    if (features.isOpen) features.toggle();
    action();
  }, true);
  window.addEventListener("contextmenu", (event) => {
    if (!(event.target as Element).closest(".cm-content, input")) event.preventDefault();
  });
  app.onShown(() => { if (!features.isOpen && !guide.isOpen) editor.focus(); });
}

window.addEventListener("keydown", (event) => {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const key = codes[event.code] ?? event.key.toUpperCase();
  const digit = /^[1-9]$/.test(key) ? Number(key) : 0;
  const action = actions.find((a) => a.key === `Alt+${key}`);
  if (!digit && !action) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.repeat || guide.isOpen) return;
  if (features.isOpen && key !== "K") features.toggle();
  if (digit) goTo(digit - 1);
  else action!.run();
}, true);

// Another window saved something: show it here too.
window.addEventListener("storage", (event) => {
  if (event.key !== "cally" || !store.adopt(event.newValue)) return;
  editor.configure(store.state);
  draw();
});

draw();
editor.focus();
if (!store.state.welcomed) guide.open();
if (app) shortcutWorks = await app.ready(store.state.shortcut);
if (store.damaged) toast("Your saved pages could not be read. Cally kept a copy of the file", 10_000);
else if (!shortcutWorks) toast(SHORTCUT_TAKEN, 5000);
