import { type ReactNode } from "react";
import {
  Shield,
  Swords,
  Zap,
  ShieldCheck,
  type LucideIcon,
  ChevronsUp,
  ChevronsDown,
  Hourglass,
  BicepsFlexed,
  ShieldHalf,
  Footprints,
  Info,
} from "lucide-react";
import { cx } from "../../../lib/cx";
import { Text } from "../../../ui";
import { type RollEffect, ABILITIES } from "../rules/conditions";
import { reasonText, signed } from "../rules/format";
import {
  armorClass,
  diedOf,
  effectsFor,
  meatShieldCover,
  type Sheet,
} from "../rules/sheet";
import { useGary } from "../rules/stats";

const TONE_CHIP = {
  bad: "border-crimson/40 bg-crimson/15 text-crimson-soft",
  good: "border-verdant/30 bg-verdant/10 text-verdant",
  neutral: "border-line bg-well/70 text-muted",
} as const;

const CHIP =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.8125rem] leading-snug";

/** `againstGary`: the roll belongs to an enemy, so Advantage is bad news */
function rollBadge(effect: RollEffect, againstGary = false) {
  if (effect.roll === "normal") {
    if (effect.advantage.length > 0 && effect.disadvantage.length > 0) {
      return <span className={cx(CHIP, TONE_CHIP.neutral)}>Adv + Dis cancel</span>;
    }
    return null;
  }
  const good = (effect.roll === "advantage") !== againstGary;
  const Icon = effect.roll === "advantage" ? ChevronsUp : ChevronsDown;
  return (
    <span className={cx(CHIP, TONE_CHIP[good ? "good" : "bad"])}>
      <Icon className="size-3" aria-hidden />
      {effect.roll === "advantage" ? "Advantage" : "Disadvantage"}
    </span>
  );
}

function rollReasons(effect: RollEffect) {
  const parts: string[] = [];
  if (effect.advantage.length > 0) parts.push(`Adv: ${reasonText(effect.advantage)}`);
  if (effect.disadvantage.length > 0) {
    parts.push(`Dis: ${reasonText(effect.disadvantage)}`);
  }
  return parts.join(" · ");
}

const EFFECT_ROW =
  "grid grid-cols-1 gap-1 border-t border-line/70 py-2.5 first:border-t-0 first:pt-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3";
const EFFECT_LABEL =
  "flex items-center gap-1.5 text-[0.85rem] text-muted [&>svg]:size-3.5 [&>svg]:text-gold/75";
const EFFECT_DETAIL = "basis-full text-[0.8rem] leading-snug text-faint";

function EffectRow({
  label,
  icon: Icon,
  value,
  badge,
  detail,
}: {
  label: ReactNode;
  icon: LucideIcon;
  value: ReactNode;
  badge?: ReactNode;
  detail?: string;
}) {
  return (
    <div className={EFFECT_ROW}>
      <div className={EFFECT_LABEL}>
        <Icon aria-hidden />
        {label}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold tabular-nums">{value}</span>
        {badge}
        {detail ? <div className={EFFECT_DETAIL}>{detail}</div> : null}
      </div>
    </div>
  );
}

const joinDetail = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(" · ") || undefined;

