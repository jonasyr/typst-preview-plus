import assert from "node:assert/strict";
import { hasBar, openPreview, openText, suite } from "./harness";

export const run = suite([
  ["a document in a folder with umlauts, a space and an ampersand opens with our page", async () => {
    await openText("Über uns & Test/paper.typ");
    assert.equal(await hasBar(await openPreview()), true);
  }],
]);
