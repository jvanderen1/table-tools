import { Suspense, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Info,
  ArrowRight,
  Check,
  ChevronRight,
  Dices,
  Flame,
  Grab,
  Star,
} from "lucide-react";
import { diceIntent } from "../../../ui/diceEngine";
import { cx } from "../../../lib/cx";
import { Button, Drawer, fieldClass } from "../../../ui";
import { resolveD20, rollDie, withEdge } from "../rules/d20";
import { modeNote, shownMode, type StrikePreview } from "../rules/advantage";
import { lazyPage, onIntent } from "../../../lib/pages";
import { bonusDice, buffName, removeBuff } from "../rules/buffs";
import { signed } from "../rules/format";
import { type PlanChoice } from "../rules/plan";
import { dieFaces, rollId, useRollLog } from "../rules/rollLog";
import { effectsFor, grappleOnHit, MAX_GRAPPLES, type Sheet } from "../rules/sheet";
import { callStrike, startStrike } from "../rules/spend";
import { diceText, useGary } from "../rules/stats";
import { unarmedDamage } from "../rules/strike";
import { noteMove } from "../rules/sessionStats";
import { economyKey, swingMax, validTableTotal, type Swing } from "../rules/turn";
import { EdgeSwitch } from "./advantage";
import { RollHold } from "./Dice";
const HitFollowup = lazyPage(() => import("./Outcome").then((m) => m.HitFollowup));
const AttackBreakdown = lazyPage(() =>
  import("./AttackBreakdown").then((m) => m.AttackBreakdown),
);
import { Explain } from "./Tip";

type Update = (next: (current: Sheet) => Sheet) => void;
export type StrikeDraft = { damage: string } | { buff: string | undefined };

const ACTION = "h-12 min-w-0 px-1! text-sm! font-semibold!";
const OPTION =
  "flex h-11 w-full items-center justify-between gap-1 rounded-lg px-1 text-sm font-medium hover:bg-raised disabled:text-muted";

