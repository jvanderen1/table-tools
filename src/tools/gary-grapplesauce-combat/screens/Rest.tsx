import { useEffect, useState } from "react";
import { EXHAUSTION_DEATH } from "../rules/conditions";
import { Tip } from "./Tip";
import {
  Droplet,
  HeartPulse,
  Moon,
  Pickaxe,
  Shield,
  ShieldCheck,
  Sparkles,
  Coffee,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { cx } from "../../../lib/cx";
import { Button, Stack, Text, Row } from "../../../ui";
import { rollDie } from "../rules/d20";
import { withModifier, signed } from "../rules/format";
import { useRollLog, dieFaces } from "../rules/rollLog";
import {
  DEFAULT_SHEET,
  HIT_DICE_MAX,
  MOXIE_MAX,
  canDigDeepAgain,
  clamp,
  diedOf,
  digDeepAgainNote,
  normalizeSheet,
  wake,
  type Sheet,
} from "../rules/sheet";
import { useGary } from "../rules/stats";
import { RollHold } from "./Dice";

function ResourceRow({
  icon: Icon,
  label,
  tip,
  note,
  checked,
  onChange,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  tip: string;
  note: string;
  checked: boolean;
  onChange: (available: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center border-b border-line">
      <label
        className={cx(
          "flex min-h-12 min-w-0 flex-1 items-center gap-2 py-2",
          disabled ? "cursor-not-allowed text-faint" : "cursor-pointer",
        )}
      >
        <input
          type="checkbox"
          className="size-4 shrink-0 accent-verdant"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <Icon
          className={cx("size-4 shrink-0", checked ? "text-verdant" : "text-faint")}
          aria-hidden
        />
        <span className="text-sm font-medium">
          {label}
          <span className="block text-xs font-normal text-faint">{note}</span>
        </span>
      </label>
      <Tip id={tip}>{null}</Tip>
    </div>
  );
}

export function RestPanel({
  onLongRest,
  sheet,
  setSheet,
  onResetSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  onResetSheet: () => void;
  onLongRest?: () => void;
}) {
  const gary = useGary();
  const { record } = useRollLog();
  const [hitDie, setHitDie] = useState<{
    id: string;
    hold: string;
    line: string;
  } | null>(null);
  const [armReset, setArmReset] = useState(false);
  useEffect(() => {
    if (!armReset) return;
    const id = window.setTimeout(() => setArmReset(false), 4000);
    return () => window.clearTimeout(id);
  }, [armReset]);
  const down = sheet.hp <= 0 || diedOf(sheet) != null;
  const con = gary.conMod;

  function patch(partial: Partial<Sheet>) {
    setSheet((s) => ({ ...s, ...partial }));
  }

  function spendHitDie() {
    if (sheet.hitDice <= 0 || down) return;
    const face = rollDie(10);
    const gained = Math.max(0, face + con);
    const nextHp = clamp(sheet.hp + gained, 0, gary.hpMax);
    setSheet((s) => wake({ ...s, hitDice: s.hitDice - 1 }, nextHp));
    const rollId = record({
      label: "Hit die",
      expression: withModifier("1d10", con),
      breakdown: withModifier(`d10 (${face})`, con),
      total: gained,
      faces: dieFaces(10, [face]),
    });
    const left = sheet.hitDice - 1;
    setHitDie({
      id: rollId,
      hold: `${withModifier("1d10", con)} · ${left} dice left`,
      line: `d10 ${face} ${signed(con)} = ${gained} HP (${sheet.hp} → ${nextHp}). ${left} dice left.`,
    });
  }

  return (
    <Stack gap={14}>
      <Text tone="secondary">
        Toggle what’s still available, or take a rest to reset.
      </Text>
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
        <ResourceRow
          icon={Droplet}
          label="Bloodied But Unbowed"
          tip="bloodied-but-unbowed"
          note="1 / short rest"
          checked={sheet.bloodiedUnbowed}
          onChange={(bloodiedUnbowed) => patch({ bloodiedUnbowed })}
        />
        <ResourceRow
          icon={Sparkles}
          label="Swagger Streak"
          tip="swagger-streak"
          note="1 / short rest"
          checked={sheet.swagger}
          onChange={(swagger) => patch({ swagger })}
        />
        <ResourceRow
          icon={Pickaxe}
          label="Dig Deep"
          tip="dig-deep"
          note="1 / long rest"
          checked={sheet.digDeep}
          onChange={(digDeep) =>
            patch({ digDeep, digDeepActive: digDeep && sheet.digDeepActive })
          }
        />
        <ResourceRow
          icon={ShieldCheck}
          label="Dig Deep active"
          tip="dig-deep"
          note="resist B/P/S, ignore Exhaustion"
          checked={sheet.digDeepActive}
          disabled={!sheet.digDeep && !sheet.digDeepActive}
          onChange={(digDeepActive) => patch({ digDeepActive })}
        />
        <ResourceRow
          icon={Shield}
          label="Guarded Mind"
          tip="guarded-mind"
          note="1 / short rest"
          checked={sheet.guardedMind}
          onChange={(guardedMind) => patch({ guardedMind })}
        />
        <ResourceRow
          icon={HeartPulse}
          label="Down But Not Out"
          tip="down-but-not-out"
          note="1 / long rest"
          checked={sheet.downButNotOut}
          onChange={(downButNotOut) => patch({ downButNotOut })}
        />
      </div>
      <Stack gap={6}>
        <Row gap={8} wrap>
          <Button
            variant="secondary"
            icon={Pickaxe}
            disabled={
              sheet.digDeep || sheet.digDeepActive || !canDigDeepAgain(sheet.exhaustion)
            }
            onClick={() =>
              setSheet((s) =>
                !s.digDeep && !s.digDeepActive && canDigDeepAgain(s.exhaustion)
                  ? { ...s, digDeep: true, exhaustion: s.exhaustion + 1 }
                  : s,
              )
            }
          >
            Dig Deep again (+1 Exhaustion)
          </Button>
        </Row>
        <Text tone="tertiary" className="min-h-10">
          {sheet.digDeepActive
            ? "Dig Deep is active."
            : sheet.digDeep
              ? "The use is ready. Turning it on is a Bonus Action."
              : `Dig Deep ${digDeepAgainNote(sheet.exhaustion)}`}
        </Text>
      </Stack>
      <div className="flex flex-col gap-2 border-y border-line py-3">
        <div className="flex h-7 items-center justify-between gap-2">
          <span className="text-sm text-muted">Hit dice</span>
          <span className="text-lg leading-none font-semibold tabular-nums text-ink">
            {sheet.hitDice}/{HIT_DICE_MAX}
          </span>
        </div>
        <Button
          variant="secondary"
          icon={HeartPulse}
          disabled={sheet.hitDice <= 0 || down || sheet.hp >= gary.hpMax}
          onClick={spendHitDie}
        >
          Spend 1d10{signed(con)}
        </Button>
        <p
          className={cx(
            "h-16 overflow-y-auto text-sm leading-5",
            hitDie ? "text-verdant" : "text-faint",
          )}
          aria-live="polite"
        >
          {hitDie ? (
            <RollHold rollId={hitDie.id} hold={hitDie.hold}>
              {hitDie.line}
            </RollHold>
          ) : down ? (
            "He can’t rest or spend a die at 0 HP."
          ) : sheet.hp >= gary.hpMax ? (
            "Already at full HP. A long rest refills any dice he has spent."
          ) : (
            "A short rest can spend dice. Each one is 1d10 plus Constitution, minimum 0. A long rest refills them."
          )}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          icon={Coffee}
          disabled={down}
          onClick={() =>
            setSheet((s) => ({
              ...normalizeSheet(s),
              moxie: MOXIE_MAX,
              grappleCount: 0,
              turn: DEFAULT_SHEET.turn,
              swings: [],
              crit: false,
              bloodiedUnbowed: true,
              swagger: true,
              guardedMind: true,
              digDeepActive: false,
              tempHp: 0,
              buffs: [],
            }))
          }
        >
          Short rest
        </Button>
        <Button
          variant="secondary"
          icon={Moon}
          disabled={diedOf(sheet) != null}
          onClick={() => {
            onLongRest?.();
            setSheet((s) => ({
              ...DEFAULT_SHEET,
              session: s.session,
              hp: gary.hpMax,
              exhaustion: Math.max(0, (normalizeSheet(s).exhaustion || 0) - 1),
            }));
          }}
        >
          Long rest
        </Button>
      </div>
      <Button
        variant={armReset ? "danger" : "ghost"}
        icon={RotateCcw}
        className="w-full"
        onClick={() => {
          if (!armReset) {
            setArmReset(true);
            return;
          }
          setArmReset(false);
          setHitDie(null);
          onResetSheet();
        }}
      >
        Reset sheet
      </Button>
      <Text tone="tertiary" className="min-h-16">
        {armReset
          ? "Tap Reset sheet again. Full HP, Moxie, uses, no conditions, no exhaustion, and death saves cleared. Gear and biography stay. Undo can take it back."
          : diedOf(sheet) === "saves"
            ? "Gary is dead from three failed death saves. Brought back is on the HP tab. Reset sheet restores the fresh sheet."
            : sheet.exhaustion >= EXHAUSTION_DEATH
              ? "Gary is dead at Exhaustion 6 — no long rest. Reset sheet restores the fresh sheet, including Exhaustion 0."
              : "Spend hit dice during a short rest, then tap Short rest. Short restores Moxie, Bloodied, Swagger, and Guarded Mind. Long restores HP, hit dice, and uses, clears conditions, and reduces Exhaustion by 1. Reset sheet puts everything back to the start."}
      </Text>
    </Stack>
  );
}
