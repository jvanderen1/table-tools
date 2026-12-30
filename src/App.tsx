import {
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePresence } from "./ui/usePresence";
import {
  Cloud,
  DatabaseBackup,
  CircleCheck,
  LoaderCircle,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { character } from "./gary/meta";
import { Display, resolvePage, screens, tabFor } from "./gary/pages";
import { lazyPage, onIntent } from "./lib/pages";
import { OfflineContext } from "./lib/offline";
import { SyncButton } from "./SyncButton";
import { resumeSync } from "./lib/sync";
import {
  hasRetryableSaves,
  loadStore,
  saveFailed,
  subscribeSaves,
  retrySaves,
  watchWindows,
} from "./lib/kv";
import { Button, Drawer, TableDisplayLink, Stack } from "./ui";

const GarySheet = lazyPage(() => import("./gary/Tool").then((m) => m.GarySheet));
const SyncSettings = lazyPage(() => import("./SyncSettings").then((m) => m.SyncSettings));
const SettingsPanel = lazyPage(() =>
  import("./SettingsDrawer").then((m) => m.SettingsPanel),
);
const BackupPanel = lazyPage(() => import("./BackupDrawer").then((m) => m.BackupPanel));

function OfflineStatus({ detail = false }: { detail?: boolean }) {
  const status = useContext(OfflineContext);
  const ready = status === "ready";
  const note = ready
    ? "You can reopen your sheet and roll dice without a connection. Sync needs internet."
    : status === "preparing"
      ? "Keep Gary’s sheet open while it downloads for offline play."
      : "Reconnect and reload to prepare this device for offline play.";
  return (
    <div
      role="status"
      aria-label="Offline play"
      title={note}
      className="text-sm text-muted"
    >
      <span className="flex items-center gap-1.5 font-medium">
        {ready ? (
          <CircleCheck className="size-4 text-verdant" aria-hidden />
        ) : status === "preparing" ? (
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
        ) : (
          <TriangleAlert className="size-4 text-gold" aria-hidden />
        )}
        {ready
          ? "Ready offline"
          : status === "preparing"
            ? "Preparing offline play"
            : "Offline play unavailable"}
      </span>
      {detail && <p className="mt-1 leading-5">{note}</p>}
    </div>
  );
}

function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading Gary Grapplesauce"
      className="mx-auto w-full max-w-5xl space-y-3 px-3 py-4 motion-safe:animate-pulse"
    >
      <div aria-hidden className="mx-auto h-9 w-44 rounded-lg bg-raised lg:mx-0" />
      <div aria-hidden className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <div className="h-28 rounded-xl bg-surface lg:h-96" />
        <div className="space-y-3">
          <div className="h-12 rounded-xl bg-raised" />
          <div className="h-56 rounded-xl bg-surface" />
        </div>
      </div>
    </div>
  );
}

function SaveBanner({ onBackup }: { onBackup: () => void }) {
  const failed = useSyncExternalStore(subscribeSaves, saveFailed, () => false);
  const retryable = useSyncExternalStore(subscribeSaves, hasRetryableSaves, () => false);
  const ref = useRef<HTMLDivElement>(null);
  const present = usePresence(failed, ref);
  if (!present) return null;
  return (
    <div
      ref={ref}
      inert={!failed}
      data-closing={!failed || undefined}
      role="alert"
      className="floating-notice fixed inset-x-3 top-3 z-[70] flex items-center gap-3 rounded-xl border border-crimson/60 bg-surface px-3.5 py-2.5 shadow-[0_16px_36px_-10px_rgba(0,0,0,0.9)] sm:left-auto sm:w-[28rem]"
    >
      <TriangleAlert className="size-4 shrink-0 text-crimson-soft" aria-hidden />
      <p className="m-0 min-w-0 flex-1 text-sm leading-5 text-ink">
        Couldn't save the sheet. Back up before you close this page.
      </p>
      {retryable && (
        <Button size="sm" variant="secondary" onClick={retrySaves}>
          Retry
        </Button>
      )}
      <Button
        size="sm"
        variant="secondary"
        {...onIntent(BackupPanel.preload)}
        onClick={onBackup}
      >
        Back up
      </Button>
    </div>
  );
}

