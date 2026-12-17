import { describe, expect, it } from "vitest";
import { buildPage, escapeForScript, REQUIRED } from "../../src/pageBuilder";

const IDS = REQUIRED.map((id) => `<div id="${id}"></div>`).join("");
const html = (body = IDS, tail = "</body></html>") => `<html><body>${body}${tail}`;
const parts = { script: "run();", style: "a{}", data: { texts: { page: "Page" } } };

describe("buildPage", () => {
  it("puts the parts before the last </body>", () => {
    const page = buildPage(html(`${IDS}<p>a </body> b</p>`), parts)!;
    const end = page.lastIndexOf("</body>");
    expect(page.slice(end)).toBe("</body></html>");
    expect(page.slice(0, end)).toContain("<style>a{}</style>");
    expect(page.indexOf("window.typstPreviewPlus")).toBeGreaterThan(page.indexOf("<p>a </body> b</p>"));
    expect(page.indexOf("window.typstPreviewPlus")).toBeLessThan(page.indexOf("<script>run();</script>"));
  });

  it("puts the parts at the end of a page without </body>", () => {
    const page = buildPage(`<html>${IDS}`, parts)!;
    expect(page.startsWith(`<html>${IDS}<style>`)).toBe(true);
    expect(page.endsWith("<script>run();</script>")).toBe(true);
  });

  it("puts the parts at the right place after a character whose lower case is longer", () => {
    const page = buildPage(`<html>${IDS}<p>\u0130\u0130</p></body></html>`, parts)!;
    expect(page).toContain("<p>\u0130\u0130</p><style>");
    expect(page.endsWith("</body></html>")).toBe(true);
  });

  it("finds </body> in any case", () => {
    const page = buildPage(`<BODY>${IDS}</BODY>`, parts)!;
    expect(page.endsWith("</BODY>")).toBe(true);
  });

  it("gives null when a required id is missing", () => {
    expect(buildPage(html(IDS.replace("typst-app", "other")), parts)).toBeNull();
    for (const id of REQUIRED) {
      expect(buildPage(html(IDS.replace(`id="${id}"`, "")), parts)).toBeNull();
    }
  });

  it("accepts single quotes and spaces around the equals sign, not other attributes", () => {
    const single = REQUIRED.map((id) => `<div class=x id = '${id}'></div>`).join("");
    expect(buildPage(html(single), parts)).not.toBeNull();
    const lookalike = REQUIRED.map((id) => `<div data-id="${id}" title="id=${id}"></div>`).join("");
    expect(buildPage(html(lookalike), parts)).toBeNull();
  });

  it("keeps </script> and <!-- in the data from ending or changing the script", () => {
    const data = { texts: { page: "</script><script>alert(1)</script><!-- <script>" } };
    const page = buildPage(html(), { ...parts, data })!;
    const added = page.slice(html().lastIndexOf("</body>"));
    expect(added.match(/<\/script>/gi)).toHaveLength(2);
    expect(added.match(/<script>/gi)).toHaveLength(2);
    expect(added).not.toContain("<!--");
    const source = /window\.typstPreviewPlus = (.*);<\/script>/.exec(added)![1]!;
    expect(JSON.parse(source)).toEqual(data);
  });

  it("keeps </script> inside the bundled script and style from breaking the page", () => {
    const script = 'const s = "</script><!--"; const r = /<\\/SCRIPT/;';
    const page = buildPage(html(), { ...parts, script, style: "a::after{content:'</style>'}" })!;
    const added = page.slice(html().lastIndexOf("</body>"));
    expect(added.match(/<\/script>/gi)).toHaveLength(2);
    expect(added.match(/<\/style>/gi)).toHaveLength(1);
    expect(added).not.toContain("<!--");
    expect(added).toContain("\\x3c!--");
    // Evaluates to the same strings as the original.
    const body = /<script>(const s[^]*?)<\/script>/.exec(added)![1]!;
    expect(new Function(`${body}; return s;`)()).toBe("</script><!--");
  });

  it("does not interpret replacement patterns in the inserted text", () => {
    const tricky = "$& $` $' $$ $1";
    const page = buildPage(html(), { script: tricky, style: tricky, data: { value: tricky } })!;
    expect(page).toContain(`<script>${tricky}</script>`);
    expect(page).toContain(`<style>${tricky}</style>`);
    expect(page).toContain(JSON.stringify(tricky));
  });

  it("does not change the page before the parts", () => {
    const original = html(`${IDS}<p>$&</p>`);
    const page = buildPage(original, parts)!;
    expect(page.startsWith(original.slice(0, original.lastIndexOf("</body>")))).toBe(true);
  });
});

describe("escapeForScript", () => {
  it("escapes line separators that older script parsers reject in strings", () => {
    expect(escapeForScript('"a b "')).toBe('"a\\u2028b\\u2029"');
  });
});
