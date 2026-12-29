import { useEffect, useState } from "react";
import { Cloud, CloudCheck, CloudOff, CloudAlert, RefreshCw, LogOut } from "lucide-react";
import { cx } from "./lib/cx";
import {
  useSyncStatus,
  signIn,
  disconnect,
  retrySync,
  prepareSync,
  chooseVersion,
  syncAvailable,
} from "./lib/sync";
import { compare } from "./lib/sync/compare";
import { labels } from "./lib/sync/sections";
import type { Choices, Conflict } from "./lib/sync/session";
import { Button, Eyebrow, Text } from "./ui";

const names = {
  local: "Device only",
  ready: "Device only",
  loading: "Connecting",
  "signing-in": "Signing in",
  syncing: "Syncing",
  synced: "Synced",
  offline: "Offline",
  conflict: "Conflict",
  error: "Sync paused",
};

function SyncIndicator({
  status,
  compact = false,
}: {
  status: keyof typeof names;
  compact?: boolean;
}) {
  const signedOut = status === "local" || status === "ready";
  const attention = status === "error" || status === "conflict";
  const Icon = signedOut
    ? Cloud
    : attention
      ? CloudAlert
      : status === "offline"
        ? CloudOff
        : status === "synced"
          ? CloudCheck
          : RefreshCw;
  return (
    <span
      title={signedOut ? "Sign in" : names[status]}
      className={cx(
        "inline-flex items-center font-medium",
        compact ? "flex-col gap-0.5 text-[0.6875rem]" : "justify-center gap-1.5 text-sm",
        attention
          ? "text-crimson-soft"
          : status === "synced"
            ? "text-verdant"
            : "text-gold-soft",
      )}
    >
      <Icon
        className={cx("size-4", status === "syncing" && "animate-spin")}
        aria-hidden
      />
      <span>{signedOut ? "Sign in" : compact ? "Sync" : names[status]}</span>
    </span>
  );
}

/** Open the sync drawer first so Google sign-in still starts from a direct user gesture. */
export function SyncButton({
  compact = false,
  onOpen,
}: {
  compact?: boolean;
  onOpen: () => void;
}) {
  const { status } = useSyncStatus();
  if (!syncAvailable) return null;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={
        status === "ready" || status === "local"
          ? "Sign in"
          : "Device sync, " + names[status]
      }
      onClick={onOpen}
      className={cx(
        "inline-flex h-11 shrink-0 items-center justify-center rounded-lg hover:bg-raised",
        compact ? "w-11" : "min-w-24 px-2",
      )}
    >
      <SyncIndicator status={status} compact={compact} />
    </button>
  );
}

function ResolveConflict({ conflict }: { conflict: Conflict }) {
  const [review, setReview] = useState<{ conflict: Conflict; choices: Choices }>();
  const choices = review?.conflict === conflict ? review.choices : {};
  return (
    <div className="flex flex-col gap-3">
      <p role="alert" className="text-sm">
        Both copies changed. Choose which version of each section to keep on both devices.
        Before applying your choices, the app saves both originals in History → Saves.
      </p>
      {conflict.keys.map((key) => {
        const rows = compare(key, conflict.local[key], conflict.remote.data[key]);
        return (
          <fieldset key={key} className="min-w-0 rounded-lg bg-well px-3 pb-3 text-sm">
            <legend className="pt-3 font-semibold">{labels[key]}</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 text-muted">
              <span>This device</span>
              <span>Cloud</span>
            </div>
            <div className="max-h-52 overflow-y-auto overscroll-contain">
              {rows.map(({ label, local, cloud }, i) => (
                <div
                  key={i}
                  className="border-t border-line py-1.5 [overflow-wrap:anywhere]"
                >
                  <p className="font-semibold text-gold-soft">{label}</p>
                  <div className="grid grid-cols-2 gap-2 whitespace-pre-wrap">
                    <span>{local}</span>
                    <span>{cloud}</span>
                  </div>
                </div>
              ))}
              {rows.length === 0 && (
                <p className="py-2 text-muted">The saved order or details differ.</p>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["local", "cloud"] as const).map((side) => (
                <Button
                  key={side}
                  size="sm"
                  aria-pressed={choices[key] === side}
                  variant={choices[key] === side ? "primary" : "secondary"}
                  onClick={() =>
                    setReview({ conflict, choices: { ...choices, [key]: side } })
                  }
                >
                  {side === "local" ? "Keep device" : "Keep cloud"}
                </Button>
              ))}
            </div>
          </fieldset>
        );
      })}
      <Button
        disabled={!conflict.keys.every((key) => choices[key])}
        onClick={() => chooseVersion(conflict, choices)}
      >
        Sync selected versions
      </Button>
    </div>
  );
}

export function SyncSettings() {
  const state = useSyncStatus();
  useEffect(() => {
    void prepareSync();
  }, []);
  if (!syncAvailable)
    return (
      <section
        aria-label="Device sync"
        className="flex flex-col gap-2 border-b border-line pb-4"
      >
        <Eyebrow icon={CloudOff}>Device only</Eyebrow>
        <Text tone="secondary">
          Google sign-in isn't configured for this version. Your data stays on this
          device. Use Backup to move a save.
        </Text>
      </section>
    );
  return (
    <section aria-label="Device sync" className="flex flex-col gap-3">
      <div role="status" className="empty:hidden">
        {state.status !== "local" && state.status !== "ready" && (
          <SyncIndicator status={state.status} />
        )}
      </div>
      {state.email || state.status === "offline" ? (
        <p className="truncate text-sm text-muted">{state.email}</p>
      ) : (
        <Text tone="secondary">
          Sign in on both devices to sync Gary’s sheet, gear, biography, custom moves and
          rolls, plus shared favorites. A new device loads your cloud save. If both copies
          changed the same section, you can review the differences before syncing.
        </Text>
      )}
      {state.status === "conflict" && <ResolveConflict conflict={state.conflict} />}
      {state.status === "offline" && (
        <Text tone="secondary">Changes stay on this device until you reconnect.</Text>
      )}
      {state.status === "error" && (
        <p className="text-sm text-crimson-soft" role="alert">
          {state.message}
        </p>
      )}
      {(state.status === "error" || (!state.email && state.status === "offline")) && (
        <Button onClick={retrySync}>Try again</Button>
      )}
      {state.email ? (
        <Button
          size="sm"
          variant="secondary"
          icon={LogOut}
          onClick={() => void disconnect()}
        >
          Sign out and keep local data
        </Button>
      ) : (
        state.status !== "error" &&
        state.status !== "offline" && (
          <Button
            icon={Cloud}
            variant="secondary"
            disabled={state.status !== "ready"}
            onClick={() => void signIn()}
          >
            {state.status === "ready" ? "Sign in with Google" : names[state.status]}
          </Button>
        )
      )}
      <Text tone="tertiary">
        This device keeps its own tabs, preferences, undo history and API keys.
      </Text>
    </section>
  );
}
