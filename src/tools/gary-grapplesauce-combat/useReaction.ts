import { useState, useSyncExternalStore } from "react";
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
) {
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden);
  const { past, value, future } = history;
  const step = past.at(-1);
  const [last, setLast] = useState({ step, value, future, cue: null as Cue | null });
  const quiet = still || hidden;
  if (last.value !== value || last.step !== step || (quiet && last.cue)) {
    let cue: Cue | null = null;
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
      // Roll and hit describe one punch, however long the table takes to call
      // it. A different strike can interrupt it, as can a miss or a knockdown.
      const repeat =
        action === "punch"
          ? value.swings[strike]?.id === step.state.swings[strike]?.id
          : action === active?.action;
      if (!action || repeat) {
        cue = active;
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
          otherHand: strike % 2 === 1,
        };
      }
    }
    setLast({ step, value, future, cue });
  }
  return last.cue;
}
