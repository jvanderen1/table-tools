import type { HistoryEntry } from "../../../lib/useUndoableState";
import type { Inventory, InventoryItem } from "./inventoryData";

type Step = HistoryEntry<Inventory>;
type Packed = Omit<Step, "state"> & { coins: Inventory["coins"]; refs: number[] };
type Timeline = { past: Step[]; future: Step[] };

// Keep item versions independent of the live inventory. Undo must still work
// after deletion, a reorder, an attunement swap or a coalesced coin edit.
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
    function pack({ state, ...step }: Step): Packed {
      const refs = state.items.map((item) => {
        const raw = serialize(item);
        if (!dictionary.has(raw)) dictionary.set(raw, dictionary.size);
        return dictionary.get(raw)!;
      });
      return { ...step, coins: state.coins, refs };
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
      return {
        ...step,
        get state() {
          return (state ??= { coins, items: refs.map(itemAt) });
        },
      };
    }
    return { past: data.undo.map(unpack), future: data.redo.map(unpack) };
  },
};
