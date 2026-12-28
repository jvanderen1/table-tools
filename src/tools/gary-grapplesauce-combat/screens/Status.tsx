import { useState, type ReactNode } from "react";
import { GLOSSARY } from "../rules/glossary";
import {
  Shield,
  Sparkles,
  Swords,
  Zap,
  Circle,
  ShieldCheck,
  CircleCheck,
  type LucideIcon,
  Activity,
  ChevronRight,
  ChevronsUp,
  ChevronsDown,
  Hourglass,
  BicepsFlexed,
  ShieldHalf,
  Footprints,
  Minus,
  Plus,
  Info,
  Flame,
} from "lucide-react";
import { cx } from "../../../lib/cx";
import { onIntent } from "../../../lib/pages";
import { screens } from "../pages";
import { Button, Card, Drawer, IconButton, Stack, Text, Eyebrow } from "../../../ui";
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
import {
  activeConditions,
  armorClass,
  canHoldGrapple,
  diedOf,
  effectsFor,
  isBloodied,
  MAX_GRAPPLES,
  meatShieldCover,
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

type EffectChip = { text: string; short?: string; tone: "bad" | "good" };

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
  ready: "text-ink",
  on: "bg-verdant/10 text-verdant",
  used: "text-faint",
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
        "flex h-11 min-w-0 items-center gap-1 px-1 text-[0.8125rem] font-medium transition-colors hover:bg-raised",
        READY_TILE[state],
      )}
    >
      <Icon
        className={cx("size-3.5 shrink-0", state !== "used" && "text-verdant")}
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
  "flex h-11 min-w-0 animate-pop-in items-center rounded-md border px-2 text-[0.8125rem] leading-none";

const NOW_CHIP = {
  bad: cx(SLOT_CHIP, TONE_CHIP.bad),
  active: cx(SLOT_CHIP, TONE_CHIP.neutral),
};

function StatusSection({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1" aria-label={label}>
      <div className="flex h-5 items-center justify-between gap-2">
        <Eyebrow icon={Icon} tone="faint">
          {label}
        </Eyebrow>
      </div>
      {children}
    </section>
  );
}

