import type { Page } from "@playwright/test";
import { expect, jumps, reveal, scale, shownSize, test, wheelZoom } from "./harness";

// Reading this value throws, which makes exactly the module that needs it fail while it starts.
const breakValue = (object: string, key: string) =>
  `Object.defineProperty(${object}, ${JSON.stringify(key)}, { get() { throw new Error("broken on purpose"); } });`;

const works = {
  async zoom(page: Page): Promise<void> {
    const before = await scale(page);
    await page.mouse.move(300, 300);
    await wheelZoom(page, "in", 2);
    await expect.poll(() => page.evaluate(() =>
      document.getElementById("typst-container-main")!.style.transform)).toContain("scale(");
    await expect.poll(() => scale(page)).toBeGreaterThan(before * 1.2);
  },
  async bar(page: Page): Promise<void> {
    await page.mouse.move(310, 310);
    await page.mouse.move(300, 300);
    await expect(page.locator("#tpp-bar")).toHaveCSS("opacity", "1");
    expect(await shownSize(page)).toBeGreaterThan(0);
  },
  async magnifier(page: Page): Promise<void> {
    await page.keyboard.press("z");
    const { x, y } = await reveal(page, "text");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(page.locator("#tpp-lens")).toBeVisible();
    await page.mouse.up();
    await page.keyboard.press("z");
  },
  async jump(page: Page): Promise<void> {
    const { x, y } = await reveal(page, "text");
    const before = (await jumps(page)).length;
    await page.mouse.click(x, y);
    await page.keyboard.down("Control");
    await page.mouse.click(x, y);
    await page.keyboard.up("Control");
    await expect.poll(() => jumps(page)).toHaveLength(before + 1);
  },
};

const SETTINGS = "window.typstPreviewPlus.settings";
const TEXTS = "window.typstPreviewPlus.texts";
for (const [module, before, left] of [
  ["zoom", breakValue(SETTINGS, "fit"), ["bar", "magnifier", "jump"]],
  ["bar", breakValue(TEXTS, "view"), ["zoom", "magnifier", "jump"]],
  ["magnifier", breakValue(SETTINGS, "magnifierZoom"), ["zoom", "bar", "jump"]],
  ["tools", breakValue(TEXTS, "pointer"), ["zoom", "bar", "jump"]],
  ["jump", breakValue(SETTINGS, "jump"), ["zoom", "bar", "magnifier"]],
] as const) {
  test(`if ${module} fails, the document and the rest work`, async ({ openPage, page }) => {
    const reports: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" && message.text().includes("Typst Preview Plus")) reports.push(message.text());
    });
    await openPage("paper.typ", {}, { before });
    expect(reports).toHaveLength(1);
    expect(reports[0]).toContain(module);
    await expect(page.locator(".typst-page .typst-text").first()).toBeVisible();
    for (const name of left) await works[name](page);
  });
}

// Fails right after the module has added an element, when its listeners and observers are in place.
for (const [module, id, left] of [
  ["bar", "tpp-bar", ["zoom", "magnifier", "jump"]],
  ["magnifier", "tpp-lens", ["zoom", "bar", "jump"]],
  ["tools", "tpp-magnifier", ["zoom", "bar", "jump"]],
  ["jump", "tpp-mark", ["zoom", "bar", "magnifier"]],
] as const) {
  test(`if ${module} fails late, nothing of it stays`, async ({ openPage, page }) => {
    await openPage("paper.typ", {}, {
      before: `{
        const active = [];
        const { observe, disconnect } = MutationObserver.prototype;
        MutationObserver.prototype.observe = function (...args) { active.push(this); return observe.apply(this, args); };
        MutationObserver.prototype.disconnect = function () {
          if (active.includes(this)) active.splice(active.indexOf(this), 1);
          return disconnect.call(this);
        };
        for (const name of ["append", "prepend"]) {
          const add = Element.prototype[name];
          Element.prototype[name] = function (...nodes) {
            add.apply(this, nodes);
            if (!nodes.some((node) => node.id === ${JSON.stringify(id)})) return;
            const last = active.at(-1);
            window.ownObserverStays = () => active.includes(last);
            throw new Error("broken on purpose");
          };
        }
      }`,
    });
    await expect(page.locator(`#${id}`)).toHaveCount(0);
    if (module === "tools") {
      await expect(page.locator("#tpp-pointer")).toHaveCount(0);
      await expect(page.locator("#tpp-bar > :last-child")).toHaveId("tpp-fit-width");
    }
    if (module === "bar" || module === "magnifier") { // the others have no observer
      expect(await page.evaluate(() =>
        (window as unknown as { ownObserverStays(): boolean }).ownObserverStays())).toBe(false);
    }
    if (module === "jump") { // Tinymist's own behaviour is back: every click jumps
      const { x, y } = await reveal(page, "text");
      await page.mouse.click(x, y);
      await expect.poll(() => jumps(page)).toHaveLength(1);
    }
    for (const name of left) await works[name](page);
  });
}

test("a page without the elements we need stays as Tinymist made it", async ({ openPage }) => {
  // Only our script misses the element; Tinymist starts later and finds it.
  const { page } = await openPage("paper.typ", {}, {
    before: `{
      const find = document.getElementById.bind(document);
      document.getElementById = (id) => (id === "typst-app" ? null : find(id));
      window.addEventListener("DOMContentLoaded", () => { document.getElementById = find; });
    }`,
  });
  await expect(page.locator("[id^=tpp-]")).toHaveCount(0);
  await expect(page.locator(".typst-page .typst-text").first()).toBeVisible();
});
