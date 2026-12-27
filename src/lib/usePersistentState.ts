import { useLayoutEffect, useState } from "react";
import { onReplacement, storeGet, storeSet } from "./kv";

/** Saved state that survives refresh. `loadStore()` fills it before the app renders. */
export function usePersistentState<T>(key: string, defaultValue: T) {
  const storageKey = `table-tools:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = storeGet(storageKey);
      if (raw == null) return defaultValue;
      return JSON.parse(raw) as T;
    } catch {
      return defaultValue;
    }
  });

  useLayoutEffect(
    () =>
      onReplacement(storageKey, () => {
        const raw = storeGet(storageKey);
        if (raw !== null) setValue(JSON.parse(raw) as T);
      }),
    [storageKey],
  );

  useLayoutEffect(() => {
    storeSet(storageKey, JSON.stringify(value));
  }, [storageKey, value]);

  return [value, setValue] as const;
}
