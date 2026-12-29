import { useState } from "react";
import { usePersistentState } from "../../../lib/usePersistentState";
import { useShortcut, type Shortcut } from "../rules/shortcut";
import {
  Dices,
  ChevronRight,
  Star,
  LoaderCircle,
  Skull,
  Ban,
  Sparkles,
} from "lucide-react";
import { RollHold } from "./Dice";
import { cx } from "../../../lib/cx";
import { Button, Drawer, Segmented, Text } from "../../../ui";
import { bonusDice, buffName, type RollKind } from "../rules/buffs";
import {
  ABILITIES,
  ABILITY_NAME,
  type Ability,
  type Reason,
  type RollEffect,
} from "../rules/conditions";
import { resolveD20, rollDie, withEdge } from "../rules/d20";
import { reasonText, signed } from "../rules/format";
import { dieFaces, useRollLog } from "../rules/rollLog";
import {
  SWAGGER_ABILITIES,
  effectsFor,
  type Sheet,
  diedOf,
  meatShieldCover,
} from "../rules/sheet";
import { useGary } from "../rules/stats";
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

export type ShownRoll = {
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
  buffs,
  onRoll,
}: {
  specs: D20Spec[];
  buffs: Sheet["buffs"];
  onRoll: (spec: D20Spec) => void;
}) {
  const { edgeFor } = useRollLog();
  const buttons = specs.map((spec) => {
    const manual = edgeFor(spec.id);
    const mode = shownMode(spec.effect, manual);
    const dice = spec.autoFail.length ? [] : bonusDice(buffs, spec.kind, spec.ability);
    const note = [modeNote(spec.effect, manual), ...dice.map(buffName)]
      .filter(Boolean)
      .join(" · ");
    return (
      <div
        key={spec.id}
        className={cx(
          "@container/row flex items-center gap-1 rounded-lg border bg-well/50 px-1",
          spec.skillNote ? "sm:min-h-12" : "sm:[@media(min-height:46rem)]:min-h-14",
          mode === "normal" ? "border-transparent" : edgeFrame(mode),
        )}
      >
        <button
          type="button"
          title={note || undefined}
          aria-label={[
            `Roll ${spec.label} ${spec.autoFail.length ? "Auto-fail" : signed(spec.bonus)}`,
            spec.skillNote,
            note,
          ]
            .filter(Boolean)
            .join(". ")}
          className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-md px-1.5 text-left text-sm font-medium hover:bg-raised @max-[16rem]/row:px-1 @max-[16rem]/row:text-[0.8125rem]"
          onClick={() => onRoll(spec)}
        >
          <span className="flex flex-wrap items-center justify-between gap-x-1">
            <span>{spec.label.replace(/ (save|check)$/, "")}</span>
            <span
              className={cx(
                "font-semibold tabular-nums",
                spec.autoFail.length ? "text-crimson-soft" : "text-base text-gold-soft",
              )}
            >
              {spec.autoFail.length ? "Auto-fail" : signed(spec.bonus)}
            </span>
          </span>
          {(spec.skillNote || dice.length > 0) && (
            <span
              className={cx(
                "flex flex-wrap items-center justify-between gap-x-1 text-xs",
                // Keep the training label and two dice on one line at 320px
                // with classic scrollbars. Below that, keep the second line
                // after spending the dice so the next skill doesn't jump.
                spec.skillNote &&
                  "@max-[16rem]/row:tracking-tight @max-[14.25rem]/row:min-h-8",
              )}
            >
              <span className="font-normal text-muted">{spec.skillNote}</span>
              {dice.length > 0 && (
                <span className="shrink-0 text-gold-soft tabular-nums">
                  {dice.length > 2
                    ? `+${dice.length} dice`
                    : dice.map((d) => `+d${d.die}`).join(" ")}
                </span>
              )}
            </span>
          )}
        </button>
        <EdgeSwitch
          id={spec.id}
          label={spec.label}
          effect={spec.effect}
          layout={spec.skillNote ? "skill" : "ability"}
        />
      </div>
    );
  });
  return (
    <div
      className={cx(
        "grid gap-0.5",
        specs[0]?.skillNote
          ? "sm:gap-1 [@media(max-height:42rem)]:@min-[34rem]/roll:grid-cols-2"
          : "max-sm:[@media(max-height:38rem)]:gap-0 sm:[@media(min-height:46rem)]:gap-1.5 [@media(max-height:46rem)]:@min-[34rem]/roll:grid-cols-2",
      )}
    >
      {buttons}
    </div>
  );
}

