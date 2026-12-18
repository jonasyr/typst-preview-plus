import type { Page } from "@playwright/test";
import { expect, find, jumps, reveal, settled, showPage, test, WINDOWS } from "./harness";

async function ctrlClick(page: Page, x: number, y: number): Promise<void> {
  await page.keyboard.down("Control");
  await page.mouse.click(x, y);
  await page.keyboard.up("Control");
}

for (const window of WINDOWS) {
  test(`a contents link only goes to its page, ${window.width} px wide`, async ({ openPage }) => {
    const { page } = await openPage("paper.typ", {}, { window });
    await page.mouse.move(300, 300);
    await expect(page.locator("#tpp-page")).toHaveText(/^1 \//);
    // The entry "Measurements"; its heading is on page 3.
    const findEntry = () => page.evaluate(() => {
      const all = [...document.querySelectorAll(".typst-text")];
      const text = all.find((e) => e.textContent!.includes("Measurements"))!.getBoundingClientRect();
      return { x: text.left + text.width / 2, y: text.top + text.height / 2 };
    });
    let entry = await findEntry();
    await page.mouse.click(entry.x, entry.y);
    await expect(page.locator("#tpp-page")).toHaveText(/^3 \//);
    await settled(page);
    await showPage(page, 1);
    entry = await findEntry();
    await ctrlClick(page, entry.x, entry.y);
    await settled(page);
    expect(await jumps(page)).toEqual([]);
  });

  test(`only Ctrl+click on text jumps to the source, ${window.width} px wide`, async ({ openPage }) => {
    const { page } = await openPage("paper.typ", {}, { window });
    const { x, y } = await reveal(page, "text");
    await page.mouse.click(x, y);
    const mark = page.locator("#tpp-mark");
    await expect(mark).toBeHidden();
    await page.keyboard.down("Control");
    await expect(mark).toBeVisible();
    await page.mouse.click(x, y);
    await page.keyboard.up("Control");
    await expect(mark).toBeHidden();
    await expect.poll(() => jumps(page)).toHaveLength(1);
    await settled(page);
    expect(await jumps(page)).toHaveLength(1);
  });
}

test("a click at the edge of a line aims at its middle", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  const spot = await reveal(page, "text");
  const line = await page.evaluate(({ x, y }) => {
    const box = document.elementFromPoint(x, y)!.closest(".typst-text")!.getBoundingClientRect();
    const sheet = document.querySelectorAll("rect.typst-page-inner")[2]!.getBoundingClientRect();
    const pt = (at: number) => ((at - sheet.top) / sheet.height) * 842;
    return { top: box.top, height: box.height, middle: pt(box.top + box.height / 2), pixel: 842 / sheet.height };
  }, spot);
  for (const y of [line.top + 1, line.top + line.height - 1]) await ctrlClick(page, spot.x, y);
  await expect.poll(() => jumps(page)).toHaveLength(2);
  for (const jump of await jumps(page)) {
    const { page_no, y } = JSON.parse(jump.slice("src-point ".length)) as { page_no: number; y: number };
    expect(page_no).toBe(3);
    expect(Math.abs(y - line.middle)).toBeLessThan(line.pixel); // browsers round the place of a click to whole pixels
  }
});

test("the mark disappears while zooming", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  const { x, y } = await reveal(page, "text");
  await page.mouse.move(x, y);
  await page.keyboard.down("Control");
  await expect(page.locator("#tpp-mark")).toBeVisible();
  await page.mouse.wheel(0, -120);
  await expect
    .poll(() => page.evaluate(() => document.getElementById("typst-container-main")!.style.transform))
    .toContain("scale(");
  await expect(page.locator("#tpp-mark")).toBeHidden({ timeout: 250 }); // before the page is drawn again
  await page.keyboard.up("Control");
});

test("jump: off never jumps", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { jump: "off" });
  const { x, y } = await reveal(page, "text");
  await page.mouse.click(x, y);
  await page.keyboard.down("Control");
  await page.mouse.click(x, y);
  await expect(page.locator("#tpp-mark")).toBeHidden();
  await page.keyboard.up("Control");
  await settled(page);
  expect(await jumps(page)).toEqual([]);
});

test("jump: click jumps on every click on text, but not on links", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", { jump: "click" });
  const link = await find(page, "link");
  await page.mouse.click(link.x, link.y);
  await settled(page);
  expect(await jumps(page)).toEqual([]);
  const { x, y } = await reveal(page, "text");
  await page.mouse.click(x, y);
  await expect.poll(() => jumps(page)).toHaveLength(1);
});

test("a stylesheet whose rules cannot be read does not switch the jump off", async ({ openPage, page: browserPage }) => {
  const problems: string[] = [];
  browserPage.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  // As with a stylesheet from another origin, whose rules the browser does not show to the page.
  const foreign = `{
    const style = document.createElement("style");
    style.textContent = ".foreign { color: red; }";
    document.head.append(style);
    Object.defineProperty(style.sheet, "cssRules", {
      get() { throw new DOMException("Cannot access rules", "SecurityError"); },
    });
  }`;
  const { page } = await openPage("paper.typ", {}, { before: foreign });
  const { x, y } = await reveal(page, "text");
  await page.mouse.click(x, y);
  await settled(page);
  expect(await jumps(page), "a plain click").toEqual([]);
  await ctrlClick(page, x, y);
  await expect.poll(() => jumps(page)).toHaveLength(1);
  // Tinymist's colour under the mouse is gone all the same.
  const hover = await page.evaluate(() => [...document.styleSheets].some((sheet) => {
    try {
      return [...sheet.cssRules].some((rule) => rule instanceof CSSStyleRule && rule.selectorText === ".typst-text:hover");
    } catch {
      return false;
    }
  }));
  expect(hover).toBe(false);
  expect(problems).toEqual([]);
});
