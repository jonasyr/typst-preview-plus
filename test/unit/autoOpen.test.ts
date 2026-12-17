import { describe, expect, it } from "vitest";
import { openSettings, type OpenSettings } from "../../src/settings";
import { shouldOpen } from "../../src/shouldOpen";

const doc = (fileName: string, firstLine = "") => ({ fileName, firstLine });
const settings = (values: Partial<OpenSettings>): OpenSettings => ({ mode: "pattern", files: ["main.typ"], firstLine: "", ...values });

describe("shouldOpen", () => {
  it("never opens with off", () => {
    expect(shouldOpen(doc("/work/main.typ"), settings({ mode: "off" }))).toBe(false);
  });

  it("opens every Typst file with all, whatever the pattern says", () => {
    const all = settings({ mode: "all", files: [], firstLine: "// never" });
    expect(shouldOpen(doc("/work/chapter one.typ", "= Title"), all)).toBe(true);
    expect(shouldOpen(doc("/work/LETTER.TYP"), all)).toBe(true);
    expect(shouldOpen(doc("/work/notes.md"), all)).toBe(false);
    expect(shouldOpen(doc("/work/typ"), all)).toBe(false);
  });

  it("compares the base name with pattern", () => {
    expect(shouldOpen(doc("/work/main.typ", "= Any line"), settings({}))).toBe(true);
    expect(shouldOpen(doc("/main.typ/other.typ"), settings({}))).toBe(false);
    expect(shouldOpen(doc("/work/not-main.typ"), settings({}))).toBe(false);
    expect(shouldOpen(doc("/work/main.typ"), settings({ files: [] }))).toBe(false);
  });

  it("compares the start of the first line with pattern", () => {
    const reports = settings({ files: ["main.typ", "handout.typ"], firstLine: "// report:" });
    expect(shouldOpen(doc("/work/handout.typ", "// report: slides"), reports)).toBe(true);
    expect(shouldOpen(doc("/work/main.typ", "see // report: slides"), reports)).toBe(false);
    expect(shouldOpen(doc("/work/main.typ"), reports)).toBe(false);
    expect(shouldOpen(doc("/work/chapter.typ", "// report: slides"), reports)).toBe(false);
  });
});

describe("openSettings", () => {
  it("has the defaults of the manifest", () => {
    expect(openSettings(() => undefined)).toEqual({ mode: "off", files: ["main.typ"], firstLine: "" });
  });

  it("reads the settings by their names", () => {
    const values: Record<string, unknown> = {
      openAutomatically: "pattern", "openPattern.files": ["a.typ"], "openPattern.firstLine": "//",
    };
    expect(openSettings((key) => values[key])).toEqual({ mode: "pattern", files: ["a.typ"], firstLine: "//" });
  });

  it("falls back on values of the wrong kind", () => {
    const values: Record<string, unknown> = {
      openAutomatically: true, "openPattern.files": ["a.typ", 3], "openPattern.firstLine": null,
    };
    expect(openSettings((key) => values[key])).toEqual({ mode: "off", files: ["a.typ"], firstLine: "" });
  });
});
