import { createContext } from "react";

export type OfflineState = "preparing" | "ready" | "unavailable";
export const OfflineContext = createContext<OfflineState>("unavailable");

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
  const map = document.querySelector('script[type="importmap"]')?.textContent;
  if (!map) return false;
  const imports: Record<string, string> = JSON.parse(map).imports;
  // Firebase and the animated viewer are intentionally cached on demand.
  const required = Object.values(imports).filter(
    (url) => !/\/(?:firebase|GaryCompanion)-/.test(url),
  );
  return (
    required.length > 0 &&
    ["index.html", ...required].every((url) => paths.has(new URL(url, scope).href))
  );
}
