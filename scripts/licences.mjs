// Collects the licence texts of everything inside the built app, because those licences ask for it.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const OUT = "src-tauri/gen/THIRD-PARTY-LICENSES.txt";
const TARGET = "x86_64-pc-windows-msvc";
const MANIFEST = ["--manifest-path", "src-tauri/Cargo.toml", "--locked"];
const cargo = (...args) => execFileSync("cargo", args, { encoding: "utf8", maxBuffer: 1 << 28 });

/** @type {{ name: string, licence: string, folder: string }[]} */
const parts = [];

const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
for (const [folder, info] of Object.entries(lock.packages)) {
  if (!folder || info.dev || info.optional) continue;
  parts.push({ name: `${folder.split("node_modules/").at(-1)} ${info.version}`, licence: info.license, folder });
}

const used = new Set(cargo("tree", ...MANIFEST, "-e", "normal", "--target", TARGET, "--prefix", "none", "--format", "{p}")
  .split("\n").map((l) => l.trim().split(" ").slice(0, 2).join(" ")));
for (const p of JSON.parse(cargo("metadata", ...MANIFEST, "--format-version", "1", "--filter-platform", TARGET)).packages) {
  if (!p.source || !used.has(`${p.name} v${p.version}`)) continue;
  parts.push({ name: `${p.name} ${p.version}`, licence: p.license ?? "see text", folder: dirname(p.manifest_path) });
}

/** The same text is printed once, with every part it belongs to. */
const texts = new Map();
const without = [];
for (const part of parts) {
  const label = `${part.name} (${part.licence})`;
  const files = readdirSync(part.folder, { withFileTypes: true })
    .filter((f) => f.isFile() && /^(licen[sc]e|copying|notice|unlicense|ofl)/i.test(f.name));
  if (!files.length) without.push(label);
  for (const file of files) {
    const text = readFileSync(join(part.folder, file.name), "utf8").replace(/\r\n/g, "\n").trim();
    texts.set(text, [...(texts.get(text) ?? []), label]);
  }
}
if (parts.length < 50) throw new Error(`Only ${parts.length} parts found, so something went wrong`);

const rule = "=".repeat(78);
const out = ["Cally contains the following software. Thank you to everyone who made it."];
for (const [text, names] of texts) out.push(`${rule}\n${names.join("\n")}\n${rule}\n\n${text}`);
if (without.length) out.push(`${rule}\nThese parts name their licence but come without its text:\n${without.join("\n")}\n${rule}`);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${out.join("\n\n")}\n`);
console.log(`${parts.length} parts, ${texts.size} licence texts, ${without.length} without a text`);
