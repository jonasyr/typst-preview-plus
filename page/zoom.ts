import type { PageSettings } from "../src/settings";
import type { Tinymist } from "./tinymist";

/**
 * Size of the page: fitted to the window as a whole ("page") or to its width, or chosen with the mouse wheel
 * or the buttons ("free"). Up to the full width we change the width of the scroller, to which Tinymist always
 * fits the document; beyond that we use Tinymist's own zoom steps.
 */
export interface Zoom {
  /** One step larger (1) or smaller (-1), around the middle of the window. */
  step(direction: 1 | -1): void;
  fitPage(): void;
  fitWidth(): void;
  /** How the page is fitted at the moment, or null for a size of your own. */
  fitted(): "page" | "width" | null;
  onChange(listener: () => void, signal: AbortSignal): void;
}

/** Factor of one step below the full width. */
const STEP = 1.1;
const SMALLEST_PX = 120;
/** The page is drawn sharply after this pause; drawing takes up to 0.5 s on slow computers. */
const SHARP_MS = 350;
/** Tinymist may restore its own scroll position up to about 600 ms after drawing. */
const KEEP_MS = 800;
/** Time for Tinymist to draw a new size at all. */
const DRAW_MS = 1500;
const WHEEL_STEP = 20;
const PX_PER_LINE = 20;
/** Keys that zoom together with Ctrl (Cmd on macOS), as in Tinymist and in browsers. */
const ZOOM_KEYS: Partial<Record<string, 1 | -1>> = { "=": 1, "+": 1, "-": -1 };

/** A running zoom: the wanted width of the document in px, and the point of the window that keeps its content. */
interface Zooming {
  width: number;
  x: number;
  y: number;
  timer?: ReturnType<typeof setTimeout>;
}

/** A place in the document that belongs under a point of the window for a moment. */
interface Kept {
  place: DOMPoint;
  x: number;
  y: number;
  until: number;
}

