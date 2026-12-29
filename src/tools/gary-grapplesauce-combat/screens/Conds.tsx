import { useState } from "react";
import {
  BatteryLow,
  ChevronRight,
  ShieldAlert,
  Circle,
  CircleCheck,
  Eraser,
  ExternalLink,
  Skull,
} from "lucide-react";
import { GLOSSARY } from "../rules/glossary";
import { cx } from "../../../lib/cx";
import { Tip } from "./Tip";
import { Button, CardHeader, CardBody, Stack, Text } from "../../../ui";
import {
  CONDITION_DEFS,
  conditionHref,
  type ConditionId,
  EXHAUSTION_DEATH,
} from "../rules/conditions";
import { useGary } from "../rules/stats";
import { emptyConditions, isBloodied, normalizeSheet, type Sheet } from "../rules/sheet";
import { buffName, buffRules, removeBuff } from "../rules/buffs";
import { FieldLabel } from "./fields";

export function ConditionsPanel({
  sheet,
  setSheet,
  showRules,
  setShowRules,
}: {
  showRules: boolean;
  setShowRules: (open: boolean) => void;
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const atZero = sheet.hp <= 0;
  const conditions = sheet.conditions ?? emptyConditions();
  const exhaustion = sheet.exhaustion ?? 0;
  const active = CONDITION_DEFS.filter(
    (c) => conditions[c.id] || (atZero && c.id === "unconscious"),
  );
  const buffs = sheet.buffs ?? [];
  const names = [
    ...active.map((c) => c.label),
    ...(exhaustion ? [`Exhaustion ${exhaustion}`] : []),
    ...buffs.map((b) => buffName(b)),
  ];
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
    <>
      <CardHeader
        icon={ShieldAlert}
        trailing={
          names.length > 0 && (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={showRules}
              aria-label={`Active effects (${names.length}), ${names.join(", ")}`}
              className="-my-[11px] flex h-11 min-w-0 max-w-[52%] items-center justify-end gap-1 rounded-lg px-1 text-sm font-medium text-gold-soft hover:bg-raised"
              onClick={() => setShowRules(true)}
            >
              <span className="truncate">{names[0]}</span>
              {names.length > 1 && <span className="shrink-0">+{names.length - 1}</span>}
              <ChevronRight className="size-4 shrink-0" aria-hidden />
            </button>
          )
        }
      >
        Conditions
      </CardHeader>
      <CardBody>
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

          <Button
            variant="ghost"
            icon={Eraser}
            aria-label="Clear all conditions"
            disabled={!canClear}
            onClick={clearConditions}
          >
            Clear conditions
          </Button>
        </Stack>
      </CardBody>
    </>
  );
}

