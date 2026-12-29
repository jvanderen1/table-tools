import { createPortal } from "react-dom";
import {
  useSyncExternalStore,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Dices, Eraser, X, LoaderCircle } from "lucide-react";
import { prepareDice } from "../../../ui/diceEngine";
import { cx } from "../../../lib/cx";
import { usePresence } from "../../../ui/usePresence";
import { useRollLog } from "../rules/rollLog";

import { lazyPage, onIntent } from "../../../lib/pages";
import type { DicePool } from "./DiceTray";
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

const DiceTray = lazyPage(() => import("./DiceTray").then((m) => m.DiceTray));
const trayIntent = onIntent(() => {
  DiceTray.preload();
  prepareDice();
});

const dockQuery = "(min-width: 64rem) and (max-width: 111.999rem)";
function watchDock(listener: () => void) {
  const media = window.matchMedia?.(dockQuery);
  media?.addEventListener?.("change", listener);
  return () => media?.removeEventListener?.("change", listener);
}
function useDockWidth() {
  return useSyncExternalStore(watchDock, () => !!window.matchMedia?.(dockQuery)?.matches);
}

export function DiceRoller({
  dock,
  compact = false,
  quick,
  showing,
  onDismiss,
}: {
  dock: HTMLDivElement | null;
  compact?: boolean;
  quick: boolean;
  showing: boolean;
  onDismiss: () => void;
}) {
  const dockHost = useDockWidth() ? dock : null;
  const [open, setOpen] = useState(false);
  const tray = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const trayId = useId();
  const present = usePresence(open, tray);
  const [pool, setPool] = useState<DicePool>({ 20: 1 });
  const [modifier, setModifier] = useState(0);
  const { log, pendingId } = useRollLog();
  const [selected, setSelected] = useState<string>();
  const entry =
    selected && selected !== pendingId
      ? log.find((row) => row.id === selected)
      : undefined;
  // Leave the header and its keyboard tab stops in the initial bundle.
  function clearPool() {
    setPool({});
    setModifier(0);
  }

  const HEADER_BTN =
    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
  const latest = log[0];
  const rolling = latest?.id === pendingId;
  const result = latest?.result ?? latest?.total;
  const TriggerIcon = open ? X : Dices;
  const wideResult = !rolling && result != null && String(result).length > 2;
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

  const panel = present ? (
    <div
      ref={tray}
      onKeyDown={(e) => {
        if (
          dockHost &&
          e.key === "Tab" &&
          e.shiftKey &&
          e.target === tray.current?.querySelector("button:enabled")
        ) {
          e.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }
      }}
      id={trayId}
      data-dice-tray
      inert={!open}
      data-closing={!open || undefined}
      className="dice-tray fixed inset-x-2 mx-auto sm:left-auto sm:mr-0 lg:right-[max(1rem,calc(50vw-56rem))] bottom-[calc(var(--toolbar-height)+0.5rem)] flex h-[min(calc(100dvh-var(--toolbar-height)-1rem),38rem)] w-[min(23.5rem,calc(100vw-16px))] flex-col gap-2 overflow-y-auto overscroll-contain rounded-2xl border border-gold/30 bg-surface p-3 shadow-2xl"
      role="dialog"
      aria-label="Dice"
    >
      {!entry && (
        <div className="flex min-h-11 shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-gold-soft">
            <Dices className="size-4 shrink-0 text-gold" aria-hidden />
            <span className="truncate">
              Dice
              <span className={cx("hidden min-[360px]:inline", showing && "hidden!")}>
                {" "}
                tray
              </span>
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
              {rolling ? "Show result" : "Clear dice"}
            </button>
            <button
              type="button"
              className={HEADER_BTN}
              disabled={!Object.values(pool).some(Boolean) && modifier === 0}
              onClick={clearPool}
            >
              <Eraser className="size-3.5" aria-hidden />
              Reset pool
            </button>
          </div>
        </div>
      )}
      <Suspense fallback={<p role="status">Opening dice tray…</p>}>
        <DiceTray
          open={open}
          entry={entry}
          setSelected={setSelected}
          pool={pool}
          setPool={setPool}
          modifier={modifier}
          setModifier={setModifier}
        />
      </Suspense>
    </div>
  ) : null;
  return (
    <div
      className={cx(
        "relative @container/dice",
        compact
          ? "w-[3.25rem] shrink-0 sm:w-[4.75rem] lg:w-24"
          : "ml-auto min-w-0 max-w-[23rem] flex-1 pl-2 lg:w-[23rem] lg:flex-none",
      )}
    >
      <button
        type="button"
        ref={trigger}
        onKeyDown={(e) => {
          if (open && dockHost && e.key === "Tab" && !e.shiftKey) {
            const first =
              tray.current?.querySelector<HTMLButtonElement>("button:enabled");
            if (first) {
              e.preventDefault();
              first.focus();
            }
          }
        }}
        {...trayIntent}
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
        onClick={() => {
          if (!open) setSelected(undefined);
          setOpen((value) => !value);
        }}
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
              quick ? (
                <Dices key={latest.id} aria-hidden className="quick-dice size-5" />
              ) : (
                <LoaderCircle aria-hidden className="size-4 animate-spin" />
              )
            ) : (
              result
            )}
          </span>
        ) : (
          <span className={compact ? "max-sm:sr-only" : ""}>
            Dice{!compact && <span className="@max-[7.5rem]/dice:hidden"> tray</span>}
          </span>
        )}
      </button>
      {dockHost && panel ? createPortal(panel, dockHost) : panel}
      {showing && !open && (
        <button
          type="button"
          onClick={onDismiss}
          className="absolute right-0 bottom-[calc(100%+0.875rem)] flex h-11 w-max items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm text-ink shadow-lg hover:bg-raised"
        >
          <X className="size-4" aria-hidden />
          {rolling ? "Show result" : "Clear dice"}
        </button>
      )}
    </div>
  );
}
