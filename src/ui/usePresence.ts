import { useLayoutEffect, useState, type RefObject } from "react";

/** Retain a visibility flag or the last message until its exit finishes.
 * Only watch the surface itself. Its children can have infinite spinner animations. */
export function usePresence<T extends boolean | object | null>(
  value: T,
  ref: RefObject<HTMLElement | null>,
) {
  const [present, setPresent] = useState(value);
  if (value && value !== present) setPresent(value);

  useLayoutEffect(() => {
    if (value || !present) return;
    const motion = ref.current?.getAnimations?.() ?? [];
    if (!motion.length) {
      // Reduced motion, or closed before the first paint.
      setPresent(value);
      return;
    }
    let canceled = false;
    void Promise.allSettled(motion.map((animation) => animation.finished)).then(() => {
      if (!canceled) setPresent(value);
    });
    return () => {
      canceled = true;
    };
  }, [value, present, ref]);

  return present;
}
