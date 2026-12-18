import type { PageSettings } from "../src/settings";
import type { TextKey } from "../src/textKeys";
import { startBar } from "./bar";
import { startFocus } from "./focus";
import { startJump } from "./jump";
import { startMagnifier } from "./magnifier";
import { findPage, type Tinymist } from "./tinymist";
import { startTools } from "./tools";
import { startZoom } from "./zoom";

declare global {
  interface Window {
    /** Set by the extension in front of this script. */
    typstPreviewPlus: { settings: PageSettings; texts: Record<TextKey, string> };
  }
}

/**
 * Starts one module. If it fails, it is switched off and removes its elements, listeners and observers; the
 * document and the other modules stay as they are.
 */
function start<T>(name: string, run: (signal: AbortSignal) => T): T | undefined {
  const off = new AbortController();
  try {
    return run(off.signal);
  } catch (error) {
    off.abort();
    console.error(`Typst Preview Plus: ${name} is switched off.`, error);
    return undefined;
  }
}

function startAll(page: Tinymist): void {
  const { settings, texts } = window.typstPreviewPlus;
  page.scroller.classList.add("tpp-scroller"); // for our style

  const zoom = start("zoom", (signal) => startZoom(page, settings, signal));
  const bar =
    settings.bar === "off" ? undefined : start("bar", (signal) => startBar(page, settings, texts, zoom, signal));
  const magnifier = settings.magnifier
    ? start("magnifier", (signal) => startMagnifier(page, settings, signal))
    : undefined;
  if (magnifier) start("tools", (signal) => startTools(magnifier, bar, texts, signal));
  start("jump", (signal) => startJump(page, settings, zoom, signal));
  start("focus", startFocus);
}

const page = findPage();
if (page) startAll(page);
