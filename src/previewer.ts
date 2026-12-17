import { readFile } from "node:fs/promises";
import path from "node:path";
import * as vscode from "vscode";
import { buildPage } from "./pageBuilder";
import { publishPage } from "./pageFile";
import { PAGE_KEYS, pageSettings } from "./settings";
import { pageTexts } from "./texts";

const TINYMIST = "myriad-dreamin.tinymist";
const SECTION = "typstPreviewPlus";

export interface Previewer {
  compatibleTinymistVersion: "*";
  isCompatible(): boolean;
  htmlPath: string;
}

/** Tinymist's own preview page, from the running Tinymist, so that it fits every version. */
async function tinymistPage(): Promise<string> {
  if (!vscode.extensions.getExtension(TINYMIST)) {
    throw new Error(`Typst Preview Plus needs the Tinymist extension (${TINYMIST}), which is not installed.`);
  }
  let html: unknown;
  try {
    html = await vscode.commands.executeCommand("tinymist.getResources", "/preview/index.html");
  } catch (error) {
    throw new Error(
      `Typst Preview Plus could not get the preview page from Tinymist (${error instanceof Error ? error.message : String(error)}). ` +
        "Is Tinymist up to date?",
      { cause: error },
    );
  }
  if (typeof html !== "string" || html.length === 0) {
    throw new Error("Tinymist returned no preview page (command tinymist.getResources). Is Tinymist up to date?");
  }
  return html;
}

async function ourFile(context: vscode.ExtensionContext, name: string): Promise<string> {
  const file = path.join(context.extensionPath, "dist", name);
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    throw new Error(`Typst Preview Plus is missing ${file}; reinstall the extension.`, { cause: error });
  }
}

async function buildPreviewer(context: vscode.ExtensionContext): Promise<Previewer> {
  const html = await tinymistPage();
  const configuration = vscode.workspace.getConfiguration(SECTION);
  const page = buildPage(html, {
    script: await ourFile(context, "page.js"),
    style: await ourFile(context, "page.css"),
    data: { settings: pageSettings((key) => configuration.get(key)), texts: pageTexts() },
  });
  if (page === null) {
    console.warn("Typst Preview Plus: Tinymist's preview page has changed; Tinymist's own preview is used.");
  }
  const htmlPath = await publishPage(context.globalStorageUri.fsPath, page ?? html);
  // When the page is not ours, Tinymist warns and shows its own preview.
  return { compatibleTinymistVersion: "*", isCompatible: () => page !== null, htmlPath };
}

/**
 * The function Tinymist calls for `tinymist.previewer`. Tinymist asks several times at once when it starts,
 * so the page is built once per window; a failure is not remembered.
 */
export function createPreviewer(context: vscode.ExtensionContext): () => Promise<Previewer> {
  let previewer: Promise<Previewer> | null = null;
  return () => {
    previewer ??= buildPreviewer(context).catch((error: unknown) => {
      previewer = null;
      throw error;
    });
    return previewer;
  };
}

/** Tinymist keeps the page it was given, so these settings need a window reload. */
export async function offerReload(event: vscode.ConfigurationChangeEvent): Promise<void> {
  if (!PAGE_KEYS.some((key) => event.affectsConfiguration(`${SECTION}.${key}`))) return;
  const reload = "Reload Window";
  const answer = await vscode.window.showInformationMessage(
    "The preview setting applies after the window is reloaded.",
    reload,
  );
  if (answer === reload) await vscode.commands.executeCommand("workbench.action.reloadWindow");
}
