import { lazy, Suspense, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Drawer } from "../../../ui";
import type { Undoable } from "../../../lib/useUndoableState";
import { meta } from "../meta";
import { usePortraitMode } from "../portraitMode";
import { stanceLabel } from "../rules/reactions";
import type { Sheet } from "../rules/sheet";
import type { Cue } from "../useReaction";
import type { CompanionProps } from "./GaryCompanion";
import "./avatar.css";

// After an app update the cache may contain only the previous viewer.
// Check the current build's hashed URLs before making an offline import.
async function cachedViewer() {
  const map = document.querySelector('script[type="importmap"]')?.textContent;
  if (!map) return caches.has("gary-reactions");
  const imports: Record<string, string> = JSON.parse(map).imports;
  const assets = Object.values(imports).filter((url) =>
    /\/GaryCompanion-[^/]+\.(js|css)$/.test(url),
  );
  const cached = await Promise.all(
    assets.map((url) => caches.match(url, { ignoreVary: true })),
  );
  return cached.length > 0 && cached.every(Boolean);
}

const GaryCompanion = lazy(async () => {
  // A failed dynamic import can be remembered by the browser for this whole
  // visit. Keep the regular portrait until the first download is possible.
  if (!navigator.onLine && navigator.serviceWorker?.controller) {
    const cached = await cachedViewer().catch(() => false);
    if (!cached && !navigator.onLine) {
      await new Promise<void>((resolve) => {
        window.addEventListener("online", () => resolve(), { once: true });
      });
    }
  }
  return import("./GaryCompanion").catch(() => ({
    default: ({ mode, fallback }: CompanionProps) =>
      mode === "viewer" ? (
        <p role="status">Gary couldn’t load. Reconnect and reload to try again.</p>
      ) : (
        fallback
      ),
  }));
});

function TableLoading() {
  return navigator.onLine ? "Loading…" : "Waiting for connection";
}

function ViewerLoading() {
  return (
    <p role="status">
      {navigator.onLine ? "Loading Gary…" : "Connect to the internet once to load Gary."}
    </p>
  );
}

const desktop = "(min-width: 64rem)";
function watchWidth(listener: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

type AvatarProps = {
  sheet: Sheet;
  bloodiedAt: number;
} & (
  | { table?: false; portraitHost?: HTMLElement | null; history: Undoable<Sheet> }
  | { table: true; animated: boolean; painting: ReactNode; cue?: Cue | null }
);

// Keep the trigger mounted across the first import so the drawer can return
// focus to it. Off controls the sheet only, never the on-demand viewer.
export function GaryAvatar(props: AvatarProps) {
  const { sheet, bloodiedAt } = props;
  const [open, setOpen] = useState(false);
  const wide = useSyncExternalStore(watchWidth, () => window.matchMedia(desktop).matches);
  const preference = usePortraitMode();
  const mode = props.table ? (props.animated ? "table" : "off") : preference;
  const label = stanceLabel(sheet, bloodiedAt);
  const fallback = props.table ? (
    props.painting
  ) : (
    <img
      src={meta.portrait}
      alt=""
      width={64}
      height={64}
      className="size-9 rounded-full border border-gold/80 object-cover ring-1 ring-gold/30 ring-offset-2 ring-offset-void @min-[252px]:size-10 lg:size-16 lg:ring-gold/40"
    />
  );
  const loading = props.table ? (
    <>
      {fallback}
      <span
        role="status"
        className="absolute inset-x-0 bottom-0 bg-void/90 px-1 py-2 text-xs text-ink"
      >
        <TableLoading />
      </span>
    </>
  ) : (
    fallback
  );
  const button = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`View Gary’s full body · ${label}`}
      title="View Gary and try reactions"
      className={
        props.table
          ? "gary-table"
          : mode === "off"
            ? "gary-still"
            : mode === "portrait"
              ? "gary-face"
              : "gary-full"
      }
      onClick={() => setOpen(true)}
    >
      {mode === "off" ? (
        fallback
      ) : (
        <Suspense fallback={loading}>
          <GaryCompanion
            mode={mode}
            large={props.table && wide}
            sheet={sheet}
            bloodiedAt={bloodiedAt}
            history={props.table ? undefined : props.history}
            tableCue={props.table ? props.cue : null}
            fallback={fallback}
          />
        </Suspense>
      )}
    </button>
  );
  return (
    <>
      {!props.table && !wide && props.portraitHost
        ? createPortal(button, props.portraitHost)
        : button}
      <Drawer open={open} onClose={() => setOpen(false)} title="Gary Grapplesauce">
        <Suspense fallback={<ViewerLoading />}>
          <GaryCompanion mode="viewer" sheet={sheet} bloodiedAt={bloodiedAt} />
        </Suspense>
      </Drawer>
    </>
  );
}
