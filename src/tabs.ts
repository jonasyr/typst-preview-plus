/** The tabs of the previews, and for which documents one was started. */
import * as vscode from "vscode";

/** URIs of open documents whose preview was started: a preview you close stays closed until you reopen the file. */
export const previewed = new Set<string>();

export const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const activeTab = (): vscode.Tab | undefined => vscode.window.tabGroups.activeTabGroup.activeTab;

export const isPreview = (tab: vscode.Tab | undefined): boolean =>
  tab?.input instanceof vscode.TabInputWebview && tab.input.viewType.includes("typst-preview");

/** VS Code reports a newly focused tab a little later than the command that focused it. */
export async function previewFocused(): Promise<boolean> {
  for (let i = 0; i < 200; i += 1) {
    if (isPreview(activeTab())) return true;
    await pause(50);
  }
  return false;
}
