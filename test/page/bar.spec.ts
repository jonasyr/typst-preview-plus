import { readFileSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, reveal, scale, settled, showPage, shownSize, test, wheelZoom, WINDOWS } from "./harness";

const bar = (page: Page) => page.locator("#tpp-bar");
const number = (page: Page) => page.locator("#tpp-page");

for (const window of WINDOWS) {
  test(`the number is that of the page in the middle, ${window.width} px wide`, async ({ openPage }) => {
    const { page } = await openPage("sizes.typ", {}, { window });
    // Page 2 is too close to the start to get into the middle.
    for (const n of [1, 3, 4, 5, 6, 7, 8, 3]) {
      await showPage(page, n);
      await expect(number(page)).toHaveText(`${n} / 8`);
    }
  });

  test(`the arrow keys turn one page of any size, ${window.width} px wide`, async ({ openPage }) => {
    const { page } = await openPage("sizes.typ", { fit: "page" }, { window });
    const inWindow = (n: number) =>
      page.evaluate((n) => {
        const box = document.querySelectorAll("rect.typst-page-inner")[n - 1]!.getBoundingClientRect();
        return box.top >= -2 && box.bottom <= innerHeight + 2 && box.left >= -2 && box.right <= innerWidth + 2;
      }, n);
    const turn = async (key: string, n: number) => {
      await page.keyboard.press(key);
      await expect(number(page)).toHaveText(`${n} / 8`);
      await settled(page);
      await expect(number(page)).toHaveText(`${n} / 8`);
      expect(await inWindow(n), `page ${n} is shown as a whole`).toBe(true);
    };
    await expect(number(page)).toHaveText("1 / 8");
    for (const n of [2, 3, 4, 5, 6, 7, 8, 8]) await turn("ArrowRight", n);
    for (const n of [7, 6, 5, 4, 3, 2, 1, 1]) await turn("ArrowLeft", n);
    await turn("PageDown", 2);
    await turn("PageUp", 1);
  });
}

test("a document that does not compile shows no bar until it is corrected", async ({ openPage }) => {
  const { page, file } = await openPage("broken.typ", { bar: "always" }, { drawn: false });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { sentToTinymist: string[] }).sentToTinymist.length))
    .toBeGreaterThan(0); // connected
  await page.mouse.move(300, 300);
  await page.mouse.move(310, 310);
  await settled(page);
  await expect(bar(page)).toBeHidden();
  await page.keyboard.press("Tab");
  await expect(bar(page)).toBeHidden();

  writeFileSync(file, readFileSync(file, "utf8").replace("#this-name-does-not-exist", "Corrected."));
  await expect(number(page)).toHaveText("1 / 1");
  await expect(bar(page)).toBeVisible();
  await expect(bar(page)).toHaveCSS("opacity", "1");
});

test("bar: onMovement shows the bar for a moment", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  await page.mouse.move(300, 300);
  await expect(bar(page)).toHaveCSS("opacity", "1");
  await expect(bar(page)).toHaveCSS("opacity", "0");
  await page.mouse.move(300, 320);
  await expect(bar(page)).toHaveCSS("opacity", "1");
});

test("bar: always keeps the bar", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { bar: "always" });
  await page.waitForTimeout(2600);
  await expect(bar(page)).toHaveCSS("opacity", "1");
});

test("bar: off shows no bar, zoom and magnifier still work", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { bar: "off" });
  await page.mouse.move(300, 300);
  await page.mouse.move(310, 310);
  await settled(page);
  await expect(bar(page)).toHaveCount(0);
  const before = await scale(page);
  await wheelZoom(page, "in", 2);
  await expect.poll(() => scale(page)).toBeGreaterThan(before * 1.2);
  await settled(page);
  await page.keyboard.press("z");
  expect((await reveal(page, "text")).cursor).toBe("zoom-in");
});

test("magnifier: false leaves only the pointer", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { magnifier: false });
  await page.keyboard.press("z");
  await expect(page.locator("#tpp-bar")).toHaveCount(1);
  for (const id of ["#tpp-pointer", "#tpp-magnifier", "#tpp-lens"]) await expect(page.locator(id)).toHaveCount(0);
  expect((await reveal(page, "text")).cursor).toBe("text");
});

test("magnifierZoom sets the magnification", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { magnifierZoom: 5 });
  await page.keyboard.press("z");
  const { x, y } = await reveal(page, "text");
  await page.mouse.move(x, y);
  await page.mouse.down();
  const factor = await page.evaluate(() => {
    const lens = document.getElementById("tpp-lens")!;
    const scale = document.querySelector<SVGSVGElement>("svg.typst-doc")!.getScreenCTM()!.a;
    return lens.clientWidth / lens.querySelector("svg")!.viewBox.baseVal.width / scale;
  });
  expect(factor).toBeCloseTo(5, 1);
  await page.mouse.up();
});

