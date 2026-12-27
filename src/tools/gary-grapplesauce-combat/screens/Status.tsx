import { useState, type ReactNode } from "react";
import { GLOSSARY } from "../rules/glossary";
import {
  Heart,
  Shield,
  Sparkles,
  Swords,
  Zap,
  Circle,
  ShieldCheck,
  CircleCheck,
  type LucideIcon,
  CircleDot,
  Activity,
  ChevronRight,
  ChevronsUp,
  ChevronsDown,
  Hourglass,
  BicepsFlexed,
  ShieldHalf,
  Footprints,
  Info,
  Flame,
} from "lucide-react";
import { cx } from "../../../lib/cx";
import { Button, Card, Drawer, Stack, Text, Eyebrow } from "../../../ui";
import {
  buffName,
  buffRules,
  makeBuff,
  removeBuff,
  setBuffArmed,
  upsertBuff,
  type BuffKind,
} from "../rules/buffs";
import {
  type Ability,
  type RollEffect,
  type ConditionEffects,
  EXHAUSTION_DEATH,
  ABILITIES,
} from "../rules/conditions";
import { reasonText, signed } from "../rules/format";
import { acBonus } from "../rules/buffs";
import {
  activeConditions,
  diedOf,
  effectsFor,
  isBloodied,
  type Sheet,
  MOXIE_MAX,
} from "../rules/sheet";
import { useGary, type GaryStats } from "../rules/stats";
import { Tip } from "./Tip";

const ROLL_SHORT = {
  advantage: "Adv",
  disadvantage: "Dis",
  normal: "",
} as const;

const TONE_CHIP = {
  bad: "border-crimson/40 bg-crimson/15 text-crimson-soft",
  good: "border-verdant/30 bg-verdant/10 text-verdant",
  neutral: "border-line bg-well/70 text-muted",
} as const;

const CHIP =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.8125rem] leading-snug";

type EffectChip = { text: string; tone: "bad" | "good" };

function effectChips(
  e: ConditionEffects,
  gary: GaryStats,
  deadLabel = "Exhaustion 6 — Gary is dead",
): EffectChip[] {
  if (e.dead) return [{ text: deadLabel, tone: "bad" }];
  const chips: EffectChip[] = [];
  if (e.d20Penalty === 2 * (EXHAUSTION_DEATH - 1)) {
    chips.push({ text: "1 Exhaustion from death", tone: "bad" });
  }
  if (e.cantAct.length > 0) {
    chips.push({ text: "Can’t act or react", tone: "bad" });
  }
  const atk = gary.attack - e.d20Penalty;
  if (e.cantAct.length === 0 && (e.d20Penalty > 0 || e.attack.roll !== "normal")) {
    const mode = ROLL_SHORT[e.attack.roll];
    chips.push({
      text: `Attack ${signed(atk)}${mode ? ` ${mode}` : ""}`,
      tone: e.attack.roll === "advantage" && e.d20Penalty === 0 ? "good" : "bad",
    });
  }
  if (e.speed.value !== e.speed.base) {
    chips.push({ text: `Speed ${e.speed.value} ft`, tone: "bad" });
  }
  if (e.saves.str.autoFail.length > 0) {
    chips.push({ text: "Str/Dex saves fail", tone: "bad" });
  } else if (e.d20Penalty > 0) {
    chips.push({ text: `Saves −${e.d20Penalty}`, tone: "bad" });
  }
  if (e.checks.roll === "disadvantage") {
    chips.push({ text: "Checks Dis", tone: "bad" });
  }
  if (e.autoCritNear.length > 0) {
    chips.push({ text: "Melee hits crit you", tone: "bad" });
  } else if (e.againstNear.roll === "advantage") {
    chips.push({
      text: e.againstFar.roll === "advantage" ? "Foes have Adv" : "Foes in 5 ft have Adv",
      tone: "bad",
    });
  } else if (
    e.againstNear.roll === "disadvantage" &&
    e.againstFar.roll === "disadvantage"
  ) {
    chips.push({ text: "Foes have Dis", tone: "good" });
  }
  if (e.resistAll.length > 0) {
    chips.push({ text: "Resist all damage", tone: "good" });
  }
  return chips;
}

type ReadyState = "ready" | "used" | "on";

