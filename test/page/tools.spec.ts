import { readFileSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { clickInBar, expect, jumps, reveal, scrollPosition, selectedText, settled, shownSize, test, WINDOWS, zoomTo } from "./harness";

const lens = (page: Page) => page.locator("#tpp-lens");
const pressed = (page: Page, id: string) => page.locator(id).getAttribute("aria-pressed");

async function expectTool(page: Page, tool: "pointer" | "magnifier"): Promise<void> {
  await expect.poll(() => pressed(page, "#tpp-magnifier")).toBe(String(tool === "magnifier"));
  expect(await pressed(page, "#tpp-pointer")).toBe(String(tool === "pointer"));
}

/** What the lens shows: copies without an original, and how much larger than the page it is. */
const lensState = (page: Page) =>
  page.evaluate(() => {
    const lens = document.getElementById("tpp-lens")!;
    const uses = [...lens.querySelectorAll("use")];
    const view = lens.querySelector("svg")!.viewBox.baseVal;
    const scale = document.querySelector<SVGSVGElement>("svg.typst-doc")!.getScreenCTM()!.a;
    return {
      copies: uses.length,
      dangling: uses.filter((use) => !document.querySelector(use.getAttribute("href")!)).length,
      factor: lens.clientWidth / view.width / scale,
    };
  });

for (const window of WINDOWS) {
  for (const size of ["fitted", "214 %"] as const) {
    test(`pointer tool, ${window.width} px wide, ${size}`, async ({ openPage }) => {
      const { page } = await openPage("paper.typ", {}, { window });
      if (size !== "fitted") {
        await zoomTo(page, 214);
        expect(await shownSize(page)).toBeGreaterThanOrEqual(214);
      }

      const text = await reveal(page, "text");
      expect(text.cursor).toBe("text");
      const before = await scrollPosition(page);
      await page.mouse.move(text.x, text.y);
      await page.mouse.down();
      await page.mouse.move(text.x + 90, text.y, { steps: 6 });
      expect((await selectedText(page)).length).toBeGreaterThan(0);
      await page.mouse.up();
      expect(await scrollPosition(page)).toEqual(before);

      expect((await reveal(page, "link")).cursor).toBe("pointer");

      for (const kind of ["figure", "blank"] as const) {
        const spot = await reveal(page, kind);
        expect(spot.cursor, kind).toBe("grab");
        const from = await scrollPosition(page);
        await page.mouse.move(spot.x, spot.y);
        await page.mouse.down();
        await page.mouse.move(spot.x - 40, spot.y - 70, { steps: 8 });
        await page.mouse.up();
        const to = await scrollPosition(page);
        expect(Math.abs(to.top - from.top - 70), `${kind}: dragged down`).toBeLessThanOrEqual(1);
        const sideways = size === "fitted" ? 0 : 40;
        expect(Math.abs(to.left - from.left - sideways), `${kind}: dragged sideways`).toBeLessThanOrEqual(1);
      }
      expect(await jumps(page)).toEqual([]);
    });

    test(`magnifier tool, ${window.width} px wide, ${size}`, async ({ openPage }) => {
      const { page } = await openPage("paper.typ", {}, { window });
      if (size !== "fitted") await zoomTo(page, 214);
      await clickInBar(page, "#tpp-magnifier");
      await expectTool(page, "magnifier");

      for (const kind of ["text", "figure", "blank"] as const) {
        const spot = await reveal(page, kind);
        expect(spot.cursor, kind).toBe("zoom-in");
        const before = await scrollPosition(page);
        await page.mouse.move(spot.x, spot.y);
        await page.mouse.down();
        expect(await lens(page).isVisible(), `${kind}: open at once`).toBe(true);
        const state = await lensState(page);
        expect(state.copies).toBeGreaterThan(0);
        expect(state.dangling).toBe(0);
        expect(state.factor).toBeCloseTo(2.5, 1);
        await page.mouse.move(spot.x - 40, spot.y - 60, { steps: 5 });
        expect(await lens(page).isVisible()).toBe(true);
        await page.mouse.up();
        expect(await lens(page).isVisible(), `${kind}: closed at once`).toBe(false);
        expect(await scrollPosition(page)).toEqual(before);
        expect(await selectedText(page)).toBe("");
      }
      expect(await jumps(page)).toEqual([]);
    });
  }
}

test("Z switches the tools and Esc only leaves the magnifier", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  // Stands for VS Code, which ends the reading mode with Esc.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seenKeys: seen });
    window.addEventListener("keydown", (e) => seen.push(e.key));
  });
  const seenKeys = () => page.evaluate(() => (window as unknown as { seenKeys: string[] }).seenKeys);

  await expectTool(page, "pointer");
  await page.keyboard.press("z");
  await expectTool(page, "magnifier");
  await page.keyboard.press("z");
  await expectTool(page, "pointer");
  await page.keyboard.press("z");
  await page.keyboard.press("Escape");
  await expectTool(page, "pointer");
  expect(await seenKeys()).toEqual([]);

  await page.keyboard.press("Escape");
  await expectTool(page, "pointer");
  expect(await seenKeys()).toEqual(["Escape"]);
});

test("the button of the pointer switches back", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  await clickInBar(page, "#tpp-magnifier");
  await expectTool(page, "magnifier");
  await clickInBar(page, "#tpp-pointer");
  await expectTool(page, "pointer");
  expect((await reveal(page, "text")).cursor).toBe("text");
});

test("the bar stays while the magnifier is on", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  await page.mouse.move(300, 300);
  await page.keyboard.press("z");
  await page.waitForTimeout(2600); // longer than the bar stays after a movement
  await expect(page.locator("#tpp-bar")).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await expect(page.locator("#tpp-bar")).toHaveCSS("opacity", "0");
});

test("an open lens follows when Tinymist draws the pages again", async ({ openPage }) => {
  const { page, file } = await openPage("paper.typ");
  await page.keyboard.press("z");
  const spot = await reveal(page, "text");
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  expect(await lensState(page)).toMatchObject({ dangling: 0 });

  // Marks the drawn pages, so that the test knows that they were replaced.
  const markPages = () =>
    page.evaluate(() => document.querySelectorAll("svg.typst-doc > *").forEach((e) => e.classList.add("old")));
  const replaced = () =>
    page.evaluate(() => document.querySelectorAll("svg.typst-doc > :not(.old)").length);

  await markPages();
  await page.setViewportSize({ width: 800, height: 780 });
  await expect.poll(replaced).toBeGreaterThan(0);
  await settled(page);
  let state = await lensState(page);
  expect(state.copies).toBeGreaterThan(0);
  expect(state.dangling, "after a resize").toBe(0);
  expect(state.factor).toBeCloseTo(2.5, 1);

  await markPages();
  writeFileSync(file, readFileSync(file, "utf8").replace("= Measurements", "= Measurements again"));
  await expect.poll(replaced).toBeGreaterThan(0);
  await settled(page);
  state = await lensState(page);
  expect(state.copies).toBeGreaterThan(0);
  expect(state.dangling, "after an edit").toBe(0);
  await page.mouse.up();
  await expect(lens(page)).toBeHidden();
});
