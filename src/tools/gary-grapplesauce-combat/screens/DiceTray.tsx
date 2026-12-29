import { type Dispatch, type SetStateAction, useLayoutEffect, useRef } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Dices,
  Minus,
  Plus,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import { clockTime, timeAgo, useNow } from "../../../lib/time";
import { MAX_ANIMATED_DICE } from "../../../ui/diceEngine";
import { cx } from "../../../lib/cx";
import { Button } from "../../../ui";
import { rollDie } from "../rules/d20";
import { signed, withModifier } from "../rules/format";
import { dieFaces, useRollLog, type RollLogEntry } from "../rules/rollLog";
import { clamp } from "../rules/sheet";

const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
const MAX_PER_DIE = 20;
const MAX_MODIFIER = 30;

type DieSides = (typeof DICE_SIDES)[number];
export type DicePool = Partial<Record<DieSides, number>>;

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

function PoolStepper({
  sides,
  value,
  onChange,
}: {
  sides?: DieSides;
  value: number;
  onChange: (delta: number) => void;
}) {
  const mod = sides === undefined;
  const active = value !== 0;
  const step =
    "grid place-items-center hover:bg-raised/60 disabled:bg-transparent disabled:opacity-30";
  return (
    <div
      className={cx(
        "grid h-[2.875rem] grid-cols-[minmax(2.75rem,1fr)_auto_minmax(2.75rem,1fr)] overflow-hidden rounded-lg border tabular-nums",
        active
          ? "border-gold/80 bg-gold/15 text-gold-soft"
          : "border-line bg-well/70 text-ink",
      )}
    >
      <button
        type="button"
        className={step}
        aria-label={mod ? "Lower modifier" : `Remove a d${sides}`}
        disabled={value <= (mod ? -MAX_MODIFIER : 0)}
        onClick={() => onChange(-1)}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <span className="flex flex-col items-center justify-center gap-0.5 leading-none">
        <span className="text-[0.6875rem] font-medium">
          {mod ? (
            <>
              Mod<span className="hidden min-[360px]:inline">ifier</span>
            </>
          ) : (
            `d${sides}`
          )}
        </span>
        <span
          className={cx("text-sm leading-none font-semibold", !active && "text-faint")}
        >
          {mod ? signed(value) : value}
        </span>
      </span>
      <button
        type="button"
        className={step}
        aria-label={mod ? "Raise modifier" : `Add a d${sides}`}
        disabled={value >= (mod ? MAX_MODIFIER : MAX_PER_DIE)}
        onClick={() => onChange(1)}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function savedPool(entry: RollLogEntry) {
  if (entry.label !== "Dice tray" || !entry.faces?.length) return;
  let modifier = entry.total;
  const pool: DicePool = {};
  for (const face of entry.faces) {
    const sides = DICE_SIDES.find((n) => n === face.sides);
    if (
      !sides ||
      face.dropped ||
      !Number.isInteger(face.value) ||
      face.value < 1 ||
      face.value > sides
    )
      return;
    const count = (pool[sides] ?? 0) + 1;
    if (count > MAX_PER_DIE) return;
    pool[sides] = count;
    modifier -= face.value;
  }
  if (Number.isInteger(modifier) && Math.abs(modifier) <= MAX_MODIFIER)
    return { pool, modifier };
  return undefined;
}

export function DiceTray({
  open,
  entry,
  setSelected,
  pool,
  setPool,
  modifier,
  setModifier,
}: {
  open: boolean;
  entry?: RollLogEntry;
  setSelected: (id?: string) => void;
  pool: DicePool;
  setPool: Dispatch<SetStateAction<DicePool>>;
  modifier: number;
  setModifier: Dispatch<SetStateAction<number>>;
}) {
  const { log, record, clear, pendingId } = useRollLog();
  const latest = log[0];
  const previous = entry && savedPool(entry);
  const showKept = entry?.faces?.some((die) => die.dropped);
  const origin = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const rollButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    if (entry) back.current?.focus();
    else if (origin.current) {
      const button = origin.current;
      (button.isConnected ? button : rollButton.current)?.focus();
      origin.current = null;
    }
  }, [entry, open]);
  const now = useNow(open);
  const groups = poolGroups(pool);
  const expression = diceExpression(groups, modifier);
  const instant =
    groups.reduce((sum, g) => sum + g.count * (g.sides === 100 ? 2 : 1), 0) >
    MAX_ANIMATED_DICE;

  function adjust(sides: DieSides, delta: number) {
    setPool((p) => ({
      ...p,
      [sides]: clamp((p[sides] ?? 0) + delta, 0, MAX_PER_DIE),
    }));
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

  const SECTION_LABEL =
    "text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-faint";

  return (
    <>
      {entry && (
        <section aria-label="Roll details" className="flex flex-col gap-3">
          <button
            type="button"
            ref={back}
            onClick={() => setSelected(undefined)}
            className="flex min-h-11 items-center gap-2 self-start text-sm font-medium text-gold-soft"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back to tray
          </button>
          <div className="border-y border-line py-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-semibold">{entry.label}</h3>
              <time className="shrink-0 text-xs text-muted">{clockTime(entry.at)}</time>
            </div>
            <div className="my-3 flex flex-wrap items-center gap-3 tabular-nums">
              <strong
                className={cx(
                  "text-3xl",
                  entry.flag ? FLAG_TONE[entry.flag] : "text-gold-soft",
                )}
              >
                {entry.result ?? entry.total}
              </strong>
              <span className="text-sm text-muted">{entry.expression}</span>
            </div>
            <p className="text-sm leading-relaxed tabular-nums [overflow-wrap:anywhere]">
              {entry.breakdown}
              {entry.result && ` · Total ${entry.total}`}
            </p>
          </div>
          {previous && (
            <Button
              onClick={() => {
                setPool(previous.pool);
                setModifier(previous.modifier);
                origin.current = rollButton.current ?? null;
                setSelected(undefined);
              }}
            >
              Load dice into tray
            </Button>
          )}
          {!!entry.faces?.length && (
            <ul aria-label="Individual dice" className="grid grid-cols-2 gap-2">
              {entry.faces.map((die, i) => (
                <li
                  key={i}
                  className={cx(
                    "flex items-center justify-between gap-1 rounded-lg border border-line px-2 py-2 text-sm tabular-nums",
                    die.dropped ? "text-faint" : "bg-well",
                  )}
                >
                  <span>d{die.sides}</span>
                  <strong className={die.dropped ? "line-through" : "text-gold-soft"}>
                    {die.value}
                  </strong>
                  {showKept && (
                    <span className="text-xs">{die.dropped ? "Dropped" : "Kept"}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <div className={entry ? "hidden" : "contents"}>
        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          {DICE_SIDES.map((n) => (
            <PoolStepper
              key={n}
              sides={n}
              value={pool[n] ?? 0}
              onChange={(delta) => adjust(n, delta)}
            />
          ))}
          <PoolStepper
            value={modifier}
            onChange={(delta) =>
              setModifier((m) => clamp(m + delta, -MAX_MODIFIER, MAX_MODIFIER))
            }
          />
        </div>

        <Button
          ref={rollButton}
          variant="primary"
          icon={Dices}
          className="w-full shrink-0"
          disabled={groups.length === 0}
          onClick={roll}
        >
          <span className="min-w-0 truncate">
            {groups.length === 0 ? "Add a die" : `Roll ${expression}`}
          </span>
          {instant && <span className="shrink-0 text-xs font-medium">Instant</span>}
        </Button>

        <div
          data-latest-roll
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

        <div className="flex min-h-11 shrink-0 items-center justify-between gap-2">
          <span className={SECTION_LABEL}>
            Roll log{log.length > 0 ? ` · ${log.length}` : ""}
          </span>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-ink disabled:opacity-40"
            disabled={log.length === 0}
            onClick={clear}
          >
            <Trash2 className="size-3.5" aria-hidden />
            Clear log
          </button>
        </div>

        <ol className="m-0 flex min-h-20 flex-1 list-none flex-col gap-1 overflow-y-auto border-t border-line p-0 pt-2">
          {log.length > 0 ? (
            log.map((entry, i) => (
              <li key={entry.id} className="shrink-0">
                <button
                  type="button"
                  disabled={entry.id === pendingId}
                  onClick={(event) => {
                    origin.current = event.currentTarget;
                    setSelected(entry.id);
                  }}
                  title={`${entry.label} · ${clockTime(entry.at)}`}
                  className={cx(
                    "flex h-11 w-full items-center gap-2 rounded-lg border px-2 text-left tabular-nums enabled:hover:bg-raised",
                    i === 0 ? "border-gold/45 bg-gold/[0.07]" : "border-transparent",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[0.8rem] text-ink/90">
                        {entry.label}
                      </span>
                      {i === 0 ? (
                        <span className="shrink-0 rounded bg-gold/20 px-1 text-[0.58rem] font-semibold tracking-[0.1em] text-gold-soft uppercase">
                          Latest
                        </span>
                      ) : null}
                    </span>
                    <span className="block truncate text-[0.7rem] text-faint">
                      {entry.expression} ·{" "}
                      <time dateTime={new Date(entry.at).toISOString()}>
                        {timeAgo(entry.at, now)}
                      </time>
                    </span>
                  </span>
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
                  <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
                </button>
              </li>
            ))
          ) : (
            <li className="text-[0.8rem] text-faint">No rolls yet.</li>
          )}
        </ol>
      </div>
    </>
  );
}
