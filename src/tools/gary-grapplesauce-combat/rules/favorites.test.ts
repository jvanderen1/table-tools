import { expect, it } from "vitest";
import { favoriteChoices } from "./favorites";
import { DEFAULT_INVENTORY } from "./inventoryData";
import { DEFAULT_SHEET, type Sheet } from "./sheet";
import { DEFAULT_GARY } from "./stats";

function choices(changes: Partial<Sheet> = {}, ignoreCover = false) {
  const entries = favoriteChoices(
    { ...DEFAULT_SHEET, ...changes },
    DEFAULT_GARY,
    DEFAULT_INVENTORY,
    [],
    ignoreCover,
  );
  return (key: string) => entries.find((entry) => entry.key === key)!;
}

it("matches skill, check, and save bonuses after exhaustion and optional grapple cover", () => {
  expect(choices()("roll:athletics").hint).toBe("+13");
  const tired = choices({ exhaustion: 1, grappleCount: 1 });
  expect(tired("roll:athletics").hint).toBe("+11");
  expect(tired("check:str").hint).toBe("+3");
  expect(tired("save:dex").hint).toBe("+4");
  expect(choices({ exhaustion: 1, grappleCount: 1 }, true)("save:dex").hint).toBe("+2");
  const paralyzed = choices({
    conditions: { ...DEFAULT_SHEET.conditions, paralyzed: true },
  });
  expect(paralyzed("save:dex").hint).toBe("Auto-fail");
  expect(paralyzed("move:haymaker").blocked).toBe("Can’t act");
});

it("shows costs, blockers and pending moves without charging again", () => {
  expect(choices()("move:haymaker").hint).toBe("1 Moxie");
  expect(choices({ moxie: 0 })("move:haymaker").blocked).toMatch(/Need 1 Moxie/);
  const pending = choices({ moxie: 0, turn: { ...DEFAULT_SHEET.turn, haymaker: true } });
  expect(pending("move:haymaker")).toMatchObject({ hint: "Resolve", blocked: undefined });
  expect(choices()("move:compression-lock").blocked).toBe("Needs a grapple");
  expect(choices({ grappleCount: 2 })("move:compression-lock")).toMatchObject({
    hint: "1d10+5",
    blocked: undefined,
  });
  expect(
    choices({ turn: { ...DEFAULT_SHEET.turn, action: true } })("move:attack").blocked,
  ).toBe("Action already used");
  const paid = choices({
    turn: { ...DEFAULT_SHEET.turn, action: true, moves: { action: "attack" } },
  });
  expect(paid("move:attack")).toMatchObject({ hint: "Resume", blocked: undefined });
  expect(choices({ exhaustion: 6 })("roll:athletics").blocked).toBe("Dead");
});

it("keeps depleted gear visible and checks custom moves against the live turn", () => {
  const first = DEFAULT_INVENTORY.items[0]!;
  const entries = favoriteChoices(
    { ...DEFAULT_SHEET, moxie: 0 },
    DEFAULT_GARY,
    { ...DEFAULT_INVENTORY, items: [{ ...first, qty: 0 }] },
    [{ id: "custom-jab", name: "Jab", part: "bonus", summary: "Jab", moxie: 1 }],
    false,
  );
  expect(entries.find((entry) => entry.item)?.blocked).toBe("None left");
  expect(entries.find((entry) => entry.key === "move:custom-jab")?.blocked).toMatch(
    /Need 1 Moxie/,
  );
});
