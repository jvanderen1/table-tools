import type { ComponentType } from "react";

export type ToolMeta = {
  /** URL slug — folder name under src/tools/ */
  id: string;
  title: string;
  hasDisplay?: boolean;
  shortTitle?: string;
  portrait?: string;
  subtitle?: string;
  summary: string;
  /** Character / campaign label shown on the home card */
  tags: string[];
};

export type ToolModule = {
  meta: ToolMeta;
  Component: ComponentType & { preload: () => void };
  Display?: ToolModule["Component"];
  preloadPage?: (path: string) => void;
};
