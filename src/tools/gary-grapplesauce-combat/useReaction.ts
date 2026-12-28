import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { Undoable } from "../../lib/useUndoableState";
import { poseAt, timing, type Pose } from "./rules/poses";
import {
  changedStrike,
  conditionFor,
  reactionFor,
  type Reaction,
} from "./rules/reactions";
import type { Sheet } from "./rules/sheet";

export type Cue = { action: Reaction; at: number; from?: Pose; otherHand?: boolean };
type HeldStrike = { id: string; action: "punch" | "miss"; otherHand: boolean };

function subscribeVisibility(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}

// A new undo entry retains the exact previous sheet. Redo also does this, but
// reuses a future entry's id. Neither history travel nor replacement is a move.
export function useReaction(
  history: Undoable<Sheet>,
  still: boolean,
  bloodiedAt: number,
  pendingId: string | null,
) {
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden);
  const { past, value, future } = history;
  const step = past.at(-1);
  const [last, setLast] = useState({
    step,
    value,
    future,
    cue: null as Cue | null,
    held: null as HeldStrike | null,
  });
  const quiet = still || hidden;
  if (last.value !== value || last.step !== step || (quiet && (last.cue || last.held))) {
    let cue: Cue | null = null;
    let held: HeldStrike | null = null;
    if (
      !quiet &&
      step &&
      step.state === last.value &&
      !last.future.some((row) => row.id === step.id)
    ) {
      const strike = changedStrike(step.state, value);
      const before = conditionFor(step.state, bloodiedAt);
      const after = conditionFor(value, bloodiedAt);
      const action =
        reactionFor(step.state, value, step.label, strike) ??
        (before.stance !== after.stance ? "settle" : null);
      const previous = last.cue;
      const progress = previous
        ? (step.at - previous.at) / timing[previous.action].ms
        : 1;
      const active = progress >= 0 && progress < 1 ? previous : null;
      const swing = value.swings[strike];
      const outcome = action === "punch" || action === "miss";
      const otherHand = strike % 2 === 1;
      if (outcome && swing && swing.id === pendingId) {
        held = { id: swing.id, action, otherHand };
        cue = active;
      } else if (!action || (!outcome && action === active?.action)) {
        cue = active;
        // Keep waiting through unrelated edits, but never carry a delayed
        // result across a turn reset or into a different strike.
        const waiting = last.held;
        if (!action && !swing && waiting && value.swings.some((s) => s.id === waiting.id))
          held = waiting;
      } else {
        cue = {
          action,
          at: step.at,
          from: poseAt(
            before.stance,
            active?.action ?? null,
            progress,
            active?.from,
            active?.otherHand,
            before,
          ),
          otherHand,
        };
      }
    }
    setLast({ step, value, future, cue, held });
  }
  // A natural 1 or 20 is saved before it is visible. Start the full motion
  // on reveal, even if the throw took longer than the entire punch.
  const held = last.held;
  useLayoutEffect(() => {
    if (!held || held.id === pendingId) return;
    const frame = requestAnimationFrame(() => {
      const cue = { action: held.action, otherHand: held.otherHand, at: Date.now() };
      setLast((current) =>
        current.held === held ? { ...current, held: null, cue } : current,
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [held, pendingId]);
  return last.cue;
}
