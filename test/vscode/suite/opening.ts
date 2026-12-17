import assert from "node:assert/strict";
import * as vscode from "vscode";
import { activeTab, openText, pause, previewTabs, run as command, suite, typingReaches, visiblePreview, waitFor } from "./harness";

const configure = (values: Record<string, unknown>) =>
  Promise.all(Object.entries(values).map(([key, value]) =>
    vscode.workspace.getConfiguration("typstPreviewPlus").update(key, value, vscode.ConfigurationTarget.Global)));

const labels = () => previewTabs().map((tab) => tab.label);

/** The preview has come and VS Code has had the time to move the focus once more. */
async function opened(name: string): Promise<void> {
  await visiblePreview();
  assert.equal(labels().length, 1);
  assert.ok(labels()[0]!.startsWith(name), labels()[0]);
  await waitFor("the focus in the text", () => activeTab()?.label === name);
  await pause(1500);
  assert.equal(activeTab()?.label, name);
}

const closePreviews = async () => {
  await vscode.window.tabGroups.close(previewTabs());
  await waitFor("closed previews", () => !previewTabs().length);
};

export const run = suite([
  ["automatic opening leaves the focus in the text", async () => {
    await configure({ openAutomatically: "all" });
    const { document } = await openText("paper.typ");
    await opened("paper.typ");
    assert.ok(await typingReaches(document));
  }],
  ["a closed preview stays away until the file is opened again", async () => {
    await openText("paper.typ");
    await opened("paper.typ");
    await closePreviews();
    await openText("notes.md");
    await openText("paper.typ");
    await pause(3000); // nothing to wait for: it must not happen
    assert.deepEqual(labels(), []);

    await command("workbench.action.closeAllEditors");
    await waitFor("the closed document", () => !vscode.workspace.textDocuments.some((doc) => doc.languageId === "typst"));
    await openText("paper.typ");
    await opened("paper.typ");
  }],
  ["with a pattern only the fitting file opens its preview", async () => {
    await configure({
      openAutomatically: "pattern",
      "openPattern.files": ["sizes.typ", "tides.typ"],
      "openPattern.firstLine": "// Invented",
    });
    await openText("paper.typ"); // another name
    await openText("tides.typ"); // another first line
    await pause(3000);
    assert.deepEqual(labels(), []);
    await openText("sizes.typ");
    await opened("sizes.typ");
  }],
]);
