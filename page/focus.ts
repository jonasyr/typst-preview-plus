/**
 * Takes the keyboard focus back when VS Code has given it to this preview but the page lost it. On macOS that happens
 * when Zen Mode goes into the system's own full screen: the preview element keeps the focus in VS Code, the page
 * inside loses it, and VS Code passes no focus on to an element that already has it. Keys would then go nowhere.
 */
export function startFocus(signal: AbortSignal): void {
  const host = window.frameElement;
  if (!host) return;
  const check = () => {
    const outer = host.ownerDocument;
    if (!document.hasFocus() && outer.hasFocus() && outer.activeElement === host) window.focus();
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(check, 300);
  };
  // Entering and leaving the full screen resizes the page.
  window.addEventListener("resize", later, { signal });
  signal.addEventListener("abort", () => clearTimeout(timer));
  later();
}
