import type { PageSettings } from "../src/settings";
import type { Tinymist } from "./tinymist";

/** A lens that magnifies while the left mouse button is pressed on the page. */
export interface Magnifier {
  turn(on: boolean): void;
}

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 460;
const HEIGHT = 240;
/** Smallest distance of the lens from the edge of the window. */
const EDGE = 8;

export function startMagnifier(page: Tinymist, settings: PageSettings, signal: AbortSignal): Magnifier {
  const factor = settings.magnifierZoom;
  const lens = document.createElement("div");
  lens.id = "tpp-lens";
  lens.hidden = true;

  let on = false;
  let swallowClick = false; // the click that ends the magnifying
  let at = { x: 0, y: 0 };
  let parts = 0; // pages that got an id from us

  /** The lens draws the same vector page again, so it is sharp at any size. */
  function fill(svg: SVGSVGElement): void {
    const copy = document.createElementNS(SVG, "svg");
    for (const layer of page.layers()) {
      const box = layer.getBoundingClientRect();
      if (box.bottom < -window.innerHeight || box.top > 2 * window.innerHeight) continue;
      layer.id ||= `tpp-part-${(parts += 1)}`;
      const use = document.createElementNS(SVG, "use");
      use.setAttribute("href", `#${CSS.escape(layer.id)}`);
      copy.append(use);
    }
    copy.style.filter = getComputedStyle(svg).filter; // inverted colours in Tinymist's dark mode
    lens.replaceChildren(copy);
  }

  function move(svg: SVGSVGElement, x: number, y: number): void {
    at = { x, y };
    const toPage = svg.getScreenCTM()?.inverse();
    if (!toPage) return close();
    const { innerWidth, innerHeight } = window;
    const width = Math.min(WIDTH, innerWidth - 2 * EDGE);
    const height = Math.min(HEIGHT, innerHeight - 2 * EDGE);
    const middle = new DOMPoint(x, y).matrixTransform(toPage);
    const shown = { width: (width * toPage.a) / factor, height: (height * toPage.d) / factor };
    lens.firstElementChild?.setAttribute(
      "viewBox",
      `${middle.x - shown.width / 2} ${middle.y - shown.height / 2} ${shown.width} ${shown.height}`,
    );
    Object.assign(lens.style, {
      width: `${width}px`,
      height: `${height}px`,
      left: `${Math.max(EDGE, Math.min(innerWidth - width - EDGE, x - width / 2))}px`,
      top: `${Math.max(EDGE, Math.min(innerHeight - height - EDGE, y - height / 2))}px`,
    });
  }

  function close(): void {
    document.body.classList.remove("tpp-magnifying");
    lens.hidden = true;
    lens.replaceChildren();
  }

  /** Tinymist replaces the drawn pages after edits and redraws; the copies would point to nothing. */
  function refresh(): void {
    const svg = page.svg();
    if (lens.hidden || !svg) return;
    fill(svg);
    move(svg, at.x, at.y);
  }

  window.addEventListener("mousedown", (e) => {
    close();
    swallowClick = false;
    const svg = page.svg();
    if (!on || !svg || e.button !== 0 || e.ctrlKey || e.metaKey) return;
    if (!page.scroller.contains(e.target as Node)) return;
    e.preventDefault(); // no text selection
    e.stopImmediatePropagation(); // Tinymist would drag the page
    window.focus(); // preventDefault also keeps the focus elsewhere, and Z and Esc need it
    document.getSelection()?.removeAllRanges();
    document.body.classList.add("tpp-magnifying");
    lens.hidden = false;
    swallowClick = true;
    fill(svg);
    move(svg, e.clientX, e.clientY);
  }, { capture: true, signal });
  window.addEventListener("mousemove", (e) => {
    const svg = page.svg();
    if (lens.hidden || !svg) return;
    if (!(e.buttons & 1)) return close(); // released outside the window
    e.stopImmediatePropagation();
    e.preventDefault();
    move(svg, e.clientX, e.clientY);
  }, { capture: true, signal });
  window.addEventListener("mouseup", close, { capture: true, signal });
  window.addEventListener("blur", close, { signal });
  window.addEventListener("click", (e) => {
    if (swallowClick) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
    swallowClick = false;
  }, { capture: true, signal });
  page.scroller.addEventListener("scroll", refresh, { passive: true, signal });
  page.onRedraw(refresh, signal);
  signal.addEventListener("abort", () => lens.remove());
  document.body.append(lens);

  return {
    turn(next) {
      on = next;
      close();
    },
  };
}
