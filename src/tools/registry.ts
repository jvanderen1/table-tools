import type { ToolModule } from "./types";
import { lazyPage } from "../lib/pages";
import { meta as garyMeta } from "./gary-grapplesauce-combat/meta";
import { preloadPage } from "./gary-grapplesauce-combat/pages";

/**
 * Register every table tool here.
 * Home needs only metadata and loaders. Keep each tool behind its own import.
 */
export const tools: ToolModule[] = [
  {
    meta: garyMeta,
    Component: lazyPage(() =>
      import("./gary-grapplesauce-combat/Tool").then((m) => m.GaryCombatTool),
    ),
    preloadPage,
  },
];

export function preloadTool(tool: ToolModule, path = "") {
  tool.Component.preload();
  tool.preloadPage?.(path);
}

export function getTool(id: string) {
  return tools.find((t) => t.meta.id === id);
}
