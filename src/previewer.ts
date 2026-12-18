import { readFile } from "node:fs/promises";
import path from "node:path";
import * as vscode from "vscode";
import { choosePage } from "./choosePage";
import { publishPage } from "./pageFile";
import { PAGE_KEYS, pageSettings, SECTION } from "./settings";
import { pageTexts } from "./texts";

const TINYMIST = "myriad-dreamin.tinymist";

export interface Previewer {
  compatibleTinymistVersion: "*";
  /** Always true: at false Tinymist shows an error and opens no preview at all. */
  isCompatible(): true;
  /**
   * Only Tinymist's paged preview: for `"tinymist.exportTarget": "html"` Tinymist 0.15 keeps its own page. Older
   * versions ignore it.
   */
  supportedTargets: ["paged"];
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

const PROBLEMS: Record<"changed" | "missingFile", () => string> = {
  changed: () => vscode.l10n.t("Tinymist has changed its preview page; an update of Typst Preview Plus may help."),
  missingFile: () => vscode.l10n.t("a file of Typst Preview Plus is missing; please reinstall the extension."),
};

/** Our page, or Tinymist's own with a warning if ours cannot be built, so that the preview always opens. */
async function buildHtml(context: vscode.ExtensionContext): Promise<string> {
  const configuration = vscode.workspace.getConfiguration(SECTION);
  const { page, problem } = await choosePage(await tinymistPage(), async () => ({
    script: await ourFile(context, "page.js"),
    style: await ourFile(context, "page.css"),
    data: { settings: pageSettings((key) => configuration.get(key)), texts: pageTexts() },
  }));
  if (problem) {
    void vscode.window.showWarningMessage(
      vscode.l10n.t("The Typst preview works, but without the additions of Typst Preview Plus: {0}", PROBLEMS[problem]()),
    );
  }
  return page;
}

/**
 * The function Tinymist calls for `tinymist.previewer`. Tinymist asks several times at once when it starts,
 * so the page is built once per window; a failure is not remembered. The file is checked on every call, because
 * it may have been removed in the meantime.
 */
export function createPreviewer(context: vscode.ExtensionContext): () => Promise<Previewer> {
  let html: Promise<string> | null = null;
  return async () => {
    html ??= buildHtml(context).catch((error: unknown) => {
      html = null;
      throw error;
    });
    const htmlPath = await publishPage(context.globalStorageUri.fsPath, await html);
    return { compatibleTinymistVersion: "*", isCompatible: () => true, supportedTargets: ["paged"], htmlPath };
  };
}

/** Tinymist keeps the page it was given, so these settings need a window reload. */
export async function offerReload(event: vscode.ConfigurationChangeEvent): Promise<void> {
  if (!PAGE_KEYS.some((key) => event.affectsConfiguration(`${SECTION}.${key}`))) return;
  const reload = vscode.l10n.t("Reload Window");
  const answer = await vscode.window.showInformationMessage(
    vscode.l10n.t("The preview setting applies after the window is reloaded."),
    reload,
  );
  if (answer === reload) await vscode.commands.executeCommand("workbench.action.reloadWindow");
}
