import { useEffect, useEffectEvent } from "react";

export type Shortcut = { take(): string | undefined };

/** Deliver once, even when the destination screen is still loading or Strict Mode replays an effect. */
export function useShortcut(request: Shortcut | undefined, open: (id: string) => void) {
  const run = useEffectEvent(open);
  useEffect(() => {
    const id = request?.take();
    if (id) run(id);
  }, [request]);
}
