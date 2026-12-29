import {
  defaults,
  equal,
  reconcile,
  type Save,
  type Section,
  type Revision,
} from "./data";

export type Conflict = { keys: Section[]; local: Save; remote: Revision };
export type Choices = Partial<Record<Section, "local" | "cloud">>;
export type Progress =
  | { status: "syncing" | "synced" | "offline" }
  | { status: "conflict"; conflict: Conflict }
  | { status: "error"; message: string };
export type Device = {
  settled?(): Promise<void>;
  blocked?(): boolean;
  read(): Save;
  apply(local: Save, merged: Save): void;
  base(): Revision | null;
  remember(next: Revision): void;
  protect?(review: Conflict): Promise<boolean>;
  subscribe(listener: () => void): () => void;
};

export type Cloud = {
  watch(
    receive: (value: Revision | null) => void,
    fail: (error: unknown) => void,
    usingCache: () => void,
  ): () => void;
  commit(expected: number, data: Save): Promise<{ saved: boolean; latest: Revision }>;
};

export function syncProblem(error: unknown): Progress {
  const code = (error as { code?: string })?.code;
  if (code === "unavailable" || code === "deadline-exceeded")
    return { status: "offline" };
  if (code === "permission-denied")
    return {
      status: "error",
      message: "Access denied. Sign out and reconnect with Google.",
    };
  if (code === "resource-exhausted")
    return {
      status: "error",
      message: "The sync quota is full. Changes are still on this device.",
    };
  return {
    status: "error",
    message: "Couldn’t sync this save. Keep a backup and try again.",
  };
}

// Only a confirmed server snapshot may advance the local baseline. IndexedDB is
// also the offline queue: after reload, unsent edits still differ from this base.
export function startSession(
  device: Device,
  cloud: Cloud,
  report: (state: Progress) => void,
) {
  let base = device.base();
  let remote: Revision | undefined;
  let writing = false;
  let stopped = false;
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let online = navigator.onLine;
  let cached = false;
  let review: Conflict | undefined;

  function fail(error: unknown) {
    if (stopped) return;
    const problem = syncProblem(error);
    if (problem.status === "error") {
      // A rejected listener is terminal. Leave the error visible until Retry.
      stopped = true;
      clearTimeout(timer);
    }
    report(problem);
    if (problem.status === "offline" && online) schedule(5000);
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    if (stopped || !online || cached || !remote || writing) return;
    timer = setTimeout(() => void flush(), delay);
  }

  function remember(snapshot: Revision) {
    if (base?.revision === snapshot.revision || !snapshot.revision) return;
    device.remember(snapshot);
    base = snapshot;
  }

  function receive(snapshot: Revision | null) {
    if (stopped) return;
    const latest = snapshot ?? { revision: 0, data: defaults };
    if (remote && latest.revision < remote.revision) return;
    if (base && latest.revision < base.revision) {
      fail(new Error("Cloud revision moved backwards"));
      return;
    }
    remote = latest;
    cached = false;
    schedule(0);
  }

  async function flush(decision?: { conflict: Conflict; choices: Choices }) {
    if (stopped || writing || !online || cached || !remote) return;
    try {
      // A queued save can still lose a race with another tab or fail verification.
      if (device.settled) await device.settled();
      if (stopped || writing || !online || cached || !remote) return;
      if (device.blocked?.()) {
        report({
          status: "error",
          message: "Sync paused until the device can save again.",
        });
        return;
      }
      const local = device.read();
      const { merged, conflicts } = reconcile(base?.data ?? defaults, local, remote.data);
      if (conflicts.length) {
        if (
          !decision ||
          decision.conflict !== review ||
          !conflicts.every((key) => decision.choices[key]) ||
          decision.conflict.remote.revision !== remote.revision ||
          !equal(decision.conflict.local, local)
        ) {
          review = { local, remote, keys: conflicts };
          report({ status: "conflict", conflict: review });
          return;
        }
        if (device.protect) {
          // Do not overwrite either side until the two recovery copies are stored.
          writing = true;
          const saved = await device.protect(decision.conflict);
          writing = false;
          if (stopped) return;
          if (!saved || device.blocked?.()) {
            report({
              status: "error",
              message:
                "Sync paused. Couldn’t save both copies on this device. Neither version was replaced.",
            });
            return;
          }
          if (!online || cached) return;
          if (
            decision.conflict.remote.revision !== remote.revision ||
            !equal(local, device.read())
          ) {
            schedule(0);
            return;
          }
        }
        for (const key of conflicts) {
          if (decision.choices[key] === "cloud") merged[key] = remote.data[key];
        }
      }
      review = undefined;
      applying = true;
      device.apply(local, merged);
      applying = false;
      remember(remote);
      if (remote.revision && equal(merged, remote.data)) {
        report({ status: "synced" });
        return;
      }

      writing = true;
      report({ status: "syncing" });
      const result = await cloud.commit(remote.revision, merged);
      writing = false;
      if (stopped) return;
      // An edit or a newer remote snapshot may have arrived during this write.
      if (result.saved) remember(result.latest);
      if (remote.revision < result.latest.revision) remote = result.latest;
      schedule(0);
    } catch (error) {
      applying = false;
      writing = false;
      fail(error);
    }
  }

  function connection() {
    if (stopped) return;
    online = navigator.onLine;
    report({ status: online && !cached ? "syncing" : "offline" });
    schedule(0);
  }
  const unwatch = cloud.watch(receive, fail, () => {
    // A Wi-Fi connection doesn't guarantee that Firestore can reach the server.
    cached = true;
    if (!stopped) report({ status: "offline" });
  });
  const unsubscribe = device.subscribe(() => {
    if (applying || stopped) return;
    if (!review) report({ status: online && !cached ? "syncing" : "offline" });
    schedule(350);
  });
  window.addEventListener("online", connection);
  window.addEventListener("offline", connection);
  connection();

  return {
    resolve(conflict: Conflict, choices: Choices) {
      void flush({ conflict, choices });
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      unwatch();
      unsubscribe();
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
    },
  };
}
