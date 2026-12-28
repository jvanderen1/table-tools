import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePresence } from "./ui/usePresence";
import {
  ArrowLeft,
  Cloud,
  DatabaseBackup,
  Dices,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { Link, Navigate, Route, Routes, useParams, useMatch } from "react-router-dom";
import { BackupDrawer } from "./BackupDrawer";
import { SettingsDrawer } from "./SettingsDrawer";
import { SyncButton, SyncSettings } from "./SyncSettings";
import { resumeSync } from "./lib/sync";
import { UpdatePrompt } from "./UpdatePrompt";
import { loadStore, saveFailed, subscribeSaves } from "./lib/kv";
import { getTool, preloadTool, tools } from "./tools/registry";
import { BackLink, Button, Drawer, TableDisplayLink, Stack, Text, ToolCard } from "./ui";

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

function ToolPage() {
  const { toolId } = useParams();
  const tool = toolId ? getTool(toolId) : undefined;
  if (!tool) {
    return <Navigate to="/" replace />;
  }
  const { Component, meta } = tool;
  return (
    <Stack gap={16}>
      <div className="hidden items-center justify-between lg:flex">
        <BackLink to="/">All tools</BackLink>
        {meta.hasDisplay && (
          <TableDisplayLink
            toolId={meta.id}
            onPrepare={() => tool.preloadPage?.("display")}
          />
        )}
      </div>
      <Suspense fallback={null}>
        <Component key={meta.id} />
      </Suspense>
    </Stack>
  );
}

function SaveBanner({ onBackup }: { onBackup: () => void }) {
  const failed = useSyncExternalStore(subscribeSaves, saveFailed, () => false);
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
      <Button size="sm" variant="secondary" onClick={onBackup}>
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    void loadStore().finally(() => setReady(true));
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
  if (!ready) return null;
  if (tool && path === "display") {
    const Component = tool.Component;
    return (
      <Suspense fallback={null}>
        <Routes>
          <Route path="/tools/:toolId/*" element={<Component />} />
        </Routes>
      </Suspense>
    );
  }
  return (
    <div className="mx-auto max-w-5xl px-3 pb-6 sm:px-4 lg:pt-5">
      <SaveBanner onBackup={() => setBackupOpen(true)} />
      <header className="mb-2 grid h-12 grid-cols-[44px_minmax(0,1fr)_auto] items-center lg:hidden">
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
              <img
                src={meta.portrait}
                alt=""
                width={40}
                height={40}
                className="hidden size-9 shrink-0 rounded-full border border-gold/80 object-cover ring-1 ring-gold/30 ring-offset-2 ring-offset-void @min-[216px]:block @min-[252px]:size-10"
              />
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
          <SyncButton compact onOpen={() => setSyncOpen(true)} />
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
          <Button
            icon={SlidersHorizontal}
            onClick={() => {
              setMenuOpen(false);
              setSettingsOpen(true);
            }}
          >
            Settings
          </Button>
          <Button
            icon={DatabaseBackup}
            onClick={() => {
              setMenuOpen(false);
              setBackupOpen(true);
            }}
          >
            Backup
          </Button>
        </Stack>
      </Drawer>
      <header className="mb-5 hidden lg:flex items-center justify-between gap-3 border-b border-line/70 pb-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-ink no-underline hover:no-underline"
        >
          <Dices className="size-5 text-gold" aria-hidden />
          <span className="font-display text-sm font-semibold tracking-[0.18em] uppercase">
            table-tools
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <SyncButton onOpen={() => setSyncOpen(true)} />
          <Button
            size="sm"
            variant="secondary"
            icon={SlidersHorizontal}
            onClick={() => setSettingsOpen(true)}
          >
            Settings
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={DatabaseBackup}
            onClick={() => setBackupOpen(true)}
          >
            Backup
          </Button>
        </div>
      </header>
      <BackupDrawer open={backupOpen} onClose={() => setBackupOpen(false)} />
      <Drawer
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        title="Device sync"
        icon={Cloud}
      >
        <SyncSettings />
      </Drawer>
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <UpdatePrompt />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/tools/:toolId/*" element={<ToolPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
