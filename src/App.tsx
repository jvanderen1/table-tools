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
  ArrowLeft,
  Cloud,
  DatabaseBackup,
  CircleCheck,
  Dices,
  LoaderCircle,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useParams,
  useMatch,
  useLocation,
} from "react-router-dom";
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
  storeGet,
  storeSet,
  watchWindows,
} from "./lib/kv";
import type { ToolProps } from "./tools/types";
import { getTool, preloadTool, tools } from "./tools/registry";
import { BackLink, Button, Drawer, TableDisplayLink, Stack, Text, ToolCard } from "./ui";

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
      ? "Keep Table Tools open while the play aids download."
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
      aria-label="Loading Table Tools"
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

function launchTool() {
  if (
    window.location.hash ||
    window.location.search ||
    storeGet("table-tools:resume-last-tool") !== "true"
  )
    return;
  if (
    !window.matchMedia?.("(display-mode: standalone)").matches &&
    !(navigator as Navigator & { standalone?: boolean }).standalone
  )
    return;
  return getTool(storeGet("table-tools:last-tool") ?? "");
}

function Home() {
  return (
    <Stack gap={20} className="animate-fade-in">
      <Stack gap={6}>
        <h1 className="text-3xl font-semibold text-gold-soft">Table Tools</h1>
        <Text tone="secondary">Phone-friendly play aids for the table.</Text>
      </Stack>
      <div className="grid grid-cols-1 gap-3">
        {tools.map((tool) => (
          <ToolCard
            key={tool.meta.id}
            to={`/tools/${tool.meta.id}`}
            onPrepare={() => preloadTool(tool)}
            title={tool.meta.title}
            summary={tool.meta.summary}
            meta={tool.meta.tags.join(" · ")}
          />
        ))}
      </div>
    </Stack>
  );
}

function ToolPage({ portraitHost }: ToolProps) {
  const { toolId } = useParams();
  const tool = toolId ? getTool(toolId) : undefined;
  if (!tool) {
    return <Navigate to="/" replace />;
  }
  const { Component, meta } = tool;
  return (
    <Suspense fallback={<Loading />}>
      <Component key={meta.id} portraitHost={portraitHost} />
    </Suspense>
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
  const match = useMatch("/tools/:toolId/*");
  const tool = getTool(match?.params.toolId ?? "");
  const meta = tool?.meta;
  const path = match?.params["*"] ?? "";
  const [portraitHost, setPortraitHost] = useState<HTMLSpanElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [launch, setLaunch] = useState<{ toolId?: string }>();
  const location = useLocation();
  const ready = !!launch;
  const [conflict, setConflict] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    let active = true;
    const stop = watchWindows(() => setConflict(true));
    void loadStore().then(() => {
      if (!active) return;
      const resume = launchTool();
      if (resume) preloadTool(resume);
      setLaunch({ toolId: resume?.meta.id });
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
    if (!tool) return;
    // The old bare link needs the stored tab. Start its shell while IndexedDB opens.
    if (!ready && !path) tool.Component.preload();
    else preloadTool(tool, path);
  }, [tool, path, ready]);
  useEffect(() => {
    if (ready && tool && path !== "display")
      storeSet("table-tools:last-tool", tool.meta.id);
  }, [ready, tool, path]);
  if (!ready) return <Loading />;
  if (launch.toolId && location.key === "default" && location.pathname === "/")
    return <Navigate replace to={`/tools/${launch.toolId}`} />;
  if (tool?.Display && path === "display") {
    const Component = tool.Display;
    return (
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/tools/:toolId/*" element={<Component />} />
        </Routes>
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
      <header className="mb-2 grid min-h-12 grid-cols-[44px_minmax(0,1fr)_auto] items-center lg:hidden">
        <Link
          to="/"
          aria-label="All tools"
          className="grid size-11 place-items-center text-gold"
        >
          {meta ? (
            <ArrowLeft className="size-5" aria-hidden />
          ) : (
            <Dices className="size-5" aria-hidden />
          )}
        </Link>
        {meta ? (
          <div className="@container flex min-w-0 animate-fade-in items-center justify-center gap-2">
            {meta.portrait && (
              <span
                ref={setPortraitHost}
                className="contents has-[button]:[&>img]:hidden!"
              >
                <img
                  src={meta.portrait}
                  alt=""
                  width={40}
                  height={40}
                  className="hidden size-9 shrink-0 rounded-full border border-gold/80 object-cover ring-1 ring-gold/30 ring-offset-2 ring-offset-void @min-[216px]:block @min-[252px]:size-10"
                />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-[clamp(0.875rem,7cqw,1.25rem)] leading-tight font-semibold tracking-tight text-gold-soft">
                {meta.shortTitle ?? meta.title}
              </h1>
              {meta.subtitle && (
                <div className="mt-0.5 truncate text-xs leading-tight text-muted">
                  {meta.subtitle}
                </div>
              )}
            </div>
          </div>
        ) : (
          <span />
        )}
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
            className="grid size-11 place-items-center rounded-lg text-ink hover:bg-raised"
            onClick={() => setMenuOpen(true)}
          >
            <SlidersHorizontal className="size-5" aria-hidden />
          </button>
        </div>
      </header>
      <Drawer open={menuOpen} title="Table Tools" onClose={() => setMenuOpen(false)}>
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
        {tool ? (
          <BackLink to="/">All tools</BackLink>
        ) : (
          <span className="inline-flex items-center gap-2 font-display text-sm font-semibold tracking-[0.18em] uppercase">
            <Dices className="size-5 text-gold" aria-hidden />
            Table Tools
          </span>
        )}
        <div className="flex items-center gap-3">
          <OfflineStatus />
          {tool?.meta.hasDisplay && (
            <TableDisplayLink
              toolId={tool.meta.id}
              onPrepare={() => tool.preloadPage?.("display")}
            />
          )}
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
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/tools/:toolId/*"
          element={<ToolPage portraitHost={portraitHost} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
