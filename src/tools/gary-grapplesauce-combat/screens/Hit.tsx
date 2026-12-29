import { useId, useState, type KeyboardEvent } from "react";
import {
  Calculator,
  Zap,
  RotateCw,
  Circle,
  CircleCheck,
  Hash,
  Heart,
  HeartCrack,
  HeartPulse,
  Shield,
  ChevronDown,
  ShieldHalf,
  ShieldOff,
  ShieldPlus,
  Skull,
  TriangleAlert,
  WandSparkles,
} from "lucide-react";
import { usePersistentState } from "../../../lib/usePersistentState";
import { cx } from "../../../lib/cx";
import { Button, Callout, Drawer, Segmented, Stack, fieldClass } from "../../../ui";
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
import { takeBuffs, bonusDice, buffName, type ActiveBuff } from "../rules/buffs";
import { rollDie } from "../rules/d20";
import { dieFaces, useRollLog } from "../rules/rollLog";
import { UNBOWED } from "../rules/plan";
import { moveAvailability, recordMove } from "../rules/spend";
import { noteMove } from "../rules/sessionStats";
import { clamp, diedOf, effectsFor, isBloodied, wake, type Sheet } from "../rules/sheet";
import { useGary } from "../rules/stats";
import { edgeFrame } from "../rules/advantage";
import { EdgeSwitch } from "./advantage";
import { FieldLabel } from "./fields";
import { Picker } from "../../../ui/Picker";
import { RollHold } from "./Dice";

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
  applied?: { amount: number; hp: number; intent: HpIntent };
  tone: "info" | "warning" | "success";
  title: string;
  detail: string;
  /** Set when the note prints a die face. Hidden while that throw is still moving. */
  rollId?: string;
  hold?: string;
};

const OUTCOME_SLOT = "h-[7rem] overflow-y-auto";

function DeathPips({ filled, tone }: { filled: number; tone: "good" | "bad" }) {
  return (
    <div aria-hidden className="flex gap-1">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cx(
            "size-4 rounded-full border",
            i < filled
              ? tone === "good"
                ? "border-verdant bg-verdant"
                : "border-crimson-soft bg-crimson-soft"
              : "border-line bg-well/60",
          )}
        />
      ))}
    </div>
  );
}

type PhysicalSave = { face: number; dice: Map<string, number> };

function TableDeathSave({
  buffs,
  onSave,
}: {
  buffs: ActiveBuff[];
  onSave: (roll: PhysicalSave) => void;
}) {
  const [raw, setRaw] = useState("");
  const [bonuses, setBonuses] = useState<Record<string, string>>({});
  const face = Number(raw);
  const special = face === 1 || face === 20;
  const available = bonusDice(buffs, "save");
  const dice = new Map<string, number>();
  function inRange(input: string, sides: number) {
    return /^\d{1,2}$/.test(input) && Number(input) >= 1 && Number(input) <= sides;
  }
  const ready = inRange(raw, 20);
  let valid = ready;
  let total = face;
  for (const buff of available) {
    const value = bonuses[buff.id];
    if (!value || special) continue;
    if (!inRange(value, buff.die)) valid = false;
    else {
      dice.set(buff.id, Number(value));
      total += Number(value);
    }
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ face, dice });
      }}
    >
      <label className="flex items-center justify-between gap-2 font-medium">
        Kept d20
        <input
          className={cx(fieldClass, "w-24! tabular-nums")}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="1–20"
          inputMode="numeric"
          aria-invalid={!!raw && !ready}
        />
      </label>
      {available.length > 0 && (
        <>
          <p className="min-h-10 text-sm text-muted">
            {special && ready
              ? "A natural 1 or 20 leaves all bonus dice unused."
              : "Enter only the bonus dice you used. Leave the rest blank."}
          </p>
          {available.map((b) => {
            const value = bonuses[b.id] ?? "";
            return (
              <label
                key={b.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span>
                  {buffName(b)}
                  {b.duration === "once" && (
                    <span className="block text-xs text-muted">One use</span>
                  )}
                </span>
                <input
                  className={cx(fieldClass, "w-24! tabular-nums disabled:opacity-50")}
                  value={special ? "" : value}
                  disabled={special}
                  onChange={(e) => setBonuses({ ...bonuses, [b.id]: e.target.value })}
                  placeholder={`1–${b.die}`}
                  inputMode="numeric"
                  aria-invalid={!special && !!value && !inRange(value, b.die)}
                />
              </label>
            );
          })}
        </>
      )}
      <p role="status" className="min-h-10 text-sm text-muted">
        {!valid
          ? "Enter the face you kept, before bonuses."
          : face === 20
            ? "Natural 20 · Wake at 1 HP"
            : face === 1
              ? "Natural 1 · Two failures"
              : `${total} · ${total >= 10 ? "Success" : "Failure"}`}
      </p>
      <Button type="submit" variant="primary" disabled={!valid}>
        Record death save
      </Button>
    </form>
  );
}

