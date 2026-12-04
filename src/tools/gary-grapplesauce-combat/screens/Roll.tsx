import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Dices,
  Eraser,
  Minus,
  Plus,
  Shield,
  Star,
  X,
  type LucideIcon,
  Swords,
  BicepsFlexed,
  Eye,
  Brain,
  Zap,
  LoaderCircle,
  ShieldPlus,
  Skull,
  Ban,
  Sparkles,
  Target,
  Trash2,
  Sword,
} from "lucide-react";
import { clockTime, timeAgo, useNow } from "../../../lib/time";
import { cx } from "../../../lib/cx";
import { Button, Stack, Text } from "../../../ui";
import { type ActiveBuff, type RollKind } from "../rules/buffs";
import {
  ABILITIES,
  type Ability,
  type Reason,
  type RollEffect,
} from "../rules/conditions";
import { resolveD20, rollDie, withEdge } from "../rules/d20";
import { reasonText, signed, withModifier } from "../rules/format";
import { HitFollowup } from "./Outcome";
import {
  dieFaces,
  rollId,
  useRollLog,
  type RollLogEntry,
  type NewRoll,
} from "../rules/rollLog";
import {
  MOXIE_MAX,
  SWAGGER_ABILITIES,
  clamp,
  effectsFor,
  type Sheet,
  diedOf,
} from "../rules/sheet";
import { useGary, type GaryStats } from "../rules/stats";
import {
  swingMax,
  useTurn,
  type Economy,
  type Swing,
  type TurnTrack,
} from "../rules/turn";
import { edgeFrame, effectWithBuff, modeNote, shownMode } from "../rules/advantage";
import { EdgeSwitch } from "./advantage";
import { FieldLabel } from "./fields";

type D20Spec = {
  id: string;
  label: string;
  /** Modifier after Exhaustion */
  bonus: number;
  effect: RollEffect;
  autoFail: Reason[];
  /** This check can take Swagger Streak */
  swagger: boolean;
  attack?: boolean;
  kind: RollKind;
  ability?: Ability;
};

type ShownRoll =
  | {
      kind: "d20";
      rollId: string;
      /** Shown instead of the total while the dice are still moving. */
      hold: string;
      label: string;
      dice: number[];
      kept: number;
      bonus: number;
      total: number;
      mode: RollEffect["roll"];
      autoFail: string | null;
      notes: string;
      attack: boolean;
      swagger: boolean;
      swaggerDie?: number;
      swaggerCall?: "pending" | "failed" | "succeeded";
      bonusNote?: string;
    }
  | {
      kind: "damage";
      rollId: string;
      hold: string;
      dice: number[];
      bonus: number;
      total: number;
      crit: boolean;
    }
  | {
      kind: "brace";
      rollId: string;
      hold: string;
      die: number;
      bonus: number;
      total: number;
      tempBefore: number;
      tempAfter: number;
    };

/** Tavern Brawler: an Unarmed Strike damage die that shows 1 is rerolled once. */
function rollUnarmedDice(count: number, sides: number) {
  const dice: number[] = [];
  const rerolls: string[] = [];
  for (let i = 0; i < count; i++) {
    const first = rollDie(sides);
    if (first !== 1) {
      dice.push(first);
      continue;
    }
    const second = rollDie(sides);
    dice.push(second);
    rerolls.push(`1 → ${second}`);
  }
  return { dice, rerolls };
}

function damageLogEntry(
  dice: number[],
  crit: boolean,
  gary: GaryStats,
  rerolls: string[] = [],
): NewRoll {
  const bonus = gary.fisticuffsBonus;
  const notation = `${dice.length}d${gary.fisticuffsDie}`;
  const detail = `${notation} (${dice.join(", ")})${
    rerolls.length > 0 ? `; reroll ${rerolls.join(", ")}` : ""
  }`;
  return {
    label: crit ? "Unarmed damage · crit" : "Unarmed damage",
    expression: withModifier(notation, bonus),
    breakdown: withModifier(detail, bonus),
    total: dice.reduce((sum, n) => sum + n, 0) + bonus,
    faces: dieFaces(gary.fisticuffsDie, dice),
    flag: crit ? "crit" : undefined,
  };
}

function CritToggle({ tile = false }: { tile?: boolean }) {
  const { crit, setCrit } = useRollLog();
  const on = "border-gold/80 bg-gold/15 text-gold-soft";
  return (
    <button
      type="button"
      aria-pressed={crit}
      aria-label="Critical hit: next damage rolls double dice"
      className={cx(tile ? ROLL_TILE : LINE_ROLL_BTN, crit && on)}
      onClick={() => setCrit(!crit)}
    >
      {tile ? (
        <>
          <span className="inline-flex items-center gap-1.5 text-[0.85rem]">
            <Star
              className={cx("size-3.5", crit ? "fill-current text-gold" : "text-gold/80")}
              aria-hidden
            />
            Crit
          </span>
          <span
            className={cx(
              "text-base font-semibold",
              crit ? "text-gold-soft" : "text-faint",
            )}
          >
            {crit ? "On" : "Off"}
          </span>
        </>
      ) : (
        <>
          <Star className={cx(crit && "fill-current")} aria-hidden />
          {crit ? "Crit on" : "Crit off"}
        </>
      )}
    </button>
  );
}

