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
