import { useEffect, useState, type ReactNode } from "react";
import {
  Dices,
  Eraser,
  Minus,
  Plus,
  ChevronRight,
  Star,
  X,
  LoaderCircle,
  Skull,
  Ban,
  Sparkles,
  Trash2,
  Sword,
} from "lucide-react";
import { clockTime, timeAgo, useNow } from "../../../lib/time";
import { cx } from "../../../lib/cx";
import { Button, Drawer, Segmented, Stack, Text } from "../../../ui";
import { type RollKind } from "../rules/buffs";
import {
  ABILITIES,
  type Ability,
  type Reason,
  type RollEffect,
} from "../rules/conditions";
import { resolveD20, rollDie, withEdge } from "../rules/d20";
import { reasonText, signed, withModifier } from "../rules/format";
import { dieFaces, useRollLog, type RollLogEntry } from "../rules/rollLog";
import {
  clamp,
  SWAGGER_ABILITIES,
  effectsFor,
  type Sheet,
  diedOf,
  meatShieldCover,
} from "../rules/sheet";
import { useGary, diceText } from "../rules/stats";
import { edgeFrame, effectWithBuff, modeNote, shownMode } from "../rules/advantage";
import { resolveSwagger } from "../rules/spend";
import { EdgeSwitch } from "./advantage";

type D20Spec = {
  id: string;
  label: string;
  skillNote?: string;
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

type ShownRoll = {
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
};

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
    return (
      <div
        key={spec.id}
        className={cx(
          "flex min-h-14 items-center gap-1 rounded-lg border bg-well/50 p-1",
          mode === "normal" ? "border-transparent" : edgeFrame(mode),
        )}
      >
        <button
          type="button"
          title={note || undefined}
          disabled={disabled}
          aria-label={[`Roll ${spec.label} ${signed(spec.bonus)}`, spec.skillNote, note]
            .filter(Boolean)
            .join(". ")}
          className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-1 rounded-md px-1.5 text-left text-sm font-medium hover:bg-raised"
          onClick={() => onRoll(spec)}
        >
          <span>
            {spec.label.replace(/ (save|check)$/, "")}
            {spec.skillNote && (
              <span className="block text-xs font-normal text-muted">
                {spec.skillNote}
              </span>
            )}
          </span>
          <span
            className={cx(
              "font-semibold tabular-nums",
              spec.autoFail.length > 0 && "text-crimson-soft",
            )}
          >
            {spec.autoFail.length ? "Auto-fail" : signed(spec.bonus)}
          </span>
        </button>
        <EdgeSwitch
          id={spec.id}
          label={spec.label}
          effect={spec.effect}
          compact={!!spec.skillNote}
        />
      </div>
    );
  });
  return <Stack gap={6}>{buttons}</Stack>;
}

const ABILITY_NAME: Record<Ability, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

const TRAINING = ["", "Proficient", "Expertise"] as const;

