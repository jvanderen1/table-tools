import { createContext } from "react";

export type OfflineState = "preparing" | "ready" | "unavailable";
export const OfflineContext = createContext<OfflineState>("unavailable");

function buildAssets(): string[] {
  const map = document.querySelector('script[type="importmap"]')?.textContent;
  if (!map) return [];
  return Object.values(JSON.parse(map).imports);
}

const diceModule = /\/(?:DiceBox|three)-[^/]+\.js$/;

/** Warm the service worker cache without parsing or executing the renderer. */
export function cacheDice() {
  const controller = navigator.serviceWorker?.controller;
  if (!controller || !navigator.onLine) return;
  const urlsToCache = buildAssets().filter((url) => diceModule.test(url));
  if (urlsToCache.length)
    controller.postMessage({ type: "CACHE_URLS", payload: { urlsToCache } });
}

export async function diceCached() {
  if (!navigator.serviceWorker?.controller || !globalThis.caches) return false;
  const assets = buildAssets().filter((url) => diceModule.test(url));
  if (!assets.length) return false;
  const entries = await Promise.all(
    assets.map((url) =>
      caches.match(url, { cacheName: "animated-dice", ignoreVary: true }),
    ),
  );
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
