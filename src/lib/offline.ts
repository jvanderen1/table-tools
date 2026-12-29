import { createContext } from "react";

export type OfflineState = "preparing" | "ready" | "unavailable";
export const OfflineContext = createContext<OfflineState>("unavailable");

function buildAssets(): string[] {
  const map = document.querySelector('script[type="importmap"]')?.textContent;
  if (!map) return [];
  return Object.values(JSON.parse(map).imports);
}

const diceModule = /\/(?:DiceBox|three)-[^/]+\.js$/;

function diceAssets() {
  if (!navigator.serviceWorker?.controller || !globalThis.caches) return [];
  return buildAssets().filter((url) => diceModule.test(url));
}

function cachedDiceFile(url: string) {
  return caches.match(url, { cacheName: "animated-dice", ignoreVary: true });
}

/** The page can come online before its worker. Fetch through Workbox so a
 * failed transfer can be retried without importing either module. */
export async function cacheDice(signal: AbortSignal, canPrefetch: () => boolean) {
  await Promise.allSettled(
    diceAssets().map(async (url) => {
      for (const delay of [0, 250, 1000]) {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        if (signal.aborted || !canPrefetch() || (await cachedDiceFile(url))) return;
        try {
          const response = await fetch(url, { signal, priority: "low" });
          if (!response.ok) continue;
          await response.arrayBuffer();
          return;
        } catch {
          if (signal.aborted) return;
        }
      }
    }),
  );
}

export async function diceCached() {
  const assets = diceAssets();
  if (!assets.length) return false;
  const entries = await Promise.all(assets.map(cachedDiceFile));
  return entries.every(Boolean);
}

/** Check the current build, including unopened lazy pages, without reading
 * response bodies. An older installed worker alone doesn't prove readiness. */
export async function offlineReady(scope: string) {
  if (!navigator.serviceWorker?.controller) return false;
  const name = (await caches.keys()).find(
    (key) => key.startsWith("workbox-precache-") && key.endsWith(scope),
  );
  if (!name) return false;
  const requests = await (await caches.open(name)).keys();
  const paths = new Set(requests.map(({ url }) => url.split("?")[0]));
  // Optional viewers and Firebase are cached only on demand.
  const required = buildAssets().filter(
    (url) => !/\/(?:firebase|GaryCompanion)-/.test(url) && !diceModule.test(url),
  );
  return (
    required.length > 0 &&
    ["index.html", ...required].every((url) => paths.has(new URL(url, scope).href))
  );
}