export function RollPanel({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const gary = useGary();
  const [result, setResult] = useState<ShownRoll | null>(null);
  const [group, setGroup] = useState<"saves" | "checks" | "skills">("saves");
  const [details, setDetails] = useState(false);
  const { record, edgeFor, setEdge } = useRollLog();
  const effects = effectsFor(sheet, gary);
  const penalty = effects.d20Penalty;

  const [ignoreCover, setIgnoreCover] = useState(false);
  const cover = meatShieldCover(sheet);
  if (ignoreCover && !cover) setIgnoreCover(false);
  const saves: D20Spec[] = ABILITIES.map(({ id }) => ({
    id: `save-${id}`,
    label: `${ABILITY_NAME[id]} save`,
    bonus: gary.saves[id] - penalty + (id === "dex" && !ignoreCover ? cover : 0),
    effect: effectWithBuff(effects.saves[id].effect, sheet.buffs, "save", id),
    autoFail: effects.saves[id].autoFail,
    swagger: false,
    kind: "save",
    ability: id,
  }));

  function check(id: string, label: string, ability: Ability, bonus: number): D20Spec {
    return {
      id,
      label,
      bonus: bonus - penalty,
      effect: effectWithBuff(effects.checks, sheet.buffs, "check", ability),
      autoFail: [],
      swagger: sheet.swagger && SWAGGER_ABILITIES.has(ability),
      kind: "check",
      ability,
    };
  }

  const checks = ABILITIES.map(({ id }) =>
    check(`check-${id}`, `${ABILITY_NAME[id]} check`, id, gary.checks[id]),
  );
  const skills = gary.skills.map(({ id, label, ability, bonus, proficiency }) => ({
    ...check(id, label, ability, bonus),
    skillNote: [ability.toUpperCase(), TRAINING[proficiency]].filter(Boolean).join(" · "),
  }));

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
    if (spec.id === "save-dex") setIgnoreCover(false);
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
      notes: d20Notes(withEdge(spec.effect, edgeFor(spec.id)), penalty),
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
      sheet.turn.swagger ||
      sheet.moxie < 1
    ) {
      return;
    }
    const die = rollDie(10);
    const rollId = record({
      label: `${result.label} + Swagger`,
      expression: "1d10",
      breakdown: `d10 (${die}): ${result.total} → ${result.total + die}`,
      total: result.total + die,
      faces: dieFaces(10, [die]),
    });
    setSheet((s) => ({ ...s, moxie: s.moxie - 1, turn: { ...s.turn, swagger: rollId } }));
    setResult({
      ...result,
      hold: "1d10",
      total: result.total + die,
      swagger: false,
      swaggerDie: die,
      swaggerCall: "pending",
    });
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (!result || sheet.turn.swagger !== result.rollId) return;
    setSheet((current) => resolveSwagger(current, result.rollId, kind === "failed"));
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
    <Stack gap={8}>
      <Segmented
        columns={3}
        label="Roll type"
        value={group}
        onChange={setGroup}
        options={[
          { id: "saves", label: "Saves" },
          { id: "checks", label: "Checks" },
          { id: "skills", label: "Skills" },
        ]}
      />
      <button
        type="button"
        disabled={!result}
        onClick={() => setDetails(true)}
        className="flex h-14 w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-left text-sm text-gold-soft disabled:text-muted"
        aria-live="polite"
      >
        <Dices className="size-4 shrink-0" aria-hidden />
        {result ? (
          <>
            <span className="flex-1">
              {result.label}
              <span className="block text-[0.8125rem] text-muted">
                {result.swagger || result.swaggerCall
                  ? "Details & Swagger"
                  : "Roll details"}
              </span>
            </span>
            <RollHold rollId={result.rollId} hold={result.hold}>
              <strong className="text-3xl tabular-nums">
                {result.autoFail ? "Fail" : result.total}
              </strong>
            </RollHold>
            <ChevronRight className="size-4" aria-hidden />
          </>
        ) : group === "skills" ? (
          `Tap a skill to roll. Scroll for all ${skills.length}.`
        ) : (
          "Tap a name to roll. Choose the mode on the right."
        )}
      </button>
      {result && (
        <Drawer
          open={details}
          title="Roll details"
          onClose={() => setDetails(false)}
          icon={Dices}
        >
          <RollReadout
            result={result}
            onSwagger={addSwagger}
            onSwaggerSettle={settleSwagger}
            swaggerReady={sheet.swagger && sheet.moxie >= 1 && !sheet.turn.swagger}
            pending={sheet.turn.swagger === result.rollId}
          />
        </Drawer>
      )}
      {group !== "saves" && effects.checkAutoFail.length > 0 && (
        <Text tone="tertiary">
          {reasonText(effects.checkAutoFail)}. Checks that need those senses fail
          automatically.
        </Text>
      )}
      {group === "saves" && cover > 0 && (
        <div className="flex h-11 items-center gap-1 text-sm">
          <span className="shrink-0 font-medium">Dex save</span>
          <div
            role="group"
            aria-label="Dexterity save against"
            className="grid flex-1 grid-cols-2 gap-1"
          >
            {([true, false] as const).map((held) => (
              <button
                type="button"
                key={String(held)}
                aria-pressed={ignoreCover === held}
                className="h-11 rounded-lg text-[0.8125rem] font-medium text-muted hover:bg-raised aria-pressed:bg-raised aria-pressed:text-ink aria-pressed:ring-1 aria-pressed:ring-faint"
                onClick={() => setIgnoreCover(held)}
              >
                {held
                  ? sheet.grappleCount === 1
                    ? "Held target"
                    : "Held targets"
                  : "Others +2"}
              </button>
            ))}
          </div>
        </div>
      )}
      {group === "skills" ? (
        <div
          role="region"
          aria-label="Skill checks"
          className="h-[clamp(12rem,calc(100dvh-var(--toolbar-height)-24rem),42rem)] overflow-y-auto lg:h-[clamp(12rem,calc(100dvh-var(--toolbar-height)-20rem),52rem)]"
        >
          <RollButtons specs={skills} onRoll={rollD20} />
        </div>
      ) : (
        <RollButtons specs={group === "saves" ? saves : checks} onRoll={rollD20} />
      )}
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
  pending,
}: {
  result: ShownRoll;
  onSwagger: () => void;
  onSwaggerSettle: (kind: "failed" | "succeeded") => void;
  swaggerReady: boolean;
  pending: boolean;
}) {
  const { pendingId } = useRollLog();
  const rolling = result.rollId === pendingId;
  const spinner = (
    <LoaderCircle
      className="size-12 animate-spin text-gold-soft"
      aria-label="Dice still rolling"
    />
  );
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
              disabled={!pending}
              onClick={() => onSwaggerSettle("failed")}
            >
              Still failed
            </Button>
            <Button
              variant="secondary"
              disabled={!pending}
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
  "flex flex-col items-center justify-center gap-1.5 rounded-xl border px-4 py-4 text-center";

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

/** Roll once for all held creatures. This is not an attack or a critical hit. */
export function CompressionLockRoll({ count }: { count: number }) {
  const gary = useGary();
  const { record } = useRollLog();
  const [result, setResult] = useState<{ id: string; total: number } | null>(null);
  const die = gary.fisticuffsDie;
  const bonus = gary.mods.str;
  const expression = diceText(die, bonus);
  function roll() {
    const face = rollDie(die);
    const total = Math.max(0, face + bonus);
    const id = record({
      label: count > 1 ? "Compression Lock · per enemy" : "Compression Lock",
      expression,
      breakdown: withModifier(`d${die} (${face})`, bonus),
      total,
      faces: dieFaces(die, [face]),
    });
    setResult({ id, total });
  }
  return (
    <div className="grid grid-cols-[1fr_4rem] items-center gap-2">
      <Button
        icon={Sword}
        disabled={count === 0}
        onClick={roll}
        className="h-12 px-1! text-sm!"
      >
        {count ? `Roll ${expression}${count > 1 ? " for both" : ""}` : "Grapple first"}
      </Button>
      <span
        aria-live="polite"
        className="text-center text-2xl font-bold leading-6 tabular-nums"
      >
        <RollHold rollId={result?.id} hold="…">
          {result?.total ?? "—"}
          {count > 1 && (
            <span className="block text-xs font-medium text-muted">each</span>
          )}
        </RollHold>
      </span>
    </div>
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

export function DiceRoller({
  showing,
  onDismiss,
}: {
  showing: boolean;
  onDismiss: () => void;
}) {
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
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setOpen(false);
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
    "grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border border-line bg-well/70 text-ink hover:border-gold/50 disabled:cursor-not-allowed disabled:opacity-40";
  const HEADER_BTN =
    "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
  const SECTION_LABEL =
    "text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-faint";

  return (
    <div className="flex items-stretch justify-center pl-1">
      {open ? (
        <div
          className="fixed right-2 bottom-[calc(var(--toolbar-height)+0.5rem)] flex h-[min(calc(100dvh-var(--toolbar-height)-1rem),41rem)] w-[min(360px,calc(100vw-16px))] animate-pop-in flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-2xl border border-gold/30 bg-surface p-3 shadow-2xl"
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

          <div className="grid shrink-0 grid-cols-2 gap-1.5">
            {DICE_SIDES.map((n) => {
              const count = pool[n] ?? 0;
              const active = count > 0;
              return (
                <div
                  key={n}
                  className={cx(
                    "grid h-11 grid-cols-[1fr_2rem_1fr] overflow-hidden rounded-lg border",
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

          <ol className="m-0 flex min-h-32 flex-1 list-none flex-col gap-1 overflow-y-auto border-t border-line p-0 pt-2">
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
        aria-label={showing ? "Clear dice" : "Latest roll"}
        title={showing ? "Clear dice" : "Latest roll"}
        className="flex min-w-11 flex-col items-center justify-center rounded-lg text-sm font-semibold text-gold-soft tabular-nums hover:bg-raised"
        onClick={() => (showing ? onDismiss() : setOpen(true))}
      >
        {latest?.id === pendingId ? (
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
        ) : (
          (latest?.result ?? latest?.total ?? "—")
        )}
        {showing && <span className="text-xs text-muted">Clear</span>}
      </button>
      <button
        type="button"
        className={cx(
          "flex min-w-11 flex-1 flex-col items-center justify-center rounded-lg border text-[0.8125rem] font-semibold text-gold-soft sm:flex-row sm:gap-1 sm:text-sm",
          open ? "border-gold bg-well" : "border-gold/60 bg-gold/10",
        )}
        aria-expanded={open}
        aria-label={
          latest
            ? `Dice, latest ${latest.id === pendingId ? "rolling" : (latest.result ?? latest.total)}`
            : "Dice"
        }
        onClick={() => setOpen((v) => !v)}
      >
        {open ? (
          <X className="size-4" aria-hidden />
        ) : (
          <Dices className="size-4" aria-hidden />
        )}{" "}
        Dice
      </button>
    </div>
  );
}
