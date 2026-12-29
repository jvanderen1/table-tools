import { Redo2, RotateCcw, Trash2, Undo2 } from "lucide-react";

import { clockTime, timeAgo, useNow } from "../lib/time";
import { Button, Text } from "./index";

import type { Track, TaggedStep } from "./History";
export function UndoSteps({
  tracks,
  goBackTo,
  redoTo,
  clearHistory,
}: {
  tracks: Track[];
  goBackTo: (step: TaggedStep) => void;
  redoTo: (step: TaggedStep) => void;
  clearHistory: () => void;
}) {
  const now = useNow(true);
  const past: TaggedStep[] = tracks
    .flatMap((track) =>
      track.timeline.past.map(({ id, at, label }) => ({ id, at, label, track })),
    )
    .sort((a, b) => b.at - a.at);
  const future: TaggedStep[] = tracks
    .flatMap((track) =>
      track.timeline.future.map(({ id, at, label }) => ({ id, at, label, track })),
    )
    .sort((a, b) => a.at - b.at);
  const showTrack = tracks.length > 1;

  return (
    <>
      <Text tone="secondary">
        Go back to undo a change and everything after it. Use ⌘Z to undo and ⇧⌘Z to redo.
      </Text>

      {future.length > 0 ? (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {[...future].reverse().map((step) => (
            <li
              key={step.id}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-dashed border-line px-3 py-1.5 text-faint"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm line-through decoration-faint/50">
                  {step.label}
                </div>
                <div className="text-xs">
                  Undone{showTrack ? ` · ${step.track.name}` : ""} ·{" "}
                  <time title={clockTime(step.at)}>{timeAgo(step.at, now)}</time>
                </div>
              </div>
              <Button size="sm" variant="ghost" icon={Redo2} onClick={() => redoTo(step)}>
                Redo
              </Button>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-gold-soft">
        <span className="h-px flex-1 bg-gold/40" />
        Now
        <span className="h-px flex-1 bg-gold/40" />
      </div>

      {past.length === 0 ? (
        <Text tone="tertiary">No changes yet.</Text>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {past.map((step, i) => (
            <li
              key={step.id}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-line bg-well/60 px-3 py-1.5"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-ink">{step.label}</div>
                <div className="text-xs text-faint">
                  {showTrack ? `${step.track.name} · ` : ""}
                  <time title={clockTime(step.at)}>{timeAgo(step.at, now)}</time>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={i === 0 ? Undo2 : RotateCcw}
                onClick={() => goBackTo(step)}
              >
                {i === 0 ? "Undo" : "Go back"}
              </Button>
            </li>
          ))}
        </ol>
      )}

      <Button
        variant="ghost"
        size="sm"
        icon={Trash2}
        disabled={past.length === 0 && future.length === 0}
        onClick={clearHistory}
      >
        Clear history
      </Button>
    </>
  );
}
