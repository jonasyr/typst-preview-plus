import { buildPage, type PageParts } from "./pageBuilder";

export interface ChosenPage {
  page: string;
  /** Why the page is Tinymist's own: its page has changed, or one of our files is missing. */
  problem: "changed" | "missingFile" | null;
}

/**
 * Our page if it can be built, else Tinymist's page unchanged, so that the preview always opens. Pure: must not
 * import `vscode`.
 */
export async function choosePage(html: string, loadParts: () => Promise<PageParts>): Promise<ChosenPage> {
  let parts: PageParts;
  try {
    parts = await loadParts();
  } catch {
    return { page: html, problem: "missingFile" };
  }
  const page = buildPage(html, parts);
  return page === null ? { page: html, problem: "changed" } : { page, problem: null };
}
