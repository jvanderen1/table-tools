import { expect, it } from "vitest";
import {
  DEFAULT_SHEET,
  normalizeSheet,
  hasTurnActivity,
  turnDamage,
  describeSheetChange,
} from "./sheet";
import { beginSession, noteMove, trackAction } from "./sessionStats";
import { FRESH_TURN, type Swing } from "./turn";

it("counts only damage resolved this turn, even without session recording", () => {
  expect(hasTurnActivity(DEFAULT_SHEET)).toBe(false);
  const first = trackAction(DEFAULT_SHEET, {
    ...DEFAULT_SHEET,
    moxie: 4,
    swings: [
      {
        id: "a",
        part: "action",
        choiceId: "attack",
        spends: true,
        damage: { id: "d", total: 9, breakdown: "4+5" },
      },
      { id: "b", part: "action", choiceId: "attack", spends: false, damage: "table" },
    ],
  });
  const extra = trackAction(first, noteMove(first, "Compression Lock", 12));
  const saved = normalizeSheet(JSON.parse(JSON.stringify(extra)));
  expect(saved.session).toBeUndefined();
  expect(hasTurnActivity(saved)).toBe(true);
  expect(turnDamage(saved)).toEqual({ dealt: 21, manual: 1 });
  expect(saved.turn.moxieSpent).toBe(1);
  const reset = trackAction(saved, { ...saved, turn: FRESH_TURN, swings: [] });
  expect(hasTurnActivity(reset)).toBe(false);
  expect(turnDamage(reset)).toEqual({ dealt: 0, manual: 0 });
  expect(reset.turn).toEqual(FRESH_TURN);
  expect(turnDamage(first)).toEqual({ dealt: 9, manual: 1 });
});

it("keeps independent turn actions resettable and records damage-only changes for undo", () => {
  for (const state of [
    { hardKnocks: "damage" },
    { push: true },
    { haymaker: true },
    { swagger: "roll" },
    { bonus: true },
    { moxieSpent: 1 },
  ] as const) {
    expect(
      hasTurnActivity(
        normalizeSheet({
          ...DEFAULT_SHEET,
          turn: { ...FRESH_TURN, ...state },
        }),
      ),
    ).toBe(true);
  }
  const damage = noteMove(DEFAULT_SHEET, "Compression Lock", 11);
  expect(describeSheetChange(DEFAULT_SHEET, damage)?.label).toContain("Damage 11");
  expect(describeSheetChange(damage, DEFAULT_SHEET)?.label).toContain("Reset turn");
});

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

it("keeps corrections out of later sessions and rejects invalid physical damage", () => {
  const attack: Swing = {
    id: "one",
    choiceId: "attack",
    call: "hit",
    part: "action",
    spends: true,
    damage: "table",
    tableTotal: 14,
    tableSession: 10,
  };
  const before = {
    ...DEFAULT_SHEET,
    session: beginSession("Next game", 20),
    swings: [attack],
  };
  const corrected = trackAction(before, {
    ...before,
    swings: [{ ...attack, tableTotal: 8 }],
  });
  expect(turnDamage(corrected)).toEqual({ dealt: 8, manual: 0 });
  expect(corrected.session).toMatchObject({ manual: 0, dealt: 0 });
  for (const tableTotal of [-1, 1.4, Infinity, 10000]) {
    const sheet = normalizeSheet({ ...before, swings: [{ ...attack, tableTotal }] });
    expect(turnDamage(sheet)).toEqual({ dealt: 0, manual: 1 });
  }
});