export default function App() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const page = resolvePage(pathname, ready);
  const [portraitHost, setPortraitHost] = useState<HTMLSpanElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    let active = true;
    const stop = watchWindows(() => setConflict(true));
    void loadStore().then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
      stop();
    };
  }, []);
  useEffect(() => {
    if (ready) resumeSync();
  }, [ready]);
  useEffect(() => {
    // Fetch the sheet while storage opens. Direct display links skip it entirely.
    if (page === "display") Display.preload();
    else {
      GarySheet.preload();
      if (page) screens[tabFor[page]].preload();
    }
  }, [page]);
  useEffect(() => {
    if (ready && page && pathname !== `/${page}`)
      void navigate({ pathname: `/${page}`, search, hash }, { replace: true });
  }, [ready, page, pathname, search, hash, navigate]);
  if (!ready || !page) return <Loading />;
  if (page === "display") {
    return (
      <Suspense fallback={<Loading />}>
        <Display />
      </Suspense>
    );
  }
  return (
    <div className="mx-auto max-w-5xl px-3 pb-6 sm:px-4 lg:pt-5 lg:[@media(max-height:38rem)]:pt-2">
      <SaveBanner onBackup={() => setBackupOpen(true)} />
      {conflict && (
        <div
          role="alert"
          className="floating-notice fixed inset-x-3 top-3 z-[65] flex items-center gap-3 rounded-xl bg-surface p-3 text-sm shadow-lg sm:left-auto sm:max-w-sm"
        >
          Another window saved first. Review the latest values and retry your change.
          <Button size="sm" variant="secondary" onClick={() => setConflict(false)}>
            Dismiss
          </Button>
        </div>
      )}
      <header className="mb-2 grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 lg:hidden">
        <div className="@container flex min-w-0 items-center gap-2 pl-1">
          <span ref={setPortraitHost} className="contents has-[button]:[&>img]:hidden!">
            <img
              src={character.portrait}
              alt=""
              width={40}
              height={40}
              className="size-9 shrink-0 rounded-full border border-gold/80 object-cover ring-1 ring-gold/30 ring-offset-2 ring-offset-void @min-[252px]:size-10"
            />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="wrap-anywhere text-[clamp(0.875rem,7cqw,1.25rem)] leading-tight font-semibold tracking-tight text-gold-soft @max-[14rem]:text-[clamp(0.75rem,7.5cqw,0.875rem)]">
              {character.name}
            </h1>
            <div className="mt-0.5 truncate text-xs leading-tight text-muted @max-[14rem]:hidden">
              {character.subtitle}
            </div>
          </div>
        </div>
        <div className="flex items-center">
          <SyncButton
            onPrepare={SyncSettings.preload}
            compact
            onOpen={() => setSyncOpen(true)}
          />
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label="Settings and backup"
            className="grid h-11 w-[44px] place-items-center rounded-lg text-ink hover:bg-raised"
            onClick={() => setMenuOpen(true)}
          >
            <SlidersHorizontal className="size-5" aria-hidden />
          </button>
        </div>
      </header>
      <Drawer
        open={menuOpen}
        title="Settings and backup"
        onClose={() => setMenuOpen(false)}
      >
        <Stack>
          <OfflineStatus detail />
          <Button
            icon={SlidersHorizontal}
            {...onIntent(SettingsPanel.preload)}
            onClick={() => {
              setMenuOpen(false);
              setSettingsOpen(true);
            }}
          >
            Settings
          </Button>
          <Button
            icon={DatabaseBackup}
            {...onIntent(BackupPanel.preload)}
            onClick={() => {
              setMenuOpen(false);
              setBackupOpen(true);
            }}
          >
            Backup
          </Button>
        </Stack>
      </Drawer>
      <header className="mb-5 hidden lg:flex items-center justify-between gap-3 border-b border-line/70 pb-3 [@media(max-height:38rem)]:mb-2 [@media(max-height:38rem)]:pb-2">
        <OfflineStatus />
        <div className="flex items-center gap-3">
          <TableDisplayLink onPrepare={Display.preload} />
          <SyncButton onPrepare={SyncSettings.preload} onOpen={() => setSyncOpen(true)} />
          <Button
            size="sm"
            variant="secondary"
            icon={SlidersHorizontal}
            {...onIntent(SettingsPanel.preload)}
            onClick={() => setSettingsOpen(true)}
          >
            Settings
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={DatabaseBackup}
            {...onIntent(BackupPanel.preload)}
            onClick={() => setBackupOpen(true)}
          >
            Backup
          </Button>
        </div>
      </header>
      <Drawer
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        title="Backup & restore"
        icon={DatabaseBackup}
      >
        <Suspense fallback={<span role="status">Opening backup…</span>}>
          <BackupPanel />
        </Suspense>
      </Drawer>
      <Drawer
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        title="Device sync"
        icon={Cloud}
      >
        <Suspense fallback={<span role="status">Opening device sync…</span>}>
          <SyncSettings />
        </Suspense>
      </Drawer>
      <Drawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Settings"
        icon={SlidersHorizontal}
      >
        <Stack gap={16}>
          <OfflineStatus detail />
          <Suspense fallback={<span role="status">Opening settings…</span>}>
            <SettingsPanel />
          </Suspense>
        </Stack>
      </Drawer>
      <Suspense fallback={<Loading />}>
        <GarySheet page={page} portraitHost={portraitHost} />
      </Suspense>
    </div>
  );
}
