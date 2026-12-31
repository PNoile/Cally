import { autocompletion, acceptCompletion, closeCompletion, completionStatus, moveCompletionSelection, selectedCompletionIndex, startCompletion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, isolateHistory } from "@codemirror/commands";
import { Compartment, EditorSelection, EditorState, Facet, Prec, StateField, type Extension, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, drawSelection, keymap, placeholder, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { type Answer, type DecimalStyle, type Line, evaluatePage, replaceKey, sourcesOf, startsWithTimes, suggest } from "../engine";

export interface EditorSettings {
  decimal: DecimalStyle;
  replaceKeys: boolean;
}
const settings = Facet.define<EditorSettings, EditorSettings>({
  combine: (values) => values[0] ?? { decimal: ".", replaceKeys: true },
});
const settingsSlot = new Compartment();

interface Handlers {
  onChange: (text: string) => void;
  onCopy: (answer: Answer) => void;
}
const handlers = Facet.define<Handlers, Handlers>({ combine: (values) => values[0] });

/** The answer beside a line, or a short remark when there is none. */
class ResultWidget extends WidgetType {
  constructor(readonly line: Line, readonly key = JSON.stringify([line.answer, line.reading, line.message])) { super(); }
  eq(other: ResultWidget) { return other.key === this.key; }
  ignoreEvent() { return true; }

  /** The answer floats at the right edge, but the cursor belongs where the text ends. */
  coordsAt(dom: HTMLElement) {
    const line = dom.closest(".cm-line");
    if (!line) return null;
    const range = document.createRange();
    range.setStart(line, 0);
    range.setEndBefore(line.querySelector(".ghost") ?? dom);
    const last = [...range.getClientRects()].at(-1);
    return last ? { left: last.right, right: last.right, top: last.top, bottom: last.bottom } : null;
  }

  toDOM(view: EditorView) {
    const { answer, reading, message } = this.line;
    const box = element("span", "result");
    if (message) {
      box.append(element("span", "message", message));
      box.title = message;
      return box;
    }
    if (reading) {
      const node = element("span", "reading", reading);
      node.title = `Read as ${reading}`;
      box.append(node);
    }
    if (answer) {
      const button = element("button", "answer");
      button.type = "button";
      button.tabIndex = -1;
      button.title = "Click or press Alt+C to copy";
      if (answer.approx) button.append(element("span", "approx", "≈"));
      button.append(element("span", "number", answer.number));
      if (answer.unit) {
        const unit = element("span", "unit", answer.gap + answer.unit);
        if (answer.measure) unit.dataset.measure = answer.measure;
        button.append(unit);
      }
      // Keeps the cursor where it is.
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () => view.state.facet(handlers).onCopy(answer));
      box.append(button);
    }
    return box;
  }
}

class GhostWidget extends WidgetType {
  constructor(readonly count: number) { super(); }
  eq(other: GhostWidget) { return other.count === this.count; }
  toDOM() {
    const node = element("span", "ghost", ")".repeat(this.count));
    node.setAttribute("aria-hidden", "true");
    return node;
  }
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** The worked-out page, recalculated whenever the text or the number style changes. */
const page = StateField.define<{ lines: Line[]; decorations: DecorationSet }>({
  create: calculate,
  update: (value, tr) =>
    tr.docChanged || tr.startState.facet(settings) !== tr.state.facet(settings) ? calculate(tr.state) : value,
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
});

function calculate(state: EditorState) {
  const lines = evaluatePage(state.doc.toString().split("\n"), state.facet(settings).decimal);
  const marks: Range<Decoration>[] = [];
  lines.forEach((line, index) => {
    const { from, to } = state.doc.line(index + 1);
    marks.push(Decoration.line({ class: `line-${line.kind}` }).range(from));
    for (const span of line.spans) {
      if (span.end <= span.start) continue;
      const attributes = span.measure ? { "data-measure": span.measure } : undefined;
      marks.push(Decoration.mark({ class: `tok-${span.kind}`, attributes }).range(from + span.start, from + span.end));
    }
    if (line.missingClose) marks.push(Decoration.widget({ widget: new GhostWidget(line.missingClose), side: 1 }).range(to));
    if (line.answer || line.message) marks.push(Decoration.widget({ widget: new ResultWidget(line), side: 2 }).range(to));
  });
  return { lines, decorations: Decoration.set(marks, true) };
}

/** Marks the line with the cursor, and the lines its answer came from. */
const trail = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = this.build(view.state); }
  update(update: ViewUpdate) {
    if (update.docChanged || update.selectionSet || update.startState !== update.state) this.decorations = this.build(update.state);
  }
  build(state: EditorState) {
    const { lines } = state.field(page);
    const active = state.doc.lineAt(state.selection.main.head).number - 1;
    const sources = sourcesOf(lines, active);
    const marks = [...sources, active].sort((a, b) => a - b).map((i) => {
      const role = i === active ? "is-active" : lines[active].uses.includes(i) ? "is-source" : "is-source is-distant";
      return Decoration.line({ class: role }).range(state.doc.line(i + 1).from);
    });
    return Decoration.set(marks);
  }
}, { decorations: (plugin) => plugin.decorations });

