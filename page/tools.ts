import type { TextKey } from "../src/textKeys";
import type { Bar } from "./bar";
import type { Magnifier } from "./magnifier";

/**
 * What the left mouse button does. Pointer: select text, move the page or follow a link, as Tinymist does it.
 * Magnifier: magnify at once, everywhere on the page. Z switches (H J K L T G ? are Tinymist's keys), Esc goes
 * back to the pointer.
 */
const POINTER = `<svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path
  d="M2.2.8 10.4 6.6 6.7 7.2 8.7 10.9 7 11.7 5.1 8 2.2 10.6Z"/></svg>`;
const MAGNIFIER = `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"
  stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="5" r="3.8"/><path d="M7.9 7.9 11 11"/></svg>`;

function picture(svg: string): Element {
  const template = document.createElement("template");
  template.innerHTML = svg;
  return template.content.firstElementChild!;
}

export function startTools(
  magnifier: Magnifier,
  bar: Bar | undefined,
  texts: Record<TextKey, string>,
  signal: AbortSignal,
): void {
  const { pointer: pointerText, magnifier: magnifierText } = texts;
  let magnify = false;

  const before = bar?.addGroup();
  signal.addEventListener("abort", () => {
    while (before?.nextSibling) before.nextSibling.remove();
    before?.remove();
  });
  const pointerButton = bar?.addButton("tpp-pointer", picture(POINTER), () => use(false), pointerText);
  const magnifierButton = bar?.addButton("tpp-magnifier", picture(MAGNIFIER), () => use(true), magnifierText);

  function use(next: boolean): void {
    magnify = next;
    magnifier.turn(next);
    document.body.classList.toggle("tpp-magnifier-on", next);
    pointerButton?.setAttribute("aria-pressed", String(!next));
    magnifierButton?.setAttribute("aria-pressed", String(next));
    bar?.hold(next);
  }

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key.toLowerCase() !== "z" && !(e.key === "Escape" && magnify)) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // Esc would also end the reading mode
    use(!magnify);
  }, { capture: true, signal });

  use(false);
}
