import { lazy, type ComponentType } from "react";
import { PageUnavailable } from "../ui/PageUnavailable";

/** Intent and navigation share one import. A missed prefetch can be retried on tap. */
export function lazyPage<P extends object>(importPage: () => Promise<ComponentType<P>>) {
  let pending: Promise<ComponentType<P>> | undefined;
  function load() {
    return (pending ??= importPage().catch((error) => {
      pending = undefined;
      throw error;
    }));
  }

  const Page = lazy(() =>
    load().then(
      (component) => ({ default: component }),
      () => ({ default: PageUnavailable }),
    ),
  );
  return Object.assign(Page, {
    preload() {
      void load().catch(() => {
        // Speculative loading is optional. Surface errors only on navigation.
      });
    },
  });
}

export function onIntent(prepare?: () => void) {
  return {
    // Touch browsers can synthesize an enter on a control newly laid out
    // beneath the previous tap. A press or focus is still a useful signal.
    onPointerEnter:
      prepare &&
      ((event: { pointerType: string }) => {
        if (
          event.pointerType !== "touch" &&
          window.matchMedia("(any-hover: hover)").matches
        )
          prepare();
      }),
    onFocus: prepare,
    onPointerDown: prepare,
  };
}

/** Give the active screen priority, then prepare one likely next screen per idle period. */
export function warmWhenIdle(pages: { preload: () => void }[]) {
  let cancel: (() => void) | undefined;
  let index = 0;
  function schedule() {
    const page = pages[index++];
    if (!page) return;
    const run = () => {
      const { connection } = navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      };
      if (
        document.hidden ||
        !navigator.onLine ||
        connection?.saveData ||
        connection?.effectiveType?.endsWith("2g")
      )
        return;
      page.preload();
      schedule();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 2500 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(run, 600);
      cancel = () => window.clearTimeout(id);
    }
  }
  schedule();
  return () => cancel?.();
}

/** Frame the controls once on entry, never in response to a roll. Prefer
 * scrolling the whole phone header away to leaving half a portrait visible. */
export function fitPageControls(
  root: HTMLElement,
  primary: Element,
  { secondary, keepStart }: { secondary?: Element | null; keepStart?: boolean } = {},
) {
  // The keyboard can change the height mid-entry. Only reframe when
  // the layout width changes (for instance, when rotating the phone).
  let width = root.clientWidth;
  function onResize() {
    if (width === root.clientWidth) return;
    width = root.clientWidth;
    frame();
  }
  function frame() {
    const viewport = root.getBoundingClientRect();
    const overflow = (el: Element) =>
      root.scrollTop + el.getBoundingClientRect().bottom - viewport.bottom + 8;
    let top = Math.max(0, overflow(primary));
    const header = root.querySelector("header");
    // A secondary action may use the header space but shouldn't displace stats.
    if (header?.offsetHeight && overflow(secondary ?? primary) > 0) {
      const statsTop =
        root.scrollTop +
        header.getBoundingClientRect().bottom -
        viewport.top +
        parseFloat(getComputedStyle(header).marginBottom);
      top = Math.max(top, statsTop);
    }
    // Keep the start visible below the sticky modes when the controls can't
    // all fit, for example in landscape or with enlarged system text.
    if (keepStart) {
      const inset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      const start = root.scrollTop + primary.getBoundingClientRect().top - viewport.top;
      // Switching to a shorter subpage shouldn't move the tabs under the finger.
      top = Math.min(Math.max(root.scrollTop, top), Math.max(0, start - inset));
    }
    root.scrollTop = top;
  }
  frame();
  window.addEventListener("resize", onResize);
  return () => window.removeEventListener("resize", onResize);
}
