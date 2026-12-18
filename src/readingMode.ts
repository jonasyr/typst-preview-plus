/** Reading mode: the preview alone over the whole window, with VS Code's Zen Mode. */
import * as vscode from "vscode";
import { activeTab, anyPreviewTab, isPreview, openingsEnded, pause, startPreview } from "./tabs";

interface GroupLayout {
  groups?: GroupLayout[];
}

interface EditorLayout {
  groups: GroupLayout[];
}

interface Before {
  /** Where the reading started, if that was a text, and the diff it stood in, if any. */
  editor: vscode.TextEditor | undefined;
  diff: vscode.TabInputTextDiff | undefined;
  layout: EditorLayout;
}

const run = vscode.commands.executeCommand;

let returnTo: Before | null = null; // set while reading
let starting: Promise<void> | null = null;
/** Tabs opened so far: one opened since leaving reading mode means that you have moved on. */
let tabsOpened = 0;

/** True from the moment reading is asked for until it has ended. */
export const isReading = (): boolean => starting !== null || returnTo !== null;

/** The editor groups, nested ones included. */
const leaves = (groups: GroupLayout[]): number =>
  groups.reduce((sum, group) => sum + (group.groups?.length ? leaves(group.groups) : 1), 0);

const getLayout = (): Thenable<EditorLayout> => run<EditorLayout>("vscode.getEditorLayout");

/**
 * Sets the layout from before, which ends the maximizing and restores the column widths. If the groups have changed
 * since, it cannot be set; the current one is set instead, which ends the maximizing all the same.
 */
async function restoreLayout(layout: EditorLayout): Promise<void> {
  const now = await getLayout();
  await run("vscode.setEditorLayout", leaves(layout.groups) === leaves(now.groups) ? layout : now);
}

/** Shows the text where the reading started: in its diff, if it stood in one, or the diff would become a plain text. */
function showStart({ editor, diff }: Before): Thenable<unknown> {
  if (!editor) return Promise.resolve();
  const shown = diff
    ? run("vscode.diff", diff.original, diff.modified, undefined, { viewColumn: editor.viewColumn })
    : vscode.window.showTextDocument(editor.document, editor.viewColumn);
  // The file may be gone meanwhile; that must not keep anybody in reading mode.
  return shown.then(undefined, () => {});
}

/** The text that has the focus, and the diff it stands in, if any. */
function inText(): { editor: vscode.TextEditor; diff: vscode.TabInputTextDiff | undefined } | undefined {
  const tab = activeTab();
  const editor = vscode.window.activeTextEditor;
  if (isPreview(tab) || !editor) return undefined;
  return { editor, diff: tab?.input instanceof vscode.TabInputTextDiff ? tab.input : undefined };
}

async function enterReading(): Promise<void> {
  // Zen Mode was left without us, with VS Code's own keys: end the rest of that reading first.
  const left = returnTo;
  returnTo = null;
  if (left) await restoreLayout(left.layout);

  // An automatic opening may be under way: it would open a second preview, or move the focus meanwhile. Wait for it
  // (2 s at most); then start from the text that has the focus, or else from the one where you asked.
  const asked = inText();
  await openingsEnded();
  const from = inText() ?? asked;
  if (from || !isPreview(activeTab())) {
    if (!(await startPreview(from?.editor.document))) return; // opens the preview or brings it to the front
  }
  const layout = await getLayout();
  returnTo = { editor: from?.editor, diff: from?.diff, layout };
  if (leaves(layout.groups) > 1) {
    // The command only toggles: from a known state, as the preview may be maximized already.
    await run("vscode.setEditorLayout", layout);
    await run("workbench.action.toggleMaximizeEditorGroup");
  }
  await run("workbench.action.toggleZenMode");
  // Zen Mode centres the editors by default, which makes the preview narrow. Undone by the command and not by the
  // setting, which belongs to the user; leaving Zen Mode restores the normal layout either way.
  if (vscode.workspace.getConfiguration("zenMode").get("centerLayout")) {
    await run("workbench.action.toggleCenteredLayout");
  }
  await focusPreviewAgain();
}

