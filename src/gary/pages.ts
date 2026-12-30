import { storeGet } from "../lib/kv";
import { lazyPage } from "../lib/pages";
import { prefix } from "../lib/sync/sections";

// Table display can open without downloading the editable sheet.
export const Display = lazyPage(() =>
  import("./screens/TableDisplay").then((m) => m.TableDisplay),
);
export const screens = {
  play: lazyPage(() => import("./screens/Play").then((m) => m.Play)),
  hp: lazyPage(() => import("./screens/Hit").then((m) => m.DamageAdjuster)),
  roll: lazyPage(() => import("./screens/Roll").then((m) => m.RollPanel)),
  status: lazyPage(() => import("./screens/Conds").then((m) => m.ConditionsPanel)),
  rest: lazyPage(() => import("./screens/Rest").then((m) => m.RestPanel)),
  gear: lazyPage(() => import("./screens/Gear").then((m) => m.InventoryPanel)),
  bio: lazyPage(() => import("./screens/Bio").then((m) => m.PersonaPanel)),
};
export type MainTab = keyof typeof screens;

export const tabFor = {
  play: "play",
  hp: "hp",
  "hp/heal": "hp",
  roll: "roll",
  "roll/checks": "roll",
  "roll/skills": "roll",
  status: "status",
  rest: "rest",
  gear: "gear",
  bio: "bio",
} as const satisfies Record<string, MainTab>;
export type Page = keyof typeof tabFor;
export const TAB_KEY = prefix + "tab";
export const ROLL_PAGE_KEY = prefix + "roll-page";

export function rollPage(): Page {
  const page: unknown = saved(ROLL_PAGE_KEY);
  return page === "roll/checks" || page === "roll/skills" ? page : "roll";
}

function saved(key: string) {
  try {
    return JSON.parse(storeGet(key) ?? "null");
  } catch {
    return null;
  }
}

export function hpPage() {
  return saved(prefix + "damage-ui")?.intent === "heal" ? "hp/heal" : "hp";
}

/** Old bookmarks and the site root share one set of routes. Wait for IndexedDB
 * before resolving links that depend on the saved tab or HP mode. */
export function resolvePage(pathname: string, ready = true): Page | "display" | null {
  const path = pathname
    .replace(/^\/tools\/gary-grapplesauce-combat(?=\/|$)/, "")
    .replace(/^\/|\/+$/g, "");
  if (path === "display") return "display";
  if (!ready && (!path || path === "hit")) return null;
  const value = path || saved(TAB_KEY);
  if (value === "hit") return hpPage();
  if (value === "conds") return "status";
  if (value === "hp/damage") return "hp";
  if (value === "roll/saves") return "roll";
  return typeof value === "string" && Object.hasOwn(tabFor, value)
    ? (value as Page)
    : "play";
}

export function prepareTab(tab: MainTab | "more") {
  if (tab !== "more") screens[tab].preload();
}
