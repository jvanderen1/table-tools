/** Stay inside the failed page so the active turn and dice remain accessible. */
export function PageUnavailable() {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-well p-3 text-sm"
    >
      <span>Couldn’t load this page. Check your connection before reloading.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-11 px-3 font-semibold text-gold"
      >
        Reload
      </button>
    </div>
  );
}
