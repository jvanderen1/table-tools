import { useState, type KeyboardEvent } from "react";
import {
  Calculator,
  Circle,
  CircleCheck,
  Flame,
  Hash,
  Heart,
  HeartCrack,
  HeartPulse,
  Shield,
  ShieldHalf,
  ShieldOff,
  ShieldPlus,
  Skull,
  TriangleAlert,
  WandSparkles,
} from "lucide-react";
import { usePersistentState } from "../../../lib/usePersistentState";
import { cx } from "../../../lib/cx";
import { Button, Callout, Segmented, Stack, Text, fieldClass } from "../../../ui";
import {
  DAMAGE_TYPES,
  autoResistReason,
  commitHit,
  deathSaveTally,
  isWeaponPhysical,
  modifyDamage,
  previewHit,
  resolveEffectiveness,
  type DamageType,
  type Effectiveness,
} from "../rules/damage";
import { takeBuffs } from "../rules/buffs";
import { rollDie } from "../rules/d20";
import { dieFaces, useRollLog } from "../rules/rollLog";
import { clamp, diedOf, isBloodied, wake, type Sheet } from "../rules/sheet";
import { useGary } from "../rules/stats";
import { edgeFrame } from "../rules/advantage";
import { EdgeSwitch } from "./advantage";
import { FieldLabel, Select } from "./fields";
import { RollHold } from "./Roll";

type HpIntent = "hit" | "heal";

type DamageUi = {
  amount: string;
  type: DamageType;
  effectiveness: Effectiveness;
  magical?: boolean;
  /** Damage and healing used to share one form. */
  intent?: HpIntent;
};

const DEFAULT_DAMAGE_UI: DamageUi = {
  amount: "0",
  type: "bludgeoning",
  effectiveness: "auto",
};

const HIT_MODES: { id: Effectiveness; label: string; hint: string }[] = [
  {
    id: "auto",
    label: "Auto",
    hint: "Dig Deep halves bludgeoning, piercing, and slashing. Other hits land in full.",
  },
  { id: "normal", label: "Full", hint: "Take the typed amount." },
  { id: "resistant", label: "Half", hint: "Halve it, round down." },
  { id: "immune", label: "None", hint: "This hit does nothing." },
  { id: "vulnerable", label: "Double", hint: "Double the typed amount." },
];

type DamageOutcome = {
  tone: "info" | "warning";
  title: string;
  detail: string;
  /** Set when the note prints a die face. Hidden while that throw is still moving. */
  rollId?: string;
  hold?: string;
};

const OUTCOME_SLOT = "min-h-[6.5rem]";

function DeathPips({ filled, tone }: { filled: number; tone: "good" | "bad" }) {
  return (
    <div className="grid grid-cols-3 gap-1">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cx(
            "h-9 rounded-full border",
            i < filled
              ? tone === "good"
                ? "border-verdant/70 bg-verdant/30"
                : "border-crimson/70 bg-crimson/40"
              : "border-line bg-well/60",
          )}
        />
      ))}
    </div>
  );
}

