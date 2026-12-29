import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { History, Redo2, Undo2, type LucideIcon } from "lucide-react";

import { cx } from "../lib/cx";
import { Drawer, Stack, Segmented } from "./index";

import { lazyPage, onIntent } from "../lib/pages";
const UndoSteps = lazyPage(() => import("./UndoSteps").then((m) => m.UndoSteps));
type Step = { id: string; at: number; label: string };

/** Anything with an undo timeline (see `useUndoableState`). */
export type Timeline = {
  past: Step[];
  future: Step[];
  undo: (steps?: number) => void;
  redo: (steps?: number) => void;
  clear: () => void;
};

type Feedback = { text: string; icon?: LucideIcon; color?: string; compact?: string };
export type Track = { name: string; timeline: Timeline; feedback?: Feedback };

export type TaggedStep = Step & { track: Track };

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SELECT" ||
      el.isContentEditable)
  );
}

/**
 * Persistent Undo / Redo / History control. Merges several timelines (e.g. sheet
 * and inventory) into one, ordered by when each change happened.
 */
export function UndoBar({
  tracks,
  onTravel,
  children,
  shortcuts,
  saves,
  sessions,
  recording,
  holdFeedback,
}: {
  tracks: Track[];
  children?: ReactNode;
  shortcuts?: ReactNode;
  saves?: ReactNode;
  sessions?: ReactNode;
  recording?: boolean;
  /** Keep the result private until the animated dice land. */
  holdFeedback?: boolean;
  /** Called after any undo/redo, e.g. to re-enable an "Apply" button. */
  onTravel?: () => void;
}) {
  const [section, setSection] = useState<"steps" | "saves" | "sessions">("steps");
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<(Feedback & { id: number; step?: string }) | null>(
    null,
  );
  const message = holdFeedback && toast?.step ? null : toast;

  const latest = boundaryStep(tracks, "past");
  const next = boundaryStep(tracks, "future");

  function announce(text: string) {
    setToast({ id: Date.now(), text });
  }
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [message]);

  // Compare with both directions of history. Mount, Undo, Redo and a peer
  // replacing a timeline can all expose an older step without making an edit.
  function snapshot() {
    return {
      id: latest?.id,
      at: latest?.at,
      timelines: tracks.map(({ timeline }) => timeline),
    };
  }
  const [previous, setPrevious] = useState(snapshot);
  if (previous.id !== latest?.id || previous.at !== latest?.at) {
    setPrevious(snapshot());
    const seen = (step: Step) => step.id === latest?.id && step.at === latest.at;
    if (
      latest &&
      !previous.timelines.some((t) => t.past.some(seen) || t.future.some(seen))
    ) {
      setToast({
        id: latest.at,
        step: latest.id,
        text: latest.label,
        ...latest.track.feedback,
      });
    } else if (toast?.step) setToast(null);
  }

  function undoLatest() {
    const step = latest;
    if (!step) return;
    step.track.timeline.undo(1);
    onTravel?.();
    announce(`Undid: ${step.label}`);
  }

  function redoNext() {
    const step = next;
    if (!step) return;
    step.track.timeline.redo(1);
    onTravel?.();
    announce(`Redid: ${step.label}`);
  }

  function goBackTo(step: TaggedStep) {
    let count = 0;
    for (const track of tracks) {
      const steps = track.timeline.past.filter((e) => e.at >= step.at).length;
      if (steps > 0) track.timeline.undo(steps);
      count += steps;
    }
    onTravel?.();
    announce(`Went back ${count} ${count === 1 ? "step" : "steps"}`);
  }

  function clearHistory() {
    if (!latest && !next) return;
    for (const track of tracks) track.timeline.clear();
    announce("History cleared. Current numbers stay.");
  }

  function redoTo(step: TaggedStep) {
    let count = 0;
    for (const track of tracks) {
      const steps = track.timeline.future.filter((e) => e.at <= step.at).length;
      if (steps > 0) track.timeline.redo(steps);
      count += steps;
    }
    onTravel?.();
    announce(`Redid ${count} ${count === 1 ? "step" : "steps"}`);
  }

  const undoRef = useRef(undoLatest);
  const redoRef = useRef(redoNext);
  useEffect(() => {
    undoRef.current = undoLatest;
    redoRef.current = redoNext;
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        !(e.metaKey || e.ctrlKey) ||
        isTyping(e.target) ||
        document.querySelector("dialog[open]")
      )
        return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undoRef.current();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        redoRef.current();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const FeedbackIcon = message?.icon;
  return (
    <>
      {createPortal(
        <div
          data-combat-toolbar
          className="fixed inset-x-0 bottom-0 z-30 h-[var(--toolbar-height)] border-t border-line bg-well px-1.5 pt-1.5 sm:px-2 lg:px-4"
        >
          <div
            role="group"
            aria-label="History and dice"
            className="relative mx-auto flex h-12 max-w-[44rem] items-center gap-0.5 sm:gap-2 lg:max-w-[62rem] lg:gap-3"
          >
            <div
              className={cx(
                "history-controls relative flex items-center sm:gap-1",
                shortcuts
                  ? "history-compact shrink-0 sm:border-r sm:border-line sm:pr-2 lg:pr-3"
                  : "shrink-0 lg:min-w-0 lg:flex-1",
              )}
            >
              <button
                type="button"
                className="toolbar-action"
                aria-label="Undo"
                disabled={!latest}
                title={latest ? `Undo: ${latest.label}` : "Nothing to undo"}
                onClick={undoLatest}
              >
                <Undo2 className="size-[1.125rem] shrink-0" aria-hidden />
                <span>Undo</span>
              </button>
              <button
                type="button"
                className={cx("toolbar-action", !!shortcuts && "max-[480px]:hidden")}
                disabled={!next}
                aria-label={next ? `Redo: ${next.label}` : "Redo"}
                title={next ? `Redo: ${next.label}` : "Nothing to redo"}
                onClick={redoNext}
              >
                <Redo2 className="size-[1.125rem] shrink-0" aria-hidden />
                <span>Redo</span>
              </button>
              <button
                type="button"
                className="toolbar-action relative"
                {...onIntent(UndoSteps.preload)}
                aria-label="History"
                aria-haspopup="dialog"
                aria-expanded={open}
                title={
                  recording ? "History · Recording a session" : "History and sessions"
                }
                onClick={() => setOpen(true)}
              >
                <History
                  className={
                    recording
                      ? "size-[1.125rem] shrink-0 text-verdant"
                      : "size-[1.125rem] shrink-0"
                  }
                  aria-hidden
                />
                <span>History</span>
                {recording && (
                  <span
                    aria-hidden
                    className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-verdant"
                  />
                )}
              </button>
              <div
                role="status"
                aria-label="Recent action"
                aria-atomic="true"
                className="history-feedback pointer-events-none min-w-0 tabular-nums"
              >
                {message && (
                  <span
                    className={cx(
                      "flex items-center justify-center gap-1 animate-fade-in",
                      message.color ?? "text-gold-soft",
                    )}
                    key={message.id}
                  >
                    {FeedbackIcon && (
                      <FeedbackIcon aria-hidden className="size-3.5 shrink-0" />
                    )}
                    <span className={cx("truncate", message.compact && "history-full")}>
                      {message.text}
                    </span>
                    {message.compact && (
                      <span aria-hidden className="history-short truncate">
                        {message.compact}
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>
            {shortcuts}
            {children}
          </div>
        </div>,
        document.body,
      )}

      <Drawer open={open} onClose={() => setOpen(false)} title="History" icon={History}>
        <Stack gap={14}>
          {saves && sessions && (
            <Segmented
              label="History view"
              columns={3}
              value={section}
              onChange={setSection}
              options={[
                { id: "steps", label: "Undo log" },
                { id: "saves", label: "Saves" },
                { id: "sessions", label: "Sessions" },
              ]}
            />
          )}
          {section === "saves" ? (
            saves
          ) : section === "sessions" ? (
            sessions
          ) : (
            <Suspense fallback={<p role="status">Opening history…</p>}>
              <UndoSteps
                tracks={tracks}
                goBackTo={goBackTo}
                redoTo={redoTo}
                clearHistory={clearHistory}
              />
            </Suspense>
          )}
        </Stack>
      </Drawer>
    </>
  );
}

// Each track already keeps its next Undo at the tail and Redo at the head.
function boundaryStep(tracks: Track[], direction: "past" | "future") {
  let selected: TaggedStep | undefined;
  for (const track of tracks) {
    const step =
      direction === "past" ? track.timeline.past.at(-1) : track.timeline.future[0];
    if (
      step &&
      (!selected ||
        (direction === "past" ? step.at > selected.at : step.at < selected.at))
    )
      selected = { id: step.id, at: step.at, label: step.label, track };
  }
  return selected;
}