/** Every name given a value above the cursor's line. */
function namesAbove(state: EditorState, position: number): Set<string> {
  const names = new Set<string>();
  const last = state.doc.lineAt(position).number;
  for (let i = 1; i < last; i++) {
    const { kind } = state.field(page).lines[i - 1];
    const name = /^\s*(?:[^:]*:\s+)?([\p{L}_][\p{L}\p{Nd}_]*)\s*=/u.exec(state.doc.line(i).text)?.[1];
    if (name && kind !== "note" && kind !== "heading") names.add(name);
  }
  return names;
}

/** Whether a line can carry on from an answer above it. */
function hasAnswerAbove(state: EditorState, position: number): boolean {
  const above = state.field(page).lines.slice(0, state.doc.lineAt(position).number - 1);
  return !!above.findLast((l) => l.kind === "value" || l.kind === "quiet" || l.kind === "message")?.answer;
}

/** Swaps keys such as [ and ' for the symbols they stand for. One undo brings the key back. */
const keyReplacer = EditorView.inputHandler.of((view, from, to, text) => {
  if (text.length !== 1 || !view.state.facet(settings).replaceKeys || view.composing) return false;
  const line = view.state.doc.lineAt(from);
  const names = namesAbove(view.state, from);
  const isName = (word: string) => names.has(word);
  let before = line.text.slice(0, from - line.from);
  const swaps: { from: number; to: number; insert: string }[] = [];
  if (to === line.to && startsWithTimes(before, text, isName) && hasAnswerAbove(view.state, from)) {
    const at = line.from + before.search(/x/i);
    swaps.push({ from: at, to: at + 1, insert: "×" });
    before = before.replace(/x/i, "×");
  }
  const symbol = replaceKey(before, text, isName);
  if (symbol) swaps.push({ from, to: from + 1, insert: symbol });
  if (!swaps.length) return false;
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + 1 }, userEvent: "input.type" });
  view.dispatch({
    changes: swaps, selection: { anchor: from + (symbol ?? text).length },
    annotations: isolateHistory.of("full"), userEvent: "input.replace", scrollIntoView: true,
  });
  return true;
});

/** Leaving a line such as "x2" settles that it is not a name. The new line itself comes from the usual Enter. */
function settleTimes(view: EditorView): boolean {
  const { state } = view;
  const { head, empty } = state.selection.main;
  const line = state.doc.lineAt(head);
  const word = /^\s*([xX]\d+)\s*$/.exec(line.text)?.[1];
  if (word && empty && head === line.to && state.facet(settings).replaceKeys && !namesAbove(state, head).has(word) && hasAnswerAbove(state, head)) {
    const at = line.from + line.text.search(/x/i);
    view.dispatch({ changes: { from: at, to: at + 1, insert: "×" }, annotations: isolateHistory.of("full"), userEvent: "input.replace" });
  }
  return false;
}

