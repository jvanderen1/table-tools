import { useLayoutEffect, useState, useRef } from "react";
import { onReplacement, storeGet, storeSet } from "./kv";
import { prefix } from "./sync/sections";

/** Saved state that survives refresh. `loadStore()` fills it before the app renders. */
export function usePersistentState<T>(key: string, defaultValue: T) {
  const storageKey = prefix + key;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = storeGet(storageKey);
      if (raw == null) return defaultValue;
      return JSON.parse(raw) as T;
    } catch {
      return defaultValue;
    }
  });

  const external = useRef<{ value: T } | null>(null);
  useLayoutEffect(
    () =>
      onReplacement(storageKey, () => {
        const raw = storeGet(storageKey);
        const next = raw === null ? defaultValue : (JSON.parse(raw) as T);
        external.current = { value: next };
        setValue(next);
      }),
    [storageKey, defaultValue],
  );

  useLayoutEffect(() => {
    if (!external.current || external.current.value !== value)
      storeSet(storageKey, JSON.stringify(value));
    external.current = null;
  }, [storageKey, value]);

  return [value, setValue] as const;
}
