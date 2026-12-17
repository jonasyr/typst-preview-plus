import assert from "node:assert/strict";
import { hasBar, messages, normalShown, openText, readingShown, suite, workbench } from "./harness";

export const run = suite([
  ["with another previewer reading mode works, without our bar and without a message", async () => {
    await openText("paper.typ");
    await workbench.keyboard.press("Shift+F11");
    assert.equal(await hasBar(await readingShown()), false);
    await workbench.keyboard.press("Escape");
    await normalShown();
    assert.deepEqual(await messages(), []);
  }],
]);
