// bun scripts/bench-history.ts
// Time serialization only. The saved bytes and database transaction are unchanged.
import { encodeHistory, type HistoryEntry } from "../src/lib/useUndoableState";
import { DEFAULT_INVENTORY } from "../src/tools/gary-grapplesauce-combat/rules/inventoryData";
import { DEFAULT_SHEET } from "../src/tools/gary-grapplesauce-combat/rules/sheet";
import { beginSession } from "../src/tools/gary-grapplesauce-combat/rules/sessionStats";

function bench<T>(name: string, snapshot: (n: number) => T) {
  const entries: HistoryEntry<T>[] = Array.from({ length: 240 }, (_, i) => ({
    at: 1700000000000 + i,
    id: "id-" + i,
    key: name,
    label: "Change " + i,
    state: snapshot(i),
  }));
  const normal: number[] = [];
  const cached: number[] = [];
  for (let i = 0; i < entries.length; i++) {
    const past = entries.slice(Math.max(0, i - 39), i + 1);
    const start = performance.now();
    const before = JSON.stringify({ past, future: [] });
    const split = performance.now();
    const after = encodeHistory(past, []);
    const end = performance.now();
    if (before !== after) throw new Error("Saved data changed");
    if (i >= 40) {
      normal.push(split - start);
      cached.push(end - split);
    }
  }
  const median = (times: number[]) =>
    times.sort((a, b) => a - b)[Math.floor(times.length / 2)]!.toFixed(3);
  console.log(
    `${name} · ${normal.length} edits with 40 steps · median ${median(normal)} ms before, ${median(cached)} ms cached`,
  );
}

bench("250 items", (n) => ({
  coins: { ...DEFAULT_INVENTORY.coins, gp: n },
  items: Array.from({ length: 250 }, (_, i) => ({
    ...DEFAULT_INVENTORY.items[i % DEFAULT_INVENTORY.items.length],
    id: "item-" + i,
    note: `Found in room ${i} · "Keep this"\nPack #${i % 4}`,
  })),
}));
bench("Combat session", (n) => ({
  ...DEFAULT_SHEET,
  session: {
    ...beginSession("Expedition", 1),
    dealt: n * 5,
    moves: Array.from({ length: 16 }, (_, i) => ({ name: "Move " + i, count: n + i })),
  },
  swings: Array.from({ length: 4 }, (_, i) => ({
    choiceId: i < 2 ? "attack" : "one-two",
    id: "swing-" + i,
    part: i < 2 ? "action" : "bonus",
    spends: i % 2 === 0,
    roll: { id: "roll-" + i, total: 23, breakdown: "d20 (14) + 9" },
    call: "hit",
    damage: { id: "damage-" + i, total: 9, breakdown: "1d10 (4) + 5" },
  })),
}));
