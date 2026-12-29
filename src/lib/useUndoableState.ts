import { useCallback, useLayoutEffect, useMemo, useReducer } from "react";
import { onReplacement, storeGet, storeSet } from "./kv";

/** One step in the timeline. `state` is what undo (past) or redo (future) restores. */
export type HistoryEntry<T> = {
  id: string;
  at: number;
  label: string;
  /** Changes with the same key inside the coalesce window merge into one step. */
  key: string;
  state: T;
};

export type Change = { label: string; key?: string } | null;

type Store<T> = {
  external?: boolean;
  restored?: boolean;
  value: T;
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
};

type Action<T> =
  | { type: "replace"; value: T }
  | { type: "set"; next: T | ((prev: T) => T); at: number; id: string; label?: string }
  | { type: "undo"; steps: number }
  | { type: "redo"; steps: number }
  | { type: "clear" };

type Options<T> = {
  /** Plain-language summary of prev → next, or null when nothing worth tracking changed. */
  describe: (prev: T, next: T) => Change;
  normalize?: (raw: T) => T;
  max?: number;
  coalesceMs?: number;
  history?: {
    encode: typeof encodeHistory<T>;
    decode: (raw: string) => Pick<Store<T>, "past" | "future">;
  };
};

export type Undoable<T> = {
  value: T;
  set: (next: T | ((prev: T) => T), label?: string) => void;
  undo: (steps?: number) => void;
  redo: (steps?: number) => void;
  /** Drop the timeline. The current value stays. */
  clear: () => void;
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
};

function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = storeGet(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

// Ignore malformed steps from storage before using them as cache keys or
// comparing a combat result with its previous state.
function restoreSteps<T>(entries: HistoryEntry<T>[] | undefined) {
  if (!Array.isArray(entries)) return [];
  return entries.filter(
    (step) => step && typeof step.label === "string" && "state" in step,
  );
}

// Entries are immutable. Coalescing and history travel create new entries,
// so only those entries need encoding. Evicted entries can be collected.
const encoded = new WeakMap<object, string>();

function encodeEntry<T>(entry: HistoryEntry<T>) {
  const cached = encoded.get(entry);
  if (cached !== undefined) return cached;
  const json = JSON.stringify(entry);
  encoded.set(entry, json);
  return json;
}

/** Keep the original wire format for backups, reloads and older installs. */
export function encodeHistory<T>(past: HistoryEntry<T>[], future: HistoryEntry<T>[]) {
  return `{"past":[${past.map(encodeEntry).join(",")}],"future":[${future.map(encodeEntry).join(",")}]}`;
}

/**
 * `usePersistentState` with an undo/redo timeline. The value keeps its usual
 * `table-tools:<key>` slot; the timeline lives in `table-tools:<key>-history`.
 */
function identity<T>(value: T) {
  return value;
}

export function useUndoableState<T>(
  key: string,
  defaultValue: T,
  {
    describe,
    normalize = identity,
    max = 40,
    coalesceMs = 600,
    history: codec,
  }: Options<T>,
): Undoable<T> {
  const valueKey = `table-tools:${key}`;
  const historyKey = `${valueKey}-history`;

  const reducer = useCallback(
    (s: Store<T>, a: Action<T>): Store<T> => {
      if (a.type === "replace")
        return { value: normalize(a.value), past: [], future: [], external: true };
      if (a.type === "set") {
        const next = normalize(
          typeof a.next === "function" ? (a.next as (prev: T) => T)(s.value) : a.next,
        );
        if (same(next, s.value)) return s;
        const change = a.label ? { label: a.label } : describe(s.value, next);
        if (!change) return { ...s, value: next, external: false };
        const changeKey = change.key ?? change.label;
        const last = s.past.at(-1);
        if (last && last.key === changeKey && a.at - last.at < coalesceMs) {
          const merged = describe(last.state, next);
          const past = s.past.slice(0, -1);
          return {
            value: next,
            future: [],
            past: merged ? [...past, { ...last, at: a.at, label: merged.label }] : past,
          };
        }
        return {
          value: next,
          future: [],
          past: [
            ...s.past,
            { id: a.id, at: a.at, label: change.label, key: changeKey, state: s.value },
          ].slice(-max),
        };
      }

      if (a.type === "clear") {
        if (s.past.length === 0 && s.future.length === 0) return s;
        return { value: s.value, past: [], future: [] };
      }

      let { value, past, future } = s;
      if (a.type === "undo") {
        for (let i = 0; i < a.steps && past.length > 0; i++) {
          const entry = past[past.length - 1];
          if (!entry) break;
          past = past.slice(0, -1);
          future = [{ ...entry, state: value }, ...future];
          value = normalize(entry.state);
        }
      } else {
        for (let i = 0; i < a.steps && future.length > 0; i++) {
          const entry = future[0];
          if (!entry) break;
          future = future.slice(1);
          past = [...past, { ...entry, state: value }];
          value = normalize(entry.state);
        }
      }
      return { value, past, future };
    },
    [describe, normalize, max, coalesceMs],
  );

  const [store, dispatch] = useReducer(reducer, undefined, (): Store<T> => {
    let history: Partial<Store<T>> = {};
    try {
      const raw = storeGet(historyKey);
      if (raw) history = codec ? codec.decode(raw) : JSON.parse(raw);
    } catch {
      // A damaged timeline must not block access to the current sheet.
    }
    return {
      value: normalize(read(valueKey, defaultValue)),
      restored: true,
      past: restoreSteps(history?.past),
      future: restoreSteps(history?.future),
    };
  });

  useLayoutEffect(
    () =>
      onReplacement(valueKey, () => {
        dispatch({ type: "replace", value: read(valueKey, defaultValue) });
      }),
    [valueKey, defaultValue],
  );
  useLayoutEffect(() => {
    if (!store.external) storeSet(valueKey, JSON.stringify(store.value));
  }, [valueKey, store.value, store.external]);
  useLayoutEffect(() => {
    // The restored history is already on disk. Avoid serializing every snapshot
    // before first paint, even if Strict Mode remounts this effect.
    if (!store.restored && !store.external)
      storeSet(historyKey, (codec?.encode ?? encodeHistory)(store.past, store.future));
  }, [historyKey, codec, store.past, store.future, store.external, store.restored]);

  const set = useCallback((next: T | ((prev: T) => T), label?: string) => {
    dispatch({
      type: "set",
      label,
      next,
      at: Date.now(),
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    });
  }, []);
  const undo = useCallback((steps = 1) => dispatch({ type: "undo", steps }), []);
  const redo = useCallback((steps = 1) => dispatch({ type: "redo", steps }), []);
  const clear = useCallback(() => dispatch({ type: "clear" }), []);

  return useMemo(
    () => ({
      value: store.value,
      set,
      undo,
      redo,
      clear,
      past: store.past,
      future: store.future,
    }),
    [store, set, undo, redo, clear],
  );
}
