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

/** Waits for the automatic openings under way, for a while: one that hangs must not block reading mode. */
export async function openingsEnded(): Promise<void> {
  await Promise.race([Promise.allSettled([...openings]), pause(2000)]);
}

/** When a start of a preview failed last, per document URI. */
const failedAt = new Map<string, number>();

/**
 * Runs Tinymist's command and waits until a preview has the focus, which VS Code reports a little late. Tinymist shows
 * its own message when a start fails and ends the command normally: no preview tab of the document 1 s after the
 * command has ended is a failure. 10 s at most, also when the command hangs.
 */
async function previewShown(doc: vscode.TextDocument | undefined): Promise<boolean> {
  let ended: number | undefined;
  let failure: { error: unknown } | undefined;
  void Promise.resolve(vscode.commands.executeCommand("typst-preview.preview")).then(
    () => (ended = Date.now()),
    (error: unknown) => (failure = { error }),
  );
  for (let i = 0; i < 200; i += 1) {
    if (isPreview(activeTab())) return true;
    if (failure) throw failure.error;
    if (ended !== undefined && Date.now() - ended > 1000 && !(doc ? hasPreviewTab(doc) : anyPreviewTab())) return false;
    await pause(50);
  }
  return false;
}

/**
 * Opens the preview of the active text, or brings it to the front, and tells whether a preview has the focus then.
 * A start that leaves no preview tab is forgotten, so that the next one tries again; but not within 5 s, which would only
 * repeat Tinymist's message and the wait.
 */
export async function startPreview(doc: vscode.TextDocument | undefined): Promise<boolean> {
  if (!doc) return previewShown(undefined); // Tinymist itself says that there is no text
  const key = doc.uri.toString();
  if (Date.now() - (failedAt.get(key) ?? 0) < 5000) return false;
  previewed.add(key);
  const failed = () => {
    previewed.delete(key);
    failedAt.set(key, Date.now());
  };
  try {
    if (await previewShown(doc)) return true;
  } catch (error) {
    failed();
    throw error;
  }
  if (!hasPreviewTab(doc)) failed();
  return false;
}