function DeathSaves({
  sheet,
  setSheet,
  amount,
  hpMax,
  onNote,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  amount: number;
  hpMax: number;
  onNote: (outcome: DamageOutcome) => void;
}) {
  const { record, edgeFor, setEdge } = useRollLog();
  const dead = sheet.deathFailures >= 3;
  const canRoll = sheet.hp <= 0 && !dead && !sheet.stable;

  function roll() {
    if (!canRoll) return;
    const edge = edgeFor("death");
    const first = rollDie(20);
    const second = edge === "normal" ? null : rollDie(20);
    const face =
      second == null
        ? first
        : edge === "advantage"
          ? Math.max(first, second)
          : Math.min(first, second);
    if (edge !== "normal") setEdge("death", "normal");
    const rolled = second == null ? [first] : [first, second];
    // A natural 1 or 20 decides the save on its own, so Bless and the one-shots stay put.
    const special = face === 1 || face === 20;
    const taken = special
      ? { dice: [], next: sheet.buffs ?? [] }
      : takeBuffs(sheet.buffs ?? [], "save", undefined, rollDie);
    const extra = taken.dice.reduce((sum, die) => sum + die.face, 0);
    const total = face + extra;
    const bonusNote = taken.dice.map((die) => `${die.label} ${die.face}`).join(", ");
    const faces = [
      ...dieFaces(20, rolled, rolled.length > 1 ? face : undefined),
      ...taken.dice.map((die) => ({ sides: die.sides, value: die.face })),
    ];
    const expression = [
      rolled.length > 1 ? "2d20" : "1d20",
      ...taken.dice.map((die) => `1d${die.sides}`),
    ].join(" + ");
    if (face === 20) {
      setSheet((s) => wake({ ...s, buffs: taken.next }, Math.max(s.hp, 1)));
      const rollId = record({
        label: "Death save",
        expression,
        breakdown: rolled.length > 1 ? `d20 (${rolled.join(" & ")} → 20)` : "d20 (20)",
        total: 20,
        result: "Wake",
        flag: "crit",
        faces,
      });
      onNote({
        tone: "info",
        title: "Natural 20",
        detail: "Gary is back at 1 HP. Death saves cleared.",
        rollId,
        hold: expression,
      });
      return;
    }
    const tally = deathSaveTally(sheet.deathSuccesses, sheet.deathFailures, face, total);
    const passed = total >= 10;
    const { successes, failures, stable } = tally;
    setSheet((s) => ({
      ...s,
      buffs: taken.next,
      deathSuccesses: successes,
      deathFailures: failures,
      stable,
      conditions: { ...s.conditions, unconscious: true },
    }));
    const rollId = record({
      label: "Death save",
      expression,
      breakdown: [
        rolled.length > 1 ? `d20 (${rolled.join(" & ")} → ${face})` : `d20 (${face})`,
        ...taken.dice.map((die) => `${die.label} d${die.sides} (${die.face})`),
      ].join(" + "),
      total,
      result: face === 1 ? "Fail ×2" : passed ? "Success" : "Fail",
      flag: passed ? undefined : "fail",
      faces,
    });
    const withBonus = bonusNote ? `${total} (${face} + ${bonusNote})` : `${face}`;
    onNote({
      tone: failures >= 3 ? "warning" : "info",
      title: failures >= 3 ? "Dead" : stable ? "Stable" : passed ? "Success" : "Failure",
      detail:
        failures >= 3
          ? `Rolled ${withBonus}. Three failures. Gary is dead.`
          : stable
            ? `Rolled ${withBonus}. Three successes. He is unconscious, but stable.`
            : face === 1
              ? `Rolled 1. Two failures (${failures}/3).`
              : `Rolled ${withBonus}. ${passed ? "Success" : "Failure"} ${passed ? successes : failures}/3.`,
      rollId,
      hold: expression,
    });
  }

  function bringBack() {
    const hp = clamp(Math.max(1, amount), 1, hpMax);
    setSheet((s) => wake({ ...s, hp: 0 }, hp));
    onNote({
      tone: "info",
      title: "Brought back",
      detail: `HP 0 → ${hp}. Death saves cleared.`,
    });
  }

  const hint = dead
    ? "Ordinary healing does nothing. Brought back is for a spell that restores life."
    : sheet.stable
      ? "Unconscious, but not dying. Healing wakes him. Any damage starts the saves again."
      : "Roll at the start of his turn. 10 or higher is a success. A 1 is two failures. A 20 wakes him at 1 HP.";

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-crimson/40 bg-crimson/10 p-3">
      <div className="text-sm font-semibold text-crimson-soft">
        {dead ? "Dead" : sheet.stable ? "Stable" : "Dying"}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">Successes</span>
          <DeathPips filled={sheet.deathSuccesses} tone="good" />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">Failures</span>
          <DeathPips filled={sheet.deathFailures} tone="bad" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div
          className={cx(
            "flex min-w-0 items-center gap-1 rounded-lg border-2 pr-1",
            edgeFrame(edgeFor("death")),
          )}
        >
          <Button
            variant="danger"
            icon={Skull}
            className="min-w-0 flex-1"
            disabled={!canRoll}
            onClick={roll}
          >
            Roll save
          </Button>
          <EdgeSwitch id="death" label="Death save" />
        </div>
        <Button variant="secondary" disabled={!dead} onClick={bringBack}>
          Brought back
        </Button>
      </div>
      <p className="min-h-10 text-xs leading-5 text-faint">{hint}</p>
    </div>
  );
}

