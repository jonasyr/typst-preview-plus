import assert from "node:assert/strict";
import type { Frame } from "@playwright/test";
import { messages, openText, pause, run as execute, suite, waitFor, workbench } from "./harness";

/**
 * The frame of Tinymist's preview page, with or without our parts. With the HTML target its document is not drawn
 * as pages, not even in Tinymist's own page, so this looks for the page and not for a drawn document.
 */
const previewFrame = (): Promise<Frame> =>
  waitFor("the preview page", async () => {
    for (const frame of workbench.frames()) {
      if (frame === workbench.mainFrame()) continue;
      const found = await frame.evaluate(() => document.getElementById("typst-app") !== null).catch(() => false);
      if (found) return frame;
    }
    return null;
  });

export const run = suite([
  ["with the HTML target Tinymist keeps its own page: without our parts and without an error", async () => {
    await openText("paper.typ");
    await execute("typst-preview.preview");
    const frame = await previewFrame();
    await pause(2000); // our script would have run by now
    assert.equal(await frame.evaluate(() => "typstPreviewPlus" in window), false, "our page, which knows only the paged target");
    assert.equal(await frame.evaluate(() => document.getElementById("tpp-bar")), null);
    // Tinymist may say that it falls back to its own page; nothing may fail, and we have nothing to say.
    for (const message of await messages()) assert.doesNotMatch(message, /Typst Preview Plus|error|failed/i);
  }],
]);
