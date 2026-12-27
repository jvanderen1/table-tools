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

export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const { status, email } = useSyncStatus();
  if (!email && status !== "error" && status !== "offline") return null;
  const attention = status === "error" || status === "conflict";
  const Icon = attention
    ? CloudAlert
    : status === "offline"
      ? CloudOff
      : status === "synced"
        ? CloudCheck
        : RefreshCw;
  return (
    <span
      title={names[status]}
      className={cx(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        compact
          ? "absolute right-0 bottom-0.5 rounded-full bg-void p-0.5"
          : "min-w-24 justify-end",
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
      <span className={compact ? "sr-only" : undefined}>{names[status]}</span>
    </span>
  );
}

function ResolveConflict({ conflict }: { conflict: Conflict }) {
  const [review, setReview] = useState<{ conflict: Conflict; choices: Choices }>();
  const choices = review?.conflict === conflict ? review.choices : {};
  return (
    <div className="flex flex-col gap-3">
      <p role="alert" className="text-sm">
        Both copies changed. Choose what to keep for each section. Other changes will
        merge automatically.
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
  if (!syncAvailable) return null;
  return (
    <section
      aria-label="Device sync"
      className="flex flex-col gap-2 border-b border-line pb-4"
    >
      <div className="flex min-h-6 items-center justify-between">
        <Eyebrow icon={Cloud}>Device sync</Eyebrow>
        <span role="status">
          <SyncIndicator />
        </span>
      </div>
      {state.email || state.status === "offline" ? (
        <p className="truncate text-sm text-muted">{state.email}</p>
      ) : (
        <Text tone="secondary">
          Sign in on both devices to sync Gary’s sheet, gear, biography, custom moves and
          rolls. You can keep playing offline.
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