test("fit sets the size at the start", async ({ openPage }) => {
  // 630 px for 596 pt are 79 %; 870 px for 842 pt are 77 %, 780 px are 69 %, 1600 px are 201 %.
  for (const [fit, window, size] of [
    ["auto", WINDOWS[0], 79], ["page", WINDOWS[0], 69], ["auto", WINDOWS[1], 77], ["width", WINDOWS[1], 201],
  ] as const) {
    const { page } = await openPage("paper.typ", { fit }, { window });
    expect(await shownSize(page), `${fit}, ${window.width} px`).toBeCloseTo(size, -0.3);
  }
});

test("the bar can be used with the keyboard", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  await page.keyboard.press("Tab");
  await expect(page.locator("#tpp-bar button").first()).toBeFocused();
  await expect(bar(page)).toHaveCSS("opacity", "1");
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe("solid");

  const magnifier = page.locator("#tpp-magnifier");
  await magnifier.focus();
  await page.keyboard.press("Enter");
  await expect(magnifier).toHaveAttribute("aria-pressed", "true");
  await expect(magnifier).toBeFocused();
  for (const button of await page.locator("#tpp-bar button").all()) {
    expect((await button.getAttribute("aria-label")) ?? (await button.textContent())).toBeTruthy();
  }
});

test("a click on the page takes the focus out of the bar", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  await page.keyboard.press("Tab");
  await expect(page.locator("#tpp-smaller")).toBeFocused();
  const { x, y } = await reveal(page, "blank");
  await page.mouse.click(x, y);
  await expect(page.locator("#tpp-smaller")).not.toBeFocused();
  await expect(bar(page)).toHaveCSS("opacity", "0");
});

test("the arrow keys do not turn the page while a button has the focus", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { fit: "page", bar: "always" });
  await expect(bar(page)).toHaveAttribute("role", "group");
  await page.locator("#tpp-larger").focus();
  await page.keyboard.press("ArrowRight");
  await settled(page);
  await expect(number(page)).toHaveText("1 / 4");
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("ArrowRight");
  await expect(number(page)).toHaveText("2 / 4");
});

test("the hidden bar does no work and is right when it appears", async ({ openPage }) => {
  const { page, file } = await openPage("paper.typ", {}, {
    before: `{
      window.work = { lists: 0, places: 0 };
      const query = Element.prototype.querySelectorAll;
      Element.prototype.querySelectorAll = function (selector) {
        if (selector.startsWith("g.typst-page")) window.work.lists += 1;
        return query.call(this, selector);
      };
      const matrix = SVGGraphicsElement.prototype.getScreenCTM;
      SVGGraphicsElement.prototype.getScreenCTM = function () {
        if (this.matches("g.typst-page")) window.work.places += 1;
        return matrix.call(this);
      };
    }`,
  });
  const work = (change: string) =>
    page.evaluate((change) => {
      const { work } = window as unknown as { work: { lists: number; places: number } };
      if (change === "reset") Object.assign(work, { lists: 0, places: 0 });
      return { ...work };
    }, change);

  // Scrolling without a redraw asks for the list of pages at most once.
  await work("reset");
  await page.evaluate(async () => {
    for (let i = 0; i < 10; i += 1) {
      document.getElementById("typst-container-main")!.scrollBy(0, 10);
      await new Promise(requestAnimationFrame);
    }
  });
  expect((await work("read")).lists).toBeLessThanOrEqual(1);

  await settled(page);
  await expect(bar(page)).toHaveCSS("opacity", "0");
  await work("reset");
  writeFileSync(file, `${readFileSync(file, "utf8")}\n#pagebreak()\nOne more page.\n`);
  await expect(page.locator("g.typst-page[data-page-width]")).toHaveCount(5);
  await settled(page);
  expect((await work("read")).places).toBe(0);
  const shown = await page.evaluate(() => {
    window.dispatchEvent(new MouseEvent("mousemove"));
    return document.getElementById("tpp-page")!.textContent;
  });
  expect(shown).toBe("1 / 5");
});

test("the bar fits into a narrow window", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { bar: "always" }, { window: { width: 320, height: 780 } });
  const box = (await bar(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

test("the bar respects reduced motion", async ({ openPage, page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPage("paper.typ");
  await expect(bar(page)).toHaveCSS("transition-duration", "0s");
});
