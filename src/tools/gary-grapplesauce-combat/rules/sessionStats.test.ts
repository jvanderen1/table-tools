import { expect, it } from "vitest";
import { DEFAULT_SHEET, normalizeSheet } from "./sheet";
import { beginSession, noteMove, trackAction } from "./sessionStats";
import { FRESH_TURN, type Swing } from "./turn";

it("keeps resolved combat totals through turn resets without counting repeated updates", () => {
  const start = { ...DEFAULT_SHEET, session: beginSession("Fight") };
  const swing: Swing = {
    id: "s1",
    choiceId: "attack",
    part: "action",
    spends: true,
    call: "hit",
    critical: true,
    roll: "table",
  };
  const first = trackAction(
    start,
    noteMove({ ...start, swings: [swing], moxie: 3 }, "Haymaker"),
  );
  const hit = trackAction(first, {
    ...first,
    swings: [{ ...swing, damage: { id: "d1", total: 19, breakdown: "2d10" } }],
    grappleCount: 1,
  });
  const extra = trackAction(hit, noteMove(hit, "School of Hard Knocks", 4));
  const reset = trackAction(extra, {
    ...extra,
    turn: FRESH_TURN,
    swings: [],
    grappleCount: 0,
  });
  const again = trackAction(
    reset,
    noteMove(
      { ...reset, swings: [{ ...swing, id: "s2", call: "miss", critical: false }] },
      "Haymaker",
    ),
  );
  expect(again.session).toMatchObject({
    critical: 1,
    misses: 1,
    spent: 2,
    grapples: 1,
    dealt: 23,
    manual: 0,
  });
  expect(again.session?.moves[0]).toEqual({ name: "Haymaker", count: 2 });
  expect(first.session?.dealt).toBe(0);
  expect(normalizeSheet(JSON.parse(JSON.stringify(again))).session).toEqual(
    again.session,
  );
  expect(
    normalizeSheet({ ...start, session: { ...start.session, spent: -10 } }).session,
  ).toBeUndefined();
});
it("keeps a count for physical rolls and never invents their damage", () => {
  const start = { ...DEFAULT_SHEET, session: beginSession("Fight") };
  const result = trackAction(start, {
    ...start,
    swings: [
      {
        id: "s",
        choiceId: "attack",
        part: "action",
        spends: true,
        roll: "table",
        damage: "table",
      },
    ],
  });
  expect(result.session).toMatchObject({ dealt: 0, manual: 1 });
  expect(noteMove(DEFAULT_SHEET, "Attack")).toBe(DEFAULT_SHEET);
});