export function ConditionEffectsCard({ sheet }: { sheet: Sheet }) {
  const gary = useGary();
  const e = effectsFor(sheet, gary);
  const ac = armorClass(sheet, gary);
  if (!e.any && !sheet.grappleCount && !e.dead) {
    return (
      <Text tone="tertiary">
        No conditions. Gary has {signed(gary.attack)} to hit, {signed(gary.athletics)}{" "}
        Athletics,
        {gary.speed} ft speed and AC {ac.base}.
      </Text>
    );
  }

  if (e.dead) {
    return (
      <Text tone="secondary">
        {diedOf(sheet) === "saves"
          ? "Gary failed three death saves."
          : "Gary died at Exhaustion 6."}{" "}
        His combat stats no longer apply.
      </Text>
    );
  }

  const pen = e.d20Penalty;
  const penaltyNote = pen > 0 ? `Exhaustion −${pen}` : undefined;
  return (
    <div className="flex flex-col">
      <EffectRow
        label="Actions"
        icon={Hourglass}
        value={e.cantAct.length > 0 ? "None" : "Normal"}
        badge={
          e.cantAct.length > 0 ? (
            <span className={cx(CHIP, TONE_CHIP.bad)}>No Action / BA / Reaction</span>
          ) : null
        }
        detail={
          e.cantAct.length > 0
            ? `${reasonText(e.cantAct)} — Moxie options and Bloodied But Unbowed are off`
            : undefined
        }
      />
      <EffectRow
        label="Your attacks"
        icon={Swords}
        value={`${signed(gary.attack - pen)} to hit`}
        badge={rollBadge(e.attack)}
        detail={joinDetail(
          rollReasons(e.attack),
          penaltyNote,
          sheet.grappleCount
            ? "Grappler gives Gary Advantage against any creature he holds."
            : undefined,
        )}
      />
      <EffectRow
        label="Athletics"
        icon={BicepsFlexed}
        value={signed(gary.athletics - pen)}
        badge={rollBadge(e.checks)}
        detail={joinDetail(
          rollReasons(e.checks),
          penaltyNote,
          e.checkAutoFail.length > 0
            ? `Auto-fail: ${reasonText(e.checkAutoFail)}`
            : undefined,
          e.checks.roll !== "normal" || pen > 0
            ? "applies to all ability checks"
            : undefined,
        )}
      />
      <div className={EFFECT_ROW}>
        <div className={EFFECT_LABEL}>
          <Shield aria-hidden />
          Saves
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <div className="grid w-full grid-cols-3 gap-1.5 min-[420px]:grid-cols-6">
            {ABILITIES.map(({ id, label }) => {
              const s = e.saves[id];
              const fail = s.autoFail.length > 0;
              const changed = fail || pen > 0 || s.effect.roll !== "normal";
              return (
                <div
                  key={id}
                  className={cx(
                    "flex flex-col items-center rounded-md border px-0.5 py-1",
                    fail
                      ? "border-crimson/50 bg-crimson/20 text-crimson-soft"
                      : changed
                        ? "border-crimson/50 bg-well/70"
                        : "border-line bg-well/70",
                  )}
                >
                  <span
                    className={cx(
                      "text-[0.65rem] font-semibold uppercase tracking-wider",
                      fail ? "text-[inherit]" : "text-faint",
                    )}
                  >
                    {label}
                  </span>
                  <span className="text-[0.9rem] font-semibold tabular-nums">
                    {fail
                      ? "Fail"
                      : signed(
                          gary.saves[id] -
                            pen +
                            (id === "dex" ? meatShieldCover(sheet) : 0),
                        )}
                    {!fail && s.effect.roll === "disadvantage" ? " Dis" : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <div className={EFFECT_DETAIL}>
            {joinDetail(
              e.saves.str.autoFail.length > 0
                ? `Str/Dex auto-fail: ${reasonText(e.saves.str.autoFail)}`
                : undefined,
              e.saves.dex.effect.disadvantage.length > 0
                ? `Dex Dis: ${reasonText(e.saves.dex.effect.disadvantage)}`
                : undefined,
              penaltyNote,
              sheet.grappleCount > 0 && e.saves.dex.autoFail.length === 0
                ? `Dex saves are ${signed(gary.saves.dex - pen)} against anyone Gary holds and ${signed(gary.saves.dex - pen + meatShieldCover(sheet))} against everyone else.`
                : undefined,
            ) ?? "Unchanged"}
          </div>
        </div>
      </div>
      <EffectRow
        label="Attacks vs. Gary"
        icon={ShieldHalf}
        value={
          ac.covered === null
            ? `AC ${ac.base}`
            : `AC ${ac.base} vs ${sheet.grappleCount} held · ${ac.covered} vs others`
        }
        badge={rollBadge(e.againstNear, true)}
        detail={joinDetail(
          sheet.grappleCount
            ? "Meat Shield gives half cover against anyone Gary isn’t holding. Two grapples still give +2."
            : undefined,
          e.againstNear.roll !== e.againstFar.roll
            ? `Within 5 ft: ${e.againstNear.roll} · Farther: ${e.againstFar.roll}`
            : undefined,
          rollReasons(e.againstNear),
          e.autoCritNear.length > 0
            ? `Any hit from within 5 ft is a Critical Hit (${reasonText(e.autoCritNear)})`
            : undefined,
        )}
      />
      <EffectRow
        label="Speed"
        icon={Footprints}
        value={`${e.speed.value} ft`}
        detail={joinDetail(
          e.speed.zeroBy.length > 0 ? `0 from ${reasonText(e.speed.zeroBy)}` : undefined,
          pen > 0 ? `Exhaustion −${5 * (sheet.exhaustion ?? 0)} ft` : undefined,
          ...e.speed.notes,
        )}
      />
      <EffectRow
        label="Initiative"
        icon={Zap}
        value={signed(gary.initiative - pen)}
        badge={rollBadge(e.initiative)}
        detail={joinDetail(rollReasons(e.initiative), penaltyNote)}
      />
      {e.resistAll.length > 0 ? (
        <EffectRow
          label="Damage"
          icon={ShieldCheck}
          value="Resist all"
          detail={`${reasonText(e.resistAll)} — the HP tab halves damage automatically`}
        />
      ) : null}
      {e.notes.length > 0 ? (
        <EffectRow label="Also" icon={Info} value="" detail={e.notes.join(" · ")} />
      ) : null}
    </div>
  );
}
