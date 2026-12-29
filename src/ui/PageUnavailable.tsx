import { useState } from "react";
import { whenStored, saveFailed } from "../lib/kv";

/** Stay inside the failed page so the active turn and dice remain accessible. */
export function PageUnavailable() {
  const [state, setState] = useState<"idle" | "saving" | "blocked">("idle");
  async function reload() {
    setState("saving");
    await whenStored();
    if (saveFailed()) {
      setState("blocked");
      return;
    }
    window.location.reload();
  }
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-well p-3 text-sm"
    >
      <span>
        {state === "blocked"
          ? "Reload paused. Retry the save or download a backup to protect your changes."
          : "Couldn’t load this page. Check your connection before reloading."}
      </span>
      <button
        type="button"
        disabled={state === "saving"}
        onClick={reload}
        className="min-h-11 px-3 font-semibold text-gold"
      >
        {state === "saving" ? "Saving…" : "Reload"}
      </button>
    </div>
  );
}
