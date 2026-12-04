import { Button } from "../../ui";
import type { HardKnocks } from "./turn";

/**
 * After an attack roll the tool knows the d20, not the target's AC.
 * A natural 20 hits and a natural 1 misses. Anything else waits for one tap,
 * then the on-hit riders unlock. The buttons stay put either way.
 */
export function HitFollowup({
  rolled,
  call,
  hardKnocks,
  pushUsed,
  onCall,
  onHardKnocks,
  onEndanger,
  onProvoke,
  onPush,
  onGrapple,
  onShove,
  grappling,
  shoved,
  /** No swings left, and this one is already called. */
  finished = false,
}: {
  rolled: boolean;
  call: "hit" | "miss" | null;
  hardKnocks: HardKnocks | null;
  pushUsed: boolean;
  onCall: (call: "hit" | "miss") => void;
  onHardKnocks: () => void;
  onEndanger: () => void;
  onProvoke: () => void;
  onPush: () => void;
  onGrapple: () => void;
  onShove: () => void;
  grappling: boolean;
  shoved: boolean;
  finished?: boolean;
}) {
  const hit = call === "hit";
  const knocksUsed = hardKnocks != null;
  const note = !rolled
    ? "Roll to hit first. A natural 20 hits and a natural 1 misses. Anything else, tap Hit or Miss — their AC isn’t on this sheet."
    : call === "miss"
      ? "Miss. No damage, and no Hard Knocks, push, Grapple, or Shove from this swing. A Haymaker you already spent stays spent."
      : call === "hit"
        ? hardKnocks === "endanger"
          ? "Hit. Endanger: the next attack that hits them this turn deals maximum damage dice."
          : hardKnocks === "provoke"
            ? "Hit. Provoke: they have Disadvantage on attacks against anyone but you until the end of your next turn."
            : "Hit. Damage is the button above. Hard Knocks is once this turn. Heavy Hitter is Grapple or Shove; Stop and Drop is both."
        : "Say whether it hit. The riders stay off until you do.";

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant={call === "hit" ? "primary" : "secondary"}
          disabled={!rolled || finished}
          aria-pressed={call === "hit"}
          onClick={() => onCall("hit")}
        >
          Hit
        </Button>
        <Button
          variant={call === "miss" ? "primary" : "secondary"}
          disabled={!rolled || finished}
          aria-pressed={call === "miss"}
          onClick={() => onCall("miss")}
        >
          Miss
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button variant="secondary" disabled={!hit || knocksUsed} onClick={onHardKnocks}>
          {hardKnocks === "damage" ? "Hard Knocks rolled" : "Hard Knocks +1d12"}
        </Button>
        <Button variant="secondary" disabled={!hit || knocksUsed} onClick={onEndanger}>
          {hardKnocks === "endanger" ? "Endanger on" : "Endanger"}
        </Button>
        <Button variant="secondary" disabled={!hit || knocksUsed} onClick={onProvoke}>
          {hardKnocks === "provoke" ? "Provoke on" : "Provoke"}
        </Button>
        <Button variant="secondary" disabled={!hit || pushUsed} onClick={onPush}>
          {pushUsed ? "Pushed 5 ft" : "Push 5 ft"}
        </Button>
        <Button variant="secondary" disabled={!hit || grappling} onClick={onGrapple}>
          {grappling ? "Grappling" : "Grapple"}
        </Button>
        <Button variant="secondary" disabled={!hit || shoved} onClick={onShove}>
          {shoved ? "Shoved" : "Shove"}
        </Button>
      </div>
      <p className="m-0 min-h-10 text-[0.75rem] leading-snug text-faint">{note}</p>
    </div>
  );
}
