import * as vscode from "vscode";
import { registerAutoOpen } from "./autoOpen";
import { createPreviewer, offerReload } from "./previewer";
import { registerReadingMode } from "./readingMode";

/** Tinymist calls `providePreviewer` on the exports once `tinymist.previewer` names this extension. */
export function activate(context: vscode.ExtensionContext): { providePreviewer: ReturnType<typeof createPreviewer> } {
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(offerReload));
  registerReadingMode(context);
  registerAutoOpen(context);
  return { providePreviewer: createPreviewer(context) };
}

export function deactivate(): void {}
