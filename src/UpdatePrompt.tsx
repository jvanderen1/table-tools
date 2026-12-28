import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RefreshCw, X } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { saveFailed, whenStored } from "./lib/kv";
import { onForeground } from "./lib/foreground";
import { OfflineContext, offlineReady, type OfflineState } from "./lib/offline";
import { Button } from "./ui";
import { usePresence } from "./ui/usePresence";

/** While the table is open. Coming back to the app checks immediately. */
const CHECK_EVERY_MS = 5 * 60 * 1000;

/**
 * Keeps the installed app current without a radio wakeup every few seconds.
 * Checks on launch, whenever the app comes back to the foreground, and every
 * five minutes while it stays open. The timer stops when the app is in the
 * background. If nothing has been tapped yet it reloads straight away;
 * otherwise it asks first.
 */
export function UpdatePrompt({ children }: { children?: ReactNode }) {
  const touched = useRef(false);
  const [worker, setWorker] = useState<ServiceWorkerRegistration>();
  const [offline, setOffline] = useState<OfflineState>(
    navigator.serviceWorker && import.meta.env.PROD ? "preparing" : "unavailable",
  );

  const {
    needRefresh: [needRefresh, setNeedRefresh],
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) setWorker(registration);
      else setOffline("unavailable");
    },
    onRegisterError() {
      setOffline("unavailable");
    },
    onNeedRefresh() {
      if (!touched.current) void applyUpdate();
    },
    onNeedReload() {
      // applyUpdate owns the reload. A controller change must not bypass the save queue.
    },
  });

  useEffect(() => {
    if (!worker) return;
    let timer = 0;
    let checking = false;
    let probe = 0;
    const service = navigator.serviceWorker;
    const verify = async () => {
      const id = ++probe;
      const ready = await offlineReady(worker.scope).catch(() => false);
      if (id === probe) {
        setOffline(
          ready
            ? "ready"
            : worker.installing || worker.active?.state === "activating"
              ? "preparing"
              : "unavailable",
        );
      }
    };
    const check = () => {
      if (document.hidden) return;
      void verify();
      if (!navigator.onLine || checking || worker.installing) return;
      checking = true;
      void worker
        .update()
        .catch(() => {
          // A blocked update doesn't invalidate a working offline copy.
        })
        .finally(() => {
          checking = false;
        });
    };
    const pause = () => {
      if (document.hidden) {
        window.clearInterval(timer);
        timer = 0;
      }
    };
    const start = () => {
      if (document.hidden) return;
      if (!timer) timer = window.setInterval(check, CHECK_EVERY_MS);
      check();
    };
    const installing = worker.installing;
    const stop = onForeground(start);
    document.addEventListener("visibilitychange", pause);
    service?.addEventListener("controllerchange", verify);
    installing?.addEventListener("statechange", verify);
    window.addEventListener("online", check);
    window.addEventListener("offline", verify);
    start();
    return () => {
      ++probe;
      stop();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", pause);
      service?.removeEventListener("controllerchange", verify);
      installing?.removeEventListener("statechange", verify);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", verify);
    };
  }, [worker]);

  async function applyUpdate() {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const waiting = registration?.waiting;
      if (waiting) {
        waiting.postMessage({ type: "SKIP_WAITING" });
        await new Promise<void>((resolve) => {
          const finish = () => {
            waiting.removeEventListener("statechange", onState);
            window.clearTimeout(timer);
            resolve();
          };
          const onState = () => {
            if (waiting.state === "activated") finish();
          };
          if (waiting.state === "activated") {
            resolve();
            return;
          }
          waiting.addEventListener("statechange", onState);
          const timer = window.setTimeout(finish, 1500);
        });
      }
    } catch {
      // Reload anyway so a stuck worker doesn't trap the page.
    }
    await whenStored();
    if (saveFailed()) {
      // Leave the save warning and its backup action available.
      setNeedRefresh(false);
      return;
    }
    window.location.reload();
  }

  useEffect(() => {
    const mark = () => {
      touched.current = true;
    };
    window.addEventListener("pointerdown", mark, { once: true });
    window.addEventListener("keydown", mark, { once: true });
    return () => {
      window.removeEventListener("pointerdown", mark);
      window.removeEventListener("keydown", mark);
    };
  }, []);

  const ref = useRef<HTMLDivElement>(null);
  const present = usePresence(needRefresh, ref);
  return (
    <OfflineContext value={offline}>
      {children}
      {present &&
        createPortal(
          <div
            ref={ref}
            inert={!needRefresh}
            data-closing={!needRefresh || undefined}
            role="status"
            className="floating-notice fixed inset-x-3 top-3 z-[60] flex items-center gap-3 rounded-xl border border-gold/50 bg-surface px-3.5 py-2.5 shadow-[0_16px_36px_-10px_rgba(0,0,0,0.9)] sm:left-auto sm:w-[24rem]"
          >
            <RefreshCw className="size-4 shrink-0 text-gold" aria-hidden />
            <div className="min-w-0 flex-1 text-sm leading-5">
              <div className="text-ink">A new version is ready.</div>
              <div className="text-xs text-faint">Your sheet and notes are kept.</div>
            </div>
            <Button size="sm" variant="primary" onClick={() => void applyUpdate()}>
              Reload
            </Button>
            <button
              type="button"
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-faint hover:text-ink"
              aria-label="Later"
              title="Later"
              onClick={() => setNeedRefresh(false)}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>,
          document.body,
        )}
    </OfflineContext>
  );
}