function d20Notes(effect: RollEffect, penalty: number) {
  const parts: string[] = [];
  if (effect.advantage.length > 0 && effect.disadvantage.length > 0) {
    parts.push(
      `Adv (${reasonText(effect.advantage)}) and Dis (${reasonText(effect.disadvantage)}) cancel`,
    );
  } else if (effect.roll === "advantage") {
    parts.push(`Advantage: ${reasonText(effect.advantage)}`);
  } else if (effect.roll === "disadvantage") {
    parts.push(`Disadvantage: ${reasonText(effect.disadvantage)}`);
  }
  if (penalty > 0) parts.push(`Exhaustion −${penalty}`);
  return parts.join(" · ");
}

function RollButtons({
  specs,
  disabled,
  onRoll,
}: {
  specs: D20Spec[];
  disabled?: boolean;
  onRoll: (spec: D20Spec) => void;
}) {
  const { edgeFor } = useRollLog();
  const buttons = specs.map((spec) => {
    const manual = edgeFor(spec.id);
    const mode = shownMode(spec.effect, manual);
    const note = modeNote(spec.effect, manual);
    const caption =
      spec.autoFail.length > 0
        ? "Auto-fail"
        : `${signed(spec.bonus)}${mode === "advantage" ? " Adv" : mode === "disadvantage" ? " Dis" : ""}`;
    const tone =
      spec.autoFail.length > 0 || mode === "disadvantage"
        ? "bad"
        : mode === "advantage"
          ? "good"
          : "";
    const Icon = specIcon(spec);
    return (
      <div
        key={spec.id}
        className={cx(
          "flex min-h-14 items-center gap-1 rounded-lg border-2 bg-well/70 py-1 pr-1 pl-1.5",
          edgeFrame(mode),
        )}
      >
        <button
          type="button"
          title={note || undefined}
          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 leading-tight text-inherit disabled:cursor-not-allowed disabled:opacity-40"
          disabled={disabled}
          onClick={() => onRoll(spec)}
        >
          <span className="inline-flex w-full min-w-0 items-center gap-1 text-[0.75rem]">
            <Icon className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{spec.label}</span>
          </span>
          <span
            className={cx(
              "text-sm font-semibold tabular-nums",
              tone === "bad" && "text-crimson-soft",
              tone === "good" && "text-verdant",
              !tone && "text-ink",
            )}
          >
            {caption}
          </span>
        </button>
        <EdgeSwitch id={spec.id} label={spec.label} compact />
      </div>
    );
  });
  return <div className={ROLL_GRID}>{buttons}</div>;
}

const ROLL_GRID = "grid grid-cols-2 gap-1.5 min-[480px]:grid-cols-3";
const ROLL_TILE =
  "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-line bg-well/70 px-1.5 py-2 leading-tight text-muted transition-colors hover:border-gold/50 hover:bg-raised/60 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
const LINE_ROLL_BTN =
  "inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-well/70 px-2 text-[0.82rem] tabular-nums text-ink transition-colors hover:border-gold/50 hover:bg-raised/60 disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:size-4 [&>svg]:text-gold/80";

function specIcon(spec: D20Spec): LucideIcon {
  if (spec.attack) return Swords;
  if (spec.id.startsWith("save-")) return Shield;
  switch (spec.id) {
    case "athletics":
      return BicepsFlexed;
    case "perception":
      return Eye;
    case "insight":
      return Brain;
    case "initiative":
      return Zap;
    default:
      return Dices;
  }
}

function WiredHitFollowup({
  rolled,
  rollId,
  call,
  onCall,
  setSheet,
  grappling,
  finished = false,
}: {
  rolled: boolean;
  rollId: string | null;
  call: "hit" | "miss" | null;
  onCall: (call: "hit" | "miss") => void;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  grappling: boolean;
  finished?: boolean;
}) {
  const { turn, setTurn } = useTurn();
  const { record } = useRollLog();
  const [shoveFor, setShoveFor] = useState<string | null>(null);

  function spendKnocks(kind: TurnTrack["hardKnocks"]) {
    if (call !== "hit" || turn.hardKnocks || !kind) return;
    if (kind === "damage") {
      const face = rollDie(12);
      record({
        label: "School of Hard Knocks",
        expression: "1d12",
        breakdown: `d12 (${face})`,
        total: face,
        faces: dieFaces(12, [face]),
      });
    }
    setTurn((current) => ({ ...current, hardKnocks: kind }));
  }

  return (
    <HitFollowup
      rolled={rolled}
      call={call}
      hardKnocks={turn.hardKnocks}
      pushUsed={turn.push}
      grappling={grappling}
      shoved={shoveFor != null && shoveFor === rollId}
      finished={finished}
      onCall={onCall}
      onHardKnocks={() => spendKnocks("damage")}
      onEndanger={() => spendKnocks("endanger")}
      onProvoke={() => spendKnocks("provoke")}
      onPush={() => {
        if (call !== "hit" || turn.push) return;
        setTurn((current) => ({ ...current, push: true }));
      }}
      onGrapple={() => setSheet((current) => ({ ...current, holdingGrapple: true }))}
      onShove={() => {
        if (rollId) setShoveFor(rollId);
      }}
    />
  );
}

