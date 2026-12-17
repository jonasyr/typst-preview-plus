import type { PageSettings } from "../src/settings";
import type { Tinymist } from "./tinymist";

/**
 * Jump to the source. Tinymist jumps on every click, links included, and colours the text under the mouse.
 * Here a link only goes to its target, and with "ctrlClick" the rest needs Ctrl (Cmd on macOS).
 */
export function startJump(page: Tinymist, settings: PageSettings, signal: AbortSignal): void {
  const { jump } = settings;
  if (jump !== "click") page.removeHoverColour();

  const mark = document.createElement("div");
  mark.id = "tpp-mark";
  mark.hidden = true;
  let mouse: { x: number; y: number } | null = null; // last place over the window

  function showMark(ctrl: boolean): void {
    const ready = jump === "ctrlClick" && ctrl;
    // Asked anew each time: Tinymist replaces the drawn text.
    const text = ready && mouse ? page.textAt(document.elementFromPoint(mouse.x, mouse.y)) : null;
    page.scroller.classList.toggle("tpp-jump-ready", ready);
    mark.hidden = !text;
    if (!text) return;
    const box = text.getBoundingClientRect();
    Object.assign(mark.style, {
      left: `${box.left - 2}px`,
      top: `${box.top - 2}px`,
      width: `${box.width + 4}px`,
      height: `${box.height + 4}px`,
    });
  }
  const onKey = (e: KeyboardEvent) => showMark(e.ctrlKey || e.metaKey);

  window.addEventListener("keydown", onKey, { signal });
  window.addEventListener("keyup", onKey, { signal });
  window.addEventListener("blur", () => showMark(false), { signal });
  window.addEventListener("mousemove", (e) => {
    mouse = { x: e.clientX, y: e.clientY };
    showMark(e.ctrlKey || e.metaKey);
  }, { capture: true, signal });
  page.scroller.addEventListener("scroll", () => { mark.hidden = true; }, { passive: true, signal });

  // Registered before Tinymist's own listener on the same element, so it can stop that one. The link handlers
  // sit on the links themselves and have run by then.
  page.app.addEventListener("click", (e) => {
    const wanted = jump === "click" || (jump === "ctrlClick" && (e.ctrlKey || e.metaKey));
    if (!wanted || page.isLink(e.target)) {
      e.stopImmediatePropagation();
      return;
    }
    // Tinymist finds no source at the upper and lower edge of a line: aim at its middle.
    const text = e.isTrusted ? page.textAt(e.target) : null;
    if (!text) return;
    e.stopImmediatePropagation();
    const box = text.getBoundingClientRect();
    text.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        clientX: e.clientX,
        clientY: box.top + box.height / 2,
      }),
    );
  }, { signal });
  document.body.append(mark);
}