/** A single active strike. Only opening the next step or a drawer is local UI state. */
export function Strike({
  onMenu,
  onPreview,
  choice,
  drafts,
  onDraft,
  sheet,
  setSheet,
  spent,
  blocked,
  useHaymaker,
  finish,
  finishLabel,
  resumeAfter,
}: {
  onMenu?: () => void;
  onPreview: (value: StrikePreview) => void;
  choice: PlanChoice;
  drafts: Readonly<Record<string, StrikeDraft>>;
  onDraft: (id: string, next: StrikeDraft) => void;
  sheet: Sheet;
  setSheet: Update;
  spent: boolean;
  blocked: string | null;
  useHaymaker: () => void;
  finish: () => void;
  finishLabel: string;
  resumeAfter?: string;
}) {
  const gary = useGary();
  const { record, edgeFor, setEdge, pendingId, log } = useRollLog();
  const [advancedFrom, advance] = useState<string | null>(resumeAfter ?? null);
  const [breakdown, showBreakdown] = useState(false);
  const [options, showOptions] = useState(false);
  const [knocks, setKnocks] = useState<{
    id: string;
    face: number;
    strike: string;
  } | null>(null);
  const attempts = sheet.swings.filter((swing) => swing.choiceId === choice.id);
  const max = swingMax(choice.id);
  const last = attempts.at(-1);
  const current = last?.id === advancedFrom && attempts.length < max ? undefined : last;
  const draft = current && drafts[current.id];
  const tableInput = draft && "damage" in draft ? draft.damage : "";
  const usedBuff = draft && "buff" in draft ? draft.buff : undefined;
  const number = current ? attempts.length : attempts.length + 1;
  const remaining = max - number;
  // One creature can be both held by Gary and holding him. Each relationship
  // contributes independently, and only for this strike.
  const [held, setHeld] = useState(false);
  const [grappler, setGrappler] = useState(false);
  if (!sheet.grappleCount && held) setHeld(false);
  if (!sheet.conditions.grappled && grappler) setGrappler(false);
  const targetable = sheet.grappleCount > 0 || sheet.conditions.grappled;
  // A first hit can unlock a new target for strike two. The existing Play
  // screen remains mounted, so reveal that row when advancing on short phones.
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!targetable || current || number === 1) return;
    const root = document.getElementById("root");
    if (!root || !panel.current || !panel.current.offsetHeight) return;
    const extra =
      panel.current.getBoundingClientRect().bottom -
      root.getBoundingClientRect().bottom +
      8;
    if (extra > 0) root.scrollTop += extra;
  }, [targetable, current, number]);
  const effect = effectsFor(sheet, gary, { held, grappler });
  const edge = edgeFor(choice.id);
  const note = modeNote(effect.attack, edge);
  const mode = shownMode(effect.attack, edge);
  const locked = effect.cantAct.length > 0 || (!spent && !!blocked);
  const bonus = gary.attack - effect.d20Penalty;
  const extraDice = bonusDice(sheet.buffs, "attack");
  const extra = extraDice.map((b) => `+d${b.die}`).join(" ");
  const inspiration = extraDice.find((b) => b.duration === "once");
  // Share only the active preview. The general attack penalty no longer
  // describes this target, and a committed swing has its own result.
  const committed = !!current;
  useLayoutEffect(() => {
    onPreview(committed ? null : { mode, bonus, extra });
    return () => onPreview(undefined);
  }, [onPreview, committed, mode, bonus, extra]);
  const armed = sheet.turn.haymaker;
  const canAdd = !locked && !armed && sheet.moxie > (spent ? 0 : choice.cost);
  const roll = current?.roll ?? log.find((entry) => entry.id === current?.id);
  const result = current?.damage ?? roll;
  const table = result === "table";
  const rolling = result && !table && result.id === pendingId;
  const critical = current?.critical ?? sheet.crit;
  const hit = current?.call === "hit";
  const done = !!current?.damage || current?.call === "miss";
  const damageDue = hit && !rolling && !done;
  const preferTable = roll === "table" && !current?.haymaker;
  const damageDice = diceText(gary.fisticuffsDie, gary.fisticuffsBonus, critical ? 2 : 1);
  const cost = choice.cost ? ` + ${choice.cost} Moxie` : "";

  const entering = tableInput !== "";
  const validInput = /^\d{1,4}$/.test(tableInput) && validTableTotal(Number(tableInput));
  function start(manual: boolean) {
    if (locked || current || attempts.length >= max) return;
    const built = manual
      ? null
      : resolveD20({
          label: "Unarmed to hit",
          bonus,
          effect: withEdge(effect.attack, edgeFor(choice.id)),
          attack: true,
          kind: "attack",
          buffs: sheet.buffs,
          roll: rollDie,
        });
    if (edgeFor(choice.id) !== "normal") setEdge(choice.id, "normal");
    setHeld(false);
    setGrappler(false);
    const id = built ? record(built.entry) : rollId();
    const swing: Swing = {
      id,
      part: economyKey(choice.part),
      choiceId: choice.id,
      ...(held && { targetHeld: true }),
      ...(grappler && { targetGrappler: true }),
      ...(targetable && !held && !grappler && { targetOther: true }),
      spends: !spent && attempts.length === 0,
      roll: built
        ? { id, total: built.total, breakdown: built.entry.breakdown }
        : "table",
      critical: built?.kept === 20,
      call: built?.kept === 20 ? "hit" : built?.kept === 1 ? "miss" : undefined,
    };
    setSheet((s) =>
      noteMove(startStrike(s, choice, swing, built?.nextBuffs ?? s.buffs), choice.label),
    );
  }

  function updateSwing(changes: Partial<Swing>, nextCritical?: boolean) {
    setSheet((s) => ({
      ...s,
      crit: nextCritical ?? s.crit,
      swings: s.swings.map((item) =>
        item.id === current?.id ? { ...item, ...changes } : item,
      ),
    }));
  }

  function damage(manual: boolean, total?: number) {
    if (!hit || done || locked) return;
    const entry = manual ? null : unarmedDamage(gary, critical, current?.haymaker);
    const result = entry
      ? { id: record(entry), total: entry.total, breakdown: entry.breakdown }
      : "table";
    updateSwing(
      {
        damage: result,
        ...(total != null && { tableTotal: total }),
        ...(manual && sheet.session && { tableSession: sheet.session.started }),
        critical,
      },
      false,
    );
  }

  function strikeNote() {
    if (locked) return blocked ?? "Gary can’t act right now.";
    if (!current) {
      if (targetable || note) {
        const why =
          note || (grappler ? "No penalty against your grappler" : "Normal attack");
        return <span className="block max-h-10 overflow-auto">{why}</span>;
      }
      if (spent) return "Already paid · No extra cost";
      return `Uses 1 ${choice.part}${cost} on the first roll.`;
    }
    if (rolling) return "The result appears when the dice land.";
    if (!current.call)
      return table && inspiration
        ? "Leave the bonus off on a natural 1 or 20."
        : "Compare your total with the target’s AC.";
    if (current.haymaker)
      return hit ? "Haymaker hit · Moxie refunded" : "Haymaker missed · Moxie spent";
    if (sheet.grappleCount && current.grappled && hit)
      return <em className="font-serif text-base text-gold-soft">“Hug the problem.”</em>;
    if (remaining) return `${choice.part} used · One strike left`;
    if (choice.id === "one-two" && done)
      return <em className="font-serif text-base text-gold-soft">“Cardio.”</em>;
    return `${choice.part} used · Final strike`;
  }

  return (
    <section
      ref={panel}
      data-strike=""
      aria-label={choice.label}
      className="@container flex min-w-0 animate-fade-in flex-col rounded-xl bg-well px-3 sm:px-4"
    >
      <div className="flex h-11 items-center gap-1.5 sm:h-12">
        {onMenu && (
          <button
            type="button"
            aria-label="Play menu"
            title="Play menu"
            onClick={onMenu}
            className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        )}
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-ink @max-[16rem]:text-base">
          {choice.label}
        </h2>
        <div className="flex shrink-0 items-center gap-1.5 text-sm font-semibold tabular-nums text-gold-soft @max-[16rem]:text-xs">
          {Array.from({ length: max }, (_, i) => (
            <i
              key={i}
              aria-hidden
              className={cx(
                "h-3 w-2 -skew-x-12 rounded-xs border @max-[16rem]:hidden",
                i + 1 === number && (!done || rolling)
                  ? "border-gold-soft bg-gold"
                  : i < number
                    ? "border-muted bg-muted"
                    : "border-faint",
              )}
            />
          ))}
          Strike {number} of {max}
        </div>
      </div>
      {current &&
      (current.targetOther || current.targetHeld || current.targetGrappler) ? (
        <p className="flex h-12 items-center gap-2 border-t border-line text-sm text-muted">
          <Grab className="size-4 text-gold" aria-hidden />
          {current.targetHeld && current.targetGrappler
            ? "Mutual grapple"
            : current.targetHeld
              ? "Held target"
              : current.targetGrappler
                ? "My grappler"
                : "Other target"}
        </p>
      ) : (
        !current &&
        targetable && (
          <div
            role="group"
            aria-label="Attack target"
            className="flex h-12 gap-1 border-t border-line pt-[calc(0.25rem-1px)] @max-[16rem]:-mx-1.5 @max-[16rem]:gap-0.5"
          >
            {[
              { name: "Other", hold: false, grab: false },
              ...(sheet.grappleCount
                ? [{ name: "Held target", hold: true, grab: false }]
                : []),
              ...(sheet.conditions.grappled
                ? [{ name: "My grappler", hold: false, grab: true }]
                : []),
              ...(sheet.grappleCount && sheet.conditions.grappled
                ? [{ name: "Mutual grapple", hold: true, grab: true }]
                : []),
            ].map(({ name, hold, grab }) => (
              <button
                key={name}
                type="button"
                aria-pressed={held === hold && grappler === grab}
                onClick={() => {
                  setHeld(hold);
                  setGrappler(grab);
                }}
                disabled={locked}
                className="min-w-min flex-1 rounded-lg px-[3px] text-[0.8125rem] leading-4 font-medium text-muted hover:bg-raised aria-pressed:bg-raised aria-pressed:text-gold-soft aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-gold/60"
              >
                {name}
              </button>
            ))}
          </div>
        )
      )}
      <div
        className="flex h-16 items-center gap-2 border-t border-line @max-[16rem]:[&>label]:w-auto sm:gap-3"
        aria-live="polite"
        aria-busy={!!rolling}
      >
        {!current ? (
          <>
            <button
              type="button"
              aria-label={`To hit ${signed(bonus)}${extra ? ` ${extra}` : ""} · ${mode} · Show calculation`}
              aria-haspopup="dialog"
              className="-ml-1 flex h-14 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 text-left hover:bg-raised"
              {...onIntent(AttackBreakdown.preload)}
              onClick={() => showBreakdown(true)}
            >
              <strong className="text-[2.5rem] leading-none tracking-tight tabular-nums">
                {signed(bonus)}
              </strong>
              <span className="text-sm font-medium leading-4">
                To hit
                {extraDice.length > 0 && (
                  <span className="block text-xs text-gold-soft">{extra}</span>
                )}
              </span>
              <Info
                className="size-4 shrink-0 text-gold @max-[16rem]:hidden"
                aria-hidden
              />
            </button>
            <Drawer
              open={breakdown}
              onClose={() => showBreakdown(false)}
              title="Attack roll"
              icon={Dices}
            >
              <Suspense fallback={<p role="status">Calculating…</p>}>
                <AttackBreakdown
                  effect={withEdge(effect.attack, edge)}
                  mode={mode}
                  penalty={effect.d20Penalty}
                  dice={extraDice}
                  grappler={grappler}
                />
              </Suspense>
            </Drawer>
            <EdgeSwitch id={choice.id} label="To hit" effect={effect.attack} />
          </>
        ) : rolling ? (
          <span className="flex items-center gap-2 text-muted">
            <Dices aria-hidden />
            Rolling {current.damage ? "damage" : "to hit"}…
          </span>
        ) : (
          <>
            {current.tableTotal != null && (
              <strong className="text-3xl font-bold tabular-nums">
                {current.tableTotal}
              </strong>
            )}
            {result && !table && (
              <strong
                key={result.id}
                className="animate-pop-in text-5xl leading-none tracking-tight tabular-nums"
              >
                {result.total}
              </strong>
            )}
            <div className="min-w-0 flex-1">
              <div className="font-medium">{current.damage ? "Damage" : "To hit"}</div>
              <div className="max-h-10 overflow-y-auto text-[0.8125rem] leading-5 tabular-nums text-muted">
                {table
                  ? damageDue && current.grappled
                    ? strikeNote()
                    : "Rolled at the table"
                  : (result?.breakdown ?? "Previous roll")}
              </div>
            </div>
            {current.call && (
              <span
                className={cx(
                  "strike-stamp -rotate-6 rounded border-2 px-2 py-0.5 text-lg font-extrabold tracking-wider uppercase",
                  hit && critical
                    ? "strike-critical bg-gold/10 text-gold-soft"
                    : hit
                      ? "text-verdant"
                      : "text-muted",
                )}
              >
                {hit && critical ? "Crit" : current.call}
              </span>
            )}
          </>
        )}
      </div>
      <div className="flex h-12 items-center justify-between gap-1 border-b border-line">
        {!current ? (
          <>
            <button
              className={OPTION}
              type="button"
              disabled={!canAdd}
              onClick={useHaymaker}
            >
              <span className={cx("flex items-center gap-1", armed && "text-verdant")}>
                {armed && <Check className="size-4" aria-hidden />}
                {armed ? "Haymaker ready" : "Use Haymaker"}
              </span>
              <span className="text-[0.8125rem] whitespace-nowrap text-muted">
                {armed ? "Paid" : "1 Moxie"}
              </span>
            </button>
            <Explain
              label="Haymaker"
              text="Spend 1 Moxie before the roll. A hit deals maximum damage and refunds the point. A miss spends it."
              size="md"
              iconOnly
            />
          </>
        ) : hit && !rolling ? (
          <button
            className={cx(OPTION, "min-w-0 text-left leading-4")}
            type="button"
            disabled={locked}
            aria-haspopup="dialog"
            {...onIntent(HitFollowup.preload)}
            onClick={() => showOptions(true)}
          >
            On-hit options{" "}
            <span className="flex items-center gap-1 text-[0.8125rem] font-normal text-muted">
              {current.grappled ? (
                <span className="flex items-center gap-1 text-verdant">
                  <Grab className="size-4" aria-hidden />
                  <span className="hidden sm:inline">Grappled</span>
                </span>
              ) : (
                <span className="hidden sm:inline">Grapple, Shove…</span>
              )}{" "}
              <ChevronRight aria-hidden className="size-4" />
            </span>
          </button>
        ) : !current.call && table && inspiration ? (
          <label className="flex h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-gold"
              checked={usedBuff === inspiration.id}
              onChange={(e) =>
                onDraft(current.id, {
                  buff: e.target.checked ? inspiration.id : undefined,
                })
              }
            />
            Used {buffName(inspiration)}
          </label>
        ) : (
          <span className="flex h-11 items-center text-sm text-muted">
            {rolling
              ? "Waiting for the dice"
              : current.call === "miss"
                ? "No damage this time."
                : "Call hit or miss"}
          </span>
        )}
        {damageDue && (
          <Button
            className={cx(
              "w-24 shrink-0 px-1! text-sm! @max-[16rem]:w-auto @max-[16rem]:gap-1!",
              critical && "bg-gold/10! text-gold-soft!",
            )}
            variant="ghost"
            aria-label="Critical hit, double the damage dice"
            aria-pressed={critical}
            onClick={() => updateSwing({ critical: !critical }, !critical)}
            disabled={locked}
            icon={Star}
          >
            {critical ? "Crit on" : "Crit off"}
          </Button>
        )}
      </div>
      <div className="flex h-12 items-center justify-between gap-1">
        <div className="text-[0.8125rem] leading-4 text-muted" aria-live="polite">
          {damageDue && !current.haymaker ? (
            <label className="flex h-11 cursor-text items-center gap-1.5">
              <span className="leading-4 @max-[16rem]:sr-only">At table</span>
              <input
                aria-label="Total damage including modifiers"
                inputMode="numeric"
                placeholder="Total"
                className={cx(
                  fieldClass,
                  "h-11 w-20! shrink-0 px-1! text-center tabular-nums placeholder:text-sm @max-[16rem]:w-16!",
                )}
                value={tableInput}
                disabled={locked}
                aria-invalid={entering && !validInput}
                onChange={(event) => onDraft(current.id, { damage: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && validInput)
                    damage(true, Number(tableInput));
                }}
              />
            </label>
          ) : (
            strikeNote()
          )}
        </div>
        {damageDue ? (
          <Button
            className="shrink-0 px-2! text-[0.8125rem]! @max-[16rem]:px-1!"
            disabled={locked || entering}
            onClick={() => damage(!preferTable)}
          >
            {preferTable ? "Roll damage" : "Damage at table"}
          </Button>
        ) : current?.damage === "table" ? (
          <TableTotal key={current.id} swing={current} setSheet={setSheet} />
        ) : (
          <Explain label={choice.label + " rules"} text={choice.detail} iconOnly />
        )}
      </div>
      <div className="mb-2 flex h-12 gap-2 [&>button]:flex-1 @max-[16rem]:[&>button]:gap-1!">
        {!current ? (
          <>
            <Button
              variant={locked ? "secondary" : "primary"}
              className={cx(ACTION, "flex-[1.35]!")}
              icon={Dices}
              disabled={locked}
              {...diceIntent}
              onClick={() => start(false)}
            >
              Roll to hit
            </Button>
            <Button className={ACTION} disabled={locked} onClick={() => start(true)}>
              Use my dice
            </Button>
          </>
        ) : rolling ? (
          <Button className={ACTION} disabled>
            Rolling…
          </Button>
        ) : !current.call ? (
          (["hit", "miss"] as const).map((call) => (
            <Button
              key={call}
              className={ACTION}
              disabled={locked}
              onClick={() => {
                setSheet((s) => {
                  const next = callStrike(s, current.id, call);
                  return next !== s && table && usedBuff && inspiration?.id === usedBuff
                    ? { ...next, buffs: removeBuff(next.buffs, usedBuff) }
                    : next;
                });
              }}
            >
              {call === "hit" ? "Hit" : "Miss"}
            </Button>
          ))
        ) : done ? (
          <Button
            variant={locked ? "secondary" : "primary"}
            icon={ArrowRight}
            className={ACTION}
            onClick={() => (remaining ? advance(current.id) : finish())}
          >
            {remaining ? "Next strike" : finishLabel}
          </Button>
        ) : (
          <Button
            variant={locked ? "secondary" : "primary"}
            icon={
              entering ? Check : current.haymaker ? Flame : preferTable ? Check : Dices
            }
            className={ACTION}
            disabled={locked || (entering && !validInput)}
            onClick={() =>
              entering ? damage(true, Number(tableInput)) : damage(preferTable)
            }
          >
            {entering
              ? validInput
                ? `Save ${Number(tableInput)} damage`
                : "Enter 0–9999 damage"
              : current.haymaker
                ? "Max damage"
                : preferTable
                  ? "Damage at table"
                  : "Roll damage"}{" "}
            {!entering && <span className="font-medium">{damageDice}</span>}
          </Button>
        )}
      </div>
      {current && hit && !rolling && (
        <Drawer
          open={options}
          onClose={() => showOptions(false)}
          title="On-hit options"
          icon={Grab}
        >
          <div
            aria-live="polite"
            className="mb-2 flex h-12 items-center gap-2 text-sm text-muted"
          >
            {knocks?.strike === current.id && sheet.turn.hardKnocks === "damage" ? (
              <RollHold rollId={knocks.id} hold="Rolling 1d12…">
                <strong className="text-3xl tabular-nums text-verdant">
                  +{knocks.face}
                </strong>{" "}
                Hard Knocks damage
              </RollHold>
            ) : sheet.grappleCount === MAX_GRAPPLES ? (
              "Holding 2 of 2. Release one in Status to free a hand."
            ) : current.targetHeld ? (
              "Gary already held this target when the strike landed."
            ) : current.grappled ? (
              "Grapple used. Another enemy needs a new hit."
            ) : (
              `${sheet.grappleCount ? "1 held. " : ""}Grapple on a failed DC ${gary.grappleDC} STR or DEX save.`
            )}
          </div>
          <Suspense fallback={<p role="status">Opening options…</p>}>
            <HitFollowup
              hardKnocks={sheet.turn.hardKnocks}
              pushUsed={sheet.turn.push}
              grappleCount={sheet.grappleCount}
              grappled={!!current.grappled || !!current.targetHeld}
              shoved={!!current.shoved}
              onHardKnocks={() => {
                const face = rollDie(12);
                const id = record({
                  label: "School of Hard Knocks",
                  expression: "1d12",
                  breakdown: `d12 (${face})`,
                  total: face,
                  faces: dieFaces(12, [face]),
                });
                setKnocks({ id, face, strike: current.id });
                setSheet((s) =>
                  noteMove(
                    { ...s, turn: { ...s.turn, hardKnocks: "damage" } },
                    "School of Hard Knocks",
                    face,
                  ),
                );
              }}
              onEndanger={() =>
                setSheet((s) => ({ ...s, turn: { ...s.turn, hardKnocks: "endanger" } }))
              }
              onProvoke={() =>
                setSheet((s) => ({ ...s, turn: { ...s.turn, hardKnocks: "provoke" } }))
              }
              onPush={() => setSheet((s) => ({ ...s, turn: { ...s.turn, push: true } }))}
              onGrapple={() => setSheet((s) => grappleOnHit(s, current.id))}
              onShove={() => updateSwing({ shoved: true })}
            />
          </Suspense>
          <Button className="mt-3 w-full" onClick={() => showOptions(false)}>
            Done
          </Button>
        </Drawer>
      )}
    </section>
  );
}

