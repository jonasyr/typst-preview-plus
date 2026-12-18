import assert from "node:assert/strict";
import * as vscode from "vscode";
import {
  activeTab, fileUri, messages, normalShown, openText, pause, previewTabs, readingShown, run as command, suite, typingReaches,
  visiblePreview, waitFor, workbench,
} from "./harness";

const configure = (values: Record<string, unknown>) =>
  Promise.all(Object.entries(values).map(([key, value]) =>
    vscode.workspace.getConfiguration("typstPreviewPlus").update(key, value, vscode.ConfigurationTarget.Global)));

const setPreviewer = (value: string | undefined) =>
  vscode.workspace.getConfiguration("tinymist").update("previewer", value, vscode.ConfigurationTarget.Global);

const labels = () => previewTabs().map((tab) => tab.label);

/** Reading mode stays as it is while the automatic opening looks after the focus, with one preview only. */
async function readingOnce(): Promise<void> {
  await readingShown();
  await pause(2500); // the automatic opening watches the focus for 2 s
  await readingShown();
  assert.equal(previewTabs().length, 1);
  await workbench.keyboard.press("Escape");
  await normalShown();
}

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
  ["Shift+F11 directly after opening the file reads once", async () => {
    await configure({ openAutomatically: "all" });
    await openText("paper.typ");
    await workbench.keyboard.press("Shift+F11");
    await readingOnce();
  }],
  ["Shift+F11 just after the automatic preview has appeared reads once", async () => {
    await configure({ openAutomatically: "all" });
    await openText("paper.typ");
    await visiblePreview();
    await waitFor("the focus in the text", () => activeTab()?.label === "paper.typ");
    await pause(500);
    await workbench.keyboard.press("Shift+F11");
    await readingOnce();
  }],
  ["two files opened at once: the focus stays in the second", async () => {
    await configure({ openAutomatically: "all" });
    const options = { preview: true, viewColumn: vscode.ViewColumn.One };
    await command("vscode.open", fileUri("paper.typ"), options);
    await command("vscode.open", fileUri("sizes.typ"), options);
    await pause(5000);
    assert.equal(activeTab()?.label, "sizes.typ");
    assert.equal(vscode.window.activeTextEditor?.document.uri.toString(), fileUri("sizes.typ").toString());
  }],
  ["a diff with a Typst file opens no preview and stays a diff", async () => {
    await configure({ openAutomatically: "all" });
    await command("vscode.diff", fileUri("sizes.typ"), fileUri("paper.typ"), "sizes ↔ paper");
    await waitFor("the diff", () => activeTab()?.input instanceof vscode.TabInputTextDiff);
    await pause(3000); // nothing to wait for: it must not happen
    assert.deepEqual(labels(), []);
    assert.ok(activeTab()?.input instanceof vscode.TabInputTextDiff, activeTab()?.label);
  }],
  ["a preview that failed to start is tried again when you come back to the file", async () => {
    await configure({ openAutomatically: "all" });
    await setPreviewer("nobody.missing-previewer");
    try {
      await openText("paper.typ");
      await waitFor("Tinymist's error", async () => (await messages()).some((text) => text.includes("nobody.missing-previewer")));
      await pause(11_000); // longer than the wait for the preview
      assert.deepEqual(labels(), []);
    } finally {
      await setPreviewer(undefined);
    }
    await command("notifications.clearAll");
    await openText("notes.md");
    await openText("paper.typ");
    await opened("paper.typ");
  }],
  ["going to another text while the preview opens: the keys reach that text", async () => {
    await configure({ openAutomatically: "all" });
    await openText("paper.typ");
    await visiblePreview();
    await waitFor("the focus in the text", () => activeTab()?.label === "paper.typ");
    // Within the 2 s in which the opening watches the focus, to notes.md in a third column (the preview is in the
    // second). When the preview takes the focus once more after its content has loaded, it goes back to notes.md.
    // Not provoked: a preview focused by the test instead would end that watch, if the preview had already taken the
    // focus itself.
    await command("vscode.open", fileUri("notes.md"), { preview: false, viewColumn: vscode.ViewColumn.Three });
    await pause(2500);
    assert.equal(activeTab()?.label, "notes.md");
    const notes = vscode.workspace.textDocuments.find((doc) => doc.uri.toString() === fileUri("notes.md").toString())!;
    assert.ok(await typingReaches(notes));
  }],
  ["reading asked for while a failing preview opens gives up soon", async () => {
    await configure({ openAutomatically: "all" });
    await setPreviewer("nobody.missing-previewer");
    try {
      await openText("paper.typ");
      const asked = Date.now();
      await command("typstPreviewPlus.read");
      const seconds = (Date.now() - asked) / 1000;
      assert.ok(seconds < 6, `reading waited ${seconds} s`);
      await normalShown();
    } finally {
      await setPreviewer(undefined);
    }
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
