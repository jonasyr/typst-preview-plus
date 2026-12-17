/** Reading mode: the preview alone over the whole window, with VS Code's Zen Mode. */
import * as vscode from "vscode";
import { activeTab, isPreview, pause, previewed, previewFocused } from "./tabs";

interface EditorLayout {
  groups: unknown[];
}

interface Before {
  /** Where the reading started, if that was a text. */
  editor: vscode.TextEditor | undefined;
  layout: EditorLayout;
}

const run = vscode.commands.executeCommand;

let returnTo: Before | null = null; // set while reading
let starting = false;

export const isReading = (): boolean => returnTo !== null;

async function startReading(): Promise<void> {
  // Opening a preview can take seconds. Asked again meanwhile, the second call would end the Zen Mode of the first.
  if (starting) return;
  starting = true;
  try {
    const inPreview = isPreview(activeTab());
    const editor = inPreview ? undefined : vscode.window.activeTextEditor;
    if (!inPreview) {
      if (editor) previewed.add(editor.document.uri.toString());
      await run("typst-preview.preview"); // opens the preview or brings it to the front
      if (!(await previewFocused())) return;
    }
    returnTo = { editor, layout: await run<EditorLayout>("vscode.getEditorLayout") };
    if (vscode.window.tabGroups.all.length > 1) await run("workbench.action.toggleMaximizeEditorGroup");
    await run("workbench.action.toggleZenMode");
    // Zen Mode centres the editors by default, which makes the preview narrow. Undone by the command and not by the
    // setting, which belongs to the user; leaving Zen Mode restores the normal layout either way.
    if (vscode.workspace.getConfiguration("zenMode").get("centerLayout")) {
      await run("workbench.action.toggleCenteredLayout");
    }
  } finally {
    starting = false;
  }
}

const showText = (editor: vscode.TextEditor): Thenable<unknown> =>
  // The file may be gone meanwhile; that must not keep anybody in reading mode.
  vscode.window.showTextDocument(editor.document, editor.viewColumn).then(undefined, () => {});

async function stopReading(): Promise<void> {
  const { editor, layout } = returnTo ?? {};
  returnTo = null;
  // The text first, although it then stands in Zen Mode for a moment: the next steps focus whatever is active, and a
  // preview takes such a focus late, when the text already has it. Typing would go nowhere.
  if (editor) await showText(editor);
  await run("workbench.action.exitZenMode");
  if (layout?.groups.length === vscode.window.tabGroups.all.length) {
    await run("vscode.setEditorLayout", layout); // ends the maximizing and restores the column widths from before
  }
  if (!editor) return;
  // VS Code hears late that the preview had the focus, then takes it for active and may have focused it again. So once
  // more when all is quiet, unless you have moved on to another text or read again.
  await pause(300);
  if (starting || returnTo) return;
  const { activeTextEditor } = vscode.window;
  if (!activeTextEditor || activeTextEditor.document === editor.document) await showText(editor);
}

/** A jump to the source shows a text tab: leave reading mode and stay at that place. */
async function leaveOnJump(): Promise<void> {
  if (!returnTo || !(activeTab()?.input instanceof vscode.TabInputText)) return;
  returnTo = { ...returnTo, editor: vscode.window.activeTextEditor };
  await stopReading();
  // The text area has changed its size: bring the line back into view.
  const editor = vscode.window.activeTextEditor;
  editor?.revealRange(editor.selection, vscode.TextEditorRevealType.InCenter);
}

export function registerReadingMode(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("typstPreviewPlus.read", startReading),
    vscode.commands.registerCommand("typstPreviewPlus.stopReading", stopReading),
    vscode.window.tabGroups.onDidChangeTabs(leaveOnJump),
    vscode.window.tabGroups.onDidChangeTabGroups(leaveOnJump),
  );
}
