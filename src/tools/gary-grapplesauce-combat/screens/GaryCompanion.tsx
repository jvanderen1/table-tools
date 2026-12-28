import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  BicepsFlexed,
  Grab,
  HeartCrack,
  HeartPulse,
  Sparkles,
  Swords,
} from "lucide-react";
import { Button, Drawer } from "../../../ui";
import type { Undoable } from "../../../lib/useUndoableState";
import { type PortraitMode, useStillPoses } from "../portraitMode";
import type { Sheet } from "../rules/sheet";
import {
  reactionFor,
  stanceFor,
  stanceLabel,
  type Reaction,
  type Stance,
} from "../rules/reactions";
import front from "../art/Gary Front.jpg";
import { GaryFigure } from "./GaryFigure";
import { readPainting } from "../figure/stage";
import { timing, poseAt, type Pose } from "../rules/poses";
import "./companion.css";

const examples = [
  ["punch", "Punch", Swords],
  ["grapple", "Grapple", Grab],
  ["rally", "Flex", BicepsFlexed],
  ["hurt", "Hit", HeartCrack],
  ["recover", "Heal", HeartPulse],
  ["stagger", "Stunned", Sparkles],
] as const;

type Cue = { action: Reaction; at: number; from?: Pose; otherHand?: boolean };
const desktop = "(min-width: 64rem)";
function watchWidth(listener: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

// The undo reducer retains the exact previous value on a new step. History
// travel, restored saves and other windows must only update the resting pose.
function useReaction(history: Undoable<Sheet>, still: boolean, bloodiedAt: number) {
  const { past, value, future } = history;
  const step = past.at(-1);
  const [last, setLast] = useState({ step, value, future, cue: null as Cue | null });
  if (last.value !== value || last.step !== step) {
    const fresh =
      step && step.state === last.value && !last.future.some((row) => row.id === step.id);
    let cue: Cue | null = null;
    if (fresh && !still && !document.hidden) {
      const action = reactionFor(step.state, value, step.label);
      if (action) {
        const busy = last.cue && step.at - last.cue.at < timing[last.cue.action].ms;
        cue =
          busy && action !== "fall"
            ? last.cue
            : {
                action,
                at: step.at,
                from: poseAt(stanceFor(step.state, bloodiedAt), null, 1),
                otherHand: value.swings.length % 2 === 0,
              };
      }
    }
    setLast({ step, value, future, cue });
  }
  return last.cue;
}

function Figure({
  texture,
  stance,
  cue,
  portrait = false,
  still,
  preview = false,
}: {
  texture: ImageData | null;
  stance: Stance;
  cue: Cue | null;
  portrait?: boolean;
  still: boolean;
  preview?: boolean;
}) {
  // Keep the mesh and its shared texture mounted. Only this subtree draws
  // frames, and only between the start and end of a single gesture.
  const [frame, setFrame] = useState<{ cue: Cue; progress: number } | null>(null);
  useEffect(() => {
    if (!cue || still) return;
    let request: number;
    function draw(active: Cue) {
      const progress = document.hidden
        ? 1
        : Math.min(1, Math.max(0, (Date.now() - active.at) / timing[active.action].ms));
      setFrame({ cue: active, progress });
      if (progress < 1) request = requestAnimationFrame(() => draw(active));
    }
    request = requestAnimationFrame(() => draw(cue));
    return () => cancelAnimationFrame(request);
  }, [cue, still]);
  const progress =
    still && preview && cue
      ? timing[cue.action].peak
      : frame?.cue === cue
        ? frame.progress
        : cue
          ? 0
          : 1;
  const response = cue && (!still || preview) && progress < 1 ? cue.action : null;
  return (
    <GaryFigure
      source={front}
      texture={texture}
      large={preview}
      still={still}
      from={cue?.from}
      otherHand={cue?.otherHand}
      stance={stance}
      portrait={portrait}
      action={response}
      progress={progress}
    />
  );
}

function Studio({
  texture,
  stance,
  label,
  still,
}: {
  texture: ImageData | null;
  stance: Stance;
  label: string;
  still: boolean;
}) {
  const [sample, setSample] = useState<Cue | null>(null);
  function tryMove(action: Reaction) {
    if (still && sample?.action === action) {
      setSample(null);
      return;
    }
    const at = Date.now();
    // Carry the visible posture into another preview, even halfway through
    // a punch. Rapid taps neither queue up nor snap him back to attention.
    const from =
      sample && !still
        ? poseAt(
            stance,
            sample.action,
            (at - sample.at) / timing[sample.action].ms,
            sample.from,
            sample.otherHand,
          )
        : undefined;
    setSample({
      at,
      action,
      from,
      otherHand: action === "punch" && sample?.action === "punch" && !sample.otherHand,
    });
  }
  const selected =
    still && sample ? examples.find(([action]) => action === sample.action) : undefined;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="gary-stage">
        <Figure
          preview
          texture={texture}
          stance={sample && still ? "ready" : stance}
          cue={sample}
          still={still}
        />
      </div>
      <p className="grid text-center text-sm font-medium text-gold-soft">
        <span
          className="col-start-1 row-start-1"
          style={{ visibility: selected ? "hidden" : "visible" }}
        >
          {label}
        </span>
        {selected && (
          <span className="col-start-1 row-start-1">Preview · {selected[1]}</span>
        )}
      </p>
      <div className="w-full border-t border-line pt-3">
        <h3 className="font-sans text-sm font-semibold text-ink">Try a reaction</h3>
        <p className="mt-1 text-xs text-muted">
          {still
            ? "Reduced motion is on. Tap again to reset."
            : "Previews leave your sheet unchanged."}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {examples.map(([action, label, Icon]) => (
            <Button
              key={action}
              size="sm"
              icon={Icon}
              className="gap-1! px-1! text-[0.8125rem]!"
              variant={selected?.[0] === action ? "primary" : "secondary"}
              aria-pressed={still ? selected?.[0] === action : undefined}
              onClick={() => tryMove(action)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function GaryCompanion({
  mode,
  history,
  sheet,
  bloodiedAt,
  portraitHost,
  fallback,
}: {
  mode: Exclude<PortraitMode, "off">;
  history: Undoable<Sheet>;
  sheet: Sheet;
  bloodiedAt: number;
  portraitHost?: HTMLElement | null;
  fallback: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [texture, setTexture] = useState<ImageData | null>(null);
  useEffect(() => {
    const image = new Image();
    const retry = () => {
      image.src = front;
    };
    image.onerror = () => {
      setFailed(true);
      window.addEventListener("online", retry, { once: true });
    };
    image.onload = () => {
      setTexture(readPainting(image));
      setFailed(false);
    };
    image.src = front;
    return () => {
      window.removeEventListener("online", retry);
      image.onerror = image.onload = null;
    };
  }, []);
  const still = useStillPoses();
  const wide = useSyncExternalStore(watchWidth, () => window.matchMedia(desktop).matches);
  const cue = useReaction(history, still, bloodiedAt);
  const stance = stanceFor(sheet, bloodiedAt);
  const label = stanceLabel(sheet, bloodiedAt);
  if (failed) return fallback;
  const compact = mode === "portrait";
  const button = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`View Gary’s full body · ${label}`}
      title="View Gary and try reactions"
      className={compact ? "gary-face" : "gary-full"}
      onClick={() => setOpen(true)}
    >
      <Figure
        texture={texture}
        stance={stance}
        cue={cue}
        portrait={compact}
        still={still}
      />
    </button>
  );
  return (
    <>
      {!wide && portraitHost ? createPortal(button, portraitHost) : button}
      <Drawer open={open} onClose={() => setOpen(false)} title="Gary Grapplesauce">
        <Studio texture={texture} stance={stance} label={label} still={still} />
      </Drawer>
    </>
  );
}
