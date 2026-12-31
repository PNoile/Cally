import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, type Page, chromium, expect, test } from "@playwright/test";

const EXE = "src-tauri/target/release/cally.exe";
const PORT = 9347;
let folder: string;
let app: ChildProcess;
let browser: Browser;
let exited: Promise<unknown>;

async function launch(first = true, shows = ".cm-content"): Promise<Page> {
  app = spawn(EXE, [], {
    env: {
      ...process.env, CALLY_DATA_DIR: folder, WEBVIEW2_USER_DATA_FOLDER: join(folder, "webview"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
    },
  });
  exited = new Promise((done) => app.once("exit", done));
  await expect(async () => { browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); }).toPass({ timeout: 20_000 });
  const page = browser.contexts()[0].pages()[0];
  await expect(page.locator(shows)).toBeVisible();
  if (first) {
    await expect(page.locator("#guide")).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await expect(page.locator("#guide")).toBeHidden();
  return page;
}
async function quit(page: Page) {
  await page.keyboard.press("Control+q").catch(() => {});
  await exited;
}
const saved = () => JSON.parse(readFileSync(join(folder, "cally.json"), "utf8"));

test.beforeEach(() => { folder = mkdtempSync(join(tmpdir(), "cally-app-")); });
test.afterEach(async () => {
  if (app.exitCode === null) app.kill();
  await exited;
  await browser?.close().catch(() => {});
  // The built-in browser lets go of its files a moment after Cally ends.
  await expect(() => rmSync(folder, { recursive: true, force: true })).toPass({ timeout: 10_000 });
});

test("calculates, saves to a file and brings everything back", async () => {
  let page = await launch();
  await expect(page.locator(".answer").first()).toHaveText("25");
  await page.keyboard.press("Control+t");
  await page.keyboard.type("[3,5=4,25]x[12-7,6]/2");
  await expect(page.locator(".answer")).toHaveText("17.05");
  await page.keyboard.press("Alt+l");
  // Quitting right after the last key must not lose it.
  await page.keyboard.type("=1");
  await quit(page);
  expect(saved().tabs[1].text).toBe("(3,5+4,25)×(12−7,6)÷2+1");

  page = await launch(false);
  await expect(page.locator(".answer")).toHaveText("18.05");
  expect(await page.evaluate(() => document.documentElement.dataset.look)).toBe("precision");
  await page.keyboard.press("Control+w");
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.keyboard.press("Control+Shift+t");
  await expect(page.locator(".tab")).toHaveCount(2);
  await quit(page);
});

/** Talks to Windows itself. "$w" is Cally's main window; its helper windows have other names. */
const windows = (script: string) => execFileSync("powershell", ["-NoProfile", "-Command", `
  $u = Add-Type -PassThru -Name U -Namespace W -MemberDefinition '
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
    public delegate bool Each(IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr w, Each e, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr w, System.Text.StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr w, uint m, IntPtr a, string b);
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr w, uint c);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr w, uint m, IntPtr a, IntPtr b);
    [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);' | Where-Object Name -eq U
  $w = $u::FindWindow("Tauri Window", "Cally test")
  ${script}`]).toString().trim();
const visible = () => windows("$u::IsWindowVisible($w)") === "True";
const pressClose = () => windows("$u::PostMessage($w, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)");
/** Fills in the Windows file dialog that belongs to Cally, and presses its main button. */
const answerDialog = (path: string) => windows(`
  $d = [IntPtr]::Zero
  for ($i = 0; $i -lt 50 -and $d -eq [IntPtr]::Zero; $i++) {
    Start-Sleep -Milliseconds 100
    $p = $u::GetWindow($w, 6)
    if ($p -ne $w -and $u::IsWindowVisible($p)) { $d = $p }
  }
  Start-Sleep -Milliseconds 700
  $script:edit = [IntPtr]::Zero
  [void]$u::EnumChildWindows($d, { param($c, $l)
    $name = New-Object Text.StringBuilder 99; [void]$u::GetClassName($c, $name, 99)
    if ("$name" -eq "Edit" -and $u::IsWindowVisible($c)) { $script:edit = $c; return $false }
    return $true }, [IntPtr]::Zero)
  [void]$u::SendMessage($script:edit, 0xC, [IntPtr]::Zero, "${path}")
  [void]$u::PostMessage($d, 0x111, [IntPtr]1, [IntPtr]::Zero)`);
/** Presses the test shortcut for the whole of Windows, not just for the page. */
const pressShortcut = () => windows(`
  foreach ($c in 17,18,16,123) { $u::keybd_event($c, 0, 0, [UIntPtr]::Zero) }
  foreach ($c in 123,16,18,17) { $u::keybd_event($c, 0, 2, [UIntPtr]::Zero) }`);

test("closing hides the window, and the shortcut brings it back", async () => {
  const page = await launch();
  await expect.poll(visible).toBe(true);
  pressClose();
  await expect.poll(visible).toBe(false);
  expect(app.exitCode).toBeNull();
  pressShortcut();
  await expect.poll(visible).toBe(true);
  await quit(page);
});

test("copies, and a second launch does not open a second window", async () => {
  const page = await launch();
  await page.keyboard.press("Alt+n");
  await page.keyboard.type("5 km + 300 m");
  await page.keyboard.press("Alt+c");
  await expect(page.locator("#toast")).toHaveText("Copied 5.3");
  const second = spawn(EXE, [], { env: { ...process.env, CALLY_DATA_DIR: folder } });
  expect(await new Promise((done) => second.once("exit", done))).toBe(0);
  expect(visible()).toBe(true);
  await quit(page);
});

test("saves a page as Markdown, saves again without asking, and opens it", async () => {
  const page = await launch();
  const file = join(folder, "Lab 1.md");
  await page.keyboard.press("Control+t");
  await page.keyboard.type("# Lab\nU = 12 V\nUx2");
  await page.keyboard.press("Control+s");
  answerDialog(file);
  await expect(page.locator("#toast")).toHaveText("Saved Lab 1.md");
  expect(readFileSync(file, "utf8")).toBe("# Lab\n```cally\nU = 12 V  → 12\u00a0V\nU×2       → 24\u00a0V\n```\n");

  await page.keyboard.type("0");
  await page.keyboard.press("Control+s");
  await expect(() => expect(readFileSync(file, "utf8")).toContain("→ 240\u00a0V")).toPass();

  await page.keyboard.press("Control+w");
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.keyboard.press("Control+o");
  answerDialog(file);
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(page.locator(".answer").last()).toHaveText(/^240\sV$/);
  await quit(page);
});

test("says so when the pages can't be read, instead of never appearing", async () => {
  mkdirSync(join(folder, "cally.json"));
  const page = await launch(false, "body");
  await expect(page.locator("body")).toContainText("Nothing was changed");
  await expect.poll(visible).toBe(true);
});

test("the page can't reach other files or websites", async () => {
  const page = await launch();
  const call = (command: string, args: object) => page.evaluate(
    ([c, a]) => (window as any).__TAURI_INTERNALS__.invoke(c, a).then(() => "done", () => "refused"), [command, args] as const);
  expect(await call("save", { name: "files", text: "[]" })).toBe("refused");
  expect(await call("load", { name: "../cally" })).toBe("refused");
  // A path nobody chose makes Windows ask, rather than being written.
  const planted = join(folder, "planted.md");
  // Not awaited inside the page, because filling in the dialog blocks this script.
  await page.evaluate((path) => {
    (window as any).saving = (window as any).__TAURI_INTERNALS__.invoke("save_file", { text: "x", suggestedName: "x", path });
  }, planted);
  answerDialog(join(folder, "chosen.md"));
  await page.evaluate(() => (window as any).saving);
  expect(readdirSync(folder)).toContain("chosen.md");
  expect(readdirSync(folder)).not.toContain("planted.md");

  await page.evaluate(() => { location.href = "https://example.com/"; });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => location.hostname)).toBe("tauri.localhost");
  await quit(page);
});

test("the global shortcut can be switched off, and stays off", async () => {
  let page = await launch();
  await page.keyboard.press("Alt+k");
  await page.keyboard.type("altgr");
  await page.keyboard.press("Enter");
  await expect(page.locator("#toast")).toHaveText("Ctrl+Alt+C off");
  await quit(page);
  page = await launch(false);
  await expect.poll(visible).toBe(true);
  pressClose();
  await expect.poll(visible).toBe(false);
  pressShortcut();
  await page.waitForTimeout(500);
  expect(visible()).toBe(false);
  await quit(page);
});

test("sets a damaged file aside instead of overwriting it", async () => {
  writeFileSync(join(folder, "cally.json"), "{broken");
  const page = await launch(false);
  await expect(page.locator("#toast")).toContainText("Cally kept a copy");
  await page.keyboard.type("1");
  await quit(page);
  const copy = readdirSync(folder).find((f) => f.startsWith("cally-unreadable"));
  expect(readFileSync(join(folder, copy!), "utf8")).toBe("{broken");
});
