/** Puts our settings, style and script into Tinymist's preview page. Pure: must not import `vscode`. */

/** Elements of Tinymist's page that our script needs; without one of them we leave the page alone. */
export const REQUIRED: readonly string[] = ["typst-container", "typst-container-main", "typst-app"];

export interface PageParts {
  /** The bundled page script. */
  script: string;
  /** The bundled page style. */
  style: string;
  /** Becomes `window.typstPreviewPlus`; must be JSON. */
  data: unknown;
}

function hasId(html: string, id: string): boolean {
  // An id attribute, not `data-id` or text; either quote style.
  return new RegExp(`(?<![\\w-])id\\s*=\\s*(["'])${id}\\1`).test(html);
}

/** JSON as the text of a script: no `<` (so neither `</script>` nor `<!--`) and no line separators. */
export function escapeForScript(json: string): string {
  return json.replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
}

/**
 * Code or style as the text of an element. `</script` and `<!--` could end or change the element. `<\/` keeps
 * its meaning in strings, regular expressions and comments; `\x3c` does the same for `<!--` in strings and in
 * regular expressions (also with the u flag).
 */
function escapeElementText(text: string, element: "script" | "style"): string {
  return text.replace(new RegExp(`</(${element})`, "gi"), "<\\/$1").replaceAll("<!--", "\\x3c!--");
}

/**
 * Returns Tinymist's page with our parts before the last `</body>` (at the end if there is none), or `null` when
 * the page lacks an element we rely on, so that the caller can keep Tinymist's own page.
 */
export function buildPage(html: string, parts: PageParts): string | null {
  if (!REQUIRED.every((id) => hasId(html, id))) return null;
  const added = [
    `<style>${escapeElementText(parts.style, "style")}</style>`,
    `<script>window.typstPreviewPlus = ${escapeForScript(JSON.stringify(parts.data))};</script>`,
    `<script>${escapeElementText(parts.script, "script")}</script>`,
  ].join("\n");
  // Searched in the original: lower-casing can change the length of a text.
  const end = Array.from(html.matchAll(/<\/body>/gi)).at(-1)?.index ?? -1;
  // Slices, not String.replace: `$&` and the like in the inserted text must stay as they are.
  return end < 0 ? html + added : html.slice(0, end) + added + html.slice(end);
}
