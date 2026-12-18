/** Runs in the extension host of the test VS Code: one line per test, and access to the window and the previews. */
import { appendFileSync } from "node:fs";
import path from "node:path";
import { chromium, type ElementHandle, type Frame, type Page } from "@playwright/test";
import * as vscode from "vscode";
import { isPreview } from "../../../src/tabs";

const TEST_TIMEOUT_MS = 90_000;
const WAIT_MS = 30_000;
/** Newer versions of VS Code leave a narrow border around the editors, in px. */
const EDGE = 8;

export const run = vscode.commands.executeCommand;
export const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The page of the VS Code window; keys and clicks go through it, never through the desktop. */
export let workbench: Page;

type Test = [name: string, body: () => Promise<void>];

/** The `run` that VS Code calls: every test starts without open editors and with the settings of the start. */
export function suite(tests: Test[]): () => Promise<void> {
  return async () => {
    const report = (line: string) => appendFileSync(process.env.TPP_RESULTS!, `${line}\n`);
    let failed = 0;
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.TPP_PORT}`);
      workbench = await waitFor("the window of VS Code", () =>
        browser.contexts()[0]?.pages().find((page) => page.url().includes("workbench")));
    } catch (error) {
      report(`  FAIL  no access to the window: ${String(error)}`);
      throw error;
    }
    for (const [name, body] of tests) {
      const started = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`took longer than ${TEST_TIMEOUT_MS / 1000} s`)), TEST_TIMEOUT_MS);
        });
        await Promise.race([reset().then(body), timeout]);
        report(`  ok    ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
      } catch (error) {
        failed += 1;
        report(`  FAIL  ${name}\n${String((error as Error).stack).replace(/^/gm, "        ")}`);
        const picture = path.join(process.env.TPP_LOGS!, `${name.replace(/[^\w]+/g, "-")}.png`);
        await workbench.screenshot({ path: picture, timeout: 10_000 }).catch(() => {});
      } finally {
        clearTimeout(timer);
      }
    }
    if (failed) throw new Error(`${failed} tests failed`);
    report("# done");
  };
}

/** Asks until there is a result that is not null, undefined or false. */
export async function waitFor<T>(
  what: string,
  ask: () => T | Promise<T>,
  timeout = WAIT_MS,
): Promise<Exclude<T, null | undefined | false>> {
  const end = Date.now() + timeout;
  let failure: string;
  do {
    try {
      const result = await ask();
      if (result !== null && result !== undefined && result !== false) return result as Exclude<T, null | undefined | false>;
      failure = "";
    } catch (error) {
      failure = `: ${String(error)}`; // for example a frame that was just replaced
    }
    await pause(50);
  } while (Date.now() < end);
  throw new Error(`Waited in vain for ${what}${failure}`);
}

async function reset(): Promise<void> {
  await run("workbench.action.exitZenMode");
  await run("workbench.action.closeAllEditors");
  await waitFor("no open editors", () => vscode.window.tabGroups.all.every((group) => !group.tabs.length));
  await waitFor("no open Typst documents", () => !vscode.workspace.textDocuments.some((doc) => doc.languageId === "typst"));
  await run("notifications.clearAll");
}

export const fileUri = (name: string): vscode.Uri =>
  vscode.Uri.joinPath(vscode.workspace.workspaceFolders![0]!.uri, name);

/**
 * Opens a file in the first column as the user does. Not with `showTextDocument`: VS Code keeps a document that an
 * extension has opened for up to three minutes after its tab was closed.
 */
export async function openText(name: string): Promise<vscode.TextEditor> {
  const uri = fileUri(name);
  await run("vscode.open", uri, { preview: false, viewColumn: vscode.ViewColumn.One });
  return waitFor(`the text of ${name}`, () => {
    const editor = vscode.window.activeTextEditor;
    return editor?.document.uri.toString() === uri.toString() && editor;
  });
}

