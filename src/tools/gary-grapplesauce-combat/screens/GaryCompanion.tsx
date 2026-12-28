import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  useSyncExternalStore,
  type ReactNode,
} from "react";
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
import { stanceFor, stanceLabel, type Reaction, type Stance } from "../rules/reactions";
import { useReaction, type Cue } from "../useReaction";
import front from "../art/Gary Front.jpg";
import { GaryFigure } from "./GaryFigure";
import { readPainting } from "../figure/stage";
import { timing, poseAt } from "../rules/poses";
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

const desktop = "(min-width: 64rem)";
function watchWidth(listener: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function Figure({
  texture,
  stance,
  cue,
  portrait = false,
  still,
  preview,
}: {
  texture: ImageData | null;
  stance: Stance;
  cue: Cue | null;
  portrait?: boolean;
  still: boolean;
  preview?: RefObject<number>;
}) {
  // Keep the mesh and its shared texture mounted. Only this subtree draws
  // frames, and only between the start and end of a single gesture.
  const [frame, setFrame] = useState<{ cue: Cue; progress: number } | null>(null);
  useEffect(() => {
    if (!cue || still) return;
    // Start the preview on its first painted frame. Shader setup or a slow
    // tap handler shouldn't consume the wind-up. Bound the extra time on
    // slow hardware so interrupted or hidden previews never play a backlog.
    const duration = timing[cue.action].ms;
    let request: number;
    let elapsed = 0;
    let previous = performance.now();
    const draw = (now: number) => {
      const age = Math.max(0, Date.now() - cue.at);
      elapsed = preview
        ? Math.max(age - 180, elapsed + Math.min(40, Math.max(0, now - previous)))
        : age;
      previous = now;
      const progress = document.hidden ? 1 : Math.min(1, elapsed / duration);
      if (preview) preview.current = progress;
      setFrame({ cue, progress });
      if (progress < 1) request = requestAnimationFrame(draw);
    };
    request = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(request);
  }, [cue, still, preview]);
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
      large={!!preview}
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
  const progress = useRef(0);
  const [sample, setSample] = useState<(Cue & { still: boolean }) | null>(null);
  // Changing motion preferences cancels a preview without moving keyboard focus.
  if (sample && sample.still !== still) setSample(null);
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
        ? poseAt(stance, sample.action, progress.current, sample.from, sample.otherHand)
        : undefined;
    progress.current = 0;
    setSample({
      at,
      action,
      still,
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
          preview={progress}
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
