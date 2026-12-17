import type { PageSettings } from "../src/settings";
import type { TextKey } from "../src/textKeys";
import type { Tinymist } from "./tinymist";
import type { Zoom } from "./zoom";

/** The bar at the bottom: page number, size, and whatever buttons other modules add. */
export interface Bar {
  /** Starts a new group at the end of the bar. */
  addGroup(): void;
  /** Adds a button at the end of the bar; `content` is its visible text or a picture. */
  addButton(id: string, content: string | Element, onClick: () => void, title?: string): HTMLButtonElement;
  /** Keeps the bar visible, also without any movement. */
  hold(on: boolean): void;
}

const VISIBLE_MS = 1800;
const PX_PER_PT = 96 / 72;

export function startBar(
  page: Tinymist,
  settings: PageSettings,
  texts: Record<TextKey, string>,
  zoom: Zoom | undefined,
  signal: AbortSignal,
): Bar {
  const bar = document.createElement("div");
  bar.id = "tpp-bar";
  bar.hidden = true;
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", texts.view);

  function addLabel(id: string, title: string): HTMLElement {
    const label = document.createElement("span");
    label.id = id;
    label.title = title;
    bar.append(label);
    return label;
  }
  function addGroup(): void {
    bar.append(document.createElement("i"));
  }
  function addButton(id: string, content: string | Element, onClick: () => void, title?: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.id = id;
    button.type = "button";
    button.append(content);
    if (title) {
      button.title = title;
      button.setAttribute("aria-label", title);
    }
    button.addEventListener("click", onClick);
    bar.append(button);
    return button;
  }

  const number = addLabel("tpp-page", texts.page);
  addGroup();
  if (zoom) addButton("tpp-smaller", "−", () => zoom.step(-1), texts.smaller);
  const size = addLabel("tpp-zoom", texts.size);
  let fitPage: HTMLButtonElement | undefined;
  let fitWidth: HTMLButtonElement | undefined;
  if (zoom) {
    addButton("tpp-larger", "+", () => zoom.step(1), texts.larger);
    addGroup();
    fitPage = addButton("tpp-fit-page", texts.fitPage, zoom.fitPage);
    fitWidth = addButton("tpp-fit-width", texts.fitWidth, zoom.fitWidth);
  }

  let held = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function wake(): void {
    if (bar.hidden) return;
    bar.classList.add("tpp-visible");
    clearTimeout(timer);
    if (settings.bar === "always") return;
    timer = setTimeout(() => {
      if (!held && !bar.matches(":hover, :focus-within")) bar.classList.remove("tpp-visible");
    }, VISIBLE_MS);
  }

  let queued = false;
  /** Shows the current numbers; without a page there is no bar. */
  function update(): void {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const count = page.pages().length;
      const appears = bar.hidden && count > 0 && !page.isOverview();
      bar.hidden = !count || page.isOverview();
      if (bar.hidden) return;
      number.textContent = `${page.middlePage() + 1} / ${count}`;
      size.textContent = `${Math.round((page.scale() / PX_PER_PT) * 100)} %`;
      const fitted = zoom?.fitted();
      fitPage?.setAttribute("aria-pressed", String(fitted === "page"));
      fitWidth?.setAttribute("aria-pressed", String(fitted === "width"));
      if (appears) wake();
    });
  }
  const updateAndWake = () => {
    update();
    wake();
  };

  // After a click with the mouse the keys belong to the page again; with the keyboard the focus stays.
  bar.addEventListener("click", (e) => {
    if (e.detail > 0 && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  bar.addEventListener("mouseleave", wake);
  bar.addEventListener("focusin", wake);
  bar.addEventListener("focusout", wake);
  window.addEventListener("mousemove", wake, { signal });
  window.addEventListener("resize", updateAndWake, { signal });
  page.scroller.addEventListener("scroll", updateAndWake, { passive: true, signal });
  zoom?.onChange(updateAndWake);
  page.onRedraw(update);
  document.body.prepend(bar); // first with Tab, not after every link of the document

  return {
    addGroup,
    addButton,
    hold(on) {
      held = on;
      wake();
    },
  };
}
