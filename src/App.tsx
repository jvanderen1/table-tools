import { useState } from "react";
import { DatabaseBackup, Dices, SlidersHorizontal } from "lucide-react";
import { Link, Navigate, Route, Routes, useParams } from "react-router-dom";
import { BackupDrawer } from "./BackupDrawer";
import { SettingsDrawer } from "./SettingsDrawer";
import { UpdatePrompt } from "./UpdatePrompt";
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

export default function App() {
  const [backupOpen, setBackupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 pb-28">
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