function statusEffects(sheet: Sheet, gary: GaryStats): EffectChip[] {
  const live = effectsFor(sheet, gary);
  const effects: EffectChip[] = [
    ...(sheet.grappleCount > 0 ? [{ text: "Half cover +2", tone: "good" as const }] : []),
    ...(sheet.digDeepActive &&
    (sheet.exhaustion ?? 0) > 0 &&
    (sheet.exhaustion ?? 0) < EXHAUSTION_DEATH
      ? [{ text: "Exhaustion ignored", tone: "good" as const }]
      : []),
    ...effectChips(
      live,
      gary,
      diedOf(sheet) === "saves"
        ? "Death saves — Gary is dead"
        : "Exhaustion 6 — Gary is dead",
    ),
  ];
  if (live.dead) return effects;
  if (sheet.conditions.deafened)
    effects.push({ text: "Hearing checks fail", tone: "bad" });
  if (sheet.conditions.charmed)
    effects.push({ text: "Can’t attack the charmer", tone: "bad" });
  if (
    sheet.conditions.poisoned &&
    !sheet.conditions.petrified &&
    !live.cantAct.length &&
    live.attack.roll === "disadvantage" &&
    live.checks.roll === "disadvantage" &&
    !live.d20Penalty &&
    effects.length === 2
  )
    return [
      {
        text: "Disadvantage on attacks and checks",
        short: "Attacks & checks at Disadv.",
        tone: "bad",
      },
    ];
  return effects;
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

  const effects = statusEffects(sheet, gary);
  const digDeep: ReadyState = sheet.digDeepActive
    ? "on"
    : sheet.digDeep
      ? "ready"
      : "used";

  return (
    <>
      <StatusSection icon={Sparkles} label="Limited uses">
        <div className="grid grid-cols-3 divide-x divide-line max-[359px]:[&_svg]:hidden max-[359px]:[&_button]:justify-center">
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
      <section
        aria-label="Active effects"
        className="flex h-[5.75rem] flex-col justify-center gap-1 border-t border-line/70"
      >
        {now.length > 0 && (
          <div className="flex items-center gap-1 [&>span]:min-w-0 [&>span]:flex-1">
            {now.slice(0, 2)}
            {now.length > 2 && (
              <button
                type="button"
                className="h-11 shrink-0 px-2 text-xs font-semibold text-gold-soft"
                onClick={onDetails}
              >
                +{now.length - 2} more
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onDetails}
          className="flex h-11 w-full items-center gap-1.5 rounded-md text-left text-[0.8125rem] text-muted hover:bg-raised hover:text-ink"
        >
          <Activity aria-hidden className="size-4 shrink-0" />
          {effects.length ? (
            <>
              {effects.slice(0, 2).map((effect) => (
                <span
                  key={effect.text}
                  className={cx(
                    "min-w-0 truncate",
                    effect.tone === "bad" ? "text-crimson-soft" : "text-verdant",
                  )}
                >
                  {effect.text}
                </span>
              ))}
              {effects.length > 2 && (
                <span className="shrink-0 text-xs text-gold-soft">
                  +{effects.length - 2} more
                </span>
              )}
            </>
          ) : now.length ? (
            "View condition details"
          ) : (
            "No active effects"
          )}
          <ChevronRight className="ml-auto size-4 shrink-0" aria-hidden />
        </button>
      </section>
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

const STAT_BUTTON =
  "grid min-w-0 grid-rows-[1.125rem_1.625rem_0.875rem] content-center items-center justify-items-center hover:bg-raised";
const STAT_LABEL = "text-[0.8125rem] leading-none font-medium text-muted";
const STAT_VALUE = "text-xl leading-none font-semibold tabular-nums";

function ArmorClass({ sheet }: { sheet: Sheet }) {
  const gary = useGary();
  const [open, setOpen] = useState(false);
  const { base, covered, ironChin, constitution, gear, shield } = armorClass(sheet, gary);
  const held = sheet.grappleCount === 1 ? "the grappled target" : "both grappled targets";
  return (
    <>
      <button
        type="button"
        className={STAT_BUTTON}
        aria-label={
          covered === null
            ? `Armor Class details, AC ${base}`
            : `Armor Class details, AC ${base} against ${held}, ${covered} against others`
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span className={STAT_LABEL}>AC</span>
        {covered === null ? (
          <span className={cx(STAT_VALUE, "inline-flex items-center gap-1")}>
            <ShieldHalf className="size-4 text-gold" aria-hidden />
            {base}
          </span>
        ) : (
          <>
            <span className={cx(STAT_VALUE, "grid w-full max-w-28 grid-cols-2")}>
              <span>{base}</span>
              <span className="text-verdant">{covered}</span>
            </span>
            <span className="grid w-full max-w-28 grid-cols-2 text-[0.6875rem] leading-none text-muted">
              <span>Held</span>
              <span>Others</span>
            </span>
          </>
        )}
      </button>
      <Drawer
        open={open}
        title="Armor Class"
        icon={ShieldHalf}
        onClose={() => setOpen(false)}
      >
        <Stack gap={16}>
          <dl className="divide-y divide-line tabular-nums">
            <div className="flex min-h-11 items-center justify-between">
              <dt>Iron Chin</dt>
              <dd>{ironChin}</dd>
            </div>
            <div className="flex min-h-11 items-center justify-between">
              <dt>Constitution</dt>
              <dd>{signed(constitution)}</dd>
            </div>
            {gary.sources.ac && (
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="min-w-0">
                  Equipped gear
                  {gary.sources.ac.map((source, i) => (
                    <span
                      key={i}
                      className="mt-1 block text-sm text-muted [overflow-wrap:anywhere]"
                    >
                      {source}
                    </span>
                  ))}
                </dt>
                <dd>{signed(gear)}</dd>
              </div>
            )}
            {shield !== 0 && (
              <div className="flex min-h-11 items-center justify-between">
                <dt>Shield of Faith</dt>
                <dd>{signed(shield)}</dd>
              </div>
            )}
            <div className="flex min-h-12 items-center justify-between gap-2 font-semibold text-gold-soft">
              <dt>{covered === null ? "Armor Class" : `Against ${held}`}</dt>
              <dd className="text-xl">{base}</dd>
            </div>
            {covered !== null && (
              <div className="flex min-h-12 items-center justify-between font-semibold text-verdant">
                <dt>Against everyone else</dt>
                <dd className="text-xl">{covered}</dd>
              </div>
            )}
          </dl>
          {covered !== null && (
            <Text tone="secondary">
              Meat Shield gives you half cover ({signed(covered - base)} AC) against
              attacks from anyone you aren’t grappling.
            </Text>
          )}
        </Stack>
      </Drawer>
    </>
  );
}

function MoxiePicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Set Moxie, ${value} of ${MOXIE_MAX}`}
        aria-haspopup="dialog"
        className={STAT_BUTTON}
        onClick={() => setOpen(true)}
      >
        <span className={STAT_LABEL}>Moxie</span>
        <span className={cx(STAT_VALUE, value === 0 && "text-crimson-soft")}>
          {value}
          <span className="text-sm font-medium text-muted"> / {MOXIE_MAX}</span>
        </span>
        <span aria-hidden className="flex gap-1">
          {Array.from({ length: MOXIE_MAX }, (_, i) => (
            <span
              key={i}
              className={cx(
                "size-1.5 rounded-full border",
                i < value ? "moxie-filled border-gold bg-gold" : "scale-90 border-faint",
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
              variant="secondary"
              className="aria-pressed:border-verdant aria-pressed:text-verdant"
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
  initiativeRolling,
  onHp,
  onSummary,
  onMoxie,
}: {
  sheet: Sheet;
  initiativeRolling: boolean;
  onHp: () => void;
  onSummary: (page: "status" | "rest") => void;
  onMoxie: (moxie: number) => void;
}) {
  const gary = useGary();
  const bloodied = isBloodied(sheet.hp, gary) || sheet.hp === 0;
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
    ...(sheet.grappleCount ? ["Half cover +2"] : []),
    ...sheet.buffs.map(buffName),
  ];
  const ready = [
    sheet.bloodiedUnbowed && "Unbowed",
    sheet.swagger && "Swagger",
    sheet.digDeep && "Dig Deep",
  ].filter(Boolean);
  const destination = active.length ? "status" : "rest";
  const visible = active.slice(
    0,
    active.slice(0, 2).join(" · ").length > (sheet.initiative ? 20 : 26) ? 1 : 2,
  );
  const effect =
    issues.length && active.length === 1 ? statusEffects(sheet, gary)[0] : undefined;
  const consequence = effect?.short ?? effect?.text;
  const more = active.length - visible.length;
  const label = active.length
    ? visible.join(" · ")
    : ready.join(" · ") || "No limited uses ready";
  const Icon = issues.length ? Activity : active.length ? Sparkles : CircleCheck;
  return (
    <section className="mobile-stats rounded-xl bg-well" aria-label="Gary’s stats">
      <div className="grid h-[4.25rem] grid-cols-[1.15fr_1.1fr_0.95fr] divide-x divide-line py-1 text-center">
        <button
          type="button"
          className={STAT_BUTTON}
          aria-label={`Open hit points, ${sheet.hp} of ${gary.hpMax}${sheet.tempHp ? `, ${sheet.tempHp} temporary` : ""}`}
          {...onIntent(screens.hp.preload)}
          onClick={onHp}
        >
          <span className={STAT_LABEL}>
            HP
            {sheet.tempHp > 0 && (
              <span className="text-gold-soft"> +{sheet.tempHp} temp</span>
            )}
          </span>
          <span className={cx(STAT_VALUE, bloodied && "text-crimson-soft")}>
            {sheet.hp}
            <span className="text-sm font-medium text-muted"> / {gary.hpMax}</span>
          </span>
          <span
            role="meter"
            aria-label="Hit points"
            aria-valuenow={sheet.hp}
            aria-valuemin={0}
            aria-valuemax={gary.hpMax}
            className="h-1 w-3/4 overflow-hidden rounded bg-line"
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
        <ArmorClass sheet={sheet} />
        <MoxiePicker value={sheet.moxie} onChange={onMoxie} />
      </div>
      <div className="flex items-center lg:hidden border-t border-line">
        <button
          type="button"
          className={cx(
            "flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 px-2 text-[0.8125rem] font-medium hover:bg-raised",
            issues.length
              ? "text-crimson-soft"
              : active.length
                ? "text-gold-soft"
                : "text-verdant",
          )}
          {...onIntent(screens[destination].preload)}
          aria-label={`${destination === "rest" ? "Limited uses on Rest" : "Status"}, ${label}${consequence ? ", " + consequence : ""}${more ? `, ${more} more` : ""}`}
          onClick={() => onSummary(destination)}
        >
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 leading-4">
            {!active.length && sheet.initiative && ready.length === 3 ? (
              <>
                <span className="hidden min-[360px]:inline">{label}</span>
                <span className="min-[360px]:hidden">3 abilities ready</span>
              </>
            ) : (
              <span className="block truncate">{label}</span>
            )}
            {consequence && (
              <span className="block truncate text-xs text-muted">{consequence}</span>
            )}
          </span>
          {more > 0 && <span className="shrink-0">+{more} more</span>}
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </button>
        {sheet.initiative && (
          <span className="initiative-summary shrink-0 border-l border-line px-2 text-[0.8125rem] font-semibold tabular-nums text-gold-soft">
            Init {initiativeRolling ? "…" : sheet.initiative.total}
          </span>
        )}
      </div>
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
  const speed = effectsFor(sheet, gary).speed.value;
  const count = sheet.grappleCount;
  const canHold = canHoldGrapple(sheet);
  return (
    <Card>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] px-3 lg:flex lg:flex-col lg:divide-y lg:divide-line/70">
        <button
          type="button"
          className="flex min-h-11 cursor-pointer items-center gap-1.5 text-sm hover:text-gold-soft max-lg:mr-3 max-lg:border-r max-lg:border-line max-lg:pr-2 lg:gap-2"
          {...onIntent(screens.status.preload)}
          onClick={onEffectsDetails}
        >
          <Footprints className="size-4 text-muted" aria-hidden />
          <span className="text-muted max-[359px]:sr-only">Speed</span>
          <span
            className={cx(
              "font-semibold tabular-nums",
              speed !== gary.speed && "text-crimson-soft",
            )}
          >
            {speed} ft
          </span>
          <span className="ml-auto inline-flex items-center gap-1 font-medium">
            <span className="max-lg:sr-only">Full breakdown</span>
            <ChevronRight className="size-4" aria-hidden />
          </span>
        </button>
        <div
          role="group"
          aria-label="Grapples"
          className="col-span-2 row-start-1 flex h-14 items-center gap-1 text-sm max-lg:border-b max-lg:border-line/70 lg:h-16"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Grapples</span>
            <span className="block text-xs text-muted">
              {!canHold
                ? "Can’t hold anyone"
                : count === MAX_GRAPPLES
                  ? "Both hands full"
                  : "One per free hand"}
            </span>
          </span>
          <IconButton
            label="Release one grapple"
            disabled={count === 0}
            onClick={() => setSheet((s) => ({ ...s, grappleCount: s.grappleCount - 1 }))}
          >
            <Minus className="size-5" aria-hidden />
          </IconButton>
          <output
            className={cx(
              "w-12 text-center text-lg font-semibold tabular-nums",
              count > 0 && "text-verdant",
            )}
            aria-label="Enemies held"
          >
            {count}
            <span className="text-sm text-muted"> / {MAX_GRAPPLES}</span>
          </output>
          <IconButton
            label="Add a grapple"
            disabled={!canHold || count >= MAX_GRAPPLES}
            onClick={() => setSheet((s) => ({ ...s, grappleCount: s.grappleCount + 1 }))}
          >
            <Plus className="size-5" aria-hidden />
          </IconButton>
        </div>
        <BuffControl sheet={sheet} setSheet={setSheet} />
      </div>
      <div className="hidden flex-col gap-2 border-t border-line/80 px-3 pt-2 pb-3 lg:flex">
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
        className="flex min-h-11 w-full cursor-pointer items-center gap-2 text-left text-sm hover:bg-raised/60"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Sparkles className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="shrink-0 font-medium">Buffs</span>
        <span className="min-w-0 flex-1 truncate text-right text-muted">{summary}</span>
        <ChevronRight className="size-4 shrink-0" aria-hidden />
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
