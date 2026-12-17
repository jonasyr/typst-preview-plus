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
    ).rejects.toThrow(/another window.*reload/is);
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

  it("removes old pages but keeps the newest ones and other files", async () => {
    writeFileSync(path.join(root, "other.txt"), "x");
    const old: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const file = await publishPage(root, `page ${i}`);
      utimesSync(file, 1000 + i, 1000 + i);
      old.push(path.basename(file));
    }
    const latest = await publishPage(root, "latest");
    const left = readdirSync(root);
    expect(left).toContain("other.txt");
    expect(left).toContain(path.basename(latest));
    expect(left.filter((name) => name.startsWith("preview-"))).toHaveLength(8);
    expect(left).not.toContain(old[0]);
    expect(left).toContain(old[11]);
  });
});
