import { describe, expect, it } from "vitest";
import { PAGE_KEYS, pageSettings } from "../../src/settings";

const from = (values: Record<string, unknown>) => (key: string) => values[key];

describe("pageSettings", () => {
  it("returns the defaults for undefined values", () => {
    expect(pageSettings(from({}))).toEqual({
      bar: "onMovement",
      fit: "auto",
      jump: "ctrlClick",
      magnifier: true,
      magnifierZoom: 2.5,
    });
  });

  it("passes valid values through", () => {
    const values = { bar: "always", fit: "width", jump: "off", magnifier: false, magnifierZoom: 4 };
    expect(pageSettings(from(values))).toEqual(values);
  });

  it("clamps magnifierZoom into 1.5 to 8", () => {
    expect(pageSettings(from({ magnifierZoom: 99 })).magnifierZoom).toBe(8);
    expect(pageSettings(from({ magnifierZoom: 0 })).magnifierZoom).toBe(1.5);
  });

  it("falls back to the default for a non-numeric magnifierZoom", () => {
    expect(pageSettings(from({ magnifierZoom: "big" })).magnifierZoom).toBe(2.5);
    expect(pageSettings(from({ magnifierZoom: Number.NaN })).magnifierZoom).toBe(2.5);
  });

  it("falls back to the default for unknown enum values", () => {
    const s = pageSettings(from({ bar: "sometimes", fit: "tall", jump: "double" }));
    expect(s.bar).toBe("onMovement");
    expect(s.fit).toBe("auto");
    expect(s.jump).toBe("ctrlClick");
  });

  it("falls back to the default for a non-boolean magnifier", () => {
    expect(pageSettings(from({ magnifier: "yes" })).magnifier).toBe(true);
  });

  it("asks only for the keys listed in PAGE_KEYS", () => {
    const asked: string[] = [];
    pageSettings((key) => {
      asked.push(key);
      return undefined;
    });
    expect([...asked].sort()).toEqual([...PAGE_KEYS].sort());
  });
});
