import { describe, expect, it } from "vitest";
import { CONDITION_DEFS } from "./conditions";
import { poseAt } from "./poses";
import { reactionFor, stanceFor, stanceLabel, type Reaction } from "./reactions";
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

  it("gives unconsciousness, death and disabling conditions priority", () => {
    const down = withChange({
      hp: 0,
      conditions: { ...ready.conditions, stunned: true },
      grappleCount: 1,
    });
    expect(reactionFor(ready, down)).toBe("fall");
    expect(stanceFor(down, bloodiedAt)).toBe("down");
    expect(stanceLabel({ ...down, stable: true }, bloodiedAt)).toBe(
      "Stable · Unconscious",
    );
    expect(reactionFor(down, { ...down, deathFailures: 1 })).toBeNull();
    expect(stanceLabel({ ...down, deathFailures: 3 }, bloodiedAt)).toBe("Dead");
    expect(stanceFor(withChange({ exhaustion: 6 }), bloodiedAt)).toBe("down");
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

  it("keeps natural rolls private and waits for the player to call a miss", () => {
    const attack = withChange({ swings: [swing] });
    const miss = withChange({ swings: [{ ...swing, call: "miss" }] });
    const crit = withChange({ swings: [{ ...swing, critical: true, call: "hit" }] });
    for (const sheet of [attack, miss, crit])
      expect(reactionFor(ready, sheet)).toBe("punch");
    expect(reactionFor(attack, miss)).toBe("miss");
    expect(reactionFor(attack, crit)).toBe("punch");
    expect(reactionFor(crit, ready)).toBeNull();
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
