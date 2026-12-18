import assert from "node:assert/strict";
import * as vscode from "vscode";
import {
  activeTab, fileUri, hasBar, normalShown, openPreview, openText, pause, previewTabs, readingShown, run as command, suite,
  typingReaches, visiblePreview, visiblePreviews, waitFor, workbench, type Preview,
} from "./harness";
import { isPreview } from "../../../src/tabs";

interface Layout { groups: { size: number }[] }
const layout = () => command<Layout>("vscode.getEditorLayout");
const windowWidth = () => workbench.evaluate(() => innerWidth);

/** The columns with the window width and the widths around them, to compare with the layout after reading. */
interface Before extends Layout { window: number; parts: string }
const layoutBefore = async (): Promise<Before> => ({ ...(await layout()), window: await windowWidth(), parts: await partWidths() });

/** The widths around the editors, so that a layout that differs says what took the space. */
async function partWidths(): Promise<string> {
  const width = async (selector: string) => {
    const part = workbench.locator(selector).first();
    return (await part.isVisible()) ? Math.round((await part.boundingBox())?.width ?? 0) : 0;
  };
  const window = await windowWidth();
  const parts = await Promise.all([".part.activitybar", ".part.sidebar", ".part.auxiliarybar", ".part.editor"].map(width));
  return `window ${window}, activity bar ${parts[0]}, side bar ${parts[1]}, secondary side bar ${parts[2]}, editors ${parts[3]}`;
}

/** Which document a preview shows: the first page of paper.typ is A4, the one of sizes.typ a small card. */
const documentOf = async ({ frame }: Preview): Promise<string> => {
  const width = await frame.evaluate(() => Number(document.querySelector<SVGGElement>("g.typst-page")!.dataset.pageWidth));
  return width > 400 ? "paper.typ" : "sizes.typ";
};

/** The text gets the focus back as the last thing, and nothing takes it away again. */
async function focusInText(name: string): Promise<void> {
  await waitFor(`the focus in ${name}`, () => activeTab()?.label === name);
  await pause(500);
  assert.equal(activeTab()?.label, name);
  assert.ok(await typingReaches(vscode.window.activeTextEditor!.document));
}

/**
 * The columns are as before. A window that changed its size meanwhile changes only the last column: without a window
 * manager, as on CI servers, leaving the full screen of Zen Mode keeps the window at the width of the screen.
 */
async function sameLayout(before: Before): Promise<void> {
  await waitFor("the layout from before", async () => {
    const now = await layout();
    const expected = before.groups.map(({ size }) => size);
    expected[expected.length - 1]! += (await windowWidth()) - before.window;
    const same = now.groups.length === expected.length && now.groups.every(({ size }, i) => Math.abs(size - expected[i]!) <= 2);
    if (!same) {
      throw new Error(`${now.groups.map(({ size }) => size)} instead of ${expected} (now ${await partWidths()}; before ${before.parts})`);
    }
    return true;
  }, 5000);
}

/** The text in the first column, its preview in the second, with widths that are not the default. */
async function textAndPreview(name: string): Promise<Before> {
  await openText(name);
  await openPreview();
  await command("vscode.setEditorLayout", { orientation: 0, groups: [{ size: 0.35 }, { size: 0.65 }] });
  const set = await layoutBefore();
  assert.ok(set.groups[0]!.size < set.groups[1]!.size * 0.7, "the columns differ");
  await pause(500); // VS Code 1.97 loses the focus of a click into a preview that has only just appeared
  return set;
}

const press = (key: string) => workbench.keyboard.press(key);
const textsShown = () => workbench.locator(".monaco-editor .view-lines:visible").count();
const focusText = () => command("workbench.action.focusFirstEditorGroup");

/**
 * Clicks into a preview, as the user does. Not with a command: the one that focuses an editor group sometimes stops at
 * the outer frame of a webview, and then no key arrives anywhere.
 */
async function focusPreview(name = ""): Promise<void> {
  for (const preview of await visiblePreviews()) {
    if (name && (await documentOf(preview)) !== name) continue;
    // Beside the text, where Tinymist drags the page; within the preview also when it is low, as in a small window.
    const { height } = (await preview.webview.boundingBox())!;
    await preview.webview.click({ position: { x: 20, y: Math.min(300, height / 2) } });
    await waitFor("the focus in the preview", async () =>
      isPreview(activeTab()) && activeTab()!.label.startsWith(name) && preview.frame.evaluate(() => document.hasFocus()));
    return;
  }
  throw new Error(`no visible preview ${name}`);
}

