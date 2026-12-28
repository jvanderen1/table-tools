import { Grab } from "lucide-react";
import { cx } from "../../../lib/cx";
import { Button } from "../../../ui";
import { ON_HIT_RULES } from "../rules/actions";
import { MAX_GRAPPLES } from "../rules/sheet";
import { Explain } from "./Tip";
import { type HardKnocks } from "../rules/turn";

function Rider({
  label,
  text,
  disabled,
  onClick,
  children,
  held = false,
}: {
  label: string;
  text: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
  held?: boolean;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={onClick}
        className={cx(
          "min-w-0 flex-1 px-1! text-sm!",
          held && "border-verdant/50! bg-verdant/10! text-verdant! disabled:opacity-100!",
        )}
      >
        <span className="inline-flex items-center justify-center gap-1">
          {held && <Grab aria-hidden className="grapple-grip size-4" />}
          {children}
        </span>
      </Button>
      <Explain label={label} text={text} size="md" iconOnly />
    </div>
  );
}

/** Only shown for a confirmed hit. Each option retains its rule and usage limit. */
export function HitFollowup({
  hardKnocks,
  pushUsed,
  onHardKnocks,
  onEndanger,
  onProvoke,
  onPush,
  onGrapple,
  onShove,
  grappleCount,
  grappled,
  shoved,
}: {
  hardKnocks: HardKnocks | null;
  pushUsed: boolean;
  onHardKnocks: () => void;
  onEndanger: () => void;
  onProvoke: () => void;
  onPush: () => void;
  onGrapple: () => void;
  onShove: () => void;
  grappleCount: number;
  grappled: boolean;
  shoved: boolean;
}) {
  const knocksUsed = hardKnocks != null;
  const handsFull = grappleCount >= MAX_GRAPPLES;
  const note =
    hardKnocks === "endanger"
      ? "Endanger makes the next hit against them this turn deal maximum damage dice."
      : hardKnocks === "provoke"
        ? "Provoke gives them Disadvantage against anyone but you until the end of your next turn."
        : "Use Hard Knocks once per turn. Choose Grapple or Shove, or both with Stop and Drop if you didn't use a mastery property.";
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-1.5 min-[460px]:grid-cols-2">
        <Rider
          label="Hard Knocks"
          text={ON_HIT_RULES.knocks}
          disabled={knocksUsed}
          onClick={onHardKnocks}
        >
          {hardKnocks === "damage" ? "Hard Knocks rolled" : "Hard Knocks +1d12"}
        </Rider>
        <Rider
          label="Endanger"
          text={ON_HIT_RULES.endanger}
          disabled={knocksUsed}
          onClick={onEndanger}
        >
          {hardKnocks === "endanger" ? "Endanger on" : "Endanger"}
        </Rider>
        <Rider
          label="Provoke"
          text={ON_HIT_RULES.provoke}
          disabled={knocksUsed}
          onClick={onProvoke}
        >
          {hardKnocks === "provoke" ? "Provoke on" : "Provoke"}
        </Rider>
        <Rider
          label="Push 5 ft"
          text={ON_HIT_RULES.push}
          disabled={pushUsed}
          onClick={onPush}
        >
          {pushUsed ? "Pushed 5 ft" : "Push 5 ft"}
        </Rider>
        <Rider
          label="Grapple"
          text={ON_HIT_RULES.grapple}
          held={grappled && grappleCount > 0}
          disabled={grappled || handsFull}
          onClick={onGrapple}
        >
          {handsFull
            ? "Hands full"
            : grappled
              ? "Grappled"
              : grappleCount
                ? "Grapple second"
                : "Grapple"}
        </Rider>
        <Rider
          label="Shove"
          text={ON_HIT_RULES.shove}
          disabled={shoved}
          onClick={onShove}
        >
          {shoved ? "Shoved" : "Shove"}
        </Rider>
      </div>
      <p className="m-0 min-h-16 text-[0.8125rem] leading-snug text-faint">{note}</p>
    </div>
  );
}
