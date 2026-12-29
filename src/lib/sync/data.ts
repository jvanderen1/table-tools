import { DEFAULT_BIO } from "../../tools/gary-grapplesauce-combat/rules/bio";
import { validStats } from "../../tools/gary-grapplesauce-combat/rules/sessionStats";
import {
  DEFAULT_INVENTORY,
  normalizeInventory,
} from "../../tools/gary-grapplesauce-combat/rules/inventoryData";
import {
  DEFAULT_SHEET,
  normalizeSheet,
} from "../../tools/gary-grapplesauce-combat/rules/sheet";
import {
  ROLL_LOG_MAX,
  type RollLogEntry,
} from "../../tools/gary-grapplesauce-combat/rules/rollLog";
import { replaceSavedValue, storeGet } from "../kv";

import {
  defaultPins,
  prefix,
  sections,
  validPins,
  type Save,
  type Section,
} from "./sections";
export type { Save, Section } from "./sections";
export { prefix, sections } from "./sections";
export type Revision = { revision: number; data: Save };

export const defaults: Save = {
  sheet: JSON.stringify(normalizeSheet(DEFAULT_SHEET)),
  inventory: JSON.stringify(normalizeInventory(DEFAULT_INVENTORY)),
  bio: JSON.stringify(DEFAULT_BIO),
  "custom-actions": "[]",
  "custom-playbooks": "[]",
  "roll-log": "[]",
  pins: JSON.stringify(defaultPins),
};

export function validSection(key: Section, value: ReturnType<typeof JSON.parse>) {
  if (!value || typeof value !== "object") return false;
  switch (key) {
    case "pins":
      return validPins(value);
    case "sheet":
      return (
        Number.isFinite(value.hp) &&
        Number.isFinite(value.moxie) &&
        (value.session === undefined || validStats(value.session)) &&
        Array.isArray(value.buffs) &&
        Array.isArray(value.swings) &&
        !!value.conditions &&
        !!value.turn
      );
    case "inventory":
      return (
        !!value.coins &&
        Array.isArray(value.items) &&
        value.items.every(
          (item: { name: string; id: string; effects: unknown }) =>
            typeof item?.name === "string" &&
            typeof item.id === "string" &&
            Array.isArray(item.effects),
        )
      );
    case "bio":
      return (
        !Array.isArray(value) &&
        Object.values(value).every((field) => typeof field === "string")
      );
    default:
      return Array.isArray(value) && value.every((item) => typeof item?.id === "string");
  }
}

// Version 1 stores character data in six JSON strings. Keep the ordered shortcuts
// on Gary's sheet in Firestore, but merge them independently of combat and Undo.
export function cloudData({ pins, ...data }: Save) {
  if (pins === defaults.pins) return data;
  const sheet = { ...JSON.parse(data.sheet), favorites: JSON.parse(pins) };
  return { ...data, sheet: JSON.stringify(sheet) };
}

export function readRevision(raw: unknown): Revision {
  const value = raw as Revision & { schema: number };
  if (
    value?.schema !== 1 ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    !value.data ||
    Object.keys(value.data).some((key) => !sections.includes(key as Section))
  )
    throw new Error("Invalid cloud save");
  const data = { ...value.data };
  if (!Object.hasOwn(data, "pins")) data.pins = defaults.pins;
  const sheet = JSON.parse(data.sheet);
  if (sheet && Object.hasOwn(sheet, "favorites")) {
    if (Object.hasOwn(value.data, "pins")) throw new Error("Duplicate favorites");
    const { favorites, ...combat } = sheet;
    data.pins = JSON.stringify(favorites);
    data.sheet = JSON.stringify(combat);
  }
  if (
    !sections.every(
      (key) => typeof data[key] === "string" && validSection(key, JSON.parse(data[key])),
    )
  )
    throw new Error("Invalid cloud save");
  return { revision: value.revision, data };
}

export function readLocal() {
  const data = { ...defaults };
  for (const key of sections) {
    const raw = storeGet(prefix + key);
    if (raw === null) continue;
    const parsed = JSON.parse(raw);
    if (!validSection(key, parsed)) throw new Error("Invalid device save");
    // An older PWA could copy the whole Firestore sheet into local combat history.
    // Its embedded list must never override the pins key on upgrade or Undo.
    if (key === "sheet" && Object.hasOwn(parsed, "favorites")) {
      delete parsed.favorites;
      data.sheet = JSON.stringify(parsed);
    } else data[key] = raw;
  }
  return data;
}

export function applyLocal(previous: Save, next: Save) {
  for (const key of sections) {
    if (previous[key] !== next[key]) replaceSavedValue(prefix + key, next[key]);
  }
}

export function equal(a: Save, b: Save) {
  return sections.every((key) => a[key] === b[key]);
}

// Independent rolls can be interleaved. Don't undo a deliberate clear on either device.
function combineRolls(base: string, device: string, cloud: string) {
  const before: RollLogEntry[] = JSON.parse(base);
  const left: RollLogEntry[] = JSON.parse(device);
  const right: RollLogEntry[] = JSON.parse(cloud);
  // A reveal changes no roll data. A simultaneous deliberate clear still wins.
  if (!left.length || !right.length) {
    const settled = before.map((entry) => {
      const roll = { ...entry };
      delete roll.revealing;
      return roll;
    });
    return JSON.stringify(settled) === (left.length ? device : cloud) ? "[]" : null;
  }
  for (const log of [left, right]) {
    if (
      log.length < ROLL_LOG_MAX &&
      before.some((roll) => !log.some((entry) => entry.id === roll.id))
    )
      return null;
  }
  const byId = new Map(left.map((roll) => [roll.id, roll]));
  for (const roll of right) {
    // Never re-hide a roll that has already settled on one device.
    if (!roll.revealing || !byId.has(roll.id)) byId.set(roll.id, roll);
  }
  return JSON.stringify(
    [...byId.values()]
      .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
      .slice(0, ROLL_LOG_MAX),
  );
}

/** One combat action can change several fields. Never split the sheet mid-action. */
export function reconcile(base: Save, local: Save, cloud: Save) {
  const merged = { ...local };
  const conflicts: Section[] = [];
  for (const key of sections) {
    if (local[key] === cloud[key] || cloud[key] === base[key]) continue;
    if (local[key] === base[key]) {
      merged[key] = cloud[key];
      continue;
    }
    const rolls = key === "roll-log" && combineRolls(base[key], local[key], cloud[key]);
    if (rolls) merged[key] = rolls;
    else conflicts.push(key);
  }
  return { merged, conflicts };
}