// Keep removed rows in their original slots until this drawer closes. A second
// tap must never remove a different effect that moved under the player's finger.
export function ActiveEffects({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: (current: Sheet) => Sheet) => void;
}) {
  const [initial] = useState(sheet);
  const gary = useGary();
  const bloodied = sheet.hp > 0 && isBloodied(sheet.hp, gary);
  const atZero = sheet.hp <= 0;
  const exhaustion = sheet.exhaustion;
  const conditions = CONDITION_DEFS.filter(
    (c) =>
      sheet.conditions[c.id] ||
      initial.conditions[c.id] ||
      (c.id === "unconscious" && (atZero || initial.hp <= 0)),
  );
  const activeBuffs = new Set(sheet.buffs.map((b) => b.id));
  const buffs = [
    ...new Map([...initial.buffs, ...sheet.buffs].map((b) => [b.id, b])).values(),
  ];
  const any =
    atZero ||
    bloodied ||
    sheet.digDeepActive ||
    sheet.grappleCount > 0 ||
    exhaustion > 0 ||
    activeBuffs.size > 0 ||
    conditions.some((c) => sheet.conditions[c.id]);
  return (
    <div className="divide-y divide-line">
      {(exhaustion > 0 || initial.exhaustion > 0) && (
        <div className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm text-gold-soft">Exhaustion {exhaustion}</strong>
            <Button
              variant="ghost"
              size="sm"
              disabled={!exhaustion}
              aria-label="Remove a level of exhaustion"
              onClick={() =>
                setSheet((s) => ({ ...s, exhaustion: Math.max(0, s.exhaustion - 1) }))
              }
            >
              {exhaustion ? "−1 level" : "Removed"}
            </Button>
          </div>
          <Text tone="secondary">
            {exhaustion === 0
              ? "No penalties"
              : exhaustion >= EXHAUSTION_DEATH
                ? "Level 6 is fatal."
                : sheet.digDeepActive
                  ? "Ignored by Dig Deep"
                  : `−${2 * exhaustion} on d20 tests · −${5 * exhaustion} ft speed`}
          </Text>
        </div>
      )}
      {conditions.map((c) => (
        <div key={c.id} className="pb-3">
          <div className="flex items-center gap-2">
            <strong className="mr-auto text-sm text-gold-soft">{c.label}</strong>
            <a
              className="inline-flex min-h-11 items-center gap-1 text-sm"
              href={conditionHref(c.label)}
              target="_blank"
              rel="noreferrer"
            >
              Rules
              <ExternalLink className="size-3" aria-hidden />
            </a>
            {atZero && c.id === "unconscious" ? (
              <span className="text-sm text-muted">At 0 HP</span>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="w-20"
                disabled={!sheet.conditions[c.id]}
                aria-label={
                  sheet.conditions[c.id] ? `Remove ${c.label}` : `${c.label} removed`
                }
                onClick={() =>
                  setSheet((s) => ({
                    ...s,
                    conditions: { ...s.conditions, [c.id]: false },
                  }))
                }
              >
                {sheet.conditions[c.id] ? "Remove" : "Removed"}
              </Button>
            )}
          </div>
          <Text tone="secondary" className="text-[0.88rem] leading-snug">
            {c.summary}
          </Text>
        </div>
      ))}
      {bloodied && (
        <p className="py-3 text-sm">
          Bloodied · {sheet.hp} of {gary.hpMax} HP
        </p>
      )}
      {sheet.digDeepActive && (
        <p className="py-3 text-sm">
          Dig Deep · Resistance to nonmagical bludgeoning, piercing and slashing damage.
        </p>
      )}
      {(sheet.grappleCount > 0 || initial.grappleCount > 0) && (
        <div className="flex min-h-16 items-center justify-between gap-2 py-2 text-sm">
          <span>
            {sheet.grappleCount
              ? "Holding " + sheet.grappleCount + " · Half cover against others"
              : "No enemies held"}
          </span>
          <Button
            size="sm"
            disabled={!sheet.grappleCount}
            variant="ghost"
            onClick={() =>
              setSheet((s) => ({ ...s, grappleCount: Math.max(0, s.grappleCount - 1) }))
            }
          >
            Release one
          </Button>
        </div>
      )}
      {buffs.map((buff) => (
        <div key={buff.id} className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm text-gold-soft">
              {buffName(buff)}
              {!buff.armed && " · paused"}
            </strong>
            <Button
              size="sm"
              variant="ghost"
              className="w-20"
              disabled={!activeBuffs.has(buff.id)}
              aria-label={
                activeBuffs.has(buff.id)
                  ? `Remove ${buffName(buff)}`
                  : `${buffName(buff)} removed`
              }
              onClick={() =>
                setSheet((s) => ({ ...s, buffs: removeBuff(s.buffs ?? [], buff.id) }))
              }
            >
              {activeBuffs.has(buff.id) ? "Remove" : "Removed"}
            </Button>
          </div>
          <Text tone="secondary">{buffRules(buff.kind)}</Text>
        </div>
      ))}
      {!any && (
        <p role="status" className="pt-3 text-sm text-muted">
          No active effects.
        </p>
      )}
    </div>
  );
}