async function setCenterLayout(value: boolean | undefined): Promise<void> {
  await vscode.workspace.getConfiguration("zenMode").update("centerLayout", value, vscode.ConfigurationTarget.Global);
}

async function readFromText(): Promise<void> {
  const before = await textAndPreview("paper.typ");
  await focusText();
  await press("Shift+F11");
  await readingShown();
  await press("Escape");
  await normalShown();
  await sameLayout(before);
  await focusInText("paper.typ");
}

async function readOneColumn(): Promise<void> {
  await openText("paper.typ");
  await openPreview();
  await command("workbench.action.closeEditorsInOtherGroups"); // only the preview is left
  await waitFor("one column", () => vscode.window.tabGroups.all.length === 1);
  await press("Shift+F11");
  await readingShown();
  await press("Escape");
  await normalShown();
}

export const run = suite([
  ["from the text and back with Esc, over the full width with the default Zen Mode", readFromText],
  ["from the preview and back with Shift+F11; the focus stays in the preview", async () => {
    const before = await textAndPreview("paper.typ");
    await focusPreview();
    await press("Shift+F11");
    assert.ok(await hasBar(await readingShown()));
    await press("Shift+F11");
    await normalShown();
    await sameLayout(before);
    assert.ok(activeTab()?.input instanceof vscode.TabInputWebview);
  }],
  ["from the text when no preview is open yet; the focus returns to the text every time", async () => {
    // Several times: VS Code and the preview tell each other about the focus in no fixed order.
    for (let i = 0; i < 4; i += 1) {
      await openText("paper.typ");
      await press("Shift+F11");
      await readingShown();
      await press("Escape");
      await normalShown();
      await focusInText("paper.typ");
      assert.equal((await visiblePreviews()).length, 1, "the preview stays open beside the text");
      await command("workbench.action.closeAllEditors");
    }
  }],
  ["Esc goes from the magnifier to the pointer first, then out of reading mode", async () => {
    await textAndPreview("paper.typ");
    await focusPreview();
    await press("Shift+F11");
    const { frame } = await readingShown();
    const magnifier = (on: boolean) => frame.waitForSelector(`#tpp-magnifier[aria-pressed=${on}]`, { state: "attached" });
    await press("z");
    await magnifier(true);
    await press("Escape");
    await magnifier(false);
    await pause(500); // nothing to wait for: it must not end
    await readingShown();
    await press("Escape");
    await normalShown();
  }],
  ["full width with one column", readOneColumn],
  ["full width with zenMode.centerLayout off, two columns and one", async () => {
    await setCenterLayout(false);
    try {
      await readFromText();
      await command("workbench.action.closeAllEditors");
      await readOneColumn();
    } finally {
      await setCenterLayout(undefined);
    }
  }],
  ["asking twice while the preview is still opening starts reading once", async () => {
    await openText("paper.typ");
    await Promise.all([command("typstPreviewPlus.read"), command("typstPreviewPlus.read")]);
    await readingShown();
    await press("Escape");
    await normalShown();
  }],
  ["Ctrl+click leaves reading mode at the right line", async () => {
    await textAndPreview("tides.typ");
    await focusPreview();
    await press("Shift+F11");
    const preview = await readingShown();
    const entry = preview.frame.locator(".typst-text", { hasText: /^Entry number 120 of/ }).first();
    for (let i = 0; i < 20 && !(await entry.count()); i += 1) {
      await press("PageDown");
      await pause(1000); // Tinymist draws a page only once it is in view
    }
    await entry.scrollIntoViewIfNeeded();
    await pause(1500); // Tinymist draws again after scrolling
    const box = (await entry.boundingBox())!;
    await workbench.keyboard.down("ControlOrMeta"); // Cmd on macOS, where Ctrl+click is the right click
    await workbench.mouse.move(box.x + box.width / 3 + 3, box.y + box.height / 2);
    await workbench.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
    await workbench.mouse.down();
    await workbench.mouse.up();
    await workbench.keyboard.up("ControlOrMeta");
    await waitFor("the text", () => activeTab()?.label === "tides.typ");
    await normalShown();
    const editor = vscode.window.activeTextEditor!;
    await waitFor("the line in view", () =>
      editor.selection.active.line === 240 && editor.visibleRanges.some((range) => range.contains(editor.selection.active)));
    assert.match(editor.document.lineAt(editor.selection.active).text, /^Entry number 120 /);
    assert.equal(vscode.window.tabGroups.all.length, 2);
    await visiblePreview();
    assert.ok(await typingReaches(editor.document));
  }],
  ["with two previews the focused one is shown", async () => {
    for (const name of ["paper.typ", "sizes.typ"]) {
      await openText(name);
      await command("typst-preview.preview");
      await waitFor(`the preview of ${name}`, () => previewTabs().some((tab) => tab.label.startsWith(name) && tab.isActive));
    }
    // Beside each other: text, paper, sizes.
    await command("workbench.action.focusSecondEditorGroup");
    await waitFor("the preview of sizes.typ", () => activeTab()?.label.startsWith("sizes.typ"));
    await command("workbench.action.moveEditorToRightGroup");
    await waitFor("two visible previews", async () => (await visiblePreviews()).length === 2);
    const before = await layoutBefore();
    for (const name of ["paper.typ", "sizes.typ"]) {
      await focusPreview(name);
      await press("Shift+F11");
      assert.equal(await documentOf(await readingShown()), name);
      await press("Escape");
      await normalShown();
      await sameLayout(before);
    }
  }],
  ["three columns with the right one split: Esc from reading restores them and shows the text", async () => {
    await openText("paper.typ");
    await openPreview();
    await command("vscode.setEditorLayout", {
      orientation: 0, groups: [{ size: 0.35 }, { size: 0.65, groups: [{ size: 0.5 }, { size: 0.5 }] }],
    });
    await waitFor("three groups", () => vscode.window.tabGroups.all.length === 3);
    const before = await layoutBefore();
    await pause(500);
    await focusPreview();
    await press("Shift+F11");
    await readingShown();
    await press("Escape");
    await normalShown();
    await sameLayout(before);
    await waitFor("the text in view", async () => (await textsShown()) >= 1, 5000);
    assert.equal(vscode.window.tabGroups.all.length, 3);
  }],
  ["a preview maximized before reading is shown over the full width", async () => {
    await textAndPreview("paper.typ");
    await focusPreview();
    await command("workbench.action.toggleMaximizeEditorGroup");
    await waitFor("the maximized preview", async () => (await textsShown()) === 0, 5000);
    await press("Shift+F11");
    await readingShown();
    await press("Escape");
    await normalShown();
    // Both columns again. Their widths are the ones VS Code reports for the maximized preview, not those from before.
    await waitFor("the text in view", async () => (await textsShown()) === 1, 5000);
    await visiblePreview();
  }],
  ["Zen Mode left with VS Code's own command, then reading again", async () => {
    const before = await textAndPreview("paper.typ");
    await focusPreview();
    await press("Shift+F11");
    await readingShown();
    await command("workbench.action.toggleZenMode");
    await normalShown();
    await pause(500); // a click right after the layout has changed may not focus the preview
    await focusPreview();
    await press("Shift+F11");
    await readingShown();
    await press("Escape");
    await normalShown();
    await sameLayout(before);
  }],
  ["reading from a diff returns to the diff", async () => {
    await command("vscode.diff", fileUri("sizes.typ"), fileUri("paper.typ"), "sizes ↔ paper");
    await waitFor("the diff", () => activeTab()?.input instanceof vscode.TabInputTextDiff);
    await pause(500);
    await press("Shift+F11");
    await readingShown();
    await press("Escape");
    await normalShown();
    await pause(1000);
    assert.ok(activeTab()?.input instanceof vscode.TabInputTextDiff, activeTab()?.label);
  }],
  ["stopping while reading is still starting ends in the normal window", async () => {
    await openText("paper.typ");
    await Promise.all([command("typstPreviewPlus.read"), pause(100).then(() => command("typstPreviewPlus.stopReading"))]);
    await normalShown();
    await pause(1000);
    await normalShown();
  }],
  ["closing the only tab while reading leaves Zen Mode", async () => {
    await openText("paper.typ");
    await openPreview();
    await command("workbench.action.closeEditorsInOtherGroups");
    await waitFor("one column", () => vscode.window.tabGroups.all.length === 1);
    await press("Shift+F11");
    await readingShown();
    await command("workbench.action.closeActiveEditor");
    await waitFor("no tabs", () => vscode.window.tabGroups.all.every((group) => !group.tabs.length));
    await normalShown();
  }],
]);
