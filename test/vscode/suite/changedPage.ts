import assert from "node:assert/strict";
import { hasBar, messages, openPreview, openText, suite, waitFor } from "./harness";

export const run = suite([
  ["with a Tinymist page that lacks our ids the preview still opens, without the bar and with a message", async () => {
    await openText("paper.typ");
    const preview = await openPreview();
    const ids = await preview.frame.evaluate(() =>
      ["typst-app", "typst-new"].filter((id) => document.getElementById(id)));
    assert.deepEqual(ids, ["typst-new"], "the page is the changed one");
    assert.equal(await hasBar(preview), false);
    const shown = await waitFor("a message", async () => {
      const all = await messages();
      return all.length > 0 && all;
    });
    assert.equal(shown.length, 1);
    assert.match(shown[0]!, /works, but without the additions of Typst Preview Plus: Tinymist has changed its preview page/);
  }],
]);
