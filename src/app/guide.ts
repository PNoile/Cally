import { type DecimalStyle, evaluatePage } from "../engine";
import { LOOKS, type Look } from "./store";

export interface GuideOptions {
  look: () => Look;
  setLook: (look: Look) => void;
  decimal: () => DecimalStyle;
  replaces: () => boolean;
  setReplaces: (on: boolean) => void;
  /** Whether this is the Windows app, which has a window to hide and bring back. */
  isApp: boolean;
  /** Whether Ctrl+Alt+C brings the window back. */
  shortcutWorks: () => boolean;
  /** The guide was finished or skipped. Runs before it disappears, so this is never forgotten. */
  onSeen: () => void;
  onClose: () => void;
}

const LOOK_NOTES: Record<Look, string> = { paper: "Warm and light", precision: "Dark and compact", terminal: "Dark, like a command line" };
const KEYS = [["=", "+"], ["x", "×"], ["'", "²"], ["\\", "√"], ["[", "("], ["]", ")"]];

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...content: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...content);
  return node;
}
const key = (name: string) => element("kbd", "", name);
const named = (word: string) => word[0].toUpperCase() + word.slice(1);

/** The short tour on the first launch. It can be skipped, and opened again from the feature list. */
export class Guide {
  private step = 0;
  private heading = element("h2");
  private body = element("div", "guide-body");
  private count = element("span", "guide-count");
  private skip = element("button", "guide-quiet", "Skip");
  private back = element("button", "guide-quiet", "Back");
  private next = element("button", "guide-next");

  private steps: { title: string; draw: () => Node[] }[] = [
    { title: "Welcome to Cally", draw: () => this.welcome() },
    { title: "Fewer keys to press", draw: () => this.keys() },
    { title: "Pick a look", draw: () => this.looks() },
    { title: "Good to know", draw: () => this.reminders() },
  ];

  constructor(private dialog: HTMLDialogElement, private options: GuideOptions) {
    this.heading.id = "guide-title";
    dialog.setAttribute("aria-labelledby", this.heading.id);
    this.skip.type = this.back.type = "button";
    this.next.type = "submit";
    // A form, so Enter goes on from anywhere in the guide.
    const form = element("form", "", this.heading, this.body,
      element("footer", "", this.count, this.skip, this.back, this.next));
    dialog.append(form);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (this.step === this.steps.length - 1) this.close();
      else this.go(this.step + 1);
    });
    this.back.addEventListener("click", () => this.go(this.step - 1));
    this.skip.addEventListener("click", () => this.close());
    dialog.addEventListener("cancel", () => options.onSeen()); // Escape
    dialog.addEventListener("close", () => options.onClose());
  }

  get isOpen() { return this.dialog.open; }

  open() {
    if (this.dialog.open) return;
    this.dialog.showModal();
    this.go(0);
  }

  private close() {
    this.options.onSeen();
    this.dialog.close();
  }

  private go(step: number) {
    this.step = step;
    const last = step === this.steps.length - 1;
    this.heading.textContent = this.steps[step].title;
    this.body.replaceChildren(...this.steps[step].draw());
    this.count.textContent = `${step + 1} of ${this.steps.length}`;
    this.back.hidden = step === 0;
    this.skip.hidden = last;
    this.next.textContent = last ? "Start calculating" : "Next";
    this.next.focus();
  }

  private welcome() {
    const lines = ["Lunch: 12.50 + 3.80", "100 + 10%", "72 km/h to m/s"];
    const demo = element("div", "guide-demo");
    evaluatePage(lines, this.options.decimal()).forEach(({ answer }, i) => {
      demo.append(element("span", "", lines[i]), element("output", "", answer ? answer.number + answer.gap + answer.unit : ""));
    });
    return [element("p", "", "A notepad that does the maths. Type on any line and the answer appears beside it."), demo];
  }

  private keys() {
    const list = element("div", "guide-keys", ...KEYS.map(([from, to]) => element("span", "", key(from), " types ", element("b", "", to))));
    const box = element("input");
    box.type = "checkbox";
    box.checked = this.options.replaces();
    box.addEventListener("change", () => this.options.setReplaces(box.checked));
    return [
      element("p", "", "Cally turns some easy keys into maths symbols, so you rarely need Shift."),
      list,
      element("label", "guide-choice", box, element("span", "", "Use these keys")),
      element("p", "guide-note", "They are made for a US keyboard. If yours is different, you may prefer them off. +, *, ( ) and ^ always work."),
    ];
  }

  private looks() {
    const group = element("div", "guide-looks", ...LOOKS.map((look) => {
      const radio = element("input");
      radio.type = "radio";
      radio.name = "look";
      radio.checked = look === this.options.look();
      radio.addEventListener("change", () => this.options.setLook(look));
      return element("label", "guide-choice", radio, element("span", "", element("b", "", named(look)), element("small", "", LOOK_NOTES[look])));
    }));
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", this.heading.id);
    return [group, element("p", "guide-note", "Alt+L changes it at any time.")];
  }

  private reminders() {
    const { isApp, shortcutWorks } = this.options;
    const list = element("ul", "",
      element("li", "", key("Alt"), key("K"), " finds every function, unit and setting. It's the only shortcut you need to remember."),
      element("li", "", "Everything is saved by itself, on this computer only."));
    if (isApp) {
      list.append(element("li", "", "Closing the window only hides Cally. ",
        ...(shortcutWorks() ? [key("Ctrl"), key("Alt"), key("C"), " brings it back"] : ["The icon near the clock brings it back"]),
        ", and ", key("Ctrl"), key("Q"), " quits."));
    }
    return [list];
  }
}
