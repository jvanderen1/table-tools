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
import { RollHold } from "./Roll";

const RESOURCE_ROW =
  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-well/60 px-3 py-2 transition-colors has-[:checked]:border-gold/50 has-[:checked]:bg-gold/[0.06]";
const CHECKBOX = "size-4 shrink-0 accent-gold";
const RESOURCE_ICON = "size-4 shrink-0 text-gold/80";
const RESOURCE_NOTE = "block text-xs text-faint";

export function RestPanel({
  sheet,
  setSheet,
  onResetSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  onResetSheet: () => void;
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
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.bloodiedUnbowed}
            onChange={(e) => patch({ bloodiedUnbowed: e.target.checked })}
          />
          <Droplet className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="bloodied-but-unbowed">Bloodied But Unbowed</Tip>
            <span className={RESOURCE_NOTE}>1 / short rest</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.swagger}
            onChange={(e) => patch({ swagger: e.target.checked })}
          />
          <Sparkles className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="swagger-streak">Swagger Streak</Tip>
            <span className={RESOURCE_NOTE}>1 / short rest</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.digDeep}
            onChange={(e) =>
              patch({
                digDeep: e.target.checked,
                digDeepActive: e.target.checked ? sheet.digDeepActive : false,
              })
            }
          />
          <Pickaxe className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="dig-deep">Dig Deep</Tip>
            <span className={RESOURCE_NOTE}>1 / long rest</span>
          </span>
        </label>
        <label
          className={cx(
            RESOURCE_ROW,
            !sheet.digDeep && !sheet.digDeepActive && "opacity-50",
          )}
        >
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.digDeepActive}
            disabled={!sheet.digDeep && !sheet.digDeepActive}
            onChange={(e) => patch({ digDeepActive: e.target.checked })}
          />
          <ShieldCheck className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="dig-deep">Dig Deep active</Tip>
            <span className={RESOURCE_NOTE}>resist B/P/S, ignore Exhaustion</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.guardedMind}
            onChange={(e) => patch({ guardedMind: e.target.checked })}
          />
          <Shield className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="guarded-mind">Guarded Mind</Tip>
            <span className={RESOURCE_NOTE}>1 / short rest</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.downButNotOut}
            onChange={(e) => patch({ downButNotOut: e.target.checked })}
          />
          <HeartPulse className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="down-but-not-out">Down But Not Out</Tip>
            <span className={RESOURCE_NOTE}>1 / long rest</span>
          </span>
        </label>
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
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-well/40 p-3">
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
        <p className="min-h-10 text-xs leading-5 text-faint">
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
          onClick={() =>
            setSheet((s) => ({
              ...DEFAULT_SHEET,
              hp: gary.hpMax,
              exhaustion: Math.max(0, (normalizeSheet(s).exhaustion || 0) - 1),
            }))
          }
        >
          Long rest
        </Button>
      </div>
      <Button
        variant="danger"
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
