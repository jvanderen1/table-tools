import {
  checkedEntry,
  entries,
  recentEntries,
  saveEntries,
  watchJournal,
  type JournalEntry,
} from "./journal";

export type JournalCloud = {
  listen(receive: (records: JournalEntry[]) => void, fail: () => void): () => void;
  write(add: JournalEntry[], remove: string[]): Promise<void>;
};
export type JournalStatus = "pending" | "saved" | "error";
export function syncJournal(
  cloud: JournalCloud,
  report: (status: JournalStatus) => void,
) {
  let confirmed: JournalEntry[] | undefined;
  let running = false,
    stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function fail() {
    if (!stopped) report("error");
  }
  function schedule() {
    if (stopped || running) return;
    clearTimeout(timer);
    timer = setTimeout(() => void merge(), 0);
  }
  async function merge() {
    if (!confirmed || running || stopped) return;
    running = true;
    const before = confirmed;
    try {
      const rows = recentEntries([...entries(), ...before].map(checkedEntry));
      const additions = rows.filter((e) => !before.some((r) => r.id === e.id));
      const removed = before
        .filter((e) => !rows.some((r) => r.id === e.id))
        .map((e) => e.id);
      saveEntries(rows);
      if (!additions.length && !removed.length) {
        report("saved");
        return;
      }
      report("pending");
      await cloud.write(additions, removed);
      if (confirmed === before) confirmed = rows;
      running = false;
      schedule();
    } catch {
      fail();
    } finally {
      running = false;
    }
  }
  report("pending");
  const off = cloud.listen((rows) => {
    confirmed = rows;
    schedule();
  }, fail);
  const unwatch = watchJournal(schedule);
  window.addEventListener("online", schedule);
  return () => {
    stopped = true;
    clearTimeout(timer);
    off();
    unwatch();
    window.removeEventListener("online", schedule);
  };
}
