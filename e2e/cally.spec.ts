import { type Page, expect, test } from "@playwright/test";

const line = (page: Page, n: number) => page.locator(".cm-line").nth(n);
const answer = (page: Page, n: number) => line(page, n).locator(".answer");
const same = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s")}$`);

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  page.on("pageerror", (error) => { throw error; });
  await page.goto("/");
  await expect(page.locator("#guide")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#guide")).toBeHidden();
});

/** Types without ever holding Shift. */
async function fresh(page: Page) {
  await page.keyboard.press("Alt+n");
  await expect(page.locator(".cm-placeholder")).toBeVisible();
}

test("the first launch shows a finished example that can be cleared", async ({ page }) => {
  await expect(page.locator(".tab.active")).toContainText("Welcome to Cally");
  await expect(page.locator(".answer").first()).toHaveText("25");
  await expect(page.locator(".message")).toHaveCount(0);
  await page.keyboard.press("Alt+x");
  await expect(page.locator(".cm-placeholder")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".answer").first()).toHaveText("25");
});

test("the guide opens once, needs no mouse, and can be opened again", async ({ page }) => {
  const guide = page.locator("#guide");
  await page.reload();
  await expect(page.locator(".answer").first()).toBeVisible();
  await expect(guide).toBeHidden();

  await page.keyboard.press("Alt+k");
  await page.keyboard.type("guide");
  await page.keyboard.press("Enter");
  await expect(guide.locator("h2")).toHaveText("Welcome to Cally");
  await expect(guide.locator("output")).toHaveText([same("16.3"), same("110"), same("20 m/s")]);
  // Shortcuts wait until the guide is closed.
  await page.keyboard.press("Alt+n");
  await expect(page.locator(".tab")).toHaveCount(1);

  await page.keyboard.press("Enter");
  await guide.getByLabel("Use these keys").focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await guide.getByLabel("Paper").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("html")).toHaveAttribute("data-look", "precision");
  await page.keyboard.press("Enter");
  await expect(guide).toContainText("Alt");
  await page.keyboard.press("Enter");
  await expect(guide).toBeHidden();

  await fresh(page);
  await page.keyboard.type("5'");
  await expect(line(page, 0)).toContainText("5'");
});

test("the two target sums need no Shift", async ({ page }) => {
  await fresh(page);
  await page.keyboard.type("[3,5=4,25]x[12-7,6]/2");
  await expect(line(page, 0)).toContainText("(3,5+4,25)×(12−7,6)÷2");
  await expect(answer(page, 0)).toHaveText("17.05");
  await page.keyboard.press("Enter");
  await page.keyboard.type("3'=4'");
  await expect(answer(page, 1)).toHaveText("25");
  await page.keyboard.press("Enter");
  await page.keyboard.type("\\[3'=4'");
  await expect(line(page, 2).locator(".ghost")).toHaveText(")");
  await expect(answer(page, 2)).toHaveText("5");
});

test("one undo brings back the typed key, and one setting turns replacements off", async ({ page }) => {
  await fresh(page);
  await page.keyboard.type("5'");
  await expect(line(page, 0)).toContainText("5²");
  await page.keyboard.press("Control+z");
  await expect(line(page, 0)).toContainText("5'");
  await page.keyboard.press("Alt+t");
  await page.keyboard.type("=x[");
  await expect(line(page, 0)).toContainText("5'=x[");
});

