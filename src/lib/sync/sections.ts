// Explicit allowlist. Backups include device preferences that must never leave the device.
export const labels = {
  sheet: "Combat sheet",
  inventory: "Gear and coins",
  bio: "Biography",
  "custom-actions": "Custom moves",
  "custom-playbooks": "Custom playbooks",
  "roll-log": "Dice history",
};
export type Section = keyof typeof labels;
export type Save = Record<Section, string>;
export const sections = Object.keys(labels) as Section[];
export const BASE_KEY = "table-tools-sync:baseline";
