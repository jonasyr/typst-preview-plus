import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { publishPage } from "../../src/pageFile";

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "tpp-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const busy = () => Object.assign(new Error("busy"), { code: "EBUSY" });

describe("publishPage", () => {
  it("writes the page, creates the folder and leaves no draft", async () => {
    const folder = path.join(root, "a", "b");
    const file = await publishPage(folder, "<html>one</html>");
    expect(path.dirname(file)).toBe(folder);
    expect(readFileSync(file, "utf8")).toBe("<html>one</html>");
    expect(readdirSync(folder)).toEqual([path.basename(file)]);
  });

  it("uses one name per content and different names for different content", async () => {
    const one = await publishPage(root, "one");
    expect(await publishPage(root, "one")).toBe(one);
    expect(await publishPage(root, "two")).not.toBe(one);
    expect(readFileSync(one, "utf8")).toBe("one");
  });

  it("repairs a file whose content differs", async () => {
    const file = await publishPage(root, "one");
    writeFileSync(file, "half");
    await publishPage(root, "one");
    expect(readFileSync(file, "utf8")).toBe("one");
  });

  it("accepts a refused rename when another window has meanwhile written the same content", async () => {
    let file = "";
    const result = await publishPage(root, "one", {
      rename: async (_from, to) => {
        file = to;
        writeFileSync(to, "one");
        throw busy();
      },
    });
    expect(result).toBe(file);
    expect(readdirSync(root)).toEqual([path.basename(file)]);
  });

  it("retries a refused rename and then succeeds", async () => {
    const { rename } = await import("node:fs/promises");
    let calls = 0;
    const file = await publishPage(root, "one", {
      wait: async () => {},
      rename: async (from, to) => {
        calls += 1;
        if (calls < 3) throw busy();
        await rename(from, to);
      },
    });
    expect(calls).toBe(3);
    expect(readFileSync(file, "utf8")).toBe("one");
  });

  it("gives up with a clear message and removes the draft", async () => {
    await expect(
      publishPage(root, "one", {
        wait: async () => {},
        rename: async () => {
          throw busy();
        },
      }),
    ).rejects.toThrow(/another program|permission/i);
    expect(readdirSync(root)).toEqual([]);
  });

  it("does not hide other errors", async () => {
    await expect(
      publishPage(root, "one", {
        rename: async () => {
          throw Object.assign(new Error("disk"), { code: "ENOSPC" });
        },
      }),
    ).rejects.toThrow("disk");
  });

  it("removes pages not used for 30 days, but keeps newer ones and other files", async () => {
    writeFileSync(path.join(root, "other.txt"), "x");
    const day = 86_400;
    const now = Date.now() / 1000;
    const old = await publishPage(root, "old");
    const recent = await publishPage(root, "recent");
    utimesSync(old, now - 31 * day, now - 31 * day);
    utimesSync(recent, now - 29 * day, now - 29 * day);
    const latest = await publishPage(root, "latest");
    const left = readdirSync(root);
    expect(left).not.toContain(path.basename(old));
    expect(left).toContain(path.basename(recent));
    expect(left).toContain(path.basename(latest));
    expect(left).toContain("other.txt");
  });

  it("renews the time of a page that is used again", async () => {
    const day = 86_400;
    const file = await publishPage(root, "one");
    utimesSync(file, Date.now() / 1000 - 40 * day, Date.now() / 1000 - 40 * day);
    expect(await publishPage(root, "one")).toBe(file);
    expect(readFileSync(file, "utf8")).toBe("one");
  });

  it("removes drafts older than a day only", async () => {
    const stale = path.join(root, "preview-aa.html.1.1.tmp");
    const fresh = path.join(root, "preview-bb.html.1.2.tmp");
    writeFileSync(stale, "x");
    writeFileSync(fresh, "x");
    const old = Date.now() / 1000 - 2 * 86_400;
    utimesSync(stale, old, old);
    await publishPage(root, "one");
    expect(readdirSync(root)).toContain(path.basename(fresh));
    expect(readdirSync(root)).not.toContain(path.basename(stale));
  });
});
