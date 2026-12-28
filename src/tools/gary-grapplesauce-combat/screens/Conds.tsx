import { useState } from "react";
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
import { Button, Drawer, Stack, Text } from "../../../ui";
import {
  CONDITION_DEFS,
  conditionHref,
  type ConditionId,
  EXHAUSTION_DEATH,
} from "../rules/conditions";
import { emptyConditions, normalizeSheet, type Sheet } from "../rules/sheet";
import { FieldLabel } from "./fields";

export function ConditionsPanel({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const [showRules, setShowRules] = useState(false);
  const atZero = sheet.hp <= 0;
  const conditions = sheet.conditions ?? emptyConditions();
  const exhaustion = sheet.exhaustion ?? 0;
  const active = CONDITION_DEFS.filter(
    (c) => conditions[c.id] || (atZero && c.id === "unconscious"),
  );
  const canClear =
    exhaustion > 0 || active.some((c) => !atZero || c.id !== "unconscious");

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
      conditions: { ...emptyConditions(), unconscious: s.hp <= 0 },
      exhaustion: 0,
    }));
  }

  return (
    <Stack gap={12}>
      <div className="flex flex-col">
        <div className="flex h-11 items-center justify-between gap-2">
          <FieldLabel icon={BatteryLow}>
            <Tip id="exhaustion">Exhaustion</Tip>
          </FieldLabel>
          <div
            aria-live="polite"
            className={cx(
              "max-h-11 overflow-y-auto text-right text-xs leading-[0.875rem] sm:text-[0.8125rem] sm:leading-5",
              exhaustion >= EXHAUSTION_DEATH - 1 ? "text-crimson-soft" : "text-muted",
            )}
          >
            {exhaustion === 0
              ? "No penalties"
              : exhaustion >= EXHAUSTION_DEATH
                ? "Level 6 is fatal."
                : sheet.digDeepActive
                  ? "Ignored by Dig Deep"
                  : `−${2 * exhaustion} on d20 tests · −${5 * exhaustion} ft speed`}
            {exhaustion === EXHAUSTION_DEATH - 1 && (
              <span className="block">Dig Deep again is fatal.</span>
            )}
          </div>
        </div>
        <div
          role="group"
          aria-label="Exhaustion level"
          className="grid grid-cols-4 gap-1 rounded-lg bg-well/70 p-1 min-[390px]:grid-cols-7"
        >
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
                      : "bg-raised text-ink ring-1 ring-inset ring-faint"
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
      </div>

      <div className="grid grid-cols-1 gap-x-3 min-[430px]:grid-cols-2 sm:grid-cols-3">
        {CONDITION_DEFS.map((c) => {
          const automatic = atZero && c.id === "unconscious";
          const on = automatic || Boolean(conditions[c.id]);
          return (
            <div
              key={c.id}
              className={cx(
                "flex min-h-11 items-center gap-1 border-b border-line/80 pl-1 [&>button:last-child]:size-11 [&>button:last-child]:justify-center",
                on ? "bg-raised text-ink" : "text-muted hover:bg-raised/50",
              )}
            >
              <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 py-2 text-left text-sm"
                aria-pressed={on}
                disabled={automatic}
                onClick={() => toggle(c.id)}
              >
                {on ? (
                  <CircleCheck className="size-4 shrink-0 text-ink" aria-hidden />
                ) : (
                  <Circle className="size-4 shrink-0 text-faint" aria-hidden />
                )}
                <span className="min-w-0">
                  {c.label}
                  {automatic && (
                    <span className="block text-xs text-crimson-soft">At 0 HP</span>
                  )}
                </span>
              </button>
              <Tip id={`cond-${c.id}` as keyof typeof GLOSSARY}>{null}</Tip>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          className="px-1! text-sm! tabular-nums"
          disabled={active.length === 0}
          aria-haspopup="dialog"
          onClick={() => setShowRules(true)}
        >
          Active rules ({active.length})
        </Button>
        <Button
          variant="ghost"
          icon={Eraser}
          aria-label="Clear all conditions"
          disabled={!canClear}
          onClick={clearConditions}
        >
          Clear all
        </Button>
      </div>
      <Drawer
        open={showRules}
        onClose={() => setShowRules(false)}
        title="Active conditions"
      >
        <div className="divide-y divide-line">
          {active.map((c) => (
            <div key={c.id} className="pb-3">
              <div className="mb-0.5 flex items-baseline justify-between gap-2">
                <strong className="text-sm text-gold-soft">{c.label}</strong>
                <a
                  className="inline-flex min-h-11 items-center gap-1 text-sm"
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
      </Drawer>
    </Stack>
  );
}