function complete(context: CompletionContext): CompletionResult | null {
  const word = context.matchBefore(/[\p{L}_][\p{L}\p{Nd}_]*/u);
  if (!word) return null;
  const line = context.state.doc.lineAt(context.pos);
  // No suggestions in headings, or in the middle of ordinary writing.
  const before = line.text.slice(0, word.from - line.from);
  if (/^\s*#/.test(before)) return null;
  const { kind } = evaluatePage([before.replace(/^[^:]*:\s/, "")])[0];
  if (kind === "note" && /\p{L}{2,}\s+$/u.test(before) && !/\b(to|in|as|of)\s+$/.test(before)) return null;
  const options = suggest(word.text, namesAbove(context.state, context.pos));
  if (!options.length) return null;
  return {
    from: word.from, filter: false,
    options: options.map((s) => ({
      label: s.label, apply: s.insert,
      detail: s.key && context.state.facet(settings).replaceKeys ? `${s.detail} (or press ${s.key})` : s.detail,
    })),
  };
}

const completionKeys = Prec.highest(keymap.of([
  { key: "ArrowDown", run: moveCompletionSelection(true) },
  { key: "ArrowUp", run: (view) => selectedCompletionIndex(view.state) !== null && moveCompletionSelection(false)(view) },
  // Enter is only taken when a suggestion was picked; otherwise it starts a new line.
  { key: "Enter", run: (view) => acceptCompletion(view) || settleTimes(view) },
  { key: "Tab", run: (view) => {
    if (completionStatus(view.state) !== "active") return false;
    if (selectedCompletionIndex(view.state) === null) moveCompletionSelection(true)(view);
    return acceptCompletion(view);
  } },
  { key: "Escape", run: closeCompletion },
  { key: "Ctrl-Space", run: startCompletion },
]));

export class Editor {
  private view: EditorView;
  /** Each tab keeps its own cursor and undo history while the page is open. */
  private states = new Map<string, EditorState>();
  private current = "";
  private extensions: Extension;

  constructor(parent: HTMLElement, private options: EditorSettings, on: { change: (id: string, text: string) => void; copy: (answer: Answer) => void }) {
    this.extensions = [
      settingsSlot.of(settings.of(options)),
      handlers.of({ onChange: (text) => on.change(this.current, text), onCopy: on.copy }),
      page, trail, keyReplacer, completionKeys,
      history(), drawSelection(), EditorView.lineWrapping,
      autocompletion({ override: [complete], defaultKeymap: false, selectOnOpen: false, icons: false, interactionDelay: 0, activateOnTypingDelay: 60 }),
      placeholder("Type a calculation, or press Alt+K to see everything Cally can do"),
      EditorView.contentAttributes.of({ "aria-label": "Calculations", spellcheck: "false", autocorrect: "off", autocapitalize: "off" }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) update.state.facet(handlers).onChange(update.state.doc.toString());
      }),
      keymap.of([...historyKeymap, ...defaultKeymap]),
    ];
    this.view = new EditorView({ parent });
  }

  /** Shows a tab. Text that changed elsewhere replaces what was kept. */
  show(id: string, text: string) {
    if (this.current === id && this.view.state.doc.toString() === text) return;
    if (this.current) this.states.set(this.current, this.view.state);
    const kept = this.states.get(id);
    const state = kept?.doc.toString() === text ? kept
      : EditorState.create({ doc: text, selection: EditorSelection.cursor(text.length), extensions: this.extensions });
    this.current = id;
    this.view.setState(state);
    this.configure(this.options);
  }

  forget(id: string) {
    if (id === this.current) this.current = "";
    this.states.delete(id);
  }

  configure(options: EditorSettings) {
    this.options = { ...options };
    this.view.dispatch({ effects: settingsSlot.reconfigure(settings.of(this.options)) });
  }

  focus() { this.view.focus(); }

  /** The answer on the cursor's line, or the nearest one above it. */
  answerAtCursor(): Answer | undefined {
    const { lines } = this.view.state.field(page);
    const at = this.view.state.doc.lineAt(this.view.state.selection.main.head).number;
    return lines.slice(0, at).findLast((l) => l.answer)?.answer;
  }

  insert(text: string) {
    this.view.dispatch(this.view.state.replaceSelection(text), { scrollIntoView: true, userEvent: "input" });
    this.focus();
  }

  clear() {
    this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length }, userEvent: "delete" });
    this.focus();
  }
}