export function RollPanel({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const gary = useGary();
  const [result, setResult] = useState<ShownRoll | null>(null);
  const { record, edgeFor, setEdge } = useRollLog();
  const effects = effectsFor(sheet, gary);
  const penalty = effects.d20Penalty;

  const saves: D20Spec[] = ABILITIES.map(({ id, label }) => ({
    id: `save-${id}`,
    label: `${label} save`,
    bonus: gary.saves[id] - penalty + (id === "dex" && sheet.holdingGrapple ? 2 : 0),
    effect: effects.saves[id].effect,
    autoFail: effects.saves[id].autoFail,
    swagger: false,
    kind: "save",
    ability: id,
  }));

  const checks: D20Spec[] = [
    ...ABILITIES.map(({ id, label }) => ({
      id: `check-${id}`,
      label: `${label} check`,
      bonus: gary.checks[id] - penalty,
      effect: effectWithBuff(effects.checks, sheet.buffs, "check", id),
      autoFail: [],
      swagger: sheet.swagger && SWAGGER_ABILITIES.has(id),
      kind: "check" as const,
      ability: id,
    })),
    ...gary.skills.map((skill) => ({
      id: skill.id,
      label: skill.label,
      bonus: skill.bonus - penalty,
      effect: effectWithBuff(effects.checks, sheet.buffs, "check", skill.ability),
      autoFail: [],
      swagger: sheet.swagger && SWAGGER_ABILITIES.has(skill.ability),
      kind: "check" as const,
      ability: skill.ability,
    })),
  ];

  function rollD20(spec: D20Spec) {
    const built = resolveD20({
      label: spec.attack ? "Unarmed to hit" : spec.label,
      bonus: spec.bonus,
      effect: withEdge(spec.effect, edgeFor(spec.id)),
      autoFail: spec.autoFail,
      attack: spec.attack,
      kind: spec.kind,
      ability: spec.ability,
      buffs: sheet.buffs,
      roll: rollDie,
    });
    const rollId = record(built.entry);
    if (edgeFor(spec.id) !== "normal") setEdge(spec.id, "normal");
    if (built.nextBuffs !== sheet.buffs) {
      setSheet((current) => ({ ...current, buffs: built.nextBuffs }));
    }
    setResult({
      kind: "d20",
      rollId,
      hold: built.entry.expression,
      label: spec.label,
      dice: built.dice,
      kept: built.kept,
      bonus: spec.bonus,
      total: built.total,
      mode: built.mode,
      autoFail: spec.autoFail.length > 0 ? reasonText(spec.autoFail) : null,
      notes: d20Notes(spec.effect, penalty),
      attack: Boolean(spec.attack),
      swagger: spec.swagger,
      bonusNote: built.bonusNote,
    });
  }

  function addSwagger() {
    if (
      !result ||
      result.kind !== "d20" ||
      !result.swagger ||
      result.swaggerCall ||
      !sheet.swagger ||
      sheet.moxie < 1
    ) {
      return;
    }
    const die = rollDie(10);
    setSheet((s) => ({ ...s, moxie: clamp(s.moxie - 1, 0, MOXIE_MAX) }));
    const rollId = record({
      label: `${result.label} + Swagger`,
      expression: "1d10",
      breakdown: `d10 (${die}): ${result.total} → ${result.total + die}`,
      total: result.total + die,
      faces: dieFaces(10, [die]),
    });
    setResult({
      ...result,
      rollId,
      hold: "1d10",
      total: result.total + die,
      swagger: false,
      swaggerDie: die,
      swaggerCall: "pending",
    });
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (!result || result.kind !== "d20" || result.swaggerCall !== "pending") return;
    if (kind === "failed") {
      setSheet((s) => ({
        ...s,
        moxie: clamp(s.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      }));
    }
    setResult({ ...result, swaggerCall: kind });
  }

  if (effects.dead) {
    return (
      <Text tone="secondary">
        {diedOf(sheet) === "saves"
          ? "Gary is dead from three failed death saves, so there’s nothing to roll."
          : "Gary is dead at Exhaustion 6, so there’s nothing to roll."}
      </Text>
    );
  }

  return (
    <Stack gap={16}>
      {result ? (
        <RollReadout
          result={result}
          onSwagger={addSwagger}
          onSwaggerSettle={settleSwagger}
          swaggerReady={sheet.swagger && sheet.moxie >= 1}
        />
      ) : (
        <div className={cx(ROLL_SLOT, ROLL_EMPTY)}>
          <Dices className="size-6 text-faint" aria-hidden />
          Tap a save or a check. The result lands here.
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <FieldLabel icon={Shield}>Saving throws</FieldLabel>
        <RollButtons specs={saves} onRoll={rollD20} />
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel icon={Dices}>Checks</FieldLabel>
        <RollButtons specs={checks} onRoll={rollD20} />
        {effects.checkAutoFail.length > 0 ? (
          <Text tone="tertiary">
            {reasonText(effects.checkAutoFail)} — those checks fail on their own, so don’t
            trust a roll that needed sight or hearing.
          </Text>
        ) : null}
      </div>
    </Stack>
  );
}

/** Hide a rolled number until that throw's dice have stopped, or the player dismisses them. */
export function RollHold({
  rollId,
  hold,
  children,
}: {
  rollId?: string | null;
  hold: ReactNode;
  children: ReactNode;
}) {
  const { pendingId } = useRollLog();
  if (rollId == null || rollId !== pendingId) return children;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" aria-busy="true">
      <LoaderCircle
        className="size-3.5 shrink-0 animate-spin text-gold-soft"
        aria-label="Dice still rolling"
      />
      <span className="min-w-0">{hold}</span>
    </span>
  );
}

function RollReadout({
  result,
  onSwagger,
  onSwaggerSettle,
  swaggerReady,
}: {
  result: ShownRoll;
  onSwagger: () => void;
  onSwaggerSettle: (kind: "failed" | "succeeded") => void;
  swaggerReady: boolean;
}) {
  const gary = useGary();
  const { pendingId } = useRollLog();
  const rolling = result.rollId === pendingId;
  const spinner = (
    <LoaderCircle
      className="size-12 animate-spin text-gold-soft"
      aria-label="Dice still rolling"
    />
  );
  if (result.kind === "damage") {
    return (
      <div className={ROLL_RESULT} aria-busy={rolling}>
        <div className={ROLL_RESULT_LABEL}>
          <Sword className="size-3.5 text-gold" aria-hidden />
          {result.crit ? "Damage · critical hit" : "Damage"}
        </div>
        <div className={ROLL_TOTAL}>{rolling ? spinner : result.total}</div>
        <div className={ROLL_MATH}>
          {rolling
            ? result.hold
            : `${result.dice.length}d${gary.fisticuffsDie} ${result.dice.join("+")} + ${result.bonus} = ${result.total} bludgeoning`}
        </div>
      </div>
    );
  }

  if (result.kind === "brace") {
    return (
      <div className={ROLL_RESULT} aria-busy={rolling}>
        <div className={ROLL_RESULT_LABEL}>
          <ShieldPlus className="size-3.5 text-gold" aria-hidden />
          Brace Up
        </div>
        <div className={ROLL_TOTAL}>{rolling ? spinner : `+${result.total}`}</div>
        <div className={ROLL_MATH}>
          {rolling
            ? result.hold
            : `d${gary.fisticuffsDie} ${result.die} + ${result.bonus} = ${result.total} temp`}
        </div>
        <div className={ROLL_NOTES}>
          {rolling
            ? "Temporary hit points update when the die stops."
            : `Temp HP ${result.tempBefore} → ${result.tempAfter}`}
        </div>
      </div>
    );
  }

  const crit = result.attack && !result.autoFail && result.kept === 20;
  const miss = result.attack && !result.autoFail && result.kept === 1;
  const dice =
    result.dice.length === 1
      ? `d20 ${result.dice[0]}`
      : `${result.dice[0]} & ${result.dice[1]} → keep ${result.kept}`;
  const math = result.autoFail
    ? `${dice} would be ${result.total}`
    : `${dice} ${signed(result.bonus)}${
        result.bonusNote ? ` + ${result.bonusNote}` : ""
      } = ${result.total}${result.swaggerDie ? ` · Swagger +${result.swaggerDie}` : ""}`;

  return (
    <div className={ROLL_RESULT} aria-busy={rolling}>
      <div className={ROLL_RESULT_LABEL}>
        <Dices className="size-3.5 text-gold" aria-hidden />
        {result.label}
      </div>
      <div
        className={cx(
          ROLL_TOTAL,
          !rolling && (result.autoFail || miss) && "text-crimson-soft",
          !rolling && crit && "text-gold-soft",
        )}
      >
        {rolling ? spinner : result.autoFail ? "Fail" : miss ? "Miss" : result.total}
      </div>
      <div className={ROLL_MATH}>{rolling ? result.hold : math}</div>
      {!rolling && crit ? (
        <div className={cx(ROLL_FLAG, "text-verdant")}>
          <Star className="size-4 fill-current" aria-hidden />
          Critical hit
        </div>
      ) : null}
      {!rolling && miss ? (
        <div className={cx(ROLL_FLAG, "text-crimson-soft")}>
          <Skull className="size-4" aria-hidden />
          Natural 1 — automatic miss
        </div>
      ) : null}
      {!rolling && result.autoFail ? (
        <div className={cx(ROLL_FLAG, "text-crimson-soft")}>
          <Ban className="size-4" aria-hidden />
          Automatic failure · {result.autoFail}
        </div>
      ) : null}
      {result.notes ? <div className={ROLL_NOTES}>{result.notes}</div> : null}
      {result.swagger || result.swaggerCall ? (
        <div className="grid w-full grid-cols-1 gap-2">
          <Button
            variant="secondary"
            icon={Sparkles}
            disabled={!result.swagger || !swaggerReady}
            onClick={onSwagger}
          >
            {result.swaggerDie && !rolling
              ? `Swagger +${result.swaggerDie}`
              : "Add Swagger +1d10"}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              disabled={result.swaggerCall !== "pending"}
              onClick={() => onSwaggerSettle("failed")}
            >
              Still failed
            </Button>
            <Button
              variant="secondary"
              disabled={result.swaggerCall !== "pending"}
              onClick={() => onSwaggerSettle("succeeded")}
            >
              Succeeded
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const ROLL_SLOT =
  "flex min-h-[15.5rem] flex-col items-center justify-center gap-1.5 rounded-xl border px-4 py-4 text-center";
const ROLL_EMPTY = "border-dashed border-line text-sm text-faint";
const ROLL_RESULT = cx(
  ROLL_SLOT,
  "animate-pop-in border-gold/30 bg-gradient-to-b from-raised/60 to-well/80 shadow-[0_10px_30px_-18px_rgba(197,160,89,0.6)]",
);
const ROLL_RESULT_LABEL =
  "inline-flex items-center gap-1.5 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-muted";
const ROLL_TOTAL =
  "font-display text-5xl leading-none font-semibold tabular-nums text-ink";
const ROLL_MATH = "text-sm tabular-nums text-muted";
const ROLL_NOTES = "line-clamp-3 text-[0.8rem] leading-snug text-faint";
const ROLL_FLAG = "inline-flex items-center gap-1.5 text-sm font-semibold";

type LineDie = "attack" | "damage" | "brace" | "swagger";

export function ActionRolls({
  dice,
  sheet,
  setSheet,
  economy,
  spent = false,
  locked = false,
  choiceId = "",
  onSpend,
}: {
  dice: LineDie[];
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  economy?: Economy | null;
  /** The move's cost is already paid, so another swing must not pay it again. */
  spent?: boolean;
  /** The move cannot be spent (no Moxie, or that part of the turn is gone). */
  locked?: boolean;
  choiceId?: string;
  /** Pay the move's cost on the first to-hit, and record that swing. */
  onSpend?: (swing: Swing, buffs: ActiveBuff[]) => void;
}) {
  const gary = useGary();
  const paid = useRef(false);

  function pay(swing: Swing, buffs: ActiveBuff[]) {
    if (spent || paid.current || locked) return;
    paid.current = true;
    onSpend?.(swing, buffs);
  }
  const [flash, setFlash] = useState<{
    id: string;
    hold: string;
    line: string;
  } | null>(null);
  const [swaggerDie, setSwaggerDie] = useState<number | null>(null);
  const [swaggerCall, setSwaggerCall] = useState<
    "pending" | "failed" | "succeeded" | null
  >(null);
  const [attackCall, setAttackCall] = useState<"hit" | "miss" | null>(null);
  const [attackRollId, setAttackRollId] = useState<string | null>(null);
  const { record, crit, setCrit, pendingId, edgeFor, setEdge } = useRollLog();
  const { mark } = useTurn();
  const made = (sheet.swings ?? []).filter((swing) => swing.choiceId === choiceId).length;
  const swingCap = choiceId ? swingMax(choiceId) : 1;
  const capped = choiceId !== "" && made >= swingCap;
  const swingsSeen = useRef(made);
  useEffect(() => {
    if (!spent) paid.current = false;
    if (made < swingsSeen.current) {
      setAttackCall(null);
      setAttackRollId(null);
    }
    swingsSeen.current = made;
  }, [spent, made]);
  const effects = effectsFor(sheet, gary);
  const cantAct = effects.cantAct.length > 0;
  const attackBonus = gary.attack - effects.d20Penalty;
  const attackEdgeId = choiceId || "attack";
  const attackShown = shownMode(effects.attack, edgeFor(attackEdgeId));
  const attackHint = modeNote(effects.attack, edgeFor(attackEdgeId));
  const rolling = flash != null && flash.id === pendingId;

  function rollAttack() {
    if (capped) return;
    const built = resolveD20({
      label: "Unarmed to hit",
      bonus: attackBonus,
      effect: withEdge(effects.attack, edgeFor(choiceId || "attack")),
      attack: true,
      kind: "attack",
      buffs: sheet.buffs,
      roll: rollDie,
    });
    const attackEdge = choiceId || "attack";
    if (edgeFor(attackEdge) !== "normal") setEdge(attackEdge, "normal");
    const isCrit = built.kept === 20;
    const isMiss = built.kept === 1;
    setCrit(isCrit);
    const swing: Swing = {
      id: rollId(),
      part: economy ?? null,
      choiceId,
      spends: made === 0 && Boolean(economy),
    };
    if (made === 0) pay(swing, built.nextBuffs);
    setSheet((current) => ({
      ...current,
      buffs: built.nextBuffs,
      swings: made === 0 && onSpend ? current.swings : [...(current.swings ?? []), swing],
    }));
    const shown =
      built.dice.length === 1
        ? `d20 ${built.kept}`
        : `${built.dice[0]} & ${built.dice[1]} → ${built.kept}`;
    setAttackCall(isCrit ? "hit" : isMiss ? "miss" : null);
    const id = record(built.entry);
    setAttackRollId(id);
    setFlash({
      id,
      hold: `To hit ${built.entry.expression}`,
      line: isMiss
        ? `To hit ${shown} · natural 1, miss`
        : `To hit ${shown} ${signed(attackBonus)} = ${built.total}${
            built.bonusNote ? ` · ${built.bonusNote}` : ""
          }${isCrit ? " · critical hit" : ""}`,
    });
  }

  function rollDamage() {
    if (!dice.includes("attack")) {
      pay(
        { id: rollId(), part: economy ?? null, choiceId, spends: Boolean(economy) },
        sheet.buffs,
      );
    }
    const faces = crit ? 2 : 1;
    const rolled = rollUnarmedDice(faces, gary.fisticuffsDie);
    const total = rolled.dice.reduce((sum, n) => sum + n, 0) + gary.fisticuffsBonus;
    const entry = damageLogEntry(rolled.dice, crit, gary, rolled.rerolls);
    setCrit(false);
    if (economy && !dice.includes("attack")) mark(economy);
    setFlash({
      id: record(entry),
      hold: entry.expression,
      line: `${crit ? "Crit " : ""}${faces}d${gary.fisticuffsDie} ${rolled.dice.join("+")} + ${gary.fisticuffsBonus} = ${total} bludgeoning${
        rolled.rerolls.length > 0 ? ` · reroll ${rolled.rerolls.join(", ")}` : ""
      }`,
    });
  }

  function rollBrace() {
    if (made === 0 && economy) {
      pay({ id: rollId(), part: economy, choiceId, spends: true }, sheet.buffs);
    }
    const die = rollDie(gary.fisticuffsDie);
    const total = die + gary.braceBonus;
    const next = Math.max(sheet.tempHp, total);
    setSheet((s) => ({ ...s, tempHp: Math.max(s.tempHp, total) }));
    const expression = withModifier(`1d${gary.fisticuffsDie}`, gary.braceBonus);
    setFlash({
      id: record({
        label: "Brace Up (temp HP)",
        expression,
        breakdown: withModifier(`d${gary.fisticuffsDie} (${die})`, gary.braceBonus),
        total,
        faces: dieFaces(gary.fisticuffsDie, [die]),
      }),
      hold: expression,
      line: `Brace Up d${gary.fisticuffsDie} ${die} + ${gary.braceBonus} = ${total} temp${
        next === sheet.tempHp
          ? ` · kept ${sheet.tempHp}`
          : ` · temp ${sheet.tempHp} → ${next}`
      }`,
    });
  }

  function rollSwagger() {
    if (!sheet.swagger || sheet.moxie < 1 || swaggerCall) return;
    const die = rollDie(10);
    setSheet((s) => ({ ...s, moxie: clamp(s.moxie - 1, 0, MOXIE_MAX) }));
    setSwaggerDie(die);
    setSwaggerCall("pending");
    setFlash({
      id: record({
        label: "Swagger Streak",
        expression: "1d10",
        breakdown: `d10 (${die})`,
        total: die,
        faces: dieFaces(10, [die]),
      }),
      hold: "1d10",
      line: `Swagger +${die}. Say whether the check still failed.`,
    });
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (swaggerCall !== "pending") return;
    if (kind === "failed") {
      setSheet((s) => ({
        ...s,
        moxie: clamp(s.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      }));
      setFlash((current) =>
        current
          ? {
              ...current,
              line: `Swagger +${swaggerDie ?? 0}. Still failed: Moxie is back, and Swagger is used.`,
            }
          : current,
      );
    } else {
      setFlash((current) =>
        current
          ? {
              ...current,
              line: `Swagger +${swaggerDie ?? 0}. Succeeded: the Moxie stays spent, and Swagger is still ready.`,
            }
          : current,
      );
    }
    setSwaggerCall(kind);
  }

  return (
    <Stack gap={6}>
      <div className="grid grid-cols-2 gap-1.5">
        {dice.includes("attack") ? (
          <div
            className={cx(
              "col-span-2 flex min-h-10 items-center gap-1 rounded-lg border-2 bg-well/70 pr-1",
              edgeFrame(attackShown),
            )}
          >
            <button
              type="button"
              title={attackHint || undefined}
              className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 px-2 text-[0.82rem] font-medium tabular-nums text-inherit disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:size-4"
              disabled={cantAct || locked || capped}
              onClick={rollAttack}
            >
              <Target aria-hidden />
              To hit {signed(attackBonus)}
              {attackShown === "advantage"
                ? " Adv"
                : attackShown === "disadvantage"
                  ? " Dis"
                  : ""}
              {choiceId ? ` ${Math.min(made, swingCap)}/${swingCap}` : ""}
            </button>
            <EdgeSwitch id={choiceId || "attack"} label="To hit" />
          </div>
        ) : null}
        {dice.includes("damage") ? (
          <button
            type="button"
            className={cx(LINE_ROLL_BTN, crit && "border-gold/70 text-gold-soft")}
            disabled={cantAct || locked}
            onClick={rollDamage}
          >
            <Sword aria-hidden />
            {crit
              ? `Crit 2d${gary.fisticuffsDie}+${gary.fisticuffsBonus}`
              : `Damage 1d${gary.fisticuffsDie}+${gary.fisticuffsBonus}`}
          </button>
        ) : null}
        {dice.includes("damage") ? <CritToggle /> : null}
        {dice.includes("brace") ? (
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={locked}
            onClick={rollBrace}
          >
            <ShieldPlus aria-hidden />
            Brace Up 1d{gary.fisticuffsDie}+{gary.braceBonus}
          </button>
        ) : null}
        {dice.includes("swagger") ? (
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={!sheet.swagger || sheet.moxie < 1 || swaggerCall !== null}
            onClick={rollSwagger}
          >
            <Sparkles aria-hidden />
            {swaggerDie != null && !rolling
              ? `Swagger +${swaggerDie}`
              : sheet.swagger
                ? "Swagger +1d10"
                : "Swagger used"}
          </button>
        ) : null}
      </div>
      {dice.includes("swagger") ? (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={swaggerCall !== "pending"}
            onClick={() => settleSwagger("failed")}
          >
            Still failed
          </button>
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={swaggerCall !== "pending"}
            onClick={() => settleSwagger("succeeded")}
          >
            Succeeded
          </button>
        </div>
      ) : null}
      {dice.includes("attack") ? (
        <WiredHitFollowup
          rolled={attackRollId != null}
          rollId={attackRollId}
          call={attackCall}
          onCall={setAttackCall}
          setSheet={setSheet}
          grappling={sheet.holdingGrapple}
          finished={capped && attackCall !== null}
        />
      ) : null}
      <div
        className={cx(
          "flex h-11 items-center gap-1.5 rounded-md border px-2.5 text-[0.8rem] leading-4 tabular-nums",
          flash
            ? "border-gold/25 bg-gold/[0.06] text-gold-soft"
            : "border-dashed border-line text-faint",
        )}
        aria-live="polite"
        aria-busy={rolling}
      >
        <Dices className="size-3.5 shrink-0" aria-hidden />
        <span key={flash?.id ?? ""} className="line-clamp-2 animate-pop-in">
          {flash ? (
            <RollHold rollId={flash.id} hold={flash.hold}>
              {flash.line}
            </RollHold>
          ) : (
            "Roll results show here."
          )}
        </span>
      </div>
    </Stack>
  );
}

const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
const MAX_PER_DIE = 20;
const MAX_MODIFIER = 30;

type DieSides = (typeof DICE_SIDES)[number];
type DicePool = Partial<Record<DieSides, number>>;

function poolGroups(pool: DicePool) {
  return DICE_SIDES.filter((sides) => (pool[sides] ?? 0) > 0)
    .reverse()
    .map((sides) => ({ sides, count: pool[sides] ?? 0 }));
}

function diceExpression(groups: { sides: number; count: number }[], modifier: number) {
  return withModifier(groups.map((g) => `${g.count}d${g.sides}`).join(" + "), modifier);
}

const FLAG_TONE: Record<NonNullable<RollLogEntry["flag"]>, string> = {
  crit: "text-gold-soft",
  miss: "text-crimson-soft",
  fail: "text-crimson-soft",
};

export function DiceRoller() {
  const [open, setOpen] = useState(false);
  const [pool, setPool] = useState<DicePool>({ 20: 1 });
  const [modifier, setModifier] = useState(0);
  const { log, record, clear, pendingId } = useRollLog();
  const latest = log[0];
  const now = useNow(open);
  const groups = poolGroups(pool);
  const expression = diceExpression(groups, modifier);

  useEffect(() => {
    if (!open) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function adjust(sides: DieSides, delta: number) {
    setPool((p) => ({
      ...p,
      [sides]: clamp((p[sides] ?? 0) + delta, 0, MAX_PER_DIE),
    }));
  }

  function clearPool() {
    setPool({});
    setModifier(0);
  }

  function roll() {
    if (groups.length === 0) return;
    const rolled = groups.map((g) => ({
      sides: g.sides,
      faces: Array.from({ length: g.count }, () => rollDie(g.sides)),
    }));
    const total =
      rolled.reduce((sum, g) => sum + g.faces.reduce((s, face) => s + face, 0), 0) +
      modifier;
    record({
      label: "Dice tray",
      expression,
      breakdown: withModifier(
        rolled
          .map((g) => `${g.faces.length}d${g.sides} (${g.faces.join(", ")})`)
          .join(" + "),
        modifier,
      ),
      total,
      faces: rolled.flatMap((g) => dieFaces(g.sides, g.faces)),
    });
  }

  const STEP =
    "grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-line bg-well/70 text-ink hover:border-gold/50 disabled:cursor-not-allowed disabled:opacity-40";
  const HEADER_BTN =
    "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
  const SECTION_LABEL =
    "text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-faint";

  return createPortal(
    <div className="fixed right-3 bottom-3 z-40 flex flex-col items-end gap-2">
      {open ? (
        <div
          className="flex h-[min(80vh,600px)] w-[min(300px,calc(100vw-24px))] animate-pop-in flex-col gap-2.5 overflow-hidden rounded-2xl border border-gold/30 bg-surface p-3 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.9)]"
          role="dialog"
          aria-label="Dice"
        >
          <div className="flex h-7 shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-gold-soft">
              <Dices className="size-4 shrink-0 text-gold" aria-hidden />
              <span className="truncate">Dice tray</span>
            </div>
            <div className="flex shrink-0 items-center">
              <button
                type="button"
                className={HEADER_BTN}
                disabled={groups.length === 0 && modifier === 0}
                onClick={clearPool}
              >
                <Eraser className="size-3.5" aria-hidden />
                Reset
              </button>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-1.5">
            {DICE_SIDES.map((n) => {
              const count = pool[n] ?? 0;
              const active = count > 0;
              return (
                <div
                  key={n}
                  className={cx(
                    "grid h-12 grid-cols-3 overflow-hidden rounded-lg border",
                    active
                      ? "border-gold/80 bg-gold/15 text-gold-soft"
                      : "border-line bg-well/70 text-ink",
                  )}
                >
                  <button
                    type="button"
                    className="grid cursor-pointer place-items-center disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label={`Remove a d${n}`}
                    disabled={count === 0}
                    onClick={() => adjust(n, -1)}
                  >
                    <Minus className="size-3.5" aria-hidden />
                  </button>
                  <span className="flex flex-col items-center justify-center px-0.5">
                    <span className="text-[0.68rem] leading-none font-medium tabular-nums">
                      d{n}
                    </span>
                    <span
                      className={cx(
                        "mt-0.5 text-xs leading-none font-semibold tabular-nums",
                        active ? "" : "text-faint",
                      )}
                    >
                      {count}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="grid cursor-pointer place-items-center disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label={`Add a d${n}`}
                    disabled={count >= MAX_PER_DIE}
                    onClick={() => adjust(n, 1)}
                  >
                    <Plus className="size-3.5" aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex h-9 shrink-0 items-center justify-between gap-2 rounded-lg bg-well/60 pr-1 pl-2.5">
            <span className="text-sm text-muted">Modifier</span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                className={STEP}
                aria-label="Lower modifier"
                disabled={modifier <= -MAX_MODIFIER}
                onClick={() => setModifier((m) => Math.max(-MAX_MODIFIER, m - 1))}
              >
                <Minus className="size-3.5" aria-hidden />
              </button>
              <span className="w-[3ch] text-center text-sm font-semibold tabular-nums">
                {signed(modifier)}
              </span>
              <button
                type="button"
                className={STEP}
                aria-label="Raise modifier"
                disabled={modifier >= MAX_MODIFIER}
                onClick={() => setModifier((m) => Math.min(MAX_MODIFIER, m + 1))}
              >
                <Plus className="size-3.5" aria-hidden />
              </button>
            </span>
          </div>

          <Button
            variant="primary"
            icon={Dices}
            className="w-full shrink-0"
            disabled={groups.length === 0}
            onClick={roll}
          >
            <span className="min-w-0 truncate">
              {groups.length === 0 ? "Add a die" : `Roll ${expression}`}
            </span>
          </Button>

          <div
            className={cx(
              "flex h-[6.5rem] shrink-0 flex-col rounded-xl border px-2.5 pt-1.5 pb-2 text-center",
              latest ? "border-gold/45 bg-gold/[0.07]" : "border-line bg-well/50",
            )}
          >
            <div className="flex h-4 shrink-0 items-center justify-between gap-2">
              <span className={SECTION_LABEL}>Latest roll</span>
              {latest ? (
                <time
                  className="text-[0.68rem] tabular-nums text-muted"
                  dateTime={new Date(latest.at).toISOString()}
                  title={clockTime(latest.at)}
                >
                  {timeAgo(latest.at, now)}
                </time>
              ) : null}
            </div>
            {latest ? (
              <div
                className="flex min-h-0 flex-1 flex-col items-center justify-center"
                aria-busy={latest.id === pendingId}
              >
                {latest.id === pendingId ? (
                  <LoaderCircle
                    className="size-8 animate-spin text-gold-soft"
                    aria-label="Dice still rolling"
                  />
                ) : (
                  <div
                    key={latest.id}
                    className={cx(
                      "animate-pop-in font-display text-[2.4rem] leading-none font-semibold tabular-nums",
                      latest.flag ? FLAG_TONE[latest.flag] : "text-gold-soft",
                    )}
                  >
                    {latest.result ?? latest.total}
                  </div>
                )}
                <div className="mt-1 line-clamp-2 h-8 w-full text-[0.72rem] leading-4 tabular-nums text-faint">
                  <span className="text-muted">{latest.label}</span>
                  {" · "}
                  {latest.id === pendingId ? latest.expression : latest.breakdown}
                </div>
              </div>
            ) : (
              <span className="grid flex-1 place-items-center text-[0.8rem] text-faint">
                Nothing rolled yet.
              </span>
            )}
          </div>

          <div className="flex h-6 shrink-0 items-center justify-between gap-2">
            <span className={SECTION_LABEL}>
              Roll log{log.length > 0 ? ` · ${log.length}` : ""}
            </span>
            <button
              type="button"
              className={HEADER_BTN}
              disabled={log.length === 0}
              onClick={clear}
            >
              <Trash2 className="size-3.5" aria-hidden />
              Clear log
            </button>
          </div>

          <ol className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto border-t border-line p-0 pt-2">
            {log.length > 0 ? (
              log.map((entry, i) => (
                <li
                  key={entry.id}
                  title={`${entry.label} · ${clockTime(entry.at)}`}
                  className={cx(
                    "flex h-11 shrink-0 items-center gap-2 rounded-lg border px-2 tabular-nums",
                    i === 0 ? "border-gold/45 bg-gold/[0.07]" : "border-transparent",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[0.8rem] text-ink/90">
                        {entry.label}
                      </span>
                      {i === 0 ? (
                        <span className="shrink-0 rounded bg-gold/20 px-1 text-[0.58rem] font-semibold tracking-[0.1em] text-gold-soft uppercase">
                          Latest
                        </span>
                      ) : null}
                    </div>
                    <div className="truncate text-[0.7rem] text-faint">
                      {entry.expression} ·{" "}
                      <time dateTime={new Date(entry.at).toISOString()}>
                        {timeAgo(entry.at, now)}
                      </time>
                    </div>
                  </div>
                  {entry.id === pendingId ? (
                    <LoaderCircle
                      className="size-4 shrink-0 animate-spin text-gold-soft"
                      aria-label="Dice still rolling"
                    />
                  ) : (
                    <span
                      className={cx(
                        "shrink-0 text-base font-semibold",
                        entry.flag
                          ? FLAG_TONE[entry.flag]
                          : i === 0
                            ? "text-gold-soft"
                            : "text-ink",
                      )}
                    >
                      {entry.result ?? entry.total}
                    </span>
                  )}
                </li>
              ))
            ) : (
              <li className="text-[0.8rem] text-faint">No rolls yet.</li>
            )}
          </ol>
        </div>
      ) : null}
      <button
        type="button"
        className={cx(
          "grid h-14 w-40 grid-cols-[3.25rem_1fr] overflow-hidden rounded-full border font-display text-sm font-semibold tracking-[0.12em] uppercase shadow-[0_12px_28px_-8px_rgba(0,0,0,0.85)] transition-colors",
          open
            ? "border-gold/60 bg-surface text-gold-soft"
            : "border-gold bg-gradient-to-b from-gold-soft to-gold text-void",
        )}
        aria-expanded={open}
        aria-label={
          latest
            ? `Dice, latest ${latest.id === pendingId ? "rolling" : (latest.result ?? latest.total)}`
            : "Dice"
        }
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="grid place-items-center border-r border-void/15 font-display text-lg tabular-nums"
          aria-hidden
        >
          {!latest ? (
            "—"
          ) : latest.id === pendingId ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            (latest.result ?? latest.total)
          )}
        </span>
        <span className="inline-flex items-center justify-center gap-1.5">
          {open ? (
            <X className="size-5" aria-hidden />
          ) : (
            <Dices className="size-5" aria-hidden />
          )}
          Dice
        </span>
      </button>
    </div>,
    document.body,
  );
}