const READY_TILE: Record<ReadyState, string> = {
  ready: "border-verdant/35 bg-verdant/[0.08] text-ink",
  on: "border-gold/70 bg-gold/15 text-gold-soft",
  used: "border-line bg-well/50 text-faint",
};

const READY_WORD: Record<ReadyState, string> = {
  ready: "ready",
  on: "on now",
  used: "used",
};

function ReadyTile({
  state,
  tip,
  children,
}: {
  state: ReadyState;
  tip: keyof typeof GLOSSARY;
  children: ReactNode;
}) {
  const Icon = state === "used" ? Circle : state === "on" ? ShieldCheck : CircleCheck;
  return (
    <div
      className={cx(
        "flex h-11 min-w-0 items-center gap-1 rounded-lg border px-1 text-[0.8125rem] font-medium transition-colors",
        READY_TILE[state],
      )}
    >
      <Icon
        className={cx(
          "size-3.5 shrink-0",
          state === "ready" && "text-verdant",
          state === "on" && "text-gold",
        )}
        aria-hidden
      />
      <span
        className={cx(
          "h-full min-w-0 flex-1",
          state === "used" && "line-through decoration-faint/60",
        )}
      >
        <Tip id={tip} fill icon={false}>
          {children}
          <span className="sr-only"> ({READY_WORD[state]})</span>
        </Tip>
      </span>
    </div>
  );
}

/** Equal-width chip slot; fixed height so a grid of them never reflows. */
const SLOT_CHIP =
  "flex h-11 min-w-0 animate-pop-in items-center rounded-full border px-2 text-[0.8125rem] leading-none";

const NOW_CHIP = {
  bad: cx(SLOT_CHIP, TONE_CHIP.bad),
  active: cx(SLOT_CHIP, "border-gold/55 bg-gold/10 text-gold-soft"),
};

function StatusSection({
  icon: Icon,
  label,
  trailing,
  children,
}: {
  icon: LucideIcon;
  label: string;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1" aria-label={label}>
      <div className="flex h-5 items-center justify-between gap-2">
        <Eyebrow icon={Icon} tone="faint">
          {label}
        </Eyebrow>
        {trailing}
      </div>
      {children}
    </section>
  );
}

/**
 * Two fixed rows of equal slots. New chips fill empty slots instead of
 * pushing content down; past the last slot, a "+N more" chip opens details.
 */
function SlotGrid({
  items,
  columns,
  empty,
  onMore,
}: {
  items: ReactNode[];
  columns: 2 | 3;
  empty: string;
  onMore: () => void;
}) {
  const slots = columns * 2;
  const overflow = items.length > slots;
  const shown = overflow ? items.slice(0, slots - 1) : items;
  return (
    <div
      className={cx(
        "grid h-[5.75rem] content-start gap-1",
        columns === 3 ? "grid-cols-3" : "grid-cols-2",
      )}
    >
      {items.length === 0 ? (
        <span className="col-span-full flex h-6 items-center text-xs text-faint">
          {empty}
        </span>
      ) : null}
      {shown}
      {overflow ? (
        <button
          type="button"
          className={cx(
            SLOT_CHIP,
            "cursor-pointer justify-center border-gold/40 bg-gold/10 font-semibold text-gold-soft hover:bg-gold/20",
          )}
          onClick={onMore}
        >
          +{items.length - shown.length} more
        </button>
      ) : null}
    </div>
  );
}