test("x at the start of a line multiplies the answer above, and can still begin a name", async ({ page }) => {
  await fresh(page);
  await page.keyboard.type("10");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x2");
  await expect(answer(page, 1)).toHaveText("20");
  await page.keyboard.press("Enter");
  await expect(line(page, 1)).toContainText("×2");
  await page.keyboard.type("x2.5-1");
  await expect(line(page, 2)).toContainText("×2.5−1");
  await expect(answer(page, 2)).toHaveText("49");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x[1=1");
  await expect(line(page, 3)).toContainText("×(1+1");
  await expect(answer(page, 3)).toHaveText("98");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x 2");
  await expect(line(page, 4)).toContainText("× 2");
  await page.keyboard.press("Control+z");
  await expect(line(page, 4)).toContainText("x 2");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x2 = 5=1");
  await expect(line(page, 5)).toContainText("x2 = 5+1");
  await expect(answer(page, 5)).toHaveText("6");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x2x3");
  await expect(answer(page, 6)).toHaveText("18");
});

test("answers update as you type and as earlier lines change", async ({ page }) => {
  await fresh(page);
  await page.keyboard.type("2+3*4");
  await expect(answer(page, 0)).toHaveText("14");
  await page.keyboard.press("Enter");
  await page.keyboard.type("+6");
  await expect(answer(page, 1)).toHaveText("20");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await page.keyboard.type("0");
  await expect(answer(page, 0)).toHaveText("122");
  await expect(answer(page, 1)).toHaveText("128");
});

test("the cursor stays at the end of the text", async ({ page }) => {
  const gap = async () => {
    const cursor = (await page.locator(".cm-cursor-primary").boundingBox())!;
    const text = (await line(page, 0).locator("[class^=tok-]").last().boundingBox())!;
    return Math.abs(cursor.x - (text.x + text.width));
  };
  for (const text of ["100=10%", "2x[3=4"]) {
    await fresh(page);
    await page.keyboard.type(text);
    await expect.poll(gap).toBeLessThan(4);
    await page.reload();
    await expect(page.locator(".cm-cursor-primary")).toBeAttached();
    await expect.poll(gap).toBeLessThan(4);
    await page.keyboard.press("Home");
    await page.keyboard.press("End");
    await expect.poll(gap).toBeLessThan(4);
  }
});

test("unfinished input stays quiet", async ({ page }) => {
  await fresh(page);
  await page.keyboard.type("12*(3+");
  await page.waitForTimeout(1100);
  await expect(page.locator(".result")).toHaveCount(0);
  await expect(line(page, 0).locator(".ghost")).toHaveText(")");
});

test("everything is back after a reload, and closed pages can be reopened", async ({ page }) => {
  await fresh(page);
  await page.keyboard.type("5 km + 300 m");
  await page.reload();
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(answer(page, 0)).toHaveText(same("5.3 km"));
  await page.keyboard.press("Alt+w");
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.reload();
  await page.keyboard.press("Alt+r");
  await expect(answer(page, 0)).toHaveText(same("5.3 km"));
  await page.keyboard.press("Alt+1");
  await expect(page.locator(".tab.active")).toContainText("Welcome");
  await page.keyboard.press("Alt+.");
  await expect(page.locator(".tab.active")).toContainText("5 km");
  await page.keyboard.press("Alt+,");
  await expect(page.locator(".tab.active")).toContainText("Welcome");
});

test("a result is copied as a plain number, by shortcut or click", async ({ page }) => {
  await fresh(page);
  await page.keyboard.type("1234567,5 m");
  await page.keyboard.press("Alt+c");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("1234567.5");
  await page.keyboard.press("Alt+m");
  await expect(answer(page, 0)).toHaveText(same("1 234 567,5 m"));
  await answer(page, 0).click();
  await expect(page.locator("#toast")).toHaveText("Copied 1234567,5");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("1234567,5");
});

test("sqrt leads to √, and Enter still starts a new line", async ({ page }) => {
  await fresh(page);
  for (const word of ["sq", "root", "sqrt"]) {
    await page.keyboard.type(word);
    await expect(page.locator(".cm-tooltip-autocomplete li").first()).toContainText("√");
    await page.keyboard.press("Enter");
    await expect(page.locator(".cm-line").last()).toHaveText("");
  }
  await expect(line(page, 0)).toHaveText("sq");
  await page.keyboard.type("sqrt");
  await expect(page.locator(".cm-tooltip-autocomplete li").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.type("16");
  await expect(line(page, 3)).toContainText("√16");
  await expect(answer(page, 3)).toHaveText("4");
});

test("the feature list is searchable and types what is chosen", async ({ page }) => {
  await fresh(page);
  await page.keyboard.press("Alt+k");
  await page.keyboard.type("square root");
  await expect(page.locator("#feature-rows .row").first()).toContainText("√");
  await page.keyboard.press("Enter");
  await expect(page.locator("#features")).toBeHidden();
  await page.keyboard.type("81");
  await expect(answer(page, 0)).toHaveText("9");
  await page.keyboard.press("Alt+k");
  await page.keyboard.press("Escape");
  await page.keyboard.type("=1");
  await expect(answer(page, 0)).toHaveText("10");
});

test("the list says which key types a symbol, following the setting", async ({ page }) => {
  const plus = page.locator("#feature-rows .row").first().locator(".press");
  await page.keyboard.press("Alt+k");
  await expect(plus.locator("kbd")).toHaveText(["="]);
  await page.keyboard.press("Alt+t");
  await page.keyboard.press("Alt+k");
  await expect(plus.locator("kbd")).toHaveText(["Shift", "="]);
});

test("all looks switch from the keyboard, and Precision lights up the sources", async ({ page }) => {
  const look = () => page.evaluate(() => document.documentElement.dataset.look);
  expect(await look()).toBe("paper");
  await page.keyboard.press("Alt+l");
  expect(await look()).toBe("precision");
  await fresh(page);
  await page.keyboard.type("a = 2\nb = 3\na*b");
  await expect(page.locator(".is-source")).toHaveCount(2);
  await page.keyboard.press("Alt+l");
  expect(await look()).toBe("terminal");
  await expect(answer(page, 2)).toHaveText("6");
  await page.keyboard.press("Alt+l");
  expect(await look()).toBe("paper");
});

test("two windows never overwrite each other", async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto("/");
  await fresh(page);
  await page.keyboard.type("111+1");
  await expect(other.locator(".tab")).toHaveCount(2);
  await other.bringToFront();
  await fresh(other);
  await other.keyboard.type("222+2");
  await page.reload();
  await expect(page.locator(".tab")).toHaveCount(3);
});

test("nothing is fetched from the internet", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => { if (!/^(http:\/\/localhost|data:|ws:\/\/localhost)/.test(r.url())) outside.push(r.url()); });
  await page.reload();
  await page.keyboard.press("Alt+l");
  await page.waitForTimeout(300);
  expect(outside).toEqual([]);
});
