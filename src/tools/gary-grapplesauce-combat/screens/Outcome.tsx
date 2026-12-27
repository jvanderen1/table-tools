import { Button } from "../../../ui";
import { ON_HIT_RULES } from "../rules/actions";
import { Explain } from "./Tip";
import { type HardKnocks } from "../rules/turn";

function Rider({
  label,
  text,
  disabled,
  onClick,
  children,
}: {
  label: string;
  text: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={onClick}
        className="min-w-0 flex-1 px-1! text-sm!"
      >
        <span>{children}</span>
      </Button>
      <Explain label={label} text={text} size="md" iconOnly />
    </div>
  );
}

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
      <div className="grid grid-cols-1 gap-1.5 min-[460px]:grid-cols-2">
        <Rider
          label="Hard Knocks"
          text={ON_HIT_RULES.knocks}
          disabled={!hit || knocksUsed}
          onClick={onHardKnocks}
        >
          {hardKnocks === "damage" ? "Hard Knocks rolled" : "Hard Knocks +1d12"}
        </Rider>
        <Rider
          label="Endanger"
          text={ON_HIT_RULES.endanger}
          disabled={!hit || knocksUsed}
          onClick={onEndanger}
        >
          {hardKnocks === "endanger" ? "Endanger on" : "Endanger"}
        </Rider>
        <Rider
          label="Provoke"
          text={ON_HIT_RULES.provoke}
          disabled={!hit || knocksUsed}
          onClick={onProvoke}
        >
          {hardKnocks === "provoke" ? "Provoke on" : "Provoke"}
        </Rider>
        <Rider
          label="Push 5 ft"
          text={ON_HIT_RULES.push}
          disabled={!hit || pushUsed}
          onClick={onPush}
        >
          {pushUsed ? "Pushed 5 ft" : "Push 5 ft"}
        </Rider>
        <Rider
          label="Grapple"
          text={ON_HIT_RULES.grapple}
          disabled={!hit || grappling}
          onClick={onGrapple}
        >
          {grappling ? "Grappling" : "Grapple"}
        </Rider>
        <Rider
          label="Shove"
          text={ON_HIT_RULES.shove}
          disabled={!hit || shoved}
          onClick={onShove}
        >
          {shoved ? "Shoved" : "Shove"}
        </Rider>
      </div>
      <p className="m-0 h-16 overflow-y-auto text-[0.8125rem] leading-snug text-faint">
        {note}
      </p>
    </div>
  );
}
