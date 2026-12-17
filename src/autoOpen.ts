/** Opens the preview together with a document, once per opened document. The focus stays in the text. */
import path from "node:path";
import * as vscode from "vscode";
import { isReading } from "./readingMode";
import { openSettings, SECTION } from "./settings";
import { shouldOpen } from "./shouldOpen";
import { activeTab, isPreview, pause, previewed, previewFocused } from "./tabs";

function isWanted(doc: vscode.TextDocument): boolean {
  const configuration = vscode.workspace.getConfiguration(SECTION);
  return (
    doc.uri.scheme === "file" &&
    shouldOpen(
      { fileName: doc.fileName, firstLine: doc.lineAt(0).text },
      openSettings((key) => configuration.get(key)),
    )
  );
}

/** Tinymist restores its previews after a window reload; the tab shows only the file name. */
function hasPreviewTab(doc: vscode.TextDocument): boolean {
  return vscode.window.tabGroups.all
    .flatMap((group) => group.tabs)
    .some((tab) => isPreview(tab) && tab.label.startsWith(path.basename(doc.fileName)));
}

async function openPreview(editor: vscode.TextEditor | undefined): Promise<void> {
  if (!editor || !isWanted(editor.document)) return;
  const key = editor.document.uri.toString();
  if (previewed.has(key)) return;
  previewed.add(key);
  try {
    await vscode.commands.executeCommand("typst-preview.preview");
    if (!(await previewFocused())) return;
    // The preview has taken the focus; give it back, unless reading mode has started. It takes it once more when its
    // content has loaded, usually within half a second, so look again for a while. Only once: after that it was you.
    const giveBack = () => vscode.window.showTextDocument(editor.document, editor.viewColumn);
    if (isReading()) return;
    await giveBack();
    for (let i = 0; i < 20; i += 1) {
      await pause(100);
      if (isReading()) return;
      if (isPreview(activeTab())) {
        await giveBack();
        return;
      }
    }
  } catch (error) {
    previewed.delete(key);
    console.error("Typst Preview Plus: the preview could not be opened.", error);
  }
}

export function registerAutoOpen(context: vscode.ExtensionContext): void {
  const active = vscode.window.activeTextEditor;
  if (active && hasPreviewTab(active.document)) previewed.add(active.document.uri.toString());
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(openPreview),
    vscode.workspace.onDidCloseTextDocument((doc) => previewed.delete(doc.uri.toString())),
  );
  // Not awaited: Tinymist waits for our activation before it can show a preview.
  void openPreview(active);
}
