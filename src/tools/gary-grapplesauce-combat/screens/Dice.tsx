import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Dices, Eraser, Minus, Plus, X, LoaderCircle, Trash2 } from "lucide-react";
import { clockTime, timeAgo, useNow } from "../../../lib/time";
import { diceIntent, MAX_ANIMATED_DICE } from "../../../ui/diceEngine";
import { cx } from "../../../lib/cx";
import { Button } from "../../../ui";
import { usePresence } from "../../../ui/usePresence";
import { rollDie } from "../rules/d20";
import { signed, withModifier } from "../rules/format";
import { dieFaces, useRollLog, type RollLogEntry } from "../rules/rollLog";
import { clamp } from "../rules/sheet";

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

export function DiceRoller({
  compact = false,
  showing,
  onDismiss,
}: {
  compact?: boolean;
  showing: boolean;
  onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const tray = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const trayId = useId();
  const present = usePresence(open, tray);
  const [pool, setPool] = useState<DicePool>({ 20: 1 });
  const [modifier, setModifier] = useState(0);
  const { log, record, clear, pendingId } = useRollLog();
  const latest = log[0];
  const rolling = latest?.id === pendingId;
  const result = latest?.result ?? latest?.total;
  const TriggerIcon = open ? X : Dices;
  const wideResult = !rolling && result != null && String(result).length > 2;
  const now = useNow(open);
  const groups = poolGroups(pool);
  const expression = diceExpression(groups, modifier);
  const instant =
    groups.reduce((sum, g) => sum + g.count * (g.sides === 100 ? 2 : 1), 0) >
    MAX_ANIMATED_DICE;

  useEffect(() => {
    if (!open) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }
    function onFocus(event: FocusEvent) {
      if (event.target instanceof Element && event.target.closest("dialog[open]"))
        setOpen(false);
    }
    function onShortcut(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest("[data-favorite]"))
        setOpen(false);
    }
    document.addEventListener("click", onShortcut);
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("click", onShortcut);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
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

  const HEADER_BTN =
    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
  const SECTION_LABEL =
    "text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-faint";

  return (
    <div
      className={cx(
        "relative",
        compact
          ? "w-[3.25rem] shrink-0 sm:w-[4.75rem] lg:w-24"
          : "ml-auto min-w-0 max-w-[23rem] flex-1 pl-2 lg:w-[23rem] lg:flex-none",
      )}
    >
      <button
        type="button"
        ref={trigger}
        {...diceIntent}
        className={cx(
          "flex h-12 w-full items-center justify-center gap-1 rounded-lg bg-gold/10 px-1 text-sm font-semibold text-gold-soft tabular-nums transition-colors hover:bg-gold/20 sm:gap-2 sm:px-2 sm:text-base",
          !compact && "gap-2! px-3! sm:gap-3! sm:px-4!",
          open && "bg-gold/20",
        )}
        title={
          open
            ? "Close dice tray"
            : latest
              ? `Open dice tray · ${latest.label} ${rolling ? "rolling" : result}`
              : "Open dice tray"
        }
        aria-expanded={open}
        aria-controls={present ? trayId : undefined}
        aria-haspopup="dialog"
        aria-label={
          latest
            ? `Dice, latest ${rolling ? "rolling" : result}, ${latest.label}`
            : "Dice"
        }
        onClick={() => setOpen((value) => !value)}
      >
        <TriggerIcon
          className={cx(
            "size-[1.125rem] shrink-0",
            compact && wideResult && "max-lg:hidden",
          )}
          aria-hidden
        />
        {latest && !compact && (
          <>
            <span className="mr-auto truncate text-left text-[0.8125rem] font-medium text-ink sm:text-sm">
              {latest.label}
            </span>
            {!rolling &&
              !latest.result &&
              latest.breakdown &&
              latest.breakdown.length <= 18 && (
                <span className="hidden shrink-0 text-xs font-normal text-muted md:inline">
                  {latest.breakdown} =
                </span>
              )}
          </>
        )}
        {latest ? (
          <span
            data-roll-total
            className={cx(
              "text-center font-bold",
              compact ? "min-w-0 truncate max-sm:text-[0.8125rem]" : "shrink-0 text-lg",
            )}
          >
            {rolling ? (
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
            ) : (
              result
            )}
          </span>
        ) : (
          <span className={compact ? "max-sm:sr-only" : ""}>
            {compact ? "Dice" : "Dice tray"}
          </span>
        )}
      </button>
      {present ? (
        <div
          ref={tray}
          id={trayId}
          data-dice-tray
          inert={!open}
          data-closing={!open || undefined}
          className="dice-tray fixed inset-x-2 mx-auto sm:left-auto sm:mr-0 lg:right-[max(1rem,calc(50vw-31rem))] bottom-[calc(var(--toolbar-height)+0.5rem)] flex h-[min(calc(100dvh-var(--toolbar-height)-1rem),38rem)] w-[min(23.5rem,calc(100vw-16px))] flex-col gap-2 overflow-y-auto overscroll-contain rounded-2xl border border-gold/30 bg-surface p-3 shadow-2xl"
          role="dialog"
          aria-label="Dice"
        >
          <div className="flex min-h-11 shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-gold-soft">
              <Dices className="size-4 shrink-0 text-gold" aria-hidden />
              <span className="truncate">
                Dice<span className="hidden min-[360px]:inline"> tray</span>
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!showing}
                onClick={onDismiss}
                className={cx(HEADER_BTN, !showing && "invisible")}
              >
                <X className="size-3.5" aria-hidden />
                Clear dice
              </button>
              <button
                type="button"
                className={HEADER_BTN}
                disabled={groups.length === 0 && modifier === 0}
                onClick={clearPool}
              >
                <Eraser className="size-3.5" aria-hidden />
                Reset pool
              </button>
            </div>
          </div>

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
              className={HEADER_BTN}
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
      {showing && !open && (
        <button
          type="button"
          onClick={onDismiss}
          className="absolute right-0 bottom-[calc(100%+0.875rem)] flex h-11 w-max items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm text-ink shadow-lg hover:bg-raised"
        >
          <X className="size-4" aria-hidden />
          Clear dice
        </button>
      )}
    </div>
  );
}
