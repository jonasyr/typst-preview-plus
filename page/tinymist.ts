/**
 * Everything we know about the preview page of Tinymist. No other module names its elements or classes,
 * so a change in Tinymist is answered here.
 */

/** Factors that one step of Ctrl+mouse wheel goes through; a copy of Tinymist's table. 1 is the full width. */
export const ZOOM_STEPS: readonly number[] = [
  0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.3, 1.5, 1.7, 1.9, 2.1, 2.4, 2.7, 3, 3.3, 3.7, 4.1, 4.6, 5.1,
  5.7, 6.3, 7, 7.7, 8.5, 9.4, 10,
];

/** Tinymist forgets the position described at `holdScrollEvents` after 600 ms. */
const FORGOTTEN_MS = 700;

export interface Size {
  width: number;
  height: number;
}

export interface Tinymist {
  /** Scrolls the document. The document is always fitted to its width, times the zoom factor. */
  scroller: HTMLElement;
  /** Holds the drawn document. */
  app: HTMLElement;
  container: HTMLElement;
  pages(): SVGGElement[];
  /** The drawn document; Tinymist replaces its content on every redraw. */
  svg(): SVGSVGElement | null;
  /** Goes one of the `zoomSteps` up (1) or down (-1). Drawn in one of the next frames. */
  stepZoom(direction: 1 | -1): void;
  zoomSteps: readonly number[];
  /** Fits the document to a changed width of the scroller. */
  redraw(): void;
  isLink(target: EventTarget | null): boolean;
  /** The line of text at an element, if a click there can lead to the source. */
  textAt(target: EventTarget | null): Element | null;
  onRedraw(listener: () => void): void;

  /** Size of a page in pt. */
  sizeOf(page: SVGGElement): Size;
  /** Upper edge of a page in the window. Its bounding box would start at its first printed line. */
  topOf(page: SVGGElement): number;
  /** Index of the page in the middle of the window. */
  middlePage(): number;
  /** Px per pt as shown at the moment, or 0 without a document. */
  scale(): number;
  /** The drawn pages and their paper, in drawing order. */
  layers(): Element[];
  /** True while the page shows the small overview that Tinymist puts into the side bar. */
  isOverview(): boolean;
  /** Stops colouring the text under the mouse, which promises a jump on every click. */
  removeHoverColour(): void;
}

/**
 * When the width changes, Tinymist remembers the position and restores it on every redraw until 600 ms pass
 * without one. But scrolling makes it redraw after 500 ms, so it would undo any scrolling in this time, ours and
 * the user's. Until it has forgotten the position, it does not hear of the scrolling; then it is told once.
 */
function holdScrollEvents(scroller: HTMLElement, app: HTMLElement): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let scrolled = false;
  const hold = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      if (scrolled) scroller.dispatchEvent(new Event("scroll"));
      scrolled = false;
    }, FORGOTTEN_MS);
  };
  window.addEventListener("resize", hold);
  new MutationObserver(() => {
    if (timer !== undefined) hold();
  }).observe(app, { childList: true, subtree: true });
  // After the listeners of our modules, which need these events, but before Tinymist adds its own on load.
  queueMicrotask(() => {
    scroller.addEventListener("scroll", (e) => {
      if (timer === undefined) return;
      scrolled = true;
      e.stopImmediatePropagation();
    });
  });
}

const element = (target: EventTarget | null): Element | null => (target instanceof Element ? target : null);

/** The preview page, or null if it is not built the way we know. */
export function findPage(): Tinymist | null {
  const container = document.getElementById("typst-container");
  const scroller = document.getElementById("typst-container-main");
  const app = document.getElementById("typst-app");
  if (!container || !scroller || !app) return null;

  const svg = () => app.querySelector<SVGSVGElement>("svg.typst-doc");
  const pages = () => [...app.querySelectorAll<SVGGElement>("g.typst-page[data-page-width]")];
  const isLink = (target: EventTarget | null) => Boolean(element(target)?.closest("a, .pseudo-link"));
  const topOf = (page: SVGGElement) => page.getScreenCTM()?.f ?? 0;

  holdScrollEvents(scroller, app);

  return {
    scroller,
    app,
    container,
    pages,
    svg,
    zoomSteps: ZOOM_STEPS,
    stepZoom(direction) {
      scroller.dispatchEvent(
        new WheelEvent("wheel", {
          ctrlKey: true,
          deltaY: direction * -1000,
          bubbles: true,
          cancelable: true,
          clientX: document.documentElement.clientWidth / 2,
          clientY: scroller.offsetHeight / 2,
        }),
      );
    },
    redraw: () => void window.dispatchEvent(new Event("resize")),
    isLink,
    textAt: (target) => (isLink(target) ? null : (element(target)?.closest(".typst-text") ?? null)),
    onRedraw: (listener) => new MutationObserver(listener).observe(app, { childList: true, subtree: true }),
    sizeOf: (page) => ({ width: Number(page.dataset.pageWidth), height: Number(page.dataset.pageHeight) }),
    topOf,
    middlePage() {
      const middle = scroller.getBoundingClientRect().top + scroller.offsetHeight / 2;
      return Math.max(0, pages().filter((page) => topOf(page) <= middle).length - 1);
    },
    scale() {
      const drawn = svg();
      const width = Number(drawn?.dataset.width);
      return drawn && width ? drawn.getBoundingClientRect().width / width : 0;
    },
    layers: () => [...(svg()?.children ?? [])].filter((child) => child.matches("g, rect.typst-page-inner")),
    isOverview: () => container.classList.contains("content-preview"),
    removeHoverColour() {
      for (const sheet of document.styleSheets) {
        for (let i = sheet.cssRules.length - 1; i >= 0; i -= 1) {
          const rule = sheet.cssRules[i];
          if (rule instanceof CSSStyleRule && rule.selectorText === ".typst-text:hover") sheet.deleteRule(i);
        }
      }
    },
  };
}