function StatusPanels({ sheet, onDetails }: { sheet: Sheet; onDetails: () => void }) {
  const gary = useGary();
  const now: ReactNode[] = [];
  if (isBloodied(sheet.hp, gary)) {
    now.push(
      <span key="bloodied" className={NOW_CHIP.bad}>
        <Tip id="bloodied" fill>
          Bloodied
        </Tip>
      </span>,
    );
  }
  if (sheet.hp <= 0 && diedOf(sheet) == null) {
    now.push(
      <span key="dying" className={NOW_CHIP.bad}>
        {sheet.stable ? "Stable" : "Dying"}
      </span>,
    );
  }
  if ((sheet.exhaustion ?? 0) > 0) {
    now.push(
      <span key="exhaustion" className={NOW_CHIP.bad}>
        <Tip id="exhaustion" fill>
          Exhaustion {sheet.exhaustion}
        </Tip>
      </span>,
    );
  }
  for (const c of activeConditions(sheet)) {
    now.push(
      <span key={c.id} className={NOW_CHIP.active}>
        <Tip id={`cond-${c.id}`} fill>
          {c.label}
        </Tip>
      </span>,
    );
  }

  const effects = [
    ...(sheet.holdingGrapple ? [{ text: "Half cover +2", tone: "good" as const }] : []),
    ...(sheet.digDeepActive &&
    (sheet.exhaustion ?? 0) > 0 &&
    (sheet.exhaustion ?? 0) < EXHAUSTION_DEATH
      ? [{ text: "Exhaustion ignored", tone: "good" as const }]
      : []),
    ...effectChips(
      effectsFor(sheet, gary),
      gary,
      diedOf(sheet) === "saves"
        ? "Death saves — Gary is dead"
        : "Exhaustion 6 — Gary is dead",
    ),
  ].map((c) => (
    <span key={c.text} className={cx(SLOT_CHIP, TONE_CHIP[c.tone])} title={c.text}>
      <span className="min-w-0 truncate">{c.text}</span>
    </span>
  ));

  const digDeep: ReadyState = sheet.digDeepActive
    ? "on"
    : sheet.digDeep
      ? "ready"
      : "used";

  return (
    <>
      <StatusSection icon={Sparkles} label="Ready">
        <div className="grid grid-cols-3 gap-1 max-[359px]:[&_svg]:hidden max-[359px]:[&_button]:justify-center">
          <ReadyTile
            state={sheet.bloodiedUnbowed ? "ready" : "used"}
            tip="bloodied-but-unbowed"
          >
            Unbowed
          </ReadyTile>
          <ReadyTile state={sheet.swagger ? "ready" : "used"} tip="swagger-streak">
            Swagger
          </ReadyTile>
          <ReadyTile state={digDeep} tip="dig-deep">
            Dig Deep
          </ReadyTile>
        </div>
      </StatusSection>
      <StatusSection icon={CircleDot} label="Now">
        <SlotGrid items={now} columns={2} empty="Nothing active" onMore={onDetails} />
      </StatusSection>
      <StatusSection
        icon={Activity}
        label="Effects"
        trailing={
          <button
            type="button"
            className="inline-flex h-11 cursor-pointer items-center gap-0.5 rounded text-[0.8125rem] font-medium text-gold-soft hover:text-gold"
            onClick={onDetails}
          >
            Details
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        }
      >
        <SlotGrid items={effects} columns={2} empty="Normal numbers" onMore={onDetails} />
      </StatusSection>
    </>
  );
}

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

export function ConditionEffectsCard({ sheet }: { sheet: Sheet }) {
  const gary = useGary();
  const e = effectsFor(sheet, gary);
  if (!e.any && !sheet.holdingGrapple) {
    return (
      <Text tone="tertiary">
        No conditions — Gary is at his normal numbers: attack {signed(gary.attack)},
        Athletics {signed(gary.athletics)}, speed {gary.speed} ft, AC {gary.ac}.
      </Text>
    );
  }

  if (e.dead) {
    return (
      <Text tone="secondary">
        Gary is dead at Exhaustion 6, so none of his numbers apply.
      </Text>
    );
  }

  const pen = e.d20Penalty;
  const penaltyNote = pen > 0 ? `Exhaustion −${pen}` : undefined;
  const joinDetail = (...parts: (string | undefined)[]) =>
    parts.filter(Boolean).join(" · ") || undefined;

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
        detail={joinDetail(rollReasons(e.attack), penaltyNote)}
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
                            (id === "dex" && sheet.holdingGrapple ? 2 : 0),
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
              sheet.holdingGrapple
                ? "Dex +2 from Meat Shield half cover (not vs the creature you are grappling)"
                : undefined,
            ) ?? "Unchanged"}
          </div>
        </div>
      </div>
      <EffectRow
        label="Attacks vs. Gary"
        icon={ShieldHalf}
        value={`AC ${gary.ac + acBonus(sheet.buffs ?? [])}`}
        badge={rollBadge(e.againstNear, true)}
        detail={joinDetail(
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
      {sheet.holdingGrapple ? (
        <EffectRow
          label="AC"
          icon={ShieldHalf}
          value={gary.ac + 2 + acBonus(sheet.buffs ?? [])}
          detail="Meat Shield half cover is free while you hold a grapple. +2 AC and +2 Dex saves against anyone you are not grappling. Attacks against the creature you are holding have Advantage (Grappler)."
        />
      ) : null}
      {e.notes.length > 0 ? (
        <EffectRow label="Also" icon={Info} value="" detail={e.notes.join(" · ")} />
      ) : null}
    </div>
  );
}

