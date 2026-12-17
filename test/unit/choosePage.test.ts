import { describe, expect, it } from "vitest";
import { choosePage } from "../../src/choosePage";
import { REQUIRED } from "../../src/pageBuilder";

const ids = (skip = "") => REQUIRED.filter((id) => id !== skip).map((id) => `<div id="${id}"></div>`).join("");
const html = (skip?: string) => `<html><body>${ids(skip)}</body></html>`;
const load = async () => ({ script: "run();", style: "a{}", data: {} });

describe("choosePage", () => {
  it("builds our page when all is fine", async () => {
    const chosen = await choosePage(html(), load);
    expect(chosen.problem).toBeNull();
    expect(chosen.page).toContain("run();");
  });

  it("gives Tinymist's page unchanged when an element is missing", async () => {
    const original = html("typst-app");
    expect(await choosePage(original, load)).toEqual({ page: original, problem: "changed" });
  });

  it("gives Tinymist's page unchanged when one of our files is missing", async () => {
    const original = html();
    const chosen = await choosePage(original, async () => {
      throw new Error("ENOENT");
    });
    expect(chosen).toEqual({ page: original, problem: "missingFile" });
  });
});
