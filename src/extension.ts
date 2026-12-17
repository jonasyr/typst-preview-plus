import * as vscode from "vscode";
import { createPreviewer, offerReload } from "./previewer";

/** Tinymist calls `providePreviewer` on the exports once `tinymist.previewer` names this extension. */
export function activate(context: vscode.ExtensionContext): { providePreviewer: ReturnType<typeof createPreviewer> } {
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(offerReload));
  return { providePreviewer: createPreviewer(context) };
}

export function deactivate(): void {}