function DeathSaves({
  sheet,
  setSheet,
  amount,
  hpMax,
  onNote,
  outcome,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  amount: number;
  hpMax: number;
  onNote: (outcome: DamageOutcome) => void;
  outcome: DamageOutcome | null;
}) {
  const { record, edgeFor, setEdge } = useRollLog();
  const dead = sheet.deathFailures >= 3;
  const canRoll = sheet.hp <= 0 && !dead && !sheet.stable;

  const [manual, setManual] = useState(false);
  function roll(physical?: PhysicalSave) {
    if (!canRoll) return;
    const edge = edgeFor("death");
    const first = physical?.face ?? rollDie(20);
    const second = physical || edge === "normal" ? null : rollDie(20);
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
      : takeBuffs(
          sheet.buffs ?? [],
          "save",
          undefined,
          physical ? (_, id) => physical.dice.get(id) : rollDie,
        );
    const extra = taken.dice.reduce((sum, die) => sum + die.face, 0);
    const total = face + extra;
    const bonusNote = taken.dice.map((die) => `${die.label} ${die.face}`).join(", ");
    const label = physical ? "Death save · Table" : "Death save";
    const faces = physical
      ? undefined
      : [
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
        label,
        expression,
        breakdown: rolled.length > 1 ? `d20 (${rolled.join(" & ")} → 20)` : "d20 (20)",
        total: 20,
        result: "Wake",
        flag: "crit",
        faces,
      });
      onNote({
        tone: "success",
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
      label,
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
      tone: failures >= 3 || !passed ? "warning" : "success",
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
      tone: "success",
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
    <div className="flex flex-col gap-3 border-b border-line pb-3">
      <div
        className={cx(
          "text-lg font-semibold",
          sheet.stable && !dead ? "text-verdant" : "text-crimson-soft",
        )}
      >
        {dead ? "Dead" : sheet.stable ? "Stable" : "Dying"}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">Successes {sheet.deathSuccesses}/3</span>
          <DeathPips filled={sheet.deathSuccesses} tone="good" />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">Failures {sheet.deathFailures}/3</span>
          <DeathPips filled={sheet.deathFailures} tone="bad" />
        </div>
      </div>
      {dead ? (
        <Button variant="primary" onClick={bringBack}>
          Brought back · {clamp(Math.max(1, amount), 1, hpMax)} HP
        </Button>
      ) : (
        <div
          className={cx(
            "flex flex-col gap-1.5 rounded-lg border p-1",
            edgeFrame(edgeFor("death")),
          )}
        >
          <div className="flex items-center justify-between px-1 text-sm text-muted">
            Death save <EdgeSwitch id="death" label="Death save" />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant={amount > 0 ? "secondary" : "primary"}
              icon={Skull}
              aria-label="Roll death save"
              className="min-w-0 px-1! text-sm! leading-4"
              disabled={!canRoll}
              onClick={() => roll()}
            >
              Roll save
            </Button>
            <Button
              className="min-w-0 px-1! text-sm! leading-4"
              disabled={!canRoll}
              aria-haspopup="dialog"
              onClick={() => setManual(true)}
            >
              Use my dice
            </Button>
          </div>
          <Drawer
            open={manual && canRoll}
            onClose={() => setManual(false)}
            title="Death save at table"
            icon={Skull}
          >
            <TableDeathSave
              buffs={sheet.buffs}
              onSave={(value) => {
                setManual(false);
                roll(value);
              }}
            />
          </Drawer>
        </div>
      )}
      <div
        className="h-20 overflow-y-auto text-[0.8125rem] leading-5 text-muted"
        aria-live="polite"
      >
        {outcome?.rollId ? (
          <RollHold rollId={outcome.rollId} hold={outcome.hold ?? "Death save"}>
            <strong
              className={
                outcome.tone === "success" ? "text-verdant" : "text-crimson-soft"
              }
            >
              {outcome.title}.{" "}
            </strong>
            {outcome.detail}
          </RollHold>
        ) : (
          hint
        )}
      </div>
    </div>
  );
}

type HealthProps = {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
};
type DamageProps = HealthProps & {
  intent: HpIntent;
  onIntentChange: (intent: HpIntent, replace?: boolean) => void;
};
export function DamageAdjuster(props: DamageProps) {
  const [ui, setUi] = usePersistentState<DamageUi>(
    "gary-grapplesauce-combat:damage-ui",
    DEFAULT_DAMAGE_UI,
  );
  return <DamageForm {...props} ui={ui} setUi={setUi} />;
}

// An adjustment shouldn't erase an amount the player left on the HP page.
export function QuickHealth(props: HealthProps) {
  const gary = useGary();
  const [ui, setUi] = useState(DEFAULT_DAMAGE_UI);
  const [intent, setIntent] = useState<HpIntent>(props.sheet.hp > 0 ? "hit" : "heal");
  return (
    <Stack gap={12}>
      <div
        className="flex justify-between text-sm font-semibold tabular-nums text-gold-soft"
        role="status"
      >
        <span>
          HP {props.sheet.hp} / {gary.hpMax}
        </span>
        <span>Temp HP {props.sheet.tempHp}</span>
      </div>
      <DamageForm
        {...props}
        ui={ui}
        setUi={setUi}
        intent={intent}
        onIntentChange={setIntent}
      />
    </Stack>
  );
}

function DamageForm({
  sheet,
  setSheet,
  intent,
  onIntentChange,
  ui,
  setUi,
}: DamageProps & {
  ui: DamageUi;
  setUi: (change: DamageUi | ((prev: DamageUi) => DamageUi)) => void;
}) {
  const gary = useGary();
  const { pendingId } = useRollLog();
  const [outcome, setOutcome] = useState<DamageOutcome | null>(null);
  // A new note and its sheet update land together. A later Undo, restore or
  // external replacement must dismiss that note, even when HP stays the same.
  const [previous, setPrevious] = useState({ sheet, outcome });
  if (previous.sheet !== sheet || previous.outcome !== outcome) {
    setPrevious({ sheet, outcome });
    if (outcome && previous.outcome === outcome && previous.sheet !== sheet)
      setOutcome(null);
  }
  const applied = outcome?.applied?.intent === intent ? outcome.applied : undefined;
  const repeat =
    applied && !diedOf(sheet) && (intent === "hit" ? sheet.hp > 0 : sheet.hp < gary.hpMax)
      ? applied.amount
      : 0;
  // Only a fresh, committed hit may offer a reaction. The receipt is local and
  // disappears on another edit, history travel, sync, or leaving this page.
  function previewReaction() {
    if (applied?.intent !== "hit" || !sheet.hp) return;
    const ctx = {
      bloodied: isBloodied(sheet.hp, gary),
      cantAct: effectsFor(sheet, gary).cantAct.length > 0,
    };
    const target = { ...UNBOWED, part: "reaction" as const, moxie: UNBOWED.cost };
    if (moveAvailability(target, sheet, ctx).blocked) return;
    const next = recordMove(sheet, UNBOWED, ctx);
    const benefit = [
      next.moxie > sheet.moxie && `Moxie ${sheet.moxie} → ${next.moxie}`,
      next.tempHp > sheet.tempHp && `Temp HP ${sheet.tempHp} → ${next.tempHp}`,
    ]
      .filter(Boolean)
      .join(" · ");
    return benefit ? { next, benefit } : undefined;
  }
  const reaction = previewReaction();
  const pending = !!outcome?.rollId && outcome.rollId === pendingId;
  const [zeroCrit, setZeroCrit] = useState(false);
  if (sheet.hp > 0 && zeroCrit) setZeroCrit(false);

  const previewId = useId();
  const raw = Math.max(0, Number.parseInt(ui.amount || "0", 10) || 0);
  const physical = isWeaponPhysical(ui.type);
  const magical = physical && ui.magical === true;
  const typeLabel = magical ? `magical ${ui.type}` : ui.type;
  const resolved = resolveEffectiveness(ui.type, sheet, ui.effectiveness, magical);
  const autoReason = autoResistReason(sheet, ui.type, magical);
  const preview = modifyDamage(raw, resolved);
  const landing = previewHit(sheet, preview, gary.hpMax, zeroCrit);
  const canTakeDamage = preview > 0 && !diedOf(sheet);
  // Back, Forward and bookmarks must never reuse a damage amount for healing.
  if ((ui.intent ?? "hit") !== intent) setUi({ ...ui, intent, amount: "0" });

  function setAmount(next: string) {
    setOutcome(null);
    const cleaned = next.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    setUi((u) => ({ ...u, amount: cleaned === "" ? "0" : cleaned }));
  }

  function bump(delta: number) {
    setAmount(String(Math.max(0, raw + delta)));
  }

  function takeDamage(amount = raw) {
    const finalDamage = modifyDamage(amount, resolved);
    if (finalDamage <= 0 || diedOf(sheet)) return;
    const before = { hp: sheet.hp, tempHp: sheet.tempHp };
    const after = previewHit(sheet, finalDamage, gary.hpMax, zeroCrit);
    const { massive, failuresAdded } = after;
    setSheet((s) => {
      const next = commitHit(s, after);
      return s.session
        ? { ...next, session: { ...s.session, taken: s.session.taken + finalDamage } }
        : next;
    });

    let title = "Damage applied";
    let tone: "info" | "warning" = "info";
    if (resolved === "resistant") {
      title = "Resistant — half damage";
      tone = "info";
    } else if (resolved === "vulnerable") {
      title = "Vulnerable — double damage";
      tone = "warning";
    }

    const bits = [
      `${amount} ${typeLabel}`,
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

    if (after.hp === 0) onIntentChange("heal", true);
    setAmount("0");
    setOutcome({
      tone,
      title,
      detail: bits.join(" · "),
      applied: { amount, hp: before.hp, intent: "hit" },
    });
  }

  function heal(amount = raw) {
    if (diedOf(sheet)) {
      setOutcome({
        tone: "warning",
        title: "Healing doesn’t restore the dead",
        detail:
          diedOf(sheet) === "exhaustion"
            ? "Exhaustion 6 is death. Lower it on Status if the DM revives him."
            : "Three death saves failed. Brought back is for a spell that restores life.",
      });
      return;
    }
    if (sheet.hp >= gary.hpMax) return;
    if (amount <= 0) {
      setOutcome({
        tone: "warning",
        title: "Nothing to heal",
        detail: "Enter an amount greater than 0.",
      });
      return;
    }
    const next = clamp(sheet.hp + amount, 0, gary.hpMax);
    const wasDown = sheet.hp <= 0;
    setSheet((s) => wake(s, next));
    setAmount("0");
    setOutcome({
      applied: { amount, hp: sheet.hp, intent: "heal" },
      tone: "success",
      title: "Healed",
      detail: `+${next - sheet.hp} HP (${sheet.hp} → ${next})${wasDown ? ". Death saves cleared." : "."}`,
    });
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

  const effHint =
    ui.effectiveness === "auto"
      ? autoReason
        ? `${autoReason} halves damage`
        : "Normal"
      : ui.effectiveness;
  const healedHp = clamp(sheet.hp + raw, 0, gary.hpMax);
  const nextHp = intent === "hit" ? landing.hp : diedOf(sheet) ? sheet.hp : healedHp;
  const warning =
    intent === "hit"
      ? landing.massive
        ? "Lethal"
        : landing.failuresAdded
          ? `+${landing.failuresAdded} failed`
          : null
      : sheet.hp === gary.hpMax
        ? "Full"
        : null;

  function setIntent(next: HpIntent) {
    if (next === intent) return;
    onIntentChange(next);
    setOutcome(null);
  }

  return (
    <Stack gap={10}>
      {(sheet.hp <= 0 || sheet.deathFailures >= 3) && diedOf(sheet) !== "exhaustion" ? (
        <DeathSaves
          sheet={sheet}
          setSheet={setSheet}
          amount={intent === "heal" ? raw : 0}
          hpMax={gary.hpMax}
          onNote={(note) => {
            setAmount("0");
            setOutcome(note);
          }}
          outcome={outcome}
        />
      ) : null}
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

      <div key={intent} className="flex animate-fade-in flex-col gap-1.5">
        <div className="flex h-6 items-center justify-between gap-1">
          <FieldLabel icon={Hash}>Amount</FieldLabel>
          <output
            id={previewId}
            aria-label="Resulting hit points"
            className="flex items-baseline gap-1.5 text-sm font-medium tabular-nums text-muted"
          >
            {warning && (
              <span className={cx("text-xs", intent === "hit" && "text-crimson-soft")}>
                {warning}
              </span>
            )}
            {applied && <CircleCheck className="size-4 text-verdant" aria-hidden />}
            HP {applied?.hp ?? sheet.hp} →{" "}
            <strong
              className={cx(
                "text-base",
                nextHp < (applied?.hp ?? sheet.hp)
                  ? "text-crimson-soft"
                  : nextHp > (applied?.hp ?? sheet.hp)
                    ? "text-verdant"
                    : "text-ink",
              )}
            >
              {nextHp}
            </strong>
          </output>
        </div>
        <div
          className={cx(
            "grid gap-2",
            intent === "hit" ? "grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "grid-cols-1",
          )}
        >
          <input
            className={cx(
              fieldClass,
              "h-12 scroll-mt-12 text-lg! font-semibold tabular-nums",
            )}
            aria-describedby={previewId}
            inputMode="numeric"
            pattern="[0-9]*"
            value={ui.amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={onAmountKeyDown}
            aria-label={intent === "hit" ? "Damage amount" : "Healing amount"}
            onFocus={(event) => event.target.select()}
          />
          {intent === "hit" && (
            <Picker
              label="Damage type"
              className="h-12 pl-2! capitalize"
              value={ui.type}
              onChange={(value) => {
                setOutcome(null);
                setUi((u) => ({ ...u, type: value as DamageType }));
              }}
              options={DAMAGE_TYPES.map((id) => ({
                id,
                label: id[0]!.toUpperCase() + id.slice(1),
              }))}
            />
          )}
        </div>
        <div role="group" aria-label="Adjust amount" className="grid grid-cols-5 gap-1.5">
          {!!repeat && (
            <Button
              variant="secondary"
              size="sm"
              icon={RotateCw}
              className="col-span-2 px-1! tabular-nums"
              aria-label={`Repeat ${repeat} ${intent === "hit" ? "damage" : "healing"}`}
              onClick={() => (intent === "hit" ? takeDamage(repeat) : heal(repeat))}
            >
              Repeat {repeat}
            </Button>
          )}
          {[-5, -1, 1, 5, 10].map((delta) => (
            <Button
              key={delta}
              size="sm"
              className={cx("px-1! tabular-nums", repeat > 0 && delta < 0 && "hidden!")}
              disabled={raw === 0 && delta < 0}
              aria-label={`${delta > 0 ? "Increase" : "Decrease"} amount by ${Math.abs(delta)}`}
              onClick={() => bump(delta)}
            >
              {delta > 0 ? "+" : "−"}
              {Math.abs(delta)}
            </Button>
          ))}
        </div>
      </div>

      {intent === "hit" ? (
        <>
          <details className="group animate-fade-in rounded-lg bg-well/50">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-1 px-3 py-2 text-sm font-medium text-ink">
              <span>
                {ui.effectiveness === "auto" ? "Auto" : "Override"} · {effHint}
                {magical ? " · magical" : ""}
              </span>
              <ChevronDown
                className="size-4 shrink-0 text-gold group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="flex flex-col gap-2 p-2">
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
                        "min-h-11 cursor-pointer rounded-lg border text-[0.8rem] font-semibold",
                        ui.effectiveness === mode.id
                          ? "border-gold/70 bg-raised text-ink"
                          : "border-line bg-well/70 text-muted hover:border-gold/40 hover:text-ink",
                      )}
                      onClick={() => {
                        setOutcome(null);
                        setUi((u) => ({ ...u, effectiveness: mode.id }));
                      }}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                <p className="min-h-10 text-[0.8125rem] leading-5 text-faint">
                  {HIT_MODES.find((mode) => mode.id === ui.effectiveness)?.hint}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={magical}
                disabled={!physical}
                onClick={() => {
                  setOutcome(null);
                  setUi((u) => ({ ...u, magical: !u.magical }));
                }}
                className={cx(
                  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  magical
                    ? "border-verdant/60 bg-verdant/10 text-verdant"
                    : "border-line bg-well/60 text-ink hover:border-gold/50",
                )}
              >
                {magical ? (
                  <CircleCheck className="size-4 shrink-0" aria-hidden />
                ) : (
                  <Circle className="size-4 shrink-0 text-faint" aria-hidden />
                )}
                <WandSparkles className="size-4 shrink-0" aria-hidden />
                <span className="flex-1 text-sm font-medium">Magical</span>
                <span className="text-xs text-faint">
                  {physical ? "noted on the hit" : "B/P/S only"}
                </span>
              </button>
            </div>
          </details>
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
          {/* Keep the preview and its gaps at 48px even when offering a reaction. */}
          {reaction ? (
            <button
              type="button"
              className="-my-2 flex h-11 shrink-0 items-center gap-2 rounded-lg border border-gold/50 bg-gold/10 px-2.5 text-left text-sm leading-tight hover:bg-gold/20"
              onClick={() => {
                setSheet(noteMove(reaction.next, UNBOWED.label));
                setOutcome({
                  title: "Bloodied But Unbowed",
                  detail: reaction.benefit + " · Reaction used until next turn.",
                  tone: "success",
                });
              }}
            >
              <Zap className="size-4 shrink-0 text-gold-soft" aria-hidden />
              <span>
                <span className="block font-semibold text-gold-soft">
                  Use Unbowed · Reaction
                </span>
                <span className="block text-[0.8125rem] tabular-nums">
                  {reaction.benefit}
                </span>
              </span>
            </button>
          ) : (
            <div
              className="flex h-7 items-center gap-2 text-sm tabular-nums text-muted"
              aria-live="polite"
            >
              <Calculator className="size-4 shrink-0 text-faint" aria-hidden />
              <span className="min-w-0 truncate">
                {raw}{" "}
                {resolved === "resistant"
                  ? "÷ 2"
                  : resolved === "vulnerable"
                    ? "× 2"
                    : resolved === "immune"
                      ? "× 0"
                      : typeLabel}{" "}
                = <strong className="text-ink">{preview}</strong>
              </span>
              <span className="ml-auto shrink-0">
                Temp HP {sheet.tempHp} → {landing.tempHp}
              </span>
            </div>
          )}
        </>
      ) : null}
      {intent === "hit" ? (
        <Button
          variant="danger"
          icon={HeartCrack}
          disabled={!canTakeDamage}
          onClick={() => takeDamage()}
        >
          Take {preview} damage
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="primary"
            icon={HeartPulse}
            disabled={diedOf(sheet) != null || !raw || sheet.hp >= gary.hpMax}
            onClick={() => heal()}
          >
            Heal
          </Button>
          <Button
            variant="secondary"
            icon={Heart}
            disabled={diedOf(sheet) != null || sheet.hp >= gary.hpMax}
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
              setAmount("0");
              setSheet((s) => wake(s, gary.hpMax));
              setOutcome({
                tone: "success",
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
          tone={pending ? "info" : outcome.tone}
          title={pending ? "Death save" : outcome.title}
          icon={
            pending ? Skull : outcome.tone === "warning" ? TriangleAlert : CircleCheck
          }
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
            "flex items-center gap-3 rounded-xl bg-well/40 px-3.5 text-sm text-faint",
          )}
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          What happened to Gary’s HP shows here.
        </div>
      )}
      {intent === "heal" && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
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
              variant="secondary"
              icon={ShieldPlus}
              disabled={raw <= 0}
              onClick={() => {
                setAmount("0");
                const next = sheet.tempHp + raw;
                setSheet((s) => ({ ...s, tempHp: s.tempHp + raw }));
                setOutcome({
                  tone: "success",
                  title: "Temporary hit points",
                  detail: `Temp ${sheet.tempHp} → ${next}.`,
                });
              }}
            >
              Add amount
            </Button>
            <Button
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
      )}
    </Stack>
  );
}
