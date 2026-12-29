import { useEffect, useRef, useState } from "react";
import { usePresence } from "./ui/usePresence";
import { withSyncPaused, syncAvailable } from "./lib/sync";
import {
  hasRecovery,
  previewBackup,
  previewRecovery,
  restoreBackup,
  type Review,
} from "./lib/restore";
import {
  ClipboardCopy,
  ClipboardPaste,
  Download,
  FileUp,
  ShieldCheck,
  ShieldQuestion,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  backupFileName,
  createBackup,
  isStoragePersisted,
  lastBackupAt,
  markBackedUp,
  requestPersistentStorage,
  savedKeys,
} from "./lib/backup";
import { Button, Callout, Divider, Stack, Text } from "./ui";

type Notice = { tone: "info" | "warning"; title: string; detail: string };

function RestoreReview({ review, back }: { review: Review; back: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  async function apply() {
    setBusy(true);
    try {
      await withSyncPaused(() => restoreBackup(review, selected));
      window.location.reload();
    } catch (cause) {
      setBusy(false);
      setError(
        cause instanceof Error && !(cause instanceof DOMException)
          ? cause.message
          : "Storage couldn’t finish the restore. Nothing changed. Check available space and try again.",
      );
    }
  }
  return (
    <Stack gap={12}>
      <div>
        <h3
          ref={heading}
          tabIndex={-1}
          className="font-display font-semibold text-gold-soft outline-none"
        >
          {review.recovery ? "Before the last restore" : "Review backup"}
        </h3>
        <Text tone="secondary">{new Date(review.exportedAt).toLocaleString()}</Text>
      </div>
      {review.options.length ? (
        <>
          <Text>Choose what to replace. Everything else stays on this device.</Text>
          {review.options.map(({ id, label, rows, detail, changes }) => {
            const checked = selected.includes(id);
            return (
              <section
                key={id}
                className="rounded-xl border border-line bg-well/50 px-3 pb-2"
              >
                <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
                  <input
                    className="size-4 shrink-0 accent-gold"
                    type="checkbox"
                    disabled={busy}
                    checked={checked}
                    onChange={() =>
                      setSelected(
                        checked ? selected.filter((k) => k !== id) : [...selected, id],
                      )
                    }
                  />
                  {label}
                </label>
                {rows.length ? (
                  <div className="max-h-44 overflow-y-auto text-sm [overflow-wrap:anywhere]">
                    <div className="sticky top-0 grid grid-cols-2 gap-3 bg-well py-1 text-xs text-muted">
                      <span>Now</span>
                      <span>{review.recovery ? "Recovery copy" : "Backup"}</span>
                    </div>
                    {rows.map(({ label, local, cloud }, i) => (
                      <div key={i} className="pt-1">
                        <div className="text-xs text-gold-soft">{label}</div>
                        <div className="grid grid-cols-2 gap-3">
                          <span>{local}</span>
                          <span>{cloud}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  !detail && (
                    <Text tone="secondary">
                      {id === "settings"
                        ? changes
                            .filter((c) => c.expected !== c.value)
                            .map((c) => c.key.split(":").at(-1)?.replaceAll("-", " "))
                            .join(" · ")
                        : "Saved details differ."}
                    </Text>
                  )
                )}
                {detail && <Text tone="secondary">{detail}</Text>}
              </section>
            );
          })}
          <Text tone="secondary">
            Backup will keep one recovery copy on this device before reloading.
            {syncAvailable && " Sync pauses until you sign in again."}
          </Text>
        </>
      ) : (
        <Text>All sections in this copy match your save.</Text>
      )}
      {error && (
        <p role="alert" className="text-sm text-gold-soft">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={busy} onClick={back}>
          Back
        </Button>
        <Button
          variant="primary"
          disabled={busy || !selected.length || !!error}
          onClick={() => void apply()}
        >
          {busy ? "Restoring…" : "Restore selected"}
        </Button>
      </div>
    </Stack>
  );
}

export function BackupPanel() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [lastBackup, setLastBackup] = useState(lastBackupAt);
  const [pasted, setPasted] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const message = usePresence(notice, noticeRef);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void isStoragePersisted().then(setPersisted);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function protect() {
    const ok = await requestPersistentStorage();
    setPersisted(ok);
    if (!ok) {
      setNotice({
        tone: "warning",
        title: "The browser said no",
        detail:
          "Safari and Chrome only grant this to installed or frequently used apps. Opening the app from your Home Screen covers it; keep a backup file either way.",
      });
    }
  }

  function backedUp() {
    markBackedUp();
    setLastBackup(lastBackupAt());
  }

  async function saveFile() {
    const text = createBackup();
    const name = backupFileName();
    const file = new File([text], name, { type: "application/json" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        backedUp();
        return;
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    backedUp();
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(createBackup());
      backedUp();
      setNotice({
        tone: "info",
        title: "Backup copied",
        detail: "Paste it into Notes or a message to yourself.",
      });
    } catch {
      setNotice({
        tone: "warning",
        title: "Couldn’t copy",
        detail: "The browser blocked the clipboard. Use Save backup file instead.",
      });
    }
  }

  const [review, setReview] = useState<Review>();
  async function restore(input?: string | File) {
    try {
      const preview =
        input === undefined
          ? previewRecovery()
          : previewBackup(typeof input === "string" ? input : await input.text());
      setNotice(null);
      setReview(preview);
    } catch (err) {
      setNotice({
        tone: "warning",
        title: "Can’t restore this copy",
        detail: (err as Error).message,
      });
    }
  }

  if (review) return <RestoreReview review={review} back={() => setReview(undefined)} />;
  const count = savedKeys().length;

  return (
    <Stack gap={16}>
      <Text tone="secondary">
        A backup saves this browser’s copy of your sheets, settings and undo history. Keep
        a file somewhere safe so you can recover an earlier save.
      </Text>

      <div className="flex items-start gap-3 rounded-xl border border-line bg-well/60 px-3.5 py-3">
        {persisted ? (
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-verdant" aria-hidden />
        ) : (
          <ShieldQuestion className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            {persisted
              ? "Storage is protected"
              : persisted === false
                ? "Storage isn’t protected yet"
                : "Storage protection unknown"}
          </div>
          <Text tone="tertiary">
            {persisted
              ? "The browser promised not to clear it on its own."
              : "The browser may clear it if space runs low or the app goes unused."}
          </Text>
          <Button
            size="sm"
            variant="secondary"
            icon={ShieldCheck}
            className="mt-2"
            disabled={persisted === true}
            onClick={protect}
          >
            {persisted ? "Protected" : "Protect storage"}
          </Button>
        </div>
      </div>

      <Stack gap={8}>
        <Text tone="tertiary">
          {count} saved {count === 1 ? "item" : "items"} ·{" "}
          {lastBackup ? `last backup ${lastBackup.toLocaleString()}` : "never backed up"}
        </Text>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="primary" icon={Download} onClick={saveFile}>
            Save backup file
          </Button>
          <Button variant="secondary" icon={ClipboardCopy} onClick={copyText}>
            Copy as text
          </Button>
        </div>
      </Stack>

      {message && (
        <div
          ref={noticeRef}
          inert={!notice}
          data-closing={!notice || undefined}
          className="floating-notice absolute inset-x-3 bottom-3 z-10"
          role="status"
        >
          <Callout
            tone={message.tone}
            title={message.title}
            icon={message.tone === "warning" ? TriangleAlert : ClipboardCopy}
            className="bg-surface pr-10 shadow-2xl"
          >
            {message.detail}
          </Callout>
          <button
            type="button"
            aria-label="Dismiss"
            className="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-md text-muted hover:text-ink"
            onClick={() => setNotice(null)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      <Divider />

      <Stack gap={8}>
        <div className="font-display text-sm font-semibold tracking-[0.08em] text-gold-soft">
          Restore
        </div>
        <Text tone="tertiary">
          Review the differences before choosing sections to restore.
          {syncAvailable && " Sync pauses until you sign in again."}
        </Text>
        {hasRecovery() && (
          <Button variant="secondary" onClick={() => void restore()}>
            Review recovery copy
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void restore(file);
            e.target.value = "";
          }}
        />
        <Button
          variant="secondary"
          icon={FileUp}
          onClick={() => fileRef.current?.click()}
        >
          Restore from file
        </Button>
        <textarea
          className="min-h-24 w-full rounded-lg border border-line bg-well px-3 py-2 font-mono text-xs text-ink outline-none focus:border-gold/70"
          placeholder="…or paste backup text here"
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
        />
        <Button
          variant="secondary"
          icon={ClipboardPaste}
          disabled={pasted.trim() === ""}
          onClick={() => void restore(pasted)}
        >
          Restore pasted text
        </Button>
      </Stack>
    </Stack>
  );
}
