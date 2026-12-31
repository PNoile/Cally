import type { DecimalStyle } from "./format";
import { evaluatePage } from "./notepad";

/**
 * A saved page is ordinary Markdown: notes and headings stay as they are, and calculations sit in
 * code blocks marked "cally", each with its answer behind an arrow. Opening it drops the answers
 * again, because Cally works them out itself.
 */
const ARROW = "→";
const ANSWER = / {2}→(?: [^→]*)?$/;

export function toMarkdown(text: string, style: DecimalStyle = "."): string {
  const lines = text.split("\n");
  const results = evaluatePage(lines, style);
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);

  const isMaths = lines.map((line, i) =>
    ["value", "quiet", "message"].includes(results[i].kind) || /^\s*(`{3}|~{3})/.test(line));
  // Blank lines between two calculations stay in the same block.
  for (let i = 1; i < lines.length; i++) {
    if (results[i].kind !== "blank" || !isMaths[i - 1]) continue;
    let next = i;
    while (results[next]?.kind === "blank") next++;
    if (isMaths[next]) isMaths.fill(true, i, next);
  }

  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!isMaths[i]) {
      // Two spaces keep the line break between notes when the file is shown elsewhere.
      const joins = results[i].kind === "note" && results[i + 1]?.kind === "note" && !isMaths[i + 1];
      out.push(lines[i].trimEnd() + (joins ? "  " : ""));
      continue;
    }
    let end = i;
    while (isMaths[end + 1]) end++;
    const width = Math.max(...lines.slice(i, end + 1).map((l, n) => (results[i + n].answer ? l.trimEnd().length : 0)));
    out.push(`${fence}cally`);
    for (; i <= end; i++) {
      const { answer } = results[i];
      const line = lines[i].trimEnd();
      if (answer) out.push(`${line.padEnd(width)}  ${ARROW} ${answer.approx ? "≈ " : ""}${answer.number}${answer.gap}${answer.unit}`);
      // An empty answer protects a line that happens to contain an arrow of its own.
      else out.push(ANSWER.test(line) ? `${line}  ${ARROW}` : line);
    }
    i = end;
    out.push(fence);
  }
  return `${out.join("\n")}\n`;
}

export function fromMarkdown(markdown: string): string {
  const out: string[] = [];
  let fence = "";
  for (const line of markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n")) {
    const opening = !fence && /^(`{3,})cally\s*$/.exec(line);
    if (opening) fence = opening[1];
    else if (fence && line.trimEnd() === fence) fence = "";
    else if (fence) {
      const last = line.lastIndexOf(`  ${ARROW}`);
      out.push((last >= 0 && ANSWER.test(line) ? line.slice(0, last) : line).trimEnd());
    } else out.push(line.trimEnd());
  }
  return out.join("\n");
}
