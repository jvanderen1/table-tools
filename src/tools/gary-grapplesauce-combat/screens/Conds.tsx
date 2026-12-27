import {
  BatteryLow,
  Circle,
  CircleCheck,
  Eraser,
  ExternalLink,
  Skull,
} from "lucide-react";
import { GLOSSARY } from "../rules/glossary";
import { cx } from "../../../lib/cx";
import { Tip } from "./Tip";
import { Button, Stack, Text } from "../../../ui";
import {
  CONDITION_DEFS,
  conditionHref,
  type ConditionId,
  EXHAUSTION_DEATH,
} from "../rules/conditions";
import {
  emptyConditions,
  normalizeSheet,
  type Sheet,
  activeConditions,
} from "../rules/sheet";
import { FieldLabel } from "./fields";

export function ConditionsPanel({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const conditions = sheet.conditions ?? emptyConditions();
  const exhaustion = sheet.exhaustion ?? 0;

  function toggle(id: ConditionId) {
    setSheet((s) => {
      const next = normalizeSheet(s);
      return {
        ...next,
        conditions: {
          ...next.conditions,
          [id]: !next.conditions[id],
        },
      };
    });
  }

  function clearConditions() {
    setSheet((s) => ({
      ...normalizeSheet(s),
      conditions: emptyConditions(),
      exhaustion: 0,
    }));
  }

  const active = activeConditions(sheet);

  return (
    <Stack gap={14}>
      <Text tone="secondary">
        Tap what currently applies. The numbers above update automatically.
      </Text>

      <div className="flex flex-col gap-1.5">
        <FieldLabel icon={BatteryLow}>
          <Tip id="exhaustion">Exhaustion</Tip>
        </FieldLabel>
        <div className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-well/70 p-1 sm:grid-cols-7">
          {Array.from({ length: 7 }, (_, level) => {
            const on = exhaustion === level;
            const dead = level === EXHAUSTION_DEATH;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={on}
                aria-label={
                  dead
                    ? "Exhaustion 6, death"
                    : level === 0
                      ? "No exhaustion"
                      : `Exhaustion ${level}`
                }
                className={cx(
                  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg text-sm font-medium tabular-nums transition-colors",
                  on
                    ? dead
                      ? "bg-crimson text-ink"
                      : "bg-gradient-to-b from-gold-soft to-gold text-void"
                    : "text-muted hover:bg-raised hover:text-ink",
                )}
                onClick={() =>
                  setSheet((s) => ({ ...normalizeSheet(s), exhaustion: level }))
                }
              >
                {dead ? (
                  <Skull className="size-4" aria-hidden />
                ) : level === 0 ? (
                  "None"
                ) : (
                  level
                )}
              </button>
            );
          })}
        </div>
        <Text tone="tertiary" className="min-h-10">
          {exhaustion === 0
            ? "No Exhaustion."
            : exhaustion >= EXHAUSTION_DEATH
              ? "Level 6: Gary dies."
              : `Level ${exhaustion}: −${2 * exhaustion} to every d20 test, −${5 * exhaustion} ft speed.${
                  exhaustion === EXHAUSTION_DEATH - 1
                    ? " One more level kills Gary — no more Dig Deep."
                    : ""
                }`}
        </Text>
      </div>

      <div className="grid grid-cols-1 gap-1.5 min-[430px]:grid-cols-2 sm:grid-cols-3">
        {CONDITION_DEFS.map((c) => {
          const on = Boolean(conditions[c.id]);
          return (
            <div
              key={c.id}
              className={cx(
                "flex min-h-11 items-center gap-1 rounded-lg border pl-2 [&>button:last-child]:size-11 [&>button:last-child]:justify-center",
                on
                  ? "border-gold/70 bg-gold/12 text-gold-soft"
                  : "border-line bg-well/60 text-muted",
              )}
            >
              <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 py-2 text-left text-sm"
                aria-pressed={on}
                onClick={() => toggle(c.id)}
              >
                {on ? (
                  <CircleCheck className="size-4 shrink-0 text-gold" aria-hidden />
                ) : (
                  <Circle className="size-4 shrink-0 text-faint" aria-hidden />
                )}
                <span className="min-w-0">{c.label}</span>
              </button>
              <Tip id={`cond-${c.id}` as keyof typeof GLOSSARY}>{null}</Tip>
            </div>
          );
        })}
      </div>

      {active.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {active.map((c) => (
            <div
              key={c.id}
              className="animate-pop-in rounded-lg border border-line border-l-[3px] border-l-gold bg-well/60 px-3 py-2"
            >
              <div className="mb-0.5 flex items-baseline justify-between gap-2">
                <strong className="text-sm text-gold-soft">{c.label}</strong>
                <a
                  className="inline-flex items-center gap-1 text-xs"
                  href={conditionHref(c.label)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Rules
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </div>
              <Text tone="secondary" className="text-[0.88rem] leading-snug">
                {c.summary}
              </Text>
            </div>
          ))}
        </div>
      ) : null}

      <Button
        variant="ghost"
        icon={Eraser}
        disabled={active.length === 0 && exhaustion === 0}
        onClick={clearConditions}
      >
        Clear all conditions
      </Button>
    </Stack>
  );
}
