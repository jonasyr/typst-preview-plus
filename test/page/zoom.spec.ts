import type { Page } from "@playwright/test";
import { ZOOM_STEPS } from "../../page/tinymist";
import { clickInBar, expect, scale, settled, showPage, shownSize, test, wheelZoom, WINDOWS, zoomTo } from "./harness";

interface Point { x: number; y: number }

/** The place in the document under a point of the window. */
const placeAt = (page: Page, at: Point): Promise<Point> =>
  page.evaluate(({ x, y }) => {
    const m = document.querySelector<SVGSVGElement>("svg.typst-doc")!.getScreenCTM()!;
    const { x: px, y: py } = new DOMPoint(x, y).matrixTransform(m.inverse());
    return { x: px, y: py };
  }, at);

/** How far, in px, the place has moved away from the point. */
const moved = (page: Page, place: Point, at: Point): Promise<number> =>
  page.evaluate(({ place, at }) => {
    const m = document.querySelector<SVGSVGElement>("svg.typst-doc")!.getScreenCTM()!;
    const now = new DOMPoint(place.x, place.y).matrixTransform(m);
    return Math.hypot(now.x - at.x, now.y - at.y);
  }, { place, at });

const transform = (page: Page) =>
  page.evaluate(() => document.getElementById("typst-container-main")!.style.transform);

async function expectSpotKept(page: Page, at: Point, direction: "in" | "out"): Promise<void> {
  await page.mouse.move(at.x, at.y);
  const place = await placeAt(page, at);
  const size = await shownSize(page);
  await wheelZoom(page, direction, 4);
  await expect.poll(() => shownSize(page)).not.toBe(size);
  expect(await transform(page), "only scaled while zooming").toContain("scale(");
  expect(await moved(page, place, at), "live").toBeLessThan(2);
  await page.waitForTimeout(1500); // Tinymist restores its own position up to 600 ms after drawing
  expect(await transform(page), "drawn sharply afterwards").toBe("");
  expect(await moved(page, place, at), "1.5 s later").toBeLessThan(2);
}

for (const window of WINDOWS) {
  test(`Ctrl+wheel keeps the spot under the mouse, ${window.width} px wide`, async ({ openPage }) => {
    const { page } = await openPage("paper.typ", {}, { window });
    await showPage(page, 3);
    // A page narrower than the window stays in its middle, so there the spot can only be kept vertically.
    const narrow = window.width === 1600;
    await expectSpotKept(page, { x: narrow ? 800 : 420, y: 300 }, "in");
    if (narrow) await zoomTo(page, 214);
    await expectSpotKept(page, { x: 250, y: 500 }, "in");
    await expectSpotKept(page, { x: 400, y: 350 }, "out");
  });
}

for (const [from, to] of [[630, 1600], [1600, 630], [1600, 700]] as const) {
  test(`the size chosen stays when the window goes from ${from} to ${to} px`, async ({ openPage }) => {
    const height = 800;
    const { page } = await openPage("paper.typ", {}, { window: { width: from, height } });
    await showPage(page, 3);
    await zoomTo(page, 150);
    const at = { x: Math.min(from, to) / 2, y: height / 2 };
    const size = await scale(page);
    const place = await placeAt(page, at);

    await page.setViewportSize({ width: to, height });
    await settled(page);
    expect((await scale(page)) / size).toBeCloseTo(1, 2);
    expect(Math.abs((await placeAt(page, at)).y - place.y), "same place").toBeLessThan(2);
    // Both edges of the page can be reached, and there is a scrollbar if that needs scrolling.
    const edges = await page.evaluate(() => {
      const scroller = document.getElementById("typst-container-main")!;
      const sheet = () => document.querySelector("svg.typst-doc")!.getBoundingClientRect();
      scroller.scrollLeft = 0;
      const left = sheet().left - scroller.getBoundingClientRect().left;
      scroller.scrollLeft = 1e6;
      const right = scroller.getBoundingClientRect().right - sheet().right;
      return { left, right, bar: getComputedStyle(scroller).scrollbarWidth, scrolls: scroller.scrollLeft > 0 };
    });
    expect(edges.left).toBeGreaterThan(-2);
    expect(edges.right).toBeGreaterThan(-2);
    expect(edges.scrolls).toBe(to < from);
    if (edges.scrolls) expect(edges.bar).not.toBe("none");
  });
}

test("scrolling right after zooming is not undone", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", {}, { window: WINDOWS[1] });
  await showPage(page, 3);
  const at = { x: 800, y: 400 };
  const place = await placeAt(page, at);
  const fitted = await scale(page);
  await page.mouse.move(at.x, at.y);
  await wheelZoom(page, "in", 3);
  // Drawn at its new size, not only scaled, and in its place.
  await expect.poll(async () => (await transform(page)) === "" && (await scale(page)) > fitted * 1.3).toBe(true);
  await expect.poll(() => moved(page, place, at)).toBeLessThan(2);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => moved(page, place, at)).toBeCloseTo(300, -1);
  await settled(page);
  expect(await moved(page, place, at)).toBeCloseTo(300, -1);
});

