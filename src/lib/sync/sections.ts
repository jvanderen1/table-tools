// Explicit allowlist. Backups include device preferences that must never leave the device.
export const labels = {
  sheet: "Combat sheet",
  inventory: "Gear and coins",
  bio: "Biography",
  "custom-actions": "Custom moves",
  "custom-playbooks": "Custom playbooks",
  "roll-log": "Dice history",
  pins: "Favorites",
};
export type Section = keyof typeof labels;
export type Save = Record<Section, string>;
export const sections = Object.keys(labels) as Section[];

// Preserve Gary’s original keys across upgrades, backups and device sync.
export const prefix = "table-tools:gary-grapplesauce-combat:";
export const defaultPins = ["roll:athletics", "move:haymaker", "move:compression-lock"];
export function validPins(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (id) => typeof id === "string" && /^(roll|move|save|check|item):.+$/.test(id),
    ) &&
    new Set(value).size === value.length
  );
}
export const ENABLED = "table-tools-sync:enabled";
export const BASE_KEY = "table-tools-sync:baseline";
