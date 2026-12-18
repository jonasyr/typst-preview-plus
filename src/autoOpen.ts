/** Opens the preview together with a document, once per opened document. The focus stays in the text. */
import * as vscode from "vscode";
import { isReading } from "./readingMode";
import { openSettings, SECTION } from "./settings";
import { shouldOpen } from "./shouldOpen";
import { activeTab, asOpening, hasPreviewTab, isPreview, pause, previewed, startPreview } from "./tabs";

/** Counts the openings: a newer one ends the care of an older one for the focus. */
let openings = 0;
/** The column of the text you were in last: the focus goes back there, which need not be the opened file. */
let lastColumn: vscode.ViewColumn | undefined;

const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth"];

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

/**
 * Whether the document stands in a text tab of its own, not in a diff, which giving the focus back would replace by the
 * plain text. VS Code reports the tab a little later than the editor.
 */
async function inTextTab(doc: vscode.TextDocument): Promise<boolean> {
  const uri = doc.uri.toString();
  for (let i = 0; i < 20; i += 1) {
    const input = activeTab()?.input;
    if (input instanceof vscode.TabInputText && input.uri.toString() === uri) return true;
    if (input instanceof vscode.TabInputTextDiff && [input.original, input.modified].some((side) => side.toString() === uri)) {
      return false;
    }
    await pause(50);
  }
  return false;
}

/**
 * Gives the focus back to the text in the column of the editor, to the one shown there now. Not by showing the
 * document of the editor: VS Code reports the change of the editor late, and a newer file that you have opened in the
 * same single-click tab meanwhile would be replaced.
 */
async function focusText(column: vscode.ViewColumn | undefined): Promise<void> {
  const group = vscode.window.tabGroups.all.find((candidate) => candidate.viewColumn === column);
  const ordinal = column && ORDINALS[column - 1];
  if (!ordinal || !(group?.activeTab?.input instanceof vscode.TabInputText)) return;
  await vscode.commands.executeCommand(`workbench.action.focus${ordinal}EditorGroup`);
}

async function openPreview(editor: vscode.TextEditor | undefined): Promise<void> {
  if (!editor) return;
  lastColumn = editor.viewColumn;
  const key = editor.document.uri.toString();
  if (!isWanted(editor.document) || previewed.has(key)) return;
  previewed.add(key); // at once: VS Code may report the same document twice in a row
  const opening = (openings += 1);
  // Give the focus back, unless reading mode has started or another file is opening. Back to the text you were in
  // last: if you have gone to another text meanwhile (one that opens no preview), the keys belong there.
  const mine = () => !isReading() && opening === openings;
  const giveBack = () => focusText(lastColumn);
  try {
    const started = await asOpening(async () => {
      if (!(await inTextTab(editor.document)) || !mine()) {
        if (!isReading()) previewed.delete(key); // reading mode starts the preview itself
        return false;
      }
      if (!(await startPreview(editor.document)) || !mine()) return false;
      await giveBack(); // the preview has taken the focus
      return true;
    });
    if (!started) return;
    // It takes it once more when its content has loaded, usually within half a second, so look again for a while.
    // Only once: after that it was you.
    for (let i = 0; i < 20; i += 1) {
      await pause(100);
      if (!mine()) return;
      if (isPreview(activeTab())) {
        await giveBack();
        return;
      }
    }
  } catch (error) {
    console.error("Typst Preview Plus: the preview could not be opened.", error);
  }
}

export function registerAutoOpen(context: vscode.ExtensionContext): void {
  const active = vscode.window.activeTextEditor;
  // Tinymist restores its previews after a window reload.
  if (active && hasPreviewTab(active.document)) previewed.add(active.document.uri.toString());
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(openPreview),
    vscode.workspace.onDidCloseTextDocument((doc) => previewed.delete(doc.uri.toString())),
  );
  // Not awaited: Tinymist waits for our activation before it can show a preview.
  void openPreview(active);
}