const TRAINING = ["", "Proficient", "Expertise"] as const;

type SkillFilter = "all" | "trained" | "pinned";

type RollGroup = "saves" | "checks" | "skills";

function RollSummary({
  result,
  compact,
  onOpen,
}: {
  result: ShownRoll | null;
  compact: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!result}
      aria-haspopup="dialog"
      onClick={onOpen}
      className={cx(
        "flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-left text-sm text-gold-soft disabled:text-muted",
        compact
          ? "relative h-12 max-sm:h-11 max-sm:w-[37%] max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-[0.8125rem]"
          : "h-11 sm:[@media(min-height:32rem)]:h-14",
        compact && result && "max-sm:flex-col max-sm:gap-0!",
      )}
      aria-live="polite"
    >
      <Dices
        className={cx(
          "size-4 shrink-0",
          compact && result && "max-sm:hidden",
          !compact && "@max-[17rem]/roll:hidden",
        )}
        aria-hidden
      />
      {result ? (
        <>
          <span
            className={cx(
              "min-w-0 flex-1 truncate",
              compact &&
                "max-sm:max-w-full max-sm:flex-none max-sm:truncate max-sm:text-xs",
            )}
          >
            {result.label}
            <span
              className={cx(
                "block text-[0.8125rem] text-muted",
                compact && "max-sm:sr-only",
              )}
            >
              {result.swagger || result.swaggerCall
                ? "Details & Swagger"
                : "Roll details"}
            </span>
          </span>
          <RollHold rollId={result.rollId} hold="Rolling…">
            <strong
              className={cx(
                "text-3xl tabular-nums",
                compact && "max-sm:text-lg max-sm:leading-5",
              )}
            >
              {result.autoFail ? "Fail" : result.total}
            </strong>
          </RollHold>
          {compact && (result.swagger || result.swaggerCall) && (
            <Star className="absolute bottom-1 left-1 size-3.5 sm:hidden" aria-hidden />
          )}
          <ChevronRight
            className={cx(
              "size-4",
              compact && "max-sm:absolute max-sm:right-1 max-sm:bottom-1",
            )}
            aria-hidden
          />
        </>
      ) : compact ? (
        <>
          <span className="sm:hidden">Last roll</span>
          <span className="hidden sm:inline">
            Tap a skill to roll. Set its mode on the right.
          </span>
        </>
      ) : (
        <>
          Tap an ability to roll.
          <span className="hidden sm:inline">Choose its mode on the right.</span>
        </>
      )}
    </button>
  );
}

