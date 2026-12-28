import {
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  BicepsFlexed,
  Grab,
  HeartCrack,
  HeartPulse,
  Sparkles,
  Swords,
} from "lucide-react";
import { Button } from "../../../ui";
import type { Undoable } from "../../../lib/useUndoableState";
import { type PortraitMode, useIdleMotion, useStillPoses } from "../portraitMode";
import type { Sheet } from "../rules/sheet";
import { RollLogContext } from "../rules/rollLog";
import {
  conditionFor,
  stanceLabel,
  type Reaction,
  type GaryCondition,
} from "../rules/reactions";
import { useReaction, type Cue } from "../useReaction";
import front from "../art/Gary Front.jpg";
import { GaryFigure } from "./GaryFigure";
import { readPainting } from "../figure/stage";
import { timing } from "../rules/poses";
import "./companion.css";

// Enabling Gary during the first service worker install can beat its fetch
// handler. Ask Workbox to cache those same URLs when the worker is ready.
if (
  import.meta.env.PROD &&
  navigator.serviceWorker &&
  !navigator.serviceWorker.controller
) {
  const styles = Array.from(document.styleSheets)
    .map((sheet) => sheet.href)
    .filter((url) => url?.includes("/GaryCompanion-"));
  void navigator.serviceWorker.ready.then(({ active }) => {
    active?.postMessage({
      type: "CACHE_URLS",
      payload: { urlsToCache: [import.meta.url, front, ...styles] },
    });
  });
}

const examples = [
  ["punch", "Punch", Swords],
  ["grapple", "Grapple", Grab],
  ["rally", "Flex", BicepsFlexed],
  ["hurt", "Hit", HeartCrack],
  ["recover", "Heal", HeartPulse],
  ["stagger", "Stunned", Sparkles],
] as const;

function Figure({
  texture,
  health,
  cue,
  portrait = false,
  still,
  preview,
  table,
  large = false,
}: {
  texture: ImageData | null;
  health: GaryCondition;
  cue: Cue | null;
  portrait?: boolean;
  still: boolean;
  preview?: boolean;
  table?: boolean;
  large?: boolean;
}) {
  const idle = useIdleMotion();
  // Only this subtree updates React during a gesture. Idle motion draws directly.
  const [frame, setFrame] = useState<{ cue: Cue; progress: number } | null>(null);
  useEffect(() => {
    if (!cue || still) return;
    // A sheet edit or shader setup can delay the first paint. Give the
    // wind-up a chance to play, but never trail the action by over 180 ms.
    const duration = timing[cue.action].ms;
    let request: number;
    let elapsed = 0;
    let previous = performance.now();
    const draw = (now: number) => {
      const age = Math.max(0, Date.now() - cue.at);
      elapsed = Math.max(age - 180, elapsed + Math.min(40, Math.max(0, now - previous)));
      previous = now;
      const progress = document.hidden ? 1 : Math.min(1, elapsed / duration);
      setFrame({ cue, progress });
      if (progress < 1) request = requestAnimationFrame(draw);
    };
    request = requestAnimationFrame(draw);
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
      large={!!preview || large}
      idle={!!table || idle}
      still={still}
      cue={cue}
      health={health}
      portrait={portrait}
      action={response}
      progress={progress}
    />
  );
}

function Studio({
  texture,
  health,
  label,
  still,
}: {
  texture: ImageData | null;
  health: GaryCondition;
  label: string;
  still: boolean;
}) {
  const [sample, setSample] = useState<(Cue & { still: boolean }) | null>(null);
  // Changing motion preferences cancels a preview without moving keyboard focus.
  if (sample && sample.still !== still) setSample(null);
  function tryMove(action: Reaction) {
    if (still && sample?.action === action) {
      setSample(null);
      return;
    }
    const at = Date.now();
    setSample({
      at,
      action,
      still,
      otherHand: action === "punch" && sample?.action === "punch" && !sample.otherHand,
    });
  }
  const selected =
    still && sample ? examples.find(([action]) => action === sample.action) : undefined;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="gary-stage">
        <Figure preview texture={texture} health={health} cue={sample} still={still} />
      </div>
      <p className="text-center text-sm font-medium text-gold-soft">{label}</p>
      <div className="w-full border-t border-line pt-3">
        <h3 className="font-sans text-sm font-semibold text-ink">
          {selected ? `Preview · ${selected[1]}` : "Try a reaction"}
        </h3>
        <p className="mt-1 text-xs text-muted">
          {still
            ? "Still previews only. Tap again to reset."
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

export type CompanionProps = {
  mode: Exclude<PortraitMode, "off"> | "table" | "viewer";
  history?: Undoable<Sheet>;
  sheet: Sheet;
  bloodiedAt: number;
  fallback?: ReactNode;
  large?: boolean;
};

// Only the editable sheet has local moves. A display follows the saved
// stance without replaying rolls or reactions from another window.
function SheetFigure({
  history,
  bloodiedAt,
  ...props
}: {
  history: Undoable<Sheet>;
  bloodiedAt: number;
  texture: ImageData | null;
  health: GaryCondition;
  still: boolean;
  portrait: boolean;
}) {
  const pendingId = useContext(RollLogContext)?.pendingId ?? null;
  const cue = useReaction(history, props.still, bloodiedAt, pendingId);
  return <Figure {...props} cue={cue} />;
}

// Both views use the same 4 MB texture. Release it when the last view closes.
let pixels: ImageData | "failed" | null = null;
const currentPainting = () => pixels;
let painting: HTMLImageElement | null = null;
const subscribers = new Set<() => void>();
function loadPainting() {
  if (painting) painting.src = front;
}
function subscribePainting(listener: () => void) {
  subscribers.add(listener);
  if (!painting) {
    const image = new Image();
    painting = image;
    image.onerror = () => {
      pixels = "failed";
      window.addEventListener("online", loadPainting, { once: true });
      subscribers.forEach((notify) => notify());
    };
    image.onload = () => {
      pixels = readPainting(image) ?? "failed";
      subscribers.forEach((notify) => notify());
    };
    loadPainting();
  }
  return () => {
    subscribers.delete(listener);
    if (subscribers.size || !painting) return;
    window.removeEventListener("online", loadPainting);
    painting.onerror = painting.onload = null;
    painting = null;
    pixels = null;
  };
}

export default function GaryCompanion({
  mode,
  history,
  sheet,
  bloodiedAt,
  fallback,
  large,
}: CompanionProps) {
  const texture = useSyncExternalStore(subscribePainting, currentPainting);
  const still = useStillPoses();
  if (texture === "failed")
    return mode === "viewer" ? (
      <p role="status">Reconnect to load Gary’s portrait.</p>
    ) : (
      fallback
    );
  const health = conditionFor(sheet, bloodiedAt);
  if (mode === "viewer") {
    return (
      <Studio
        texture={texture}
        health={health}
        label={stanceLabel(sheet, bloodiedAt)}
        still={still}
      />
    );
  }
  if (!history)
    return (
      <Figure
        table
        large={large}
        texture={texture}
        health={health}
        cue={null}
        still={still}
      />
    );
  return (
    <SheetFigure
      history={history}
      bloodiedAt={bloodiedAt}
      portrait={mode === "portrait"}
      texture={texture}
      health={health}
      still={still}
    />
  );
}
