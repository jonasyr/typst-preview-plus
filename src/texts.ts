import * as vscode from "vscode";
import type { TextKey } from "./textKeys";

/**
 * The texts of the preview page, translated by VS Code (bundle in l10n/). The modifier is Cmd on macOS, Ctrl elsewhere.
 * The messages must stay literal: the l10n test reads them from this file. Imports `vscode`, so the Node-based page
 * tests must not import this file; they keep their own copy of the English texts.
 */
export function pageTexts(platform: NodeJS.Platform = process.platform): Record<TextKey, string> {
  const modifier = platform === "darwin" ? vscode.l10n.t("Cmd") : vscode.l10n.t("Ctrl");
  return {
    page: vscode.l10n.t("Page (the arrow keys turn pages while the whole page is shown)"),
    smaller: vscode.l10n.t("Smaller ({0}+mouse wheel)", modifier),
    larger: vscode.l10n.t("Larger ({0}+mouse wheel)", modifier),
    size: vscode.l10n.t("Size, 100 % is the print size"),
    fitPage: vscode.l10n.t("Page"),
    fitWidth: vscode.l10n.t("Width"),
    pointer: vscode.l10n.t("Select text and move the page (Z switches)"),
    magnifier: vscode.l10n.t("Magnifier: hold the mouse button down on the page (Z switches, Esc ends)"),
    view: vscode.l10n.t("View"),
  };
}
