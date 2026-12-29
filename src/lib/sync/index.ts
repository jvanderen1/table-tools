import { useSyncExternalStore } from "react";
import { onReplacement, storeGet, storeRemove, storeSet } from "../kv";
import type { Progress, Conflict, Choices, startSession } from "./session";
import type { firebaseClient } from "./firebase";
import { ENABLED } from "./sections";
import type { JournalStatus } from "./journalSync";

const config = import.meta.env["VITE_FIREBASE_CONFIG"] as string | undefined;

type Client = ReturnType<typeof firebaseClient>;
type State = (Progress | { status: "local" | "loading" | "ready" | "signing-in" }) & {
  email?: string;
  confirmedAt?: number;
};

let state: State = { status: "local" };
const subscribers = new Set<() => void>();
function publish(next: State) {
  state = next;
  for (const notify of subscribers) notify();
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
}
export function useSyncStatus() {
  return useSyncExternalStore(subscribe, () => state);
}

let modules: ReturnType<typeof loadModules> | undefined;
let client: Client | undefined;
let unobserve: (() => void) | undefined;
let session: ReturnType<typeof startSession> | undefined;
let stopJournal: (() => void) | undefined;
let journalStatus: JournalStatus | undefined;
export function useJournalStatus() {
  return useSyncExternalStore(subscribe, () => journalStatus);
}
function endJournal() {
  stopJournal?.();
  stopJournal = undefined;
  journalStatus = undefined;
}
let generation = 0;
const loadModules = async () => {
  const [sdk, local, engine] = await Promise.all([
    import("./firebase"),
    import("./device"),
    import("./session"),
  ]);
  return { ...sdk, ...local, ...engine };
};

export const syncAvailable = !!config;

function stop() {
  generation++;
  window.removeEventListener("online", resumeSync);
  unobserve?.();
  endJournal();
  session?.stop();
  unobserve = undefined;
  session = undefined;
}

function error(message: string) {
  publish({ status: "error", message });
}

/** Load the SDK on opening Settings or resuming an opted-in browser. Never open a
 * popup after a network round trip: mobile browsers require the original click. */
export async function prepareSync() {
  if (!config || state.status === "loading" || session || unobserve) return;
  if (state.status === "ready" && !storeGet(ENABLED)) return;
  const attempt = generation;
  publish({ status: "loading" });
  try {
    modules ??= loadModules();
    const loaded = await modules;
    if (attempt !== generation) return;
    client ??= loaded.firebaseClient(JSON.parse(config));
    if (!storeGet(ENABLED)) {
      publish({ status: "ready" });
      return;
    }
    unobserve = client.observe((user) => {
      if (attempt !== generation) return;
      endJournal();
      session?.stop();
      session = undefined;
      if (!user || !client) {
        stop();
        storeRemove(ENABLED);
        publish({ status: "ready" });
        return;
      }
      const email = user.email ?? "Google account";
      const owner = storeGet(loaded.OWNER_KEY);
      if (owner && owner !== user.uid) {
        publish({
          status: "error",
          email,
          message:
            "This device’s save belongs to another Google account. Sign out and reconnect with that account.",
        });
        return;
      }
      storeSet(loaded.OWNER_KEY, user.uid);
      try {
        // Time of the last server-backed match in this account session. A local
        // edit, cached snapshot or journal upload is not a cloud confirmation.
        let confirmedAt: number | undefined;
        session = loaded.startSession(
          loaded.localDevice(user.uid),
          client.cloud(user),
          (progress) => {
            if (progress.status === "synced") confirmedAt = Date.now();
            publish({ ...progress, email, confirmedAt });
          },
        );
        stopJournal = client.journal?.(user, (status) => {
          if (attempt !== generation) return;
          journalStatus = status;
          for (const notify of subscribers) notify();
        });
      } catch (cause) {
        publish({ ...loaded.syncProblem(cause), email });
      }
    });
  } catch {
    modules = undefined;
    if (attempt !== generation) return;
    if (!navigator.onLine && storeGet(ENABLED)) {
      publish({ status: "offline" });
      window.addEventListener("online", resumeSync, { once: true });
    } else error("Couldn’t load sync. Check your connection and try again.");
  }
}

export function resumeSync() {
  if (storeGet(ENABLED)) void prepareSync();
}

function suspend() {
  stop();
  publish({ status: "local" });
}
onReplacement(ENABLED, suspend);

export async function withSyncPaused(restore: () => Promise<void>) {
  suspend();
  try {
    await restore();
  } catch (error) {
    resumeSync();
    throw error;
  }
}

export async function signIn() {
  if (!client || state.status === "signing-in") return;
  const attempt = generation;
  publish({ status: "signing-in" });
  try {
    await client.login();
    if (attempt !== generation) return;
    storeSet(ENABLED, "1");
    await prepareSync();
  } catch (cause) {
    if (attempt !== generation) return;
    const code = (cause as { code?: string })?.code;
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request")
      publish({ status: "ready" });
    else if (code === "auth/unauthorized-domain")
      error(
        "Google sign-in isn’t enabled for this address. Your save is still on this device.",
      );
    else
      error(
        code === "auth/popup-blocked"
          ? "Allow pop-ups for this site to sign in."
          : "Google sign-in failed. Check your connection and try again.",
      );
  }
}

export function retrySync() {
  stop();
  void prepareSync();
}

export function chooseVersion(conflict: Conflict, choices: Choices) {
  session?.resolve(conflict, choices);
}

export async function disconnect() {
  stop();
  storeRemove(ENABLED);
  publish({ status: "loading" });
  try {
    await client?.logout();
    publish({ status: "ready" });
  } catch {
    error("Sync stopped. Google couldn’t sign out. Try again when online.");
  }
}
