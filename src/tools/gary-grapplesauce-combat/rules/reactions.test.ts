import { describe, expect, it } from "vitest";
import { CONDITION_DEFS, INCAPACITATING_CONDITIONS } from "./conditions";
import { poseAt } from "./poses";
import {
  conditionFor,
  reactionFor,
  stanceFor,
  stanceLabel,
  type Reaction,
} from "./reactions";
import { DEFAULT_SHEET as ready, type Sheet } from "./sheet";
import { DEFAULT_GARY } from "./stats";
import type { Swing } from "./turn";

const { bloodiedAt } = DEFAULT_GARY;
const swing: Swing = { id: "first", spends: true, part: "action", choiceId: "attack" };
const withChange = (change: Partial<Sheet>) => ({ ...ready, ...change });

describe("Gary's poses", () => {
  it.each(CONDITION_DEFS)("shows $label until the condition clears", ({ id, label }) => {
    const changed = withChange({ conditions: { ...ready.conditions, [id]: true } });
    expect(stanceFor(changed, bloodiedAt)).not.toBe("ready");
    expect(stanceLabel(changed, bloodiedAt)).toContain(label);
    expect(reactionFor(ready, changed)).toBe(id === "unconscious" ? "fall" : "stagger");
    expect(reactionFor(changed, ready)).toBe("recover");
  });

  it("gives every condition a distinct stance", () => {
    const stances = CONDITION_DEFS.map(({ id }) => {
      const sheet = withChange({ conditions: { ...ready.conditions, [id]: true } });
      return stanceFor(sheet, bloodiedAt);
    });
    expect(new Set(stances).size).toBe(CONDITION_DEFS.length);
    expect(stances).toEqual(
      expect.arrayContaining([
        "prone",
        "grappled",
        "bound",
        "incapacitated",
        "paralyzed",
      ]),
    );
  });

  it("keeps wounds and exhaustion visible beneath a stronger condition", () => {
    const tired = withChange({ hp: bloodiedAt, exhaustion: 3 });
    expect(conditionFor(tired, bloodiedAt)).toEqual({
      stance: "exhausted",
      bloodied: true,
      exhaustion: 3,
    });
    const held = { ...tired, conditions: { ...ready.conditions, grappled: true } };
    expect(conditionFor(held, bloodiedAt)).toEqual({
      stance: "grappled",
      bloodied: true,
      exhaustion: 3,
    });
    expect(stanceLabel(held, bloodiedAt)).toBe("Grappled · Bloodied · Exhaustion 3");
    const restrained = { ...held, conditions: { ...held.conditions, restrained: true } };
    expect(stanceFor(restrained, bloodiedAt)).toBe("bound");
    const prone = {
      ...restrained,
      conditions: { ...restrained.conditions, prone: true },
    };
    expect(stanceFor(prone, bloodiedAt)).toBe("prone");
    expect(stanceFor({ ...prone, hp: 0 }, bloodiedAt)).toBe("down");
  });

  it("respects Dig Deep until the sixth level of exhaustion", () => {
    const tired = withChange({ exhaustion: 4 });
    const digging = { ...tired, digDeepActive: true };
    expect(reactionFor(ready, tired)).toBe("stagger");
    expect(reactionFor(tired, digging)).toBe("rally");
    expect(reactionFor(digging, { ...digging, exhaustion: 5 })).toBeNull();
    expect(reactionFor(digging, tired)).toBe("stagger");
    expect(conditionFor(digging, bloodiedAt)).toEqual({
      stance: "guard",
      bloodied: false,
      exhaustion: 0,
    });
    expect(stanceLabel(digging, bloodiedAt)).toBe("Exhaustion 4 (ignored) · Dig Deep");
    const dead = { ...digging, exhaustion: 6 };
    expect(conditionFor(dead, bloodiedAt)).toEqual({
      stance: "dead",
      bloodied: false,
      exhaustion: 6,
    });
    expect(stanceLabel(dead, bloodiedAt)).toBe("Dead");
    expect(reactionFor(digging, dead)).toBe("fall");
    expect(reactionFor(dead, { ...dead, hp: 50 })).toBeNull();
  });

  it.each(INCAPACITATING_CONDITIONS)("keeps Gary quiet while %s", (id) => {
    const disabled = withChange({ conditions: { ...ready.conditions, [id]: true } });
    expect(
      reactionFor(disabled, { ...disabled, swings: [{ ...swing, call: "hit" }] }),
    ).toBeNull();
    expect(reactionFor(disabled, { ...disabled, moxie: 0 })).toBeNull();
    expect(reactionFor(disabled, { ...disabled, hp: 10 })).toBeNull();
    expect(reactionFor(disabled, { ...disabled, tempHp: 5 })).toBeNull();
    expect(reactionFor(disabled, { ...disabled, exhaustion: 1 })).toBeNull();
    expect(reactionFor(disabled, { ...disabled, digDeepActive: true })).toBeNull();
    const rest = { ...disabled, hitDice: 1 };
    expect(reactionFor(disabled, rest, "Short rest complete")).toBeNull();
  });

  it("gives unconsciousness, death and disabling conditions priority", () => {
    const down = withChange({
      hp: 0,
      conditions: { ...ready.conditions, stunned: true },
      grappleCount: 1,
    });
    expect(reactionFor(ready, down)).toBe("fall");
    expect(conditionFor(down, bloodiedAt)).toEqual({
      stance: "down",
      bloodied: false,
      exhaustion: 0,
    });
    expect(stanceLabel({ ...down, stable: true }, bloodiedAt)).toBe(
      "Stable · Unconscious",
    );
    expect(reactionFor(down, { ...down, deathFailures: 1 })).toBeNull();
    const dead = { ...down, deathFailures: 3 };
    expect(stanceLabel(dead, bloodiedAt)).toBe("Dead");
    expect(stanceFor(dead, bloodiedAt)).toBe("dead");
    expect(reactionFor(down, dead)).toBeNull();
    expect(reactionFor(dead, ready)).toBe("recover");
    const stone = withChange({
      conditions: { ...ready.conditions, poisoned: true, petrified: true },
    });
    expect(stanceFor(stone, bloodiedAt)).toBe("stone");
    expect(reactionFor(stone, { ...stone, hp: 10 })).toBeNull();
    expect(
      reactionFor(stone, {
        ...stone,
        conditions: { ...stone.conditions, blinded: true },
      }),
    ).toBeNull();
    expect(reactionFor({ ...stone, tempHp: 4 }, stone, "Short rest complete")).toBeNull();
    expect(stanceFor(withChange({ hp: bloodiedAt }), bloodiedAt)).toBe("bloodied");
    expect(stanceFor(withChange({ hp: bloodiedAt }), bloodiedAt - 1)).toBe("ready");
    expect(
      stanceFor(withChange({ exhaustion: 2, digDeepActive: true }), bloodiedAt),
    ).toBe("guard");
  });

  it("reacts to damage, temp HP, rest, grappling and Moxie", () => {
    const temp = withChange({ tempHp: 2 });
    expect(reactionFor(ready, withChange({ hp: 2 }))).toBe("hurt");
    expect(reactionFor(temp, ready)).toBe("hurt");
    expect(reactionFor(temp, ready, "Long rest complete")).toBe("recover");
    expect(reactionFor(ready, temp)).toBe("recover");
    const grip = withChange({ grappleCount: 2 });
    expect(reactionFor(withChange({ grappleCount: 1 }), grip)).toBe("grapple");
    expect(stanceFor(grip, bloodiedAt)).toBe("guard");
    expect(stanceLabel(grip, bloodiedAt)).toBe("Holding 2 enemies");
    expect(reactionFor(grip, ready)).toBeNull();
    expect(reactionFor(ready, withChange({ moxie: ready.moxie - 1 }))).toBe("brace");
    expect(reactionFor(ready, withChange({ digDeepActive: true }))).toBe("rally");
  });

  it("waits for an outcome even when a strike also spends Moxie or a reaction", () => {
    const attack = withChange({ swings: [swing] });
    const miss = withChange({ swings: [{ ...swing, call: "miss" }] });
    const crit = withChange({ swings: [{ ...swing, critical: true, call: "hit" }] });
    expect(reactionFor(ready, attack)).toBeNull();
    expect(reactionFor(ready, { ...attack, moxie: ready.moxie - 1 })).toBeNull();
    expect(
      reactionFor(ready, { ...attack, turn: { ...ready.turn, reaction: true } }),
    ).toBeNull();
    expect(reactionFor(ready, miss)).toBe("miss");
    expect(reactionFor(ready, crit)).toBe("punch");
    expect(reactionFor(attack, miss)).toBe("miss");
    expect(reactionFor(attack, crit)).toBe("punch");
    expect(reactionFor(crit, ready)).toBeNull();
  });

  it("uses explicit standalone Haymaker calls, never a turn reset", () => {
    const armed = withChange({ turn: { ...ready.turn, haymaker: true }, moxie: 4 });
    const spent = withChange({ moxie: 4 });
    expect(reactionFor(armed, ready, "Haymaker hit")).toBe("punch");
    expect(reactionFor(armed, spent, "Haymaker missed")).toBe("miss");
    expect(reactionFor(armed, spent)).toBeNull();
  });

  it("follows a call on an earlier strike after another move", () => {
    const later: Swing = { ...swing, id: "later", part: "bonus", choiceId: "one-two" };
    const both = withChange({ swings: [swing, later] });
    const missed = withChange({ swings: [{ ...swing, call: "miss" }, later] });
    expect(reactionFor(both, missed)).toBe("miss");
    expect(reactionFor(missed, withChange({ swings: [missed.swings[0]!] }))).toBeNull();
  });

  const moves: Reaction[] = [
    "punch",
    "brace",
    "grapple",
    "hurt",
    "recover",
    "rally",
    "stagger",
    "fall",
    "miss",
  ];
  it.each(moves)("%s moves the head and returns to the same resting pose", (move) => {
    const rest = poseAt("wary", null, 0);
    expect(poseAt("wary", move, 0)).toEqual(rest);
    expect(poseAt("wary", move, 0.46).head).not.toBe(rest.head);
    expect(poseAt("wary", move, 1)).toEqual(rest);
  });
});
