import { Cloud, CloudCheck, CloudOff, CloudAlert, RefreshCw } from "lucide-react";
import { cx } from "./lib/cx";
import { useSyncStatus, syncAvailable } from "./lib/sync";
import { onIntent } from "./lib/pages";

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

const compactNames = {
  loading: "Joining",
  "signing-in": "Joining",
  syncing: "Saving",
  synced: "Synced",
  offline: "Offline",
  conflict: "Review",
  error: "Retry",
};

export function SyncIndicator({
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
      <span>
        {signedOut ? "Sign in" : compact ? compactNames[status] : names[status]}
      </span>
    </span>
  );
}

/** Open the sync drawer first so Google sign-in still starts from a direct user gesture. */
export function SyncButton({
  compact = false,
  onOpen,
  onPrepare,
}: {
  compact?: boolean;
  onOpen: () => void;
  onPrepare?: () => void;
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
      {...onIntent(onPrepare)}
      onClick={onOpen}
      className={cx(
        "inline-flex h-11 shrink-0 items-center justify-center rounded-lg hover:bg-raised",
        compact ? "w-9 min-w-[44px] whitespace-nowrap" : "min-w-24 px-2",
      )}
    >
      <SyncIndicator status={status} compact={compact} />
    </button>
  );
}