export function startZoom(page: Tinymist, settings: PageSettings, signal: AbortSignal): Zoom {
  const { scroller, zoomSteps } = page;
  const fullWidth = zoomSteps.indexOf(1);
  const listeners = new Set<() => void>();

  let mode: "auto" | "page" | "width" | "free" = settings.fit;
  let freeWidth = 0; // width of the document in px in "free", also beyond the window
  let level = fullWidth; // index of Tinymist's zoom step
  let setWidth = ""; // width we have given the scroller
  let zooming: Zooming | null = null;
  let kept: Kept | null = null;

  const room = () => ({ width: document.documentElement.clientWidth, height: scroller.offsetHeight });
  const showsWholePage = () => {
    const { width, height } = room();
    return mode === "page" || (mode === "auto" && width > 1.3 * height);
  };
  const fitted = () => (mode === "free" ? null : showsWholePage() ? "page" : "width");
  const changed = () => listeners.forEach((listener) => listener());

  /** A sheet that every page fits on, in pt. Tinymist fits the widest page to the width. */
  function sheet() {
    const sizes = page.pages().map(page.sizeOf);
    return {
      width: Math.max(0, ...sizes.map((size) => size.width)),
      height: Math.max(0, ...sizes.map((size) => size.height)),
    };
  }

  function goToLevel(wanted: number): void {
    while (level < wanted) {
      page.stepZoom(1);
      level += 1;
    }
    while (level > wanted) {
      page.stepZoom(-1);
      level -= 1;
    }
  }

  /** The zoom step and the width of the scroller, at most the window, that give the document this width. */
  function split(total: number, space: number): { level: number; width: number } {
    if (total <= space + 1) return { level: fullWidth, width: total };
    const enough = zoomSteps.findIndex((factor) => factor * space >= total - 1);
    const found = enough < 0 ? zoomSteps.length - 1 : enough;
    return { level: found, width: Math.min(space, total / zoomSteps[found]!) };
  }

  function layout(): void {
    const { width, height } = sheet();
    if (!width || !height) return;
    const space = room();
    endZooming();
    let wanted = { level: fullWidth, width: space.width };
    if (mode === "free") wanted = split(freeWidth, space.width);
    else if (showsWholePage()) wanted.width = Math.min(space.width, (space.height * width) / height);
    goToLevel(wanted.level);
    const narrow = wanted.width < space.width - 1;
    // Without scrollbar only where there is nothing to scroll sideways.
    scroller.classList.toggle("tpp-narrow", narrow && wanted.level === fullWidth);
    const css = narrow ? `${Math.floor(wanted.width)}px` : "";
    if (css !== setWidth) {
      setWidth = css;
      scroller.style.width = css;
      scroller.style.margin = narrow ? "0 auto" : "";
      page.redraw();
    }
    changed();
  }

  /** The next width of the document: below the window's width by `STEP`, beyond it by Tinymist's zoom steps. */
  function nextWidth(width: number, direction: 1 | -1, space: number): number {
    const beyond = zoomSteps.slice(fullWidth).map((factor) => factor * space);
    if (direction > 0) {
      if (width < space - 1) return Math.min(space, width * STEP);
      return beyond.find((step) => step > width + 1) ?? width;
    }
    if (width > space + 1) return beyond.filter((step) => step < width - 1).at(-1) ?? space;
    return Math.max(SMALLEST_PX, width / STEP);
  }

  // While you zoom, the drawn page is only scaled; it is drawn sharply once you pause.
  function zoom(direction: 1 | -1, at?: MouseEvent): void {
    if (!page.pages().length) return;
    const space = room();
    const drawn = scroller.offsetWidth * zoomSteps[level]!;
    const fills = drawn > space.width + 1 || (direction > 0 && drawn >= space.width - 1);
    zooming ??= {
      width: drawn,
      // A page narrower than the window stays in its middle.
      x: at && fills ? at.clientX : space.width / 2,
      y: at ? at.clientY : space.height / 2,
    };
    const z = zooming;
    z.width = nextWidth(z.width, direction, space.width);
    scroller.classList.add("tpp-zooming");
    scroller.style.transformOrigin = `${z.x - scroller.offsetLeft}px ${z.y - scroller.offsetTop}px`;
    scroller.style.transform = `scale(${z.width / drawn})`;
    clearTimeout(z.timer);
    z.timer = setTimeout(sharpen, SHARP_MS);
    changed();
  }

  function endZooming(): void {
    if (!zooming) return;
    clearTimeout(zooming.timer);
    zooming = null;
    scroller.classList.remove("tpp-zooming");
    scroller.style.transform = scroller.style.transformOrigin = "";
  }

  function sharpen(): void {
    if (!zooming) return;
    const { x, y, width } = zooming;
    keep(x, y);
    endZooming();
    mode = "free";
    freeWidth = width;
    layout();
  }

  /**
   * Keeps what is under a point of the window there while Tinymist draws a new size in one of the next frames and
   * moves the document, until you scroll yourself.
   */
  function keep(x: number, y: number): void {
    const matrix = page.svg()?.getScreenCTM();
    if (!matrix) return;
    const running = kept !== null;
    const place = new DOMPoint(x, y).matrixTransform(matrix.inverse());
    kept = { place, x, y, until: performance.now() + DRAW_MS };
    if (!running) requestAnimationFrame(keepPlace);
  }
  function keepPlace(): void {
    if (!kept) return;
    if (zooming || performance.now() > kept.until) {
      kept = null;
      return;
    }
    requestAnimationFrame(keepPlace);
    const matrix = page.svg()?.getScreenCTM();
    if (!matrix) return;
    const now = kept.place.matrixTransform(matrix);
    const [dx, dy] = [now.x - kept.x, now.y - kept.y];
    if (Math.hypot(dx, dy) > 1) scroller.scrollBy(dx, dy);
  }

  function resized(): void {
    if (zooming) {
      sharpen();
      return;
    }
    const { width, height } = room();
    if (kept) Object.assign(kept, { x: width / 2, until: performance.now() + DRAW_MS });
    else if (mode === "free") keep(width / 2, height / 2);
    layout();
  }

  for (const type of ["wheel", "mousedown", "keydown"]) {
    // Not for the steps we send to Tinymist ourselves.
    window.addEventListener(type, (e) => { if (e.isTrusted) kept = null; }, { capture: true, passive: true, signal });
  }
  window.addEventListener("resize", (e) => { if (e.isTrusted) resized(); }, { signal });

  let distance = 0;
  window.addEventListener("wheel", (e) => {
    if (!e.isTrusted) return; // our own step for Tinymist
    const pixels = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY : e.deltaY * PX_PER_LINE;
    if (e.ctrlKey || e.metaKey) { // instead of Tinymist, so that the buttons and the wheel share one state
      if (!page.pages().length) return; // nothing to zoom: Tinymist may have a use for it
      e.preventDefault();
      e.stopImmediatePropagation();
      distance += pixels;
      if (Math.abs(distance) >= WHEEL_STEP) {
        zoom(distance > 0 ? -1 : 1, e);
        distance = 0;
      }
    } else if (!scroller.contains(e.target as Node)) { // beside a narrow page
      scroller.scrollBy({ top: pixels });
    }
  }, { capture: true, passive: false, signal });

  // Tinymist's own zoom keys, which it hears on the body: through our zoom, so that it keeps one state.
  window.addEventListener("keydown", (e) => {
    const direction = ZOOM_KEYS[e.key];
    if (!direction || !(e.ctrlKey || e.metaKey) || e.altKey || !page.pages().length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    zoom(direction);
  }, { capture: true, signal });

  // Tinymist's command "Reset Zoom" (Ctrl+0, Cmd+0 on macOS) sends this message to the page. We take it, so that
  // our zoom keeps one state, and go back to the fit setting instead of Tinymist's full width.
  window.addEventListener("message", (e) => {
    if ((e.data as { type?: unknown } | null)?.type !== "resetZoom") return;
    e.stopImmediatePropagation();
    kept = null;
    mode = settings.fit;
    layout();
  }, { capture: true, signal });

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || fitted() !== "page") return;
    const forward = e.key === "ArrowRight" || e.key === "PageDown";
    if (!forward && e.key !== "ArrowLeft" && e.key !== "PageUp") return;
    if (e.target instanceof Element && e.target.closest("button")) return; // the keys belong to the button
    e.preventDefault();
    page.showPage(page.currentPage() + (forward ? 1 : -1));
    changed(); // also if there was nothing to scroll
  }, { signal });

  let known = ""; // sheet of the last layout
  page.onRedraw(() => {
    if (kept) kept.until = performance.now() + KEEP_MS;
    const { width, height } = sheet();
    if (!width || known === `${width}x${height}`) return;
    known = `${width}x${height}`;
    layout();
  }, signal);

  return {
    step: (direction) => zoom(direction),
    fitPage() {
      mode = "page";
      layout();
    },
    fitWidth() {
      mode = "width";
      layout();
    },
    fitted,
    onChange(listener, signal) {
      listeners.add(listener);
      signal.addEventListener("abort", () => listeners.delete(listener));
    },
  };
}
