import { expect, it } from "vitest";
import { makeBuff } from "./buffs";
import { afterRest } from "./rest";
import { beginSession } from "./sessionStats";
import { DEFAULT_SHEET, HIT_DICE_MAX, MOXIE_MAX } from "./sheet";

const spent = {
  ...DEFAULT_SHEET,
  hp: 65,
  initiative: { id: "roll", total: 17 },
  tempHp: 7,
  hitDice: 3,
  moxie: 0,
  grappleCount: 2,
  digDeep: false,
  digDeepActive: true,
  bloodiedUnbowed: false,
  swagger: false,
  guardedMind: false,
  downButNotOut: false,
  exhaustion: 3,
  conditions: { ...DEFAULT_SHEET.conditions, blinded: true },
  buffs: [makeBuff("bless")],
  crit: true,
  session: beginSession("At the table"),
};

it("a short rest restores short-rest uses without spending hit dice or clearing conditions", () => {
  expect(afterRest(spent, "short", 112)).toEqual({
    ...spent,
    initiative: undefined,
    tempHp: 0,
    moxie: MOXIE_MAX,
    grappleCount: 0,
    digDeepActive: false,
    bloodiedUnbowed: true,
    swagger: true,
    guardedMind: true,
    buffs: [],
    crit: false,
  });
});

it("a long rest uses equipped max HP and keeps the current session", () => {
  expect(afterRest(spent, "long", 112)).toEqual({
    ...DEFAULT_SHEET,
    session: spent.session,
    hp: 112,
    hitDice: HIT_DICE_MAX,
    exhaustion: 2,
  });
  expect(afterRest(DEFAULT_SHEET, "long", 103)?.exhaustion).toBe(0);
});

it("only a long rest can recover from zero HP and neither revives a dead character", () => {
  const down = { ...spent, hp: 0, deathFailures: 2 };
  expect(afterRest(down, "short", 103)).toBeNull();
  expect(afterRest(down, "long", 103)).toMatchObject({ hp: 103, deathFailures: 0 });
  for (const kind of ["short", "long"] as const) {
    expect(afterRest({ ...down, deathFailures: 3 }, kind, 103)).toBeNull();
    expect(afterRest({ ...spent, exhaustion: 6 }, kind, 103)).toBeNull();
  }
});
