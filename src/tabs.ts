/** The tabs of the previews, and for which documents one was started. */
import path from "node:path";
import * as vscode from "vscode";

/** URIs of open documents whose preview was started: a preview you close stays closed until you reopen the file. */
export const previewed = new Set<string>();

/** Automatic openings still running, from the start of the preview until the focus is back in the text. */
const openings = new Set<Promise<unknown>>();

export const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const activeTab = (): vscode.Tab | undefined => vscode.window.tabGroups.activeTabGroup.activeTab;

export const isPreview = (tab: vscode.Tab | undefined): boolean =>
  tab?.input instanceof vscode.TabInputWebview && tab.input.viewType.includes("typst-preview");

const allTabs = (): vscode.Tab[] => vscode.window.tabGroups.all.flatMap((group) => group.tabs);

export const anyPreviewTab = (): boolean => allTabs().some(isPreview);

/** Tinymist's preview tab shows only the file name. */
export const hasPreviewTab = (doc: vscode.TextDocument): boolean =>
  allTabs().some((tab) => isPreview(tab) && tab.label.startsWith(path.basename(doc.fileName)));

/** VS Code reports a newly focused tab a little later than the command that focused it. */
export async function previewFocused(): Promise<boolean> {
  for (let i = 0; i < 200; i += 1) {
    if (isPreview(activeTab())) return true;
    await pause(50);
  }
  return false;
}

/** Runs a step of an automatic opening, so that reading mode can wait for it instead of opening a second preview. */
export async function asOpening<T>(step: () => Promise<T>): Promise<T> {
  const running = step();
  openings.add(running);
  try {
    return await running;
  } finally {
    openings.delete(running);
  }
}

export async function openingsEnded(): Promise<void> {
  await Promise.allSettled([...openings]);
}

/**
 * Opens the preview of the active text, or brings it to the front, and tells whether a preview has the focus then.
 * Tinymist's command reports no failure: a start that leaves no preview tab is forgotten, so that the next one tries again.
 */
export async function startPreview(doc: vscode.TextDocument | undefined): Promise<boolean> {
  if (!doc) {
    await vscode.commands.executeCommand("typst-preview.preview"); // Tinymist itself says that there is no text
    return previewFocused();
  }
  const key = doc.uri.toString();
  previewed.add(key);
  try {
    await vscode.commands.executeCommand("typst-preview.preview");
    if (await previewFocused()) return true;
    if (!hasPreviewTab(doc)) previewed.delete(key);
    return false;
  } catch (error) {
    previewed.delete(key);
    throw error;
  }
}
