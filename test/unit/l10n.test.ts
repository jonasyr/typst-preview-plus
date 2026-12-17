import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { pageTexts } from "../../src/texts";

// texts.ts imports `vscode`, which only the extension host provides: replace it with a stand-in that fills {n}.
vi.mock("vscode", () => ({
  l10n: {
    t: (message: string, ...args: string[]) =>
      message.replace(/\{(\d+)\}/g, (_match, index: string) => args[Number(index)] ?? ""),
  },
}));

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const readJson = (file: string): unknown => JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));

/** Every value of the form %key% in a JSON tree, as the keys without the percent signs. */
function placeholderKeys(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") {
    const match = /^%(.+)%$/.exec(value);
    if (match?.[1] !== undefined) found.push(match[1]);
  } else if (Array.isArray(value)) {
    for (const item of value) placeholderKeys(item, found);
  } else if (value !== null && typeof value === "object") {
    for (const item of Object.values(value)) placeholderKeys(item, found);
  }
  return found;
}

/** The first argument of every `vscode.l10n.t(...)` call in the source files of src/. */
function l10nMessages(): string[] {
  const srcDir = path.join(ROOT, "src");
  const messages: string[] = [];
  for (const name of readdirSync(srcDir).filter((file) => file.endsWith(".ts"))) {
    const file = ts.createSourceFile(name, readFileSync(path.join(srcDir, name), "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "t" &&
        ts.isPropertyAccessExpression(node.expression.expression) &&
        node.expression.expression.name.text === "l10n"
      ) {
        const [first] = node.arguments;
        if (first === undefined || !ts.isStringLiteralLike(first)) {
          throw new Error(`${name}: l10n.t must get a plain string literal as its first argument`);
        }
        messages.push(first.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return messages;
}

const placeholders = (text: string) => [...new Set(text.match(/\{\d+\}/g) ?? [])].sort();

describe("package.json texts", () => {
  const manifestKeys = [...new Set(placeholderKeys(readJson("package.json")))].sort();
  const english = Object.keys(readJson("package.nls.json") as object).sort();
  const german = Object.keys(readJson("package.nls.de.json") as object).sort();

  it("has an entry in both nls files for every %key% of package.json", () => {
    expect(manifestKeys.length).toBeGreaterThan(0);
    expect(english.filter((key) => !manifestKeys.includes(key))).toEqual([]);
    expect(manifestKeys.filter((key) => !english.includes(key))).toEqual([]);
    expect(manifestKeys.filter((key) => !german.includes(key))).toEqual([]);
  });

  it("has the same keys in the English and the German nls file, without unused ones", () => {
    expect(german).toEqual(english);
  });

  it("points package.json at the l10n folder", () => {
    expect((readJson("package.json") as { l10n?: string }).l10n).toBe("./l10n");
  });
});

describe("l10n bundle", () => {
  const messages = l10nMessages();
  const bundle = readJson("l10n/bundle.l10n.de.json") as Record<string, string>;

  it("finds the l10n.t messages in src/", () => {
    expect(messages.length).toBeGreaterThan(0);
  });

  it("has a German text for every message of src/", () => {
    expect(messages.filter((message) => typeof bundle[message] !== "string")).toEqual([]);
  });

  it("has no entry that no l10n.t call of src/ uses", () => {
    expect(Object.keys(bundle).filter((message) => !messages.includes(message))).toEqual([]);
  });

  it("has German texts with the same {n} placeholders as the English messages", () => {
    const mismatched = Object.entries(bundle)
      .filter(([message, german]) => placeholders(message).join() !== placeholders(german).join())
      .map(([message]) => message);
    expect(mismatched).toEqual([]);
  });
});

describe("pageTexts", () => {
  it("names Ctrl on Linux and Windows", () => {
    const texts = pageTexts("linux");
    expect(texts.smaller).toBe("Smaller (Ctrl+mouse wheel)");
    expect(texts.larger).toBe("Larger (Ctrl+mouse wheel)");
  });

  it("names Cmd on macOS", () => {
    const texts = pageTexts("darwin");
    expect(texts.smaller).toBe("Smaller (Cmd+mouse wheel)");
    expect(texts.larger).toBe("Larger (Cmd+mouse wheel)");
  });
});
