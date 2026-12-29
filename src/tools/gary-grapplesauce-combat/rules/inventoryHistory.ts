import type { HistoryEntry } from "../../../lib/useUndoableState";
import type { Inventory, InventoryItem } from "./inventoryData";

type Step = HistoryEntry<Inventory>;
type Packed = Omit<Step, "state"> & { coins: Inventory["coins"]; refs: number[] };
type Timeline = { past: Step[]; future: Step[] };

// Keep item versions independent of the live inventory. Undo must still work
// after deletion, a reorder, an attunement swap or a coalesced coin edit.
// Re-encoding after an edit must not expand the untouched steps, either.
const packed = new WeakMap<
  Step,
  { refs: number[]; items: string[]; coins: Inventory["coins"] }
>();
const encoded = new WeakMap<InventoryItem, string>();
function serialize(item: InventoryItem) {
  let raw = encoded.get(item);
  if (!raw) {
    raw = JSON.stringify(item);
    encoded.set(item, raw);
  }
  return raw;
}

export const inventoryHistory = {
  encode(past: Step[], future: Step[]) {
    const dictionary = new Map<string, number>();
    function index(raw: string) {
      if (!dictionary.has(raw)) dictionary.set(raw, dictionary.size);
      return dictionary.get(raw)!;
    }
    function pack(entry: Step): Packed {
      const { id, at, label, key } = entry;
      const saved = packed.get(entry);
      const refs = saved
        ? saved.refs.map((ref) => index(saved.items[ref]!))
        : entry.state.items.map((item) => index(serialize(item)));
      return { id, at, label, key, refs, coins: saved?.coins ?? entry.state.coins };
    }
    const undo = past.map(pack),
      redo = future.map(pack);
    return JSON.stringify({ version: 2, undo, redo, items: [...dictionary.keys()] });
  },
  decode(raw: string): Timeline {
    const data = JSON.parse(raw);
    if (data?.version === undefined) return data;
    if (data.version !== 2 || !Array.isArray(data.items))
      throw new Error("Unknown Gear history");
    const items = data.items as string[];
    const decoded: InventoryItem[] = [];
    function itemAt(index: number) {
      return (decoded[index] ??= JSON.parse(items[index]!));
    }
    function unpack({ coins, refs, ...step }: Packed): Step {
      if (
        !Array.isArray(refs) ||
        !refs.every((i) => Number.isSafeInteger(i) && i >= 0 && i < items.length)
      )
        throw new Error("Invalid Gear history");
      // The toolbar and History only need labels and timestamps. Parse older
      // item versions on demand and share each immutable object across steps.
      let state: Inventory | undefined;
      const entry = {
        ...step,
        get state() {
          return (state ??= { coins, items: refs.map(itemAt) });
        },
      };
      packed.set(entry, { refs, items, coins });
      return entry;
    }
    return { past: data.undo.map(unpack), future: data.redo.map(unpack) };
  },
};
