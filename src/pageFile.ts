/** Writes the built page where Tinymist reads it. Pure Node: must not import `vscode`. */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";

/** Pages kept in the folder; windows with other settings or another Tinymist may still use the older ones. */
const KEEP = 8;
/** Errors of a rename onto a file that another process has open (Windows). */
const REFUSED = new Set(["EPERM", "EACCES", "EBUSY"]);
const PAUSES_MS = [50, 100, 200, 400, 800];

export interface FileOps {
  rename(from: string, to: string): Promise<void>;
  wait(ms: number): Promise<void>;
}

const real: FileOps = { rename, wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };

async function sameContent(file: string, html: string): Promise<boolean> {
  try {
    return (await readFile(file, "utf8")) === html;
  } catch {
    return false;
  }
}

let drafts = 0;

/**
 * Writes `html` to a file in `folder` and returns its path.
 *
 * The name comes from the content (`preview-<hash>.html`): windows with other settings or another Tinymist never
 * overwrite each other's page, and windows with the same content write the same bytes. The file is written as a
 * draft and renamed, so nobody reads half a file. On Windows a rename onto a file that another window is
 * reading can be refused; then the content is checked (it is usually the same, then we are done), the rename is
 * tried again a few times, and only then it fails with a message.
 */
export async function publishPage(folder: string, html: string, ops: Partial<FileOps> = {}): Promise<string> {
  const { rename: move, wait } = { ...real, ...ops };
  await mkdir(folder, { recursive: true });
  const hash = createHash("sha256").update(html).digest("hex").slice(0, 16);
  const file = path.join(folder, `preview-${hash}.html`);

  if (!(await sameContent(file, html))) {
    drafts += 1;
    const draft = `${file}.${process.pid}.${drafts}.tmp`;
    try {
      await writeFile(draft, html);
      for (let attempt = 0; ; attempt += 1) {
        try {
          await move(draft, file);
          break;
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (!code || !REFUSED.has(code)) throw error;
          if (await sameContent(file, html)) break; // another window put the same page there
          const pause = PAUSES_MS[attempt];
          if (pause === undefined) {
            throw new Error(
              `Typst Preview Plus could not write its preview page to ${file}: the file is in use by another window. ` +
                "Close the other windows or reload this window.",
              { cause: error },
            );
          }
          await wait(pause);
        }
      }
    } finally {
      await rm(draft, { force: true });
    }
  }
  await tidy(folder, file);
  return file;
}

/** Keeps the newest pages. Best effort: a failure here never matters to the preview. */
async function tidy(folder: string, current: string): Promise<void> {
  try {
    const now = new Date();
    await utimes(current, now, now); // the page in use counts as the newest
    const pages = await Promise.all(
      (await readdir(folder))
        .filter((name) => /^preview-[0-9a-f]+\.html$/.test(name))
        .map(async (name) => ({ file: path.join(folder, name), time: (await stat(path.join(folder, name))).mtimeMs })),
    );
    pages.sort((a, b) => b.time - a.time);
    await Promise.all(pages.slice(KEEP).filter((p) => p.file !== current).map((p) => rm(p.file, { force: true })));
  } catch {
    // ignored
  }
}