export function DamageAdjuster({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const gary = useGary();
  const { pendingId } = useRollLog();
  const [ui, setUi] = usePersistentState<DamageUi>(
    "gary-grapplesauce-combat:damage-ui",
    DEFAULT_DAMAGE_UI,
  );
  const [outcome, setOutcome] = useState<DamageOutcome | null>(null);
  const [zeroCrit, setZeroCrit] = useState(false);
  if (sheet.hp > 0 && zeroCrit) setZeroCrit(false);

  const raw = Math.max(0, Number.parseInt(ui.amount || "0", 10) || 0);
  const physical = isWeaponPhysical(ui.type);
  const magical = physical && ui.magical === true;
  const typeLabel = magical ? `magical ${ui.type}` : ui.type;
  const resolved = resolveEffectiveness(ui.type, sheet, ui.effectiveness, magical);
  const autoReason = autoResistReason(sheet, ui.type, magical);
  const preview = modifyDamage(raw, resolved);
  const intent: HpIntent = ui.intent === "heal" ? "heal" : "hit";

  function setAmount(next: string) {
    const cleaned = next.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    setUi((u) => ({ ...u, amount: cleaned === "" ? "0" : cleaned }));
  }

  function bump(delta: number) {
    setAmount(String(Math.max(0, raw + delta)));
  }

  function onAmountKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" || e.key === "Delete") return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      bump(1);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      bump(-1);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (intent === "heal") heal();
      else takeDamage();
      return;
    }
    if (e.key.length === 1 && !/\d/.test(e.key) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
    }
  }

  function takeDamage() {
    const finalDamage = preview;
    const before = { hp: sheet.hp, tempHp: sheet.tempHp };
    const after = previewHit(sheet, finalDamage, gary.hpMax, zeroCrit);
    const { massive, failuresAdded } = after;
    setSheet((s) => commitHit(s, after));

    let title = "Damage applied";
    let tone: "info" | "warning" = "info";
    if (resolved === "immune") {
      title = "Immune — no damage";
      tone = "warning";
    } else if (resolved === "resistant") {
      title = "Resistant — half damage";
      tone = "info";
    } else if (resolved === "vulnerable") {
      title = "Vulnerable — double damage";
      tone = "warning";
    }

    const bits = [
      `${raw} ${typeLabel}`,
      resolved !== "normal" ? `${resolved} → ${finalDamage}` : `${finalDamage} taken`,
    ];
    if (after.absorbedByTemp > 0) {
      bits.push(`${after.absorbedByTemp} absorbed by temp HP`);
    }
    if (after.toHp > 0) {
      bits.push(`${after.toHp} to HP (${before.hp} → ${after.hp})`);
    } else if (finalDamage > 0 && after.absorbedByTemp > 0) {
      bits.push(`HP unchanged at ${after.hp}`);
    }
    if (isBloodied(after.hp, gary) && !isBloodied(before.hp, gary)) {
      bits.push(`now bloodied (≤${gary.bloodiedAt})`);
    }
    if (autoReason && ui.effectiveness === "auto") {
      bits.push(`${autoReason} resistance applied`);
    }
    if (massive && after.hp === 0) {
      bits.push("massive damage — dead");
      tone = "warning";
      title = "Dead";
    } else if (after.hp === 0 && before.hp > 0) {
      bits.push("at 0 HP — death saves are here");
      tone = "warning";
    } else if (failuresAdded > 0) {
      bits.push(
        failuresAdded === 2
          ? "critical hit at 0 HP — two death save failures"
          : "hit at 0 HP — one death save failure",
      );
      tone = "warning";
    }

    if (after.hp === 0) setUi((u) => ({ ...u, intent: "heal" }));
    setOutcome({ tone, title, detail: bits.join(" · ") });
  }

  function heal() {
    if (diedOf(sheet)) {
      setOutcome({
        tone: "warning",
        title: "Healing doesn’t restore the dead",
        detail:
          diedOf(sheet) === "exhaustion"
            ? "Exhaustion 6 is death. Lower it on Conds if the DM revives him."
            : "Three death saves failed. Brought back is for a spell that restores life.",
      });
      return;
    }
    if (raw <= 0) {
      setOutcome({
        tone: "warning",
        title: "Nothing to heal",
        detail: "Enter an amount greater than 0.",
      });
      return;
    }
    const next = clamp(sheet.hp + raw, 0, gary.hpMax);
    const wasDown = sheet.hp <= 0;
    setSheet((s) => wake(s, next));
    setOutcome({
      tone: "info",
      title: "Healed",
      detail: `+${raw} HP (${sheet.hp} → ${next})${wasDown ? ". Death saves cleared." : "."}`,
    });
  }

  const effHint =
    ui.effectiveness === "auto"
      ? autoReason
        ? `${autoReason} → resistant`
        : "Normal"
      : ui.effectiveness;
  const healedHp = clamp(sheet.hp + raw, 0, gary.hpMax);

  function setIntent(next: HpIntent) {
    setUi((u) => ({ ...u, intent: next }));
    setOutcome(null);
  }

  return (
    <Stack gap={14}>
      <Segmented
        label="Hit points"
        columns={2}
        value={intent}
        onChange={setIntent}
        options={[
          { id: "hit", label: "Damage", icon: HeartCrack },
          { id: "heal", label: "Heal", icon: HeartPulse },
        ]}
      />

      <Text tone="secondary">
        {intent === "hit"
          ? "Type the total, pick the type, then Take damage. Enter applies."
          : "Type the hit points coming back, then Heal. Enter applies. Temporary hit points are separate."}
      </Text>

      <div className={cx("grid grid-cols-1 gap-3", intent === "hit" && "sm:grid-cols-2")}>
        <label className="flex flex-col gap-1.5">
          <FieldLabel icon={Hash}>Amount</FieldLabel>
          <input
            className={cx(fieldClass, "py-2.5 text-2xl font-semibold tabular-nums")}
            inputMode="numeric"
            pattern="[0-9]*"
            value={ui.amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={onAmountKeyDown}
            aria-label={intent === "hit" ? "Damage amount" : "Healing amount"}
            autoFocus
          />
        </label>
        {intent === "hit" ? (
          <label className="flex flex-col gap-1.5">
            <FieldLabel icon={Flame}>Type</FieldLabel>
            <Select
              className="min-h-[3.25rem] capitalize"
              value={ui.type}
              onChange={(e) =>
                setUi((u) => ({ ...u, type: e.target.value as DamageType }))
              }
            >
              {DAMAGE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
      </div>

      {intent === "hit" ? (
        <>
          <button
            type="button"
            aria-pressed={magical}
            disabled={!physical}
            onClick={() => setUi((u) => ({ ...u, magical: !u.magical }))}
            className={cx(
              "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              magical
                ? "border-gold/70 bg-gold/10 text-gold-soft"
                : "border-line bg-well/60 text-ink hover:border-gold/50",
            )}
          >
            {magical ? (
              <CircleCheck className="size-4 shrink-0" aria-hidden />
            ) : (
              <Circle className="size-4 shrink-0 text-faint" aria-hidden />
            )}
            <WandSparkles
              className={cx("size-4 shrink-0", magical ? "text-gold" : "text-gold/70")}
              aria-hidden
            />
            <span className="flex-1 text-sm font-medium">Magical</span>
            <span className="text-xs text-faint">
              {physical ? "noted on the hit" : "B/P/S only"}
            </span>
          </button>

          <div className="flex flex-col gap-1.5">
            <FieldLabel icon={ShieldHalf}>How this hit lands</FieldLabel>
            <div
              className="grid grid-cols-5 gap-1"
              role="group"
              aria-label="How this hit lands"
            >
              {HIT_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={ui.effectiveness === mode.id}
                  className={cx(
                    "min-h-10 cursor-pointer rounded-lg border text-xs font-semibold",
                    ui.effectiveness === mode.id
                      ? "border-gold/70 bg-gold/15 text-gold-soft"
                      : "border-line bg-well/70 text-muted hover:border-gold/40 hover:text-ink",
                  )}
                  onClick={() => setUi((u) => ({ ...u, effectiveness: mode.id }))}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <p className="min-h-10 text-xs leading-5 text-faint">
              {HIT_MODES.find((mode) => mode.id === ui.effectiveness)?.hint}
            </p>
          </div>
          {sheet.hp <= 0 && sheet.deathFailures < 3 ? (
            <button
              type="button"
              aria-pressed={zeroCrit}
              className={cx(
                "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-left",
                zeroCrit
                  ? "border-crimson/60 bg-crimson/15 text-crimson-soft"
                  : "border-line bg-well/60 text-ink",
              )}
              onClick={() => setZeroCrit((v) => !v)}
            >
              <Skull className="size-4 shrink-0" aria-hidden />
              <span className="flex-1 text-sm font-medium">Critical hit</span>
              <span className="text-xs text-faint">
                {zeroCrit ? "two death save failures" : "one failure at 0 HP"}
              </span>
            </button>
          ) : null}
        </>
      ) : (
        <>
          {sheet.hp <= 0 || sheet.deathFailures >= 3 ? (
            <DeathSaves
              sheet={sheet}
              setSheet={setSheet}
              amount={raw}
              hpMax={gary.hpMax}
              onNote={setOutcome}
            />
          ) : null}
          <div className="flex flex-col gap-2 rounded-lg border border-line bg-well/40 p-3">
            <div className="flex h-7 items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                <Shield className="size-4 text-gold/80" aria-hidden />
                Temp HP
              </span>
              <span className="text-lg leading-none font-semibold tabular-nums text-ink">
                {sheet.tempHp}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={ShieldPlus}
                disabled={raw <= 0}
                onClick={() => {
                  const next = sheet.tempHp + raw;
                  setSheet((s) => ({ ...s, tempHp: s.tempHp + raw }));
                  setOutcome({
                    tone: "info",
                    title: "Temporary hit points",
                    detail: `Temp ${sheet.tempHp} → ${next}.`,
                  });
                }}
              >
                Add amount
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={ShieldOff}
                disabled={sheet.tempHp <= 0}
                onClick={() => {
                  const before = sheet.tempHp;
                  setSheet((s) => ({ ...s, tempHp: 0 }));
                  setOutcome({
                    tone: "info",
                    title: "Temporary hit points cleared",
                    detail: `Temp ${before} → 0.`,
                  });
                }}
              >
                Clear
              </Button>
            </div>
          </div>
        </>
      )}

      <div className="flex min-h-14 items-center gap-2 rounded-lg border border-line bg-well/60 px-3 py-2 text-sm text-muted tabular-nums">
        <Calculator className="size-4 shrink-0 text-gold/80" aria-hidden />
        <span>
          {intent === "hit" ? (
            <>
              {raw} → <strong className="text-ink">{preview}</strong> {typeLabel} (
              {effHint}){sheet.tempHp > 0 ? ` · temp ${sheet.tempHp} first` : ""}
            </>
          ) : (
            <>
              HP {sheet.hp} → <strong className="text-ink">{healedHp}</strong>
              {healedHp === sheet.hp && raw > 0 ? " · already full" : ""}
            </>
          )}
        </span>
      </div>

      {intent === "hit" ? (
        <Button variant="danger" icon={HeartCrack} onClick={takeDamage}>
          Take damage
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            icon={HeartPulse}
            disabled={diedOf(sheet) != null}
            onClick={heal}
          >
            Heal
          </Button>
          <Button
            variant="secondary"
            icon={Heart}
            onClick={() => {
              if (diedOf(sheet)) {
                setOutcome({
                  tone: "warning",
                  title: "Healing doesn’t restore the dead",
                  detail: "Brought back is for a spell that restores life.",
                });
                return;
              }
              const wasDown = sheet.hp <= 0;
              setSheet((s) => wake(s, gary.hpMax));
              setOutcome({
                tone: "info",
                title: "Full HP",
                detail: `HP set to ${gary.hpMax}. Temporary hit points stay.${wasDown ? " Death saves cleared." : ""}`,
              });
            }}
          >
            Full HP
          </Button>
        </div>
      )}

      {outcome ? (
        <Callout
          key={outcome.rollId ?? `${outcome.title}${outcome.detail}`}
          tone={outcome.tone}
          title={outcome.rollId === pendingId ? "Death save" : outcome.title}
          icon={outcome.tone === "warning" ? TriangleAlert : CircleCheck}
          className={cx(OUTCOME_SLOT, "animate-pop-in")}
        >
          <RollHold rollId={outcome.rollId} hold={outcome.hold ?? "1d20"}>
            {outcome.detail}
          </RollHold>
        </Callout>
      ) : (
        <div
          className={cx(
            OUTCOME_SLOT,
            "flex items-center gap-3 rounded-xl border border-dashed border-line px-3.5 text-sm text-faint",
          )}
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          What happened to Gary’s HP shows here.
        </div>
      )}
    </Stack>
  );
}
