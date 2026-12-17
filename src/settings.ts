/** The settings of this extension, the only place with their names. Pure: must not import `vscode`. */

/** Section of the settings; every key below stands behind it. */
export const SECTION = "typstPreviewPlus";

export type Bar = "onMovement" | "always" | "off";
export type Fit = "auto" | "page" | "width";
export type Jump = "ctrlClick" | "click" | "off";

export interface PageSettings {
  bar: Bar;
  fit: Fit;
  jump: Jump;
  magnifier: boolean;
  magnifierZoom: number;
}

/** Setting keys below the `typstPreviewPlus.` prefix that the page reads. */
export const PAGE_KEYS: readonly string[] = ["bar", "fit", "jump", "magnifier", "magnifierZoom"];

const DEFAULTS: PageSettings = {
  bar: "onMovement",
  fit: "auto",
  jump: "ctrlClick",
  magnifier: true,
  magnifierZoom: 2.5,
};

const ZOOM_MIN = 1.5;
const ZOOM_MAX = 8;

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function zoom(value: unknown): number {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return DEFAULTS.magnifierZoom;
  }
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
}

/** Builds the page settings; `get` receives keys without the prefix and returns the raw value. */
export function pageSettings(get: (key: string) => unknown): PageSettings {
  const magnifier = get("magnifier");
  return {
    bar: oneOf(get("bar"), ["onMovement", "always", "off"], DEFAULTS.bar),
    fit: oneOf(get("fit"), ["auto", "page", "width"], DEFAULTS.fit),
    jump: oneOf(get("jump"), ["ctrlClick", "click", "off"], DEFAULTS.jump),
    magnifier: typeof magnifier === "boolean" ? magnifier : DEFAULTS.magnifier,
    magnifierZoom: zoom(get("magnifierZoom")),
  };
}

export type OpenMode = "off" | "all" | "pattern";

/** When the preview opens by itself. */
export interface OpenSettings {
  mode: OpenMode;
  /** With `pattern`: base names of the files. */
  files: readonly string[];
  /** With `pattern`: what the first line starts with; empty for any first line. */
  firstLine: string;
}

/** Builds the settings for automatic opening; `get` as in `pageSettings`. */
export function openSettings(get: (key: string) => unknown): OpenSettings {
  const files = get("openPattern.files");
  const firstLine = get("openPattern.firstLine");
  return {
    mode: oneOf(get("openAutomatically"), ["off", "all", "pattern"], "off"),
    files: Array.isArray(files) ? files.filter((name) => typeof name === "string") : ["main.typ"],
    firstLine: typeof firstLine === "string" ? firstLine : "",
  };
}