/** Until the window has the focus of the system again, for 2 s at most. */
function windowFocused(): Promise<void> {
  if (vscode.window.state.focused) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      listener.dispose();
      clearTimeout(timer);
      resolve();
    };
    const listener = vscode.window.onDidChangeWindowState((state) => {
      if (state.focused) done();
    });
    const timer = setTimeout(done, 2000);
  });
}

/**
 * macOS animates into its own full screen, and the window loses the focus of the system meanwhile: a preview that
 * loads then is shown but gets no keys. So the preview is focused again once the window has the focus back.
 */
async function focusPreviewAgain(): Promise<void> {
  await windowFocused();
  if (returnTo && isPreview(activeTab())) await run("workbench.action.focusActiveEditorGroup");
}

function startReading(): Promise<void> {
  // Opening a preview can take seconds. Asked again meanwhile, the second call would end the Zen Mode of the first.
  starting ??= enterReading().finally(() => {
    starting = null;
  });
  return starting;
}

async function stopReading(): Promise<void> {
  await starting?.catch(() => undefined); // a start still running would enter Zen Mode after us
  const before = returnTo;
  returnTo = null;
  // The text first, although it then stands in Zen Mode for a moment: the next steps focus whatever is active, and a
  // preview takes such a focus late, when the text already has it. Typing would go nowhere.
  if (before) await showStart(before);
  await run("workbench.action.exitZenMode");
  if (!before) return;
  await restoreLayout(before.layout);
  if (!before.editor) return;
  // VS Code hears late that the preview had the focus, then takes it for active and may have focused it again. So once
  // more when all is quiet, unless you have moved on to another text or read again. VS Code may not have reported
  // another text yet, but the opening of its tab; showing ours would replace one opened in a single-click tab.
  const opened = tabsOpened;
  await pause(300);
  if (isReading() || tabsOpened !== opened) return;
  const { activeTextEditor } = vscode.window;
  if (!activeTextEditor || activeTextEditor.document === before.editor.document) await showStart(before);
}

/** A jump to the source shows a text tab: leave reading mode and stay at that place. */
async function leaveOnJump(): Promise<void> {
  if (!returnTo || !(activeTab()?.input instanceof vscode.TabInputText)) return;
  returnTo = { ...returnTo, editor: vscode.window.activeTextEditor, diff: undefined };
  await stopReading();
  // The text area has changed its size: bring the line back into view.
  const editor = vscode.window.activeTextEditor;
  editor?.revealRange(editor.selection, vscode.TextEditorRevealType.InCenter);
}

/** Which tab is active, by column and label: a tab that only becomes dirty or saved keeps it. */
const activeTabKey = (): string => {
  const tab = activeTab();
  return tab ? `${tab.group.viewColumn} ${tab.label}` : "";
};
let lastActive = "";

function onTabsChanged(opened: number): void {
  const active = activeTabKey();
  const moved = active !== lastActive;
  lastActive = active;
  if (!returnTo || starting) return;
  // The preview was closed, perhaps as the only tab: nothing is left to read, and Esc would no longer reach us.
  if (!anyPreviewTab()) void stopReading();
  // Only a tab opened or another tab active is a jump; a keystroke that makes a text dirty is none.
  else if (opened || moved) void leaveOnJump();
}

export function registerReadingMode(context: vscode.ExtensionContext): void {
  lastActive = activeTabKey();
  context.subscriptions.push(
    vscode.commands.registerCommand("typstPreviewPlus.read", startReading),
    vscode.commands.registerCommand("typstPreviewPlus.stopReading", stopReading),
    vscode.window.tabGroups.onDidChangeTabs(({ opened }) => {
      tabsOpened += opened.length;
      onTabsChanged(opened.length);
    }),
    vscode.window.tabGroups.onDidChangeTabGroups(() => onTabsChanged(0)),
  );
}
