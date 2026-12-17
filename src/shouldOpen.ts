import path from "node:path";
import type { OpenSettings } from "./settings";

export interface OpenedDocument {
  fileName: string;
  firstLine: string;
}

/** Whether the preview opens by itself for a document that was just opened. Pure: must not import `vscode`. */
export function shouldOpen(doc: OpenedDocument, settings: OpenSettings): boolean {
  const name = path.basename(doc.fileName);
  switch (settings.mode) {
    case "off":
      return false;
    case "all":
      return path.extname(name).toLowerCase() === ".typ";
    case "pattern":
      return settings.files.includes(name) && doc.firstLine.startsWith(settings.firstLine);
  }
}
