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
  onChange(listener: () => void): void;
}

/** Factor of one step below the full width. */
const STEP = 1.1;
const SMALLEST_PX = 120;
/** The page is drawn sharply after this pause; drawing takes up to 0.5 s on slow computers. */
const SHARP_MS = 350;
/** Tinymist may restore its own scroll position up to about 600 ms after drawing. */
const KEEP_MS = 800;
const WHEEL_STEP = 20;
const PX_PER_LINE = 20;

/** A running zoom: the wanted size, and the point of the window whose content stays in place. */
interface Zooming {
  width: number;
  level: number;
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
  const listeners: (() => void)[] = [];

  let mode: "auto" | "page" | "width" | "free" = settings.fit;
  let freeWidth = 0; // width of the scroller in "free"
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

  function layout(): void {
    const { width, height } = sheet();
    if (!width || !height) return;
    const space = room();
    endZooming();
    let wanted = space.width;
    if (mode === "free") wanted = Math.min(freeWidth, space.width);
    else {
      goToLevel(fullWidth);
      if (showsWholePage()) wanted = Math.min(space.width, (space.height * width) / height);
    }
    const narrow = wanted < space.width - 1;
    scroller.classList.toggle("tpp-narrow", narrow);
    const css = narrow ? `${Math.floor(wanted)}px` : "";
    if (css !== setWidth) {
      setWidth = css;
      scroller.style.width = css;
      scroller.style.margin = narrow ? "0 auto" : "";
      page.redraw();
    }
    changed();
  }

  // While you zoom, the drawn page is only scaled; it is drawn sharply once you pause.
  function zoom(direction: 1 | -1, at?: MouseEvent): void {
    if (!page.pages().length) return;
    const space = room();
    const fills = level > fullWidth || (direction > 0 && scroller.offsetWidth >= space.width - 1);
    zooming ??= {
      width: scroller.offsetWidth,
      level,
      // A page narrower than the window stays in its middle.
      x: at && fills ? at.clientX : space.width / 2,
      y: at ? at.clientY : space.height / 2,
    };
    const z = zooming;
    if (direction > 0 ? z.width >= space.width - 1 : z.level > fullWidth) {
      z.width = space.width;
      z.level = Math.max(fullWidth, Math.min(zoomSteps.length - 1, z.level + direction));
    } else {
      z.width = Math.max(SMALLEST_PX, Math.min(space.width, direction > 0 ? z.width * STEP : z.width / STEP));
    }
    const drawn = scroller.offsetWidth * zoomSteps[level]!;
    scroller.classList.add("tpp-zooming");
    scroller.style.transformOrigin = `${z.x - scroller.offsetLeft}px ${z.y - scroller.offsetTop}px`;
    scroller.style.transform = `scale(${(z.width * zoomSteps[z.level]!) / drawn})`;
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
    const z = zooming;
    const matrix = page.svg()?.getScreenCTM();
    if (!z || !matrix) return endZooming();
    const place = new DOMPoint(z.x, z.y).matrixTransform(matrix.inverse());
    endZooming();
    const before = page.svg()?.getScreenCTM()?.a ?? 0;
    mode = "free";
    freeWidth = z.width;
    goToLevel(z.level);
    layout();
    // Tinymist draws in one of the next frames. Keep the place from then on, until you scroll yourself.
    let frames = 0;
    const settle = () => {
      if (zooming) return;
      const now = page.svg()?.getScreenCTM()?.a;
      frames += 1;
      if (now === undefined || (Math.abs(now - before) < 1e-6 && frames < 20)) {
        requestAnimationFrame(settle);
        return;
      }
      kept = { place, x: z.x, y: z.y, until: performance.now() + KEEP_MS };
      keepPlace();
    };
    requestAnimationFrame(settle);
  }

  function keepPlace(): void {
    if (!kept || zooming) return;
    if (performance.now() > kept.until) {
      kept = null;
      return;
    }
    const matrix = page.svg()?.getScreenCTM();
    if (!matrix) return;
    const now = kept.place.matrixTransform(matrix);
    const [dx, dy] = [now.x - kept.x, now.y - kept.y];
    if (Math.hypot(dx, dy) > 1) scroller.scrollBy(dx, dy);
  }

  /** Shows the next or previous page, in the middle of the window if it is smaller. */
  function turn(direction: 1 | -1): void {
    const target = page.pages()[page.middlePage() + direction];
    if (!target) return;
    const beside = scroller.offsetHeight - page.sizeOf(target).height * page.scale();
    const top = page.topOf(target) - scroller.getBoundingClientRect().top;
    scroller.scrollBy({ top: top - Math.max(0, beside / 2) });
  }

  scroller.addEventListener("scroll", keepPlace, { passive: true, signal });
  for (const type of ["wheel", "mousedown", "keydown"]) {
    window.addEventListener(type, () => { kept = null; }, { capture: true, passive: true, signal });
  }
  window.addEventListener("resize", (e) => { if (e.isTrusted) layout(); }, { signal });

  let distance = 0;
  window.addEventListener("wheel", (e) => {
    if (!e.isTrusted) return; // our own step for Tinymist
    const pixels = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY : e.deltaY * PX_PER_LINE;
    if (e.ctrlKey) { // instead of Tinymist, so that the buttons and the wheel share one state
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

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || fitted() !== "page") return;
    const forward = e.key === "ArrowRight" || e.key === "PageDown";
    if (!forward && e.key !== "ArrowLeft" && e.key !== "PageUp") return;
    e.preventDefault();
    turn(forward ? 1 : -1);
  }, { signal });

  let known = ""; // sheet of the last layout
  page.onRedraw(() => {
    const { width, height } = sheet();
    if (!width || known === `${width}x${height}`) return;
    known = `${width}x${height}`;
    layout();
  });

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
    onChange: (listener) => void listeners.push(listener),
  };
}