/** An optional correction to a physical roll, never a second roll. */
export function TableTotal({
  swing,
  setSheet,
  label,
}: {
  swing: Swing;
  setSheet: Update;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const total = Number(draft);
  const valid = /^\d+$/.test(draft) && validTableTotal(total);
  function save(value: number | undefined) {
    setSheet((sheet) => ({
      ...sheet,
      swings: sheet.swings.map((item) =>
        item.id === swing.id && item.damage === "table"
          ? { ...item, tableTotal: value }
          : item,
      ),
    }));
    setOpen(false);
  }
  return (
    <>
      <Button
        className="shrink-0 px-1! text-[0.8125rem]!"
        variant="ghost"
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(String(swing.tableTotal ?? ""));
          setOpen(true);
        }}
      >
        {label ?? (swing.tableTotal == null ? "Enter total" : "Edit total")}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Damage at table"
        icon={Dices}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) save(total);
          }}
        >
          <label className="flex flex-col gap-2 font-medium">
            Total damage including modifiers
            <input
              className={fieldClass}
              inputMode="numeric"
              pattern="[0-9]{1,4}"
              placeholder="0–9999"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <Button type="submit" variant="primary" disabled={!valid}>
            Save total
          </Button>
          {swing.tableTotal != null && (
            <Button variant="ghost" onClick={() => save(undefined)}>
              Clear total
            </Button>
          )}
        </form>
      </Drawer>
    </>
  );
}
