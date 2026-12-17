import type { TextKey } from "./textKeys";

/** The texts of the preview page. English for now; Task 5 makes them translatable. Pure: must not import `vscode`. */
export function pageTexts(): Record<TextKey, string> {
  return {
    page: "Page (the arrow keys turn pages while the whole page is shown)",
    smaller: "Smaller (Ctrl+mouse wheel)",
    larger: "Larger (Ctrl+mouse wheel)",
    size: "Size, 100 % is the print size",
    fitPage: "Page",
    fitWidth: "Width",
    pointer: "Select text and move the page (Z switches)",
    magnifier: "Magnifier: hold the mouse button down on the page (Z switches, Esc ends)",
    view: "View",
  };
}
