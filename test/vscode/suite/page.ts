import assert from "node:assert/strict";
import { messages, openPreview, openText, pause, previewTabs, suite, hasBar } from "./harness";

export const run = suite([
  ["nothing opens by itself with the default settings", async () => {
    await openText("paper.typ");
    await pause(3000); // nothing to wait for: it must not happen
    assert.equal(previewTabs().length, 0);
  }],
  ["Tinymist accepts our page and it shows the bar", async () => {
    await openText("paper.typ");
    const preview = await openPreview();
    assert.ok(await hasBar(preview));
    await preview.frame.waitForSelector("#tpp-bar:not([hidden])", { state: "attached" });
    assert.match(await preview.frame.locator("#tpp-page").innerText(), /^1 \/ \d$/);
    assert.deepEqual(await messages(), []);
  }],
]);
