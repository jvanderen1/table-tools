import { useEffect, useState, useSyncExternalStore } from "react";
import { DatabaseBackup, Dices, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { Link, Navigate, Route, Routes, useParams } from "react-router-dom";
import { BackupDrawer } from "./BackupDrawer";
import { SettingsDrawer } from "./SettingsDrawer";
import { UpdatePrompt } from "./UpdatePrompt";
import { loadStore, saveFailed, subscribeSaves } from "./lib/kv";
import { getTool, tools } from "./tools/registry";
import { BackLink, Button, Stack, Text, ToolCard } from "./ui";

function Home() {
  return (
    <Stack gap={20}>
      <Stack gap={6}>
        <h1 className="text-3xl font-semibold text-gold-soft">Table Tools</h1>
        <Text tone="secondary">Phone-friendly play aids for the table.</Text>
      </Stack>
      <div className="grid grid-cols-1 gap-3">
        {tools.map(({ meta }) => (
          <ToolCard
            key={meta.id}
            to={`/tools/${meta.id}`}
            title={meta.title}
            summary={meta.summary}
            meta={meta.tags.join(" · ")}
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
      <BackLink to="/">All tools</BackLink>
      <Component key={meta.id} />
    </Stack>
  );
}

function SaveBanner({ onBackup }: { onBackup: () => void }) {
  const failed = useSyncExternalStore(subscribeSaves, saveFailed, () => false);
  if (!failed) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-3 top-3 z-[70] flex animate-pop-in items-center gap-3 rounded-xl border border-crimson/60 bg-surface px-3.5 py-2.5 shadow-[0_16px_36px_-10px_rgba(0,0,0,0.9)] sm:left-auto sm:w-[28rem]"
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
  const [ready, setReady] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    void loadStore().finally(() => setReady(true));
  }, []);
  if (!ready) return null;
  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 pb-28">
      <SaveBanner onBackup={() => setBackupOpen(true)} />
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-line/70 pb-3">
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
          <Text tone="tertiary">
            {tools.length} {tools.length === 1 ? "tool" : "tools"}
          </Text>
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
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <UpdatePrompt />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/tools/:toolId" element={<ToolPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
