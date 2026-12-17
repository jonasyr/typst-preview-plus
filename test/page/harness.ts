import { spawn, type ChildProcess } from "node:child_process";
import { copyFileSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { buildPage } from "../../src/pageBuilder";
import { pageSettings, type PageSettings } from "../../src/settings";
import type { TextKey } from "../../src/textKeys";

const ROOT = path.resolve(__dirname, "../..");

export const WINDOWS = [
  { width: 630, height: 780 },
  { width: 1600, height: 870 },
] as const;

/**
 * The English texts with Ctrl. A copy of src/texts.ts, which imports `vscode` and so cannot load in Node;
 * change both when a text changes.
 */
const TEXTS: Record<TextKey, string> = {
  page: "Page (the arrow keys turn pages while the whole page is shown)",
  smaller: "Smaller (Ctrl+mouse wheel)",
  larger: "Larger (Ctrl+mouse wheel)",
  size: "Size, 100 % is the print size",
  fitPage: "Page",
  fitWidth: "Width",
  pointer: "Select text and move the page (Z switches)",
  magnifier: "Magnifier: hold the mouse button down on the page (Z switches, Esc ends)",
  view: "View",
};

export interface Options {
  window?: { width: number; height: number };
  /** Script that runs in the page before our bundle, for example to make one module fail. */
  before?: string;
  /** Wait until the pages are drawn. Switch off for a document that does not compile. */
  drawn?: boolean;
}

export interface Preview {
  page: Page;
  /** The copy of the fixture that Tinymist watches; tests may change it. */
  file: string;
  /** Tinymist's page as served, without our parts. */
  original: string;
}

export type OpenPage = (file: string, settings?: Partial<PageSettings>, options?: Options) => Promise<Preview>;

function tinymistBinary(): string {
  const binary = process.env.TINYMIST_BIN;
  if (!binary) throw new Error("Set TINYMIST_BIN to the Tinymist binary (0.15 or newer).");
  return binary;
}

/** Starts Tinymist on free ports and resolves with the port that serves both its page and its data. */
function startTinymist(file: string): { process: ChildProcess; port: Promise<number> } {
  const child = spawn(
    tinymistBinary(),
    [
      "preview", file, "--root", path.dirname(file), "--no-open", "--partial-rendering", "true",
      "--ignore-system-fonts", "--data-plane-host", "127.0.0.1:0", "--control-plane-host", "127.0.0.1:0",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const port = new Promise<number>((resolve, reject) => {
    let log = "";
    const read = (chunk: Buffer) => {
      log += chunk.toString();
      const found = /Static file server listening on: [^\s]*:(\d+)/.exec(log);
      if (found) resolve(Number(found[1]));
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("error", reject);
    child.on("exit", (code) => reject(new Error(`Tinymist ended (${code}) before it served its page:\n${log}`)));
  });
  return { process: child, port };
}

/** Stops exactly the process we started, by its process id. */
async function stop(child: ChildProcess): Promise<void> {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  const ended = new Promise((resolve) => child.once("exit", resolve));
  child.kill();
  await ended;
}

/** The page as the extension builds it; `before` runs ahead of our bundle. */
function withOurParts(html: string, settings: PageSettings, before: string): string {
  const read = (name: string) => readFileSync(path.join(ROOT, "dist", name), "utf8");
  const page = buildPage(html, {
    script: `${before}\n${read("page.js")}`,
    style: read("page.css"),
    data: { settings, texts: TEXTS },
  });
  if (page === null) throw new Error("Tinymist's page lacks an element that Typst Preview Plus needs.");
  return page;
}

async function serve(html: string): Promise<Server> {
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

/** Sends Tinymist's connection to its own port and records what the page sends. */
function redirectSocket(port: number): void {
  const sent: string[] = [];
  const Original = window.WebSocket;
  window.WebSocket = class extends Original {
    constructor(_url: string | URL, protocols?: string | string[]) {
      super(`ws://127.0.0.1:${port}/`, protocols);
    }
    override send(data: Parameters<WebSocket["send"]>[0]): void {
      if (typeof data === "string") sent.push(data);
      super.send(data);
    }
  };
  Object.assign(window, { sentToTinymist: sent });
}

export const test = base.extend<{ openPage: OpenPage }>({
  openPage: async ({ page }, use, testInfo) => {
    const running: ChildProcess[] = [];
    const servers: Server[] = [];
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));

    await use(async (name, settings = {}, options = {}) => {
      const file = testInfo.outputPath(name);
      copyFileSync(path.join(ROOT, "test/fixtures", name), file);
      const tinymist = startTinymist(file);
      running.push(tinymist.process);
      const port = await tinymist.port;

      const original = await (await fetch(`http://127.0.0.1:${port}/`)).text();
      const all = pageSettings((key) => settings[key as keyof PageSettings]);
      const server = await serve(withOurParts(original, all, options.before ?? ""));
      servers.push(server);

      await page.setViewportSize(options.window ?? WINDOWS[0]);
      await page.addInitScript(redirectSocket, port);
      await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
      if (options.drawn ?? true) {
        await expect(page.locator(".typst-page .typst-text").first()).toBeAttached({ timeout: 20_000 });
        await settled(page);
      }
      return { page, file, original };
    });

    await page.close();
    await Promise.all(running.map(stop));
    for (const server of servers) {
      server.closeAllConnections();
      server.close();
    }
    expect(errors, "errors in the page").toEqual([]);
  },
});

export { expect };

/**
 * Waits until the document has neither moved nor been drawn again for `quiet` ms. The default is longer than the
 * longest pause between two reactions: up to 700 ms until Tinymist hears of scrolling, 500 ms until it draws.
 */
export async function settled(page: Page, quiet = 1300): Promise<void> {
  await page.evaluate(async (quiet) => {
    const scroller = document.getElementById("typst-container-main")!;
    const state = () => {
      const m = document.querySelector<SVGSVGElement>("svg.typst-doc")?.getScreenCTM();
      return [m?.a, m?.e, m?.f, scroller.scrollLeft, scroller.scrollTop, scroller.style.transform].join();
    };
    let last = state();
    let redrawn = performance.now();
    const observer = new MutationObserver(() => { redrawn = performance.now(); });
    observer.observe(scroller, { childList: true, subtree: true });
    while (performance.now() - redrawn < quiet) {
      await new Promise(requestAnimationFrame);
      const now = state();
      if (now !== last) redrawn = performance.now();
      last = now;
    }
    observer.disconnect();
  }, quiet);
}

export type Kind = "text" | "link" | "figure" | "blank";
export interface Spot { x: number; y: number; cursor: string }

/** The point next to the middle that shows the wanted thing, away from the edges and the bar. */
export async function find(page: Page, kind: Kind): Promise<Spot> {
  const spot = await page.evaluate((kind) => {
    const EDGE = 130;
    const what = (x: number, y: number): string => {
      const target = document.elementFromPoint(x, y);
      if (!target?.closest("svg.typst-doc")) return "";
      if (target.closest("a, .pseudo-link")) return "link";
      if (target.closest(".typst-text")) return "text";
      return target.closest(".typst-shape") ? "figure" : "blank";
    };
    const middle = (size: number, step: number) =>
      Array.from({ length: Math.floor((size - 2 * EDGE) / step) }, (_, i) => EDGE + i * step)
        .sort((a, b) => Math.abs(a - size / 2) - Math.abs(b - size / 2));
    for (const y of middle(innerHeight, 5)) {
      for (const x of middle(innerWidth, 7)) {
        // The neighbours too, so that rounding never hits something else.
        if ([-2, 0, 2].every((d) => what(x + d, y) === kind && what(x, y + d) === kind)) {
          return { x, y, cursor: getComputedStyle(document.elementFromPoint(x, y)!).cursor };
        }
      }
    }
    return null;
  }, kind);
  if (!spot) throw new Error(`No ${kind} in the window`);
  return spot;
}

/** Scrolls so that the middle of page `number` (from 1) is in the middle of the window. */
export async function showPage(page: Page, number: number): Promise<void> {
  await page.evaluate((number) => {
    const shown = document.querySelectorAll<SVGGElement>("g.typst-page[data-page-width]")[number - 1]!;
    const m = shown.getScreenCTM()!;
    document.getElementById("typst-container-main")!
      .scrollBy(0, m.f + (Number(shown.dataset.pageHeight) / 2) * m.d - innerHeight / 2);
  }, number);
  await settled(page);
}

/** Scrolls something of the wanted kind of `paper.typ` into the middle of the window and points at it. */
export async function reveal(page: Page, kind: Kind): Promise<Spot> {
  await showPage(page, { text: 3, blank: 3, figure: 2, link: 1 }[kind]);
  await page.evaluate((kind) => {
    const scroller = document.getElementById("typst-container-main")!;
    if (kind === "text") return;
    if (kind === "blank") { // the margin of the page
      scroller.scrollLeft = 0;
      return;
    }
    const wanted = kind === "figure" ? ".typst-shape" : ".pseudo-link";
    const box = document.querySelector(`svg.typst-doc ${wanted}`)!.getBoundingClientRect();
    scroller.scrollBy(box.left + box.width / 2 - innerWidth / 2, box.top + box.height / 2 - innerHeight / 2);
  }, kind);
  await settled(page);
  return find(page, kind);
}

/** Wakes the bar and clicks one of its buttons with the mouse. */
export async function clickInBar(page: Page, id: string): Promise<void> {
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.move(width / 2 + 5, height / 2);
  await page.locator(id).click();
}

/** One step of Ctrl+mouse wheel for every call: "in" makes the page larger. */
export async function wheelZoom(page: Page, direction: "in" | "out", steps = 1): Promise<void> {
  await page.keyboard.down("Control");
  for (let i = 0; i < steps; i += 1) await page.mouse.wheel(0, direction === "in" ? -120 : 120);
  await page.keyboard.up("Control");
}

/** Zooms in with the mouse wheel until at least `percent` is shown. */
export async function zoomTo(page: Page, percent: number): Promise<void> {
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  for (let i = 0; i < 30 && (await shownSize(page)) < percent; i += 1) {
    const before = await scale(page);
    await wheelZoom(page, "in");
    await expect.poll(() => scale(page)).toBeGreaterThan(before);
  }
  await settled(page);
}

export const scrollPosition = (page: Page): Promise<{ left: number; top: number }> =>
  page.evaluate(() => {
    const { scrollLeft: left, scrollTop: top } = document.getElementById("typst-container-main")!;
    return { left, top };
  });

export const selectedText = (page: Page): Promise<string> =>
  page.evaluate(() => document.getSelection()?.toString() ?? "");

/** Jumps to the source the page has asked Tinymist for. */
export const jumps = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    (window as unknown as { sentToTinymist: string[] }).sentToTinymist.filter((m) => m.startsWith("src-point")),
  );

/** Px per pt of the page as shown. */
export const scale = (page: Page): Promise<number> =>
  page.evaluate(() => document.querySelector<SVGSVGElement>("svg.typst-doc")!.getScreenCTM()!.a);

/** Size shown in the bar, in percent. */
export const shownSize = async (page: Page): Promise<number> =>
  Number.parseInt((await page.locator("#tpp-zoom").textContent()) ?? "", 10);