function MoxiePicker({
  value,
  onChange,
  compact = false,
}: {
  value: number;
  onChange: (value: number) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Set Moxie, ${value} of ${MOXIE_MAX}`}
        aria-haspopup="dialog"
        className={cx(
          "flex min-h-11 items-center justify-center text-gold-soft hover:bg-raised",
          compact ? "flex-col" : "gap-2 rounded-lg border border-line bg-well/60 px-3",
        )}
        onClick={() => setOpen(true)}
      >
        {compact && (
          <span className="text-[0.8125rem] font-medium text-muted">Moxie</span>
        )}
        <span
          className={cx(
            "font-semibold tabular-nums",
            compact && "text-xl",
            value === 0 && "text-crimson-soft",
          )}
        >
          {value}/{MOXIE_MAX}
        </span>
        <span aria-hidden className="flex gap-1">
          {Array.from({ length: MOXIE_MAX }, (_, i) => (
            <span
              key={i}
              className={cx(
                "size-2 rounded-full border",
                i < value ? "border-gold bg-gold" : "border-faint",
              )}
            />
          ))}
        </span>
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Set Moxie" icon={Flame}>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {Array.from({ length: MOXIE_MAX + 1 }, (_, i) => (
            <Button
              key={i}
              aria-pressed={i === value}
              aria-label={`Set Moxie to ${i}`}
              variant={i === value ? "primary" : "secondary"}
              onClick={() => {
                onChange(i);
                setOpen(false);
              }}
            >
              {i}
            </Button>
          ))}
        </div>
        <Tip id="moxie">How Moxie works</Tip>
      </Drawer>
    </>
  );
}

export function CompactStatus({
  sheet,
  ac,
  onHp,
  onStatus,
  onMoxie,
}: {
  sheet: Sheet;
  ac: number;
  onHp: () => void;
  onStatus: () => void;
  onMoxie: (moxie: number) => void;
}) {
  const gary = useGary();
  const bloodied = isBloodied(sheet.hp, gary);
  const dead = diedOf(sheet);
  const issues = dead
    ? ["Dead", dead === "saves" ? "Three failed saves" : "Exhaustion 6"]
    : sheet.hp === 0
      ? [sheet.stable ? "Stable" : "Dying", "Unconscious"]
      : [
          ...activeConditions(sheet).map((c) => c.label),
          ...(bloodied ? ["Bloodied"] : []),
          ...(sheet.exhaustion ? [`Exhaustion ${sheet.exhaustion}`] : []),
        ];
  const active = [
    ...issues,
    ...(sheet.digDeepActive ? ["Dig Deep active"] : []),
    ...(sheet.holdingGrapple ? ["Half cover +2"] : []),
    ...sheet.buffs.map(buffName),
  ];
  const ready = [
    sheet.bloodiedUnbowed && "Unbowed",
    sheet.swagger && "Swagger",
    sheet.digDeep && "Dig Deep",
  ].filter(Boolean);
  const visible = active.slice(0, active.slice(0, 2).join(" · ").length > 26 ? 1 : 2);
  const more = active.length - visible.length;
  const label = active.length
    ? visible.join(" · ")
    : ready.join(" · ") || "No limited uses ready";
  const Icon = issues.length ? Activity : active.length ? Sparkles : CircleCheck;
  return (
    <section
      className="mobile-stats overflow-hidden rounded-xl border border-line bg-surface lg:hidden"
      aria-label="Gary’s stats"
    >
      <div className="grid h-[4.25rem] grid-cols-[1.3fr_0.85fr_1fr] divide-x divide-line text-center">
        <button
          type="button"
          className="flex flex-col items-center justify-center hover:bg-raised"
          onClick={onHp}
        >
          <span className="text-[0.8125rem] font-medium text-muted">
            HP
            {sheet.tempHp > 0 && (
              <span className="text-gold-soft"> +{sheet.tempHp} temp</span>
            )}
          </span>
          <span
            className={cx(
              "text-xl font-semibold tabular-nums",
              bloodied && "text-crimson-soft",
            )}
          >
            {sheet.hp}
            <span className="text-sm text-muted"> / {gary.hpMax}</span>
          </span>
          <span
            role="meter"
            aria-label="Hit points"
            aria-valuenow={sheet.hp}
            aria-valuemin={0}
            aria-valuemax={gary.hpMax}
            className="my-0.5 h-1 w-3/4 overflow-hidden rounded bg-well"
          >
            <span
              className={cx(
                "block h-full rounded",
                bloodied ? "bg-crimson-soft" : "bg-verdant",
              )}
              style={{ width: `${(100 * sheet.hp) / gary.hpMax}%` }}
            />
          </span>
        </button>
        <button
          type="button"
          className="flex flex-col items-center justify-center pb-2 hover:bg-raised"
          onClick={onStatus}
        >
          <span className="text-[0.8125rem] font-medium text-muted">AC</span>
          <span className="flex items-center gap-1 text-xl font-semibold tabular-nums">
            <ShieldHalf className="size-4 text-gold" aria-hidden />
            {ac}
          </span>
        </button>
        <MoxiePicker compact value={sheet.moxie} onChange={onMoxie} />
      </div>
      <button
        type="button"
        className={cx(
          "flex h-11 w-full items-center justify-center gap-1.5 border-t border-line bg-well/60 px-2 text-[0.8125rem] font-medium hover:bg-raised",
          issues.length
            ? "text-crimson-soft"
            : active.length
              ? "text-gold-soft"
              : "text-verdant",
        )}
        onClick={onStatus}
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
        {more > 0 && <span className="shrink-0">+{more} more</span>}
        <ChevronRight className="size-4 shrink-0" aria-hidden />
      </button>
    </section>
  );
}

export function StatusBar({
  sheet,
  setSheet,
  onEffectsDetails,
}: {
  onEffectsDetails: () => void;
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const gary = useGary();
  const bloodied = isBloodied(sheet.hp, gary);
  return (
    <Card>
      <div className="flex flex-col gap-4 p-4">
        <div className="hidden min-w-0 lg:block">
          <div className="flex flex-nowrap items-end gap-2 whitespace-nowrap">
            <Heart
              className={cx(
                "mb-1 size-6 shrink-0",
                bloodied ? "fill-crimson/40 text-crimson-soft" : "fill-gold/15 text-gold",
              )}
              aria-hidden
            />
            <span className="text-[2.5rem] leading-none font-semibold tracking-tight tabular-nums">
              {sheet.hp}
            </span>
            {sheet.tempHp > 0 ? (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-sm font-semibold text-gold-soft tabular-nums">
                <Shield className="size-3.5" aria-hidden />+{sheet.tempHp}
              </span>
            ) : null}
            <span className="mb-1 text-sm whitespace-nowrap text-faint tabular-nums">
              /{" "}
              <span key={gary.hpMax} className="inline-block animate-pop-in">
                {gary.hpMax}
              </span>{" "}
              HP
            </span>
          </div>
          <div
            className="mt-3 h-2.5 overflow-hidden rounded-full border border-line bg-well"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={gary.hpMax}
            aria-valuenow={sheet.hp}
            aria-label="Hit points"
          >
            <div
              className={cx(
                "h-full rounded-full bg-gradient-to-r transition-[width] duration-150",
                bloodied ? "from-crimson to-crimson-soft" : "from-gold-deep to-gold-soft",
              )}
              style={{ width: `${Math.round((sheet.hp / gary.hpMax) * 100)}%` }}
            />
          </div>
        </div>
        <div className="hidden items-center justify-between gap-2 lg:flex">
          <div className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted">
            <Flame className="size-4 text-gold" aria-hidden />
            <Tip id="moxie">Moxie</Tip>
          </div>
          <MoxiePicker
            value={sheet.moxie}
            onChange={(moxie) => setSheet((s) => ({ ...s, moxie }))}
          />
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={sheet.holdingGrapple}
          className={cx(
            "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-left text-sm",
            sheet.holdingGrapple
              ? "border-gold/60 bg-gold/10 text-gold-soft"
              : "border-line bg-well/60 text-muted hover:border-gold/40",
          )}
          onClick={() => setSheet((s) => ({ ...s, holdingGrapple: !s.holdingGrapple }))}
        >
          <span
            className={cx(
              "relative h-6 w-10 shrink-0 rounded-full border",
              sheet.holdingGrapple ? "border-gold bg-gold/80" : "border-line bg-well",
            )}
          >
            <span
              className={cx(
                "absolute top-0.5 left-0.5 size-[1.125rem] rounded-full",
                sheet.holdingGrapple ? "translate-x-4 bg-void" : "translate-x-0 bg-faint",
              )}
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Holding a grapple</span>
            <span className="block text-xs text-faint">
              {sheet.holdingGrapple
                ? "Half cover +2 vs everyone else. Free."
                : "Turn on while you have someone grappled."}
            </span>
          </span>
        </button>
        <BuffControl sheet={sheet} setSheet={setSheet} />
      </div>
      <div className="flex flex-col gap-2.5 border-t border-line/80 bg-well/30 px-4 pt-2.5 pb-3">
        <StatusPanels sheet={sheet} onDetails={onEffectsDetails} />
      </div>
    </Card>
  );
}

const BARDIC_DICE = [6, 8, 10, 12] as const;

function BuffControl({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const [open, setOpen] = useState(false);
  const buffs = sheet.buffs ?? [];
  const summary =
    buffs.length === 0 ? "None" : buffs.map((buff) => buffName(buff)).join(" · ");

  function add(kind: BuffKind, extra?: { die?: number; ability?: Ability }) {
    setSheet((current) => ({
      ...current,
      buffs: upsertBuff(current.buffs ?? [], makeBuff(kind, extra)),
    }));
  }

  return (
    <>
      <button
        type="button"
        className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg border border-line bg-well/60 px-3 text-left hover:border-gold/40"
        onClick={() => setOpen(true)}
      >
        <Sparkles className="size-4 shrink-0 text-gold" aria-hidden />
        <span className="shrink-0 text-[0.7rem] font-semibold tracking-[0.12em] text-muted uppercase">
          Buffs
        </span>
        <span className="min-w-0 flex-1 truncate text-sm text-ink">{summary}</span>
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Buffs on Gary"
        icon={Sparkles}
      >
        <Stack gap={12}>
          <Text tone="secondary">
            Tap a spell someone cast on him. One-shot dice (Guidance, Resistance, Bardic
            Inspiration) ride the next roll they fit and then drop off. Pause one if that
            roll should not spend it. Bless and Shield of Faith stay until you remove
            them.
          </Text>
          <Stack gap={6}>
            {buffs.length === 0 ? (
              <Text tone="tertiary">Nothing on him right now.</Text>
            ) : (
              buffs.map((buff) => (
                <div
                  key={buff.id}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-2"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {buffName(buff)}
                    {buff.armed ? "" : " · paused"}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setSheet((current) => ({
                        ...current,
                        buffs: setBuffArmed(current.buffs ?? [], buff.id, !buff.armed),
                      }))
                    }
                  >
                    {buff.armed ? "Pause" : "Arm"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setSheet((current) => ({
                        ...current,
                        buffs: removeBuff(current.buffs ?? [], buff.id),
                      }))
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))
            )}
          </Stack>
          <Stack gap={6}>
            {(
              [
                ["guidance", "Guidance"],
                ["resistance", "Resistance"],
                ["bless", "Bless"],
                ["shield", "Shield of Faith +2 AC"],
              ] as const
            ).map(([kind, label]) => (
              <div key={kind} className="flex flex-col gap-1">
                <Button variant="secondary" onClick={() => add(kind)}>
                  {label}
                </Button>
                <Text tone="tertiary">{buffRules(kind)}</Text>
              </div>
            ))}
            <Text tone="tertiary">Bardic Inspiration die</Text>
            <div className="grid grid-cols-4 gap-1">
              {BARDIC_DICE.map((die) => (
                <Button
                  key={die}
                  variant="secondary"
                  onClick={() => add("bardic", { die })}
                >
                  d{die}
                </Button>
              ))}
            </div>
            <Text tone="tertiary">{buffRules("bardic")}</Text>
            <Text tone="tertiary">Advantage on checks</Text>
            <div className="grid grid-cols-3 gap-1">
              {ABILITIES.map((ability) => (
                <Button
                  key={ability.id}
                  variant="secondary"
                  onClick={() => add("advantage", { ability: ability.id })}
                >
                  {ability.label}
                </Button>
              ))}
            </div>
            <Text tone="tertiary">{buffRules("advantage")}</Text>
          </Stack>
        </Stack>
      </Drawer>
    </>
  );
}
