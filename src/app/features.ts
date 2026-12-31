import { FEATURES, searchFeatures } from "../engine";

/** Something the list can do, such as opening a tab or changing a setting. */
export interface Action {
  /** A short word for the left column. */
  name: string;
  title: string;
  key: string;
  /** Shows the current setting on the right. */
  state?: () => string;
  search: string[];
  run: () => void;
}

interface Row {
  group: string;
  label: string;
  title: string;
  /** What to press, one box for each key. */
  press: string;
  example: string;
  search: string[];
  choose?: () => void;
}

/** Draws "Shift =" as two keys. "type sqrt" stays ordinary text. */
function keyCaps(press: string): (Node | string)[] {
  if (!press) return [];
  if (/^(type|u for) /.test(press)) return [press];
  return press.split(/([ +]|, then )/).filter((p) => p && p !== " " && p !== "+").map((part) => {
    if (part === ", then ") return " then ";
    const key = document.createElement("kbd");
    key.textContent = part;
    return key;
  });
}

/** The searchable list of every function, unit, key and shortcut. */
export class FeatureList {
  private input = document.createElement("input");
  private list = document.createElement("div");
  private rows: Row[] = [];
  private selected = 0;

  constructor(private dialog: HTMLDialogElement, private actions: Action[], private replaces: () => boolean, private insert: (text: string) => void, private onClose: () => void) {
    this.input.type = "text";
    this.input.placeholder = "Search functions, units, keys and settings";
    this.input.setAttribute("aria-label", this.input.placeholder);
    this.input.setAttribute("role", "combobox");
    this.input.setAttribute("aria-expanded", "true");
    this.input.setAttribute("aria-controls", "feature-rows");
    this.input.spellcheck = false;
    this.list.id = "feature-rows";
    this.list.setAttribute("role", "listbox");
    this.list.setAttribute("aria-label", "Features");
    dialog.append(this.input, this.list);

    this.input.addEventListener("input", () => { this.selected = 0; this.render(); });
    this.input.addEventListener("keydown", (event) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
      if (step) {
        event.preventDefault();
        this.selected = Math.max(0, Math.min(this.rows.length - 1, this.selected + step));
        this.mark();
      } else if (event.key === "Enter") {
        event.preventDefault();
        this.choose(this.selected);
      }
    });
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => this.onClose());
  }

  get isOpen() { return this.dialog.open; }

  toggle() {
    if (this.dialog.open) return this.dialog.close();
    this.input.value = "";
    this.selected = 0;
    this.render();
    this.dialog.showModal();
    this.input.focus();
    this.list.scrollTop = 0;
  }

  private choose(index: number) {
    const row = this.rows[index];
    if (!row?.choose) return;
    this.dialog.close();
    row.choose();
  }

  private render() {
    const features = FEATURES.map((f): Row => ({
      ...f, press: this.replaces() ? f.press : f.usual ?? f.press, example: f.example ?? "", choose: f.insert ? () => this.insert(f.insert!) : undefined,
    }));
    const actions = this.actions.map((a): Row => ({
      group: "Shortcuts and settings", label: a.name, title: a.title, press: a.key, example: a.state?.() ?? "",
      search: [...a.search, a.key.toLowerCase(), "shortcut", "setting"], choose: a.run,
    }));
    // Symbols come first: they are what people look up most.
    const isSymbol = (f: Row) => f.group === "Symbols";
    const all = [...features.filter(isSymbol), ...actions, ...features.filter((f) => !isSymbol(f))];
    this.rows = searchFeatures(all, this.input.value);
    this.list.replaceChildren();
    let group = "";
    this.rows.forEach((row, index) => {
      if (row.group !== group) {
        group = row.group;
        const heading = document.createElement("div");
        heading.className = "group";
        heading.setAttribute("role", "presentation");
        heading.textContent = group;
        this.list.append(heading);
      }
      const item = document.createElement("div");
      item.className = "row";
      item.id = `feature-${index}`;
      item.setAttribute("role", "option");
      for (const [name, text] of [["label", row.label], ["title", row.title], ["press", row.press], ["example", row.example]]) {
        const cell = document.createElement("span");
        cell.className = name;
        if (name === "press") cell.append(...keyCaps(text));
        else cell.textContent = text;
        item.append(cell);
      }
      item.addEventListener("mousemove", () => { if (this.selected !== index) { this.selected = index; this.mark(false); } });
      item.addEventListener("click", () => this.choose(index));
      this.list.append(item);
    });
    if (!this.rows.length) {
      const empty = document.createElement("p");
      empty.textContent = "Nothing by that name. Try a shorter word.";
      this.list.append(empty);
    }
    this.mark();
  }

  private mark(scroll = true) {
    this.list.querySelectorAll(".row").forEach((node, index) => {
      const on = index === this.selected;
      node.setAttribute("aria-selected", String(on));
      if (on && scroll) node.scrollIntoView({ block: "nearest" });
    });
    if (this.rows.length) this.input.setAttribute("aria-activedescendant", `feature-${this.selected}`);
    else this.input.removeAttribute("aria-activedescendant");
  }
}