test("zooming redraws the page once, after the last step", async ({ openPage }) => {
  const { page } = await openPage("paper.typ");
  await showPage(page, 2);
  await page.evaluate(() => {
    const widths: string[] = [];
    Object.assign(window, { drawnWidths: widths });
    new MutationObserver(() => {
      const width = document.querySelector("svg.typst-doc")!.getAttribute("data-applied-width")!;
      if (widths.at(-1) !== width) widths.push(width);
    }).observe(document.querySelector("svg.typst-doc")!, { attributes: true, childList: true });
  });
  await page.mouse.move(315, 390);
  await wheelZoom(page, "in", 5);
  await settled(page);
  const widths = await page.evaluate(() => (window as unknown as { drawnWidths: string[] }).drawnWidths);
  expect(widths).toHaveLength(1);
});

test("the buttons change the size and fit the page again", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", {}, { window: WINDOWS[1] });
  const fitted = await shownSize(page);
  await clickInBar(page, "#tpp-larger");
  await expect.poll(() => shownSize(page)).toBeGreaterThan(fitted);
  await settled(page);
  await expect(page.locator("#tpp-fit-page")).toHaveAttribute("aria-pressed", "false");
  await clickInBar(page, "#tpp-smaller");
  await expect.poll(() => shownSize(page)).toBe(fitted);
  await settled(page);

  await zoomTo(page, 214);
  await clickInBar(page, "#tpp-fit-width");
  await settled(page);
  await expect(page.locator("#tpp-fit-width")).toHaveAttribute("aria-pressed", "true");
  expect(await shownSize(page)).toBe(201); // 1600 px for 596 pt

  await clickInBar(page, "#tpp-fit-page");
  await settled(page);
  await expect(page.locator("#tpp-fit-page")).toHaveAttribute("aria-pressed", "true");
  expect(await shownSize(page)).toBe(fitted);
});

test("the zoom steps are those of Tinymist", async ({ openPage }) => {
  const { original } = await openPage("paper.typ");
  const tables = [...original.matchAll(/\bfactors\s*=\s*\[([\d.,\s]+)\]/g)].map((m) => m[1]!.split(",").map(Number));
  expect(tables.length).toBeGreaterThan(0);
  for (const table of tables) expect(table).toEqual(ZOOM_STEPS);
});

test("Cmd+wheel zooms like Ctrl+wheel", async ({ openPage }) => {
  const { page } = await openPage("paper.typ", {}, { window: WINDOWS[1] });
  const fitted = await shownSize(page);
  await page.mouse.move(800, 400);
  await page.keyboard.down("Meta");
  await page.mouse.wheel(0, -120);
  await page.keyboard.up("Meta");
  await expect.poll(() => shownSize(page)).toBeGreaterThan(fitted);
  await settled(page);
  await expect(page.locator("#tpp-fit-page")).toHaveAttribute("aria-pressed", "false");
});

for (const key of ["Control+Equal", "Control+Minus"]) {
  test(`after Tinymist's zoom key ${key} the buttons still fit the page`, async ({ openPage }) => {
    const { page } = await openPage("paper.typ", {}, { window: WINDOWS[1] });
    const fitted = await shownSize(page);
    await page.mouse.click(800, 400); // the focus in the page
    await page.keyboard.press(key);
    await expect.poll(() => shownSize(page)).not.toBe(fitted);
    await settled(page);
    await expect(page.locator("#tpp-fit-page")).toHaveAttribute("aria-pressed", "false");

    await clickInBar(page, "#tpp-fit-width");
    await settled(page);
    await expect(page.locator("#tpp-fit-width")).toHaveAttribute("aria-pressed", "true");
    expect(await shownSize(page)).toBe(201); // 1600 px for 596 pt
    const width = await page.evaluate(() => document.querySelector("svg.typst-doc")!.getBoundingClientRect().width);
    expect(width).toBeCloseTo(1600, -1);

    await clickInBar(page, "#tpp-fit-page");
    await settled(page);
    expect(await shownSize(page)).toBe(fitted);
  });
}

test("without pages Ctrl+wheel and Ctrl+= are left to Tinymist", async ({ openPage }) => {
  const { page } = await openPage("broken.typ", {}, { drawn: false });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { sentToTinymist: string[] }).sentToTinymist.length))
    .toBeGreaterThan(0); // connected
  await page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(window, { heardByTinymist: heard });
    // Where Tinymist listens for its zoom.
    document.body.addEventListener("wheel", (e) => { if (e.ctrlKey) heard.push("wheel"); });
    document.body.addEventListener("keydown", (e) => { if (e.ctrlKey) heard.push(e.key); });
  });
  await page.mouse.click(300, 300);
  await wheelZoom(page, "in");
  await page.keyboard.press("Control+Equal");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { heardByTinymist: string[] }).heardByTinymist))
    .toEqual(["Control", "wheel", "Control", "="]);
});

for (const fit of ["auto", "width"] as const) {
  test(`Tinymist's "Reset Zoom" message goes back to the fit setting "${fit}"`, async ({ openPage }) => {
    const { page } = await openPage("paper.typ", { fit }, { window: WINDOWS[1] });
    const fitted = await shownSize(page);
    const button = fit === "width" ? "#tpp-fit-width" : "#tpp-fit-page";
    await zoomTo(page, fitted + 50);
    await expect(page.locator(button)).toHaveAttribute("aria-pressed", "false");

    // Sent by Tinymist's command typst-preview.resetZoom (Ctrl+0 / Cmd+0).
    await page.evaluate(() => window.postMessage({ type: "resetZoom" }, "*"));
    await settled(page);
    await expect(page.locator(button)).toHaveAttribute("aria-pressed", "true");
    expect(await shownSize(page)).toBe(fitted);
  });
}