export const activeTab = (): vscode.Tab | undefined => vscode.window.tabGroups.activeTabGroup.activeTab;

export const previewTabs = (): vscode.Tab[] =>
  vscode.window.tabGroups.all.flatMap((group) => group.tabs).filter((tab) => isPreview(tab));

export interface Preview {
  /** The page of Tinymist, inside the two frames of the webview. */
  frame: Frame;
  /** The element of the webview in the window. */
  webview: ElementHandle<HTMLElement>;
}

/** The previews with a drawn document that can be seen at the moment. */
export async function visiblePreviews(): Promise<Preview[]> {
  const found: Preview[] = [];
  for (const frame of workbench.frames()) {
    if (frame === workbench.mainFrame()) continue;
    // Frames come and go; one that has just gone is no preview.
    const drawn = await frame.evaluate(() => Boolean(document.querySelector("svg.typst-doc g.typst-page"))).catch(() => false);
    if (!drawn) continue;
    let outer = frame;
    while (outer.parentFrame() && outer.parentFrame() !== workbench.mainFrame()) outer = outer.parentFrame()!;
    const webview = (await outer.frameElement().catch(() => null)) as Preview["webview"] | null;
    if (webview && (await webview.isVisible())) found.push({ frame, webview });
  }
  return found;
}

/** Waits for exactly one visible preview. */
export const visiblePreview = (): Promise<Preview> =>
  waitFor("one visible preview", async () => {
    const all = await visiblePreviews();
    return all.length === 1 ? all[0]! : null;
  });

/** Waits until a preview is the only thing between the left and the right edge of the window, and hears the keys. */
export async function readingShown(): Promise<Preview> {
  const shown = await waitFor("a preview over the full width of the window", async () => {
    const [preview, ...others] = await visiblePreviews();
    if (!preview || others.length) throw new Error(`${others.length && others.length + 1} previews`);
    const box = (await preview.webview.boundingBox())!;
    const width = await workbench.evaluate(() => innerWidth);
    const texts = await workbench.locator(".monaco-editor .view-lines:visible").count();
    if (box.x > EDGE || box.x + box.width < width - EDGE || texts) {
      throw new Error(`it goes from ${box.x} to ${box.x + box.width} of ${width}, with ${texts} texts`);
    }
    return preview;
  }, 10_000);
  await waitFor("the focus in the preview", async () => {
    if (await shown.frame.evaluate(() => document.hasFocus())) return true;
    const workbenchFocus = await workbench.evaluate(() => `${document.hasFocus()} on ${document.activeElement?.className}`);
    throw new Error(`window focused ${vscode.window.state.focused}, workbench focused ${workbenchFocus}`);
  }, 10_000);
  return shown;
}

/** Waits until Zen Mode has ended: the side bar is back, and nothing is centred. */
export const normalShown = (): Promise<true> =>
  waitFor("the normal window", async () =>
    (await workbench.locator(".part.sidebar:visible").count()) === 1 &&
    (await workbench.locator(".centered-layout-margin:visible").count()) === 0, 10_000);

/** Opens the preview of the active text with Tinymist's own command and waits until it is drawn. */
export async function openPreview(): Promise<Preview> {
  await run("typst-preview.preview");
  return visiblePreview();
}

export const hasBar = (preview: Preview): Promise<boolean> =>
  preview.frame.evaluate(() => document.getElementById("tpp-bar") !== null);

/** Texts of the messages that VS Code shows. */
export const messages = (): Promise<string[]> => workbench.locator(".notifications-toasts .notification-list-item").allInnerTexts();

/** Types with the keyboard and tells whether it arrived in the text; takes it back. */
export async function typingReaches(document: vscode.TextDocument): Promise<boolean> {
  const before = document.getText();
  await workbench.keyboard.type("x");
  const arrived = await waitFor("the typed letter", () => document.getText() !== before, 3000).catch(() => false);
  if (arrived) await run("workbench.action.files.revert");
  return arrived;
}