export function RollPanel({
  result,
  setResult,
  shortcut,
  pins,
  ignoreCover,
  setIgnoreCover,
  sheet,
  setSheet,
  group,
  onGroupChange,
}: {
  result: ShownRoll | null;
  setResult: (roll: ShownRoll) => void;
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  group: RollGroup;
  onGroupChange: (group: RollGroup) => void;
  shortcut?: Shortcut;
  pins?: string[];
  ignoreCover: boolean;
  setIgnoreCover: (value: boolean) => void;
}) {
  const gary = useGary();
  const [savedFilter, setFilter] = usePersistentState<SkillFilter>(
    "gary-grapplesauce-combat:skill-filter",
    "trained",
  );
  const [details, setDetails] = useState(false);
  const { record, edgeFor, setEdge } = useRollLog();
  const effects = effectsFor(sheet, gary);
  const penalty = effects.d20Penalty;

  const cover = meatShieldCover(sheet);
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
    proficiency,
    skillNote: [ability.toUpperCase(), TRAINING[proficiency]].filter(Boolean).join(" · "),
  }));

  const trained = skills.filter((skill) => skill.proficiency > 0);
  const filter = !pins && savedFilter === "pinned" ? "trained" : savedFilter;
  const pinned = (pins ?? []).flatMap((pin) =>
    skills.filter((skill) => pin === "roll:" + skill.id),
  );
  const visibleSkills =
    filter === "pinned" ? pinned : filter === "trained" ? trained : skills;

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
      rollId,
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

  useShortcut(shortcut, (id) => {
    const spec = [...skills, ...saves, ...checks].find((row) => row.id === id);
    if (spec && !effects.dead) rollD20(spec);
  });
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
    <div
      data-roll-panel
      className="@container/roll flex flex-col gap-1.5 max-sm:[@media(max-height:38rem)]:gap-0.5 sm:gap-2 sm:[@media(max-height:32rem)]:gap-1"
    >
      <Segmented
        columns={3}
        label="Roll type"
        value={group}
        onChange={onGroupChange}
        options={[
          { id: "saves", label: "Saves" },
          { id: "checks", label: "Checks" },
          { id: "skills", label: "Skills" },
        ]}
      />
      <div
        className={
          group === "skills"
            ? "flex flex-row-reverse items-center gap-2 sm:flex-col sm:items-stretch"
            : "contents"
        }
      >
        <RollSummary
          result={result}
          compact={group === "skills"}
          onOpen={() => setDetails(true)}
        />
        {group === "skills" && (
          <div
            role="group"
            aria-label="Filter skills"
            className={cx(
              "grid min-w-0 flex-1 border-b border-line",
              pins ? "grid-cols-3" : "grid-cols-2",
            )}
          >
            {(
              [
                ["all", "All", skills.length],
                ["trained", "Trained", trained.length],
                ["pinned", "Pinned", pinned.length],
              ] as const
            )
              .filter(([key]) => pins || key !== "pinned")
              .map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === filter}
                  onClick={() => setFilter(key)}
                  className="inline-flex min-h-11 items-center justify-center gap-1 border-b-2 max-sm:flex-col max-sm:gap-0 border-transparent text-[0.8125rem] font-medium tabular-nums text-muted hover:bg-raised/50 aria-pressed:border-gold aria-pressed:text-gold-soft"
                >
                  {label} <span className="text-xs">{count}</span>
                </button>
              ))}
          </div>
        )}
      </div>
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
      <div key={group} className="animate-fade-in">
        {group === "skills" ? (
          <div
            key={filter}
            role="region"
            aria-label="Skill checks"
            className="h-[clamp(15rem,calc(100dvh-var(--toolbar-height)-23.5rem),42rem)] sm:h-[clamp(10rem,calc(100dvh-var(--toolbar-height)-26.75rem),42rem)] overflow-y-auto lg:h-[clamp(9.5rem,calc(100dvh-var(--toolbar-height)-25rem),52rem)]"
          >
            {visibleSkills.length ? (
              <RollButtons buffs={sheet.buffs} specs={visibleSkills} onRoll={rollD20} />
            ) : (
              <p className="px-3 py-5 text-center text-sm text-muted">
                Pin skills in Favorites to see them here.
              </p>
            )}
          </div>
        ) : (
          <RollButtons
            buffs={sheet.buffs}
            specs={group === "saves" ? saves : checks}
            onRoll={rollD20}
          />
        )}
      </div>
    </div>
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
      }${result.swaggerDie ? ` + ${result.swaggerDie} Swagger` : ""} = ${result.total}`;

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
            disabled={rolling || !result.swagger || !swaggerReady}
            onClick={onSwagger}
          >
            {result.swaggerDie && !rolling
              ? `Swagger +${result.swaggerDie}`
              : "Add Swagger +1d10 · 1 Moxie"}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              disabled={rolling || !pending}
              onClick={() => onSwaggerSettle("failed")}
            >
              Still failed
            </Button>
            <Button
              variant="secondary"
              disabled={rolling || !pending}
              onClick={() => onSwaggerSettle("succeeded")}
            >
              Succeeded
            </Button>
          </div>
          <p role="status" className="min-h-10 text-sm leading-5 text-muted">
            {pending
              ? "Still failed? Recover 1 Moxie and mark Swagger used."
              : result.swaggerCall === "failed"
                ? "1 Moxie refunded. Swagger is spent."
                : result.swaggerCall === "succeeded"
                  ? "Success. Swagger stays ready."
                  : result.swaggerCall
                    ? "No pending Swagger roll."
                    : swaggerReady
                      ? "If the check failed, add a d10 to try again."
                      : "Swagger needs 1 Moxie and no pending roll."}
          </p>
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
