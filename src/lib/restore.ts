import { type BackupFile } from "./backup";
import { parseDiceHold } from "./dicePrefs";
import { restoreAtomically, storeGet, type StoreChange } from "./kv";
import { compare } from "./sync/compare";
import { defaults, validSection } from "./sync/data";
import { checkedEntry } from "./sync/journal";
import { labels, prefix, sections, validPins, type Section } from "./sync/sections";
import { tabFor } from "../tools/gary-grapplesauce-combat/pages";
import {
  normalizeSheet,
  DEFAULT_SHEET,
} from "../tools/gary-grapplesauce-combat/rules/sheet";
import {
  COINS,
  normalizeInventory,
  EFFECT_TARGETS,
  type Inventory,
} from "../tools/gary-grapplesauce-combat/rules/inventoryData";
import { inventoryHistory } from "../tools/gary-grapplesauce-combat/rules/inventoryHistory";
import { DAMAGE_TYPES } from "../tools/gary-grapplesauce-combat/rules/damage";
import { ACTION_PARTS } from "../tools/gary-grapplesauce-combat/rules/ability";
import { DEFAULT_BIO } from "../tools/gary-grapplesauce-combat/rules/bio";

const RECOVERY = "meta:before-restore";
const titles = {
  ...labels,
  journal: "Checkpoints and sessions",
  "voice-log": "Voice lines",
  settings: "Device settings",
};
type Group = keyof typeof titles;
type FileData = Record<string, string | null>;
type Json = ReturnType<typeof JSON.parse>;

function record(value: unknown) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function validGear(value: Inventory) {
  return (
    record(value.coins) &&
    COINS.every(
      (coin) => Number.isSafeInteger(value.coins[coin]) && value.coins[coin] >= 0,
    ) &&
    new Set(value.items.map((item) => item.id)).size === value.items.length &&
    value.items.every(
      (item) =>
        Number.isSafeInteger(item.qty) &&
        item.qty >= 0 &&
        typeof item.note === "string" &&
        typeof item.aka === "string" &&
        typeof item.attuned === "boolean" &&
        [item.equipped, item.needsAttunement].every(
          (v) => v === undefined || typeof v === "boolean",
        ) &&
        item.effects.every(
          (effect) =>
            Number.isFinite(effect?.value) &&
            EFFECT_TARGETS.some((t) => t.id === effect.target) &&
            (effect.maxScore === undefined || Number.isFinite(effect.maxScore)),
        ),
    )
  );
}
function validCharacter(key: Section, value: Json): boolean {
  if (!validSection(key, value)) return false;
  switch (key) {
    case "sheet": {
      const normalized = normalizeSheet(value);
      return (
        value.hp >= 0 &&
        Number.isSafeInteger(value.hp) &&
        value.moxie === normalized.moxie &&
        record(value.conditions) &&
        Object.values(value.conditions).every((v) => typeof v === "boolean") &&
        record(value.turn) &&
        ["action", "bonus", "reaction"].every(
          (k) => typeof value.turn[k] === "boolean",
        ) &&
        Object.entries(DEFAULT_SHEET).every(
          ([k, v]) =>
            value[k] === undefined ||
            (typeof v === "number"
              ? Number.isSafeInteger(value[k]) && value[k] >= 0
              : typeof value[k] === typeof v),
        ) &&
        normalized.buffs.length === value.buffs.length &&
        normalized.swings.length === value.swings.length
      );
    }
    case "inventory":
      return validGear(value);
    case "bio":
      return Object.keys(DEFAULT_BIO).some((k) => Object.hasOwn(value, k));
    case "custom-actions":
      return value.every(
        (a: Json) =>
          typeof a.name === "string" &&
          typeof a.summary === "string" &&
          ACTION_PARTS.includes(a.part) &&
          Number.isFinite(a.moxie),
      );
    case "custom-playbooks":
      return value.every(
        (a: Json) =>
          typeof a.title === "string" &&
          typeof a.blurb === "string" &&
          ["turn", "check", "reaction"].includes(a.when) &&
          Array.isArray(a.actionIds) &&
          a.actionIds.every((id: unknown) => typeof id === "string"),
      );
    case "roll-log":
      return value.every(
        (r: Json) =>
          Number.isFinite(r.at) &&
          Number.isFinite(r.total) &&
          [r.label, r.expression, r.breakdown].every((v) => typeof v === "string") &&
          (r.result === undefined || typeof r.result === "string") &&
          (r.faces === undefined ||
            (Array.isArray(r.faces) &&
              r.faces.every(
                (die: Json) => Number.isFinite(die?.sides) && Number.isFinite(die.value),
              ))),
      );
    case "pins":
      return true;
  }
}
function validHistory(key: "sheet" | "inventory", raw: string) {
  const history = key === "inventory" ? inventoryHistory.decode(raw) : JSON.parse(raw);
  return [history.past, history.future].every(
    (steps) =>
      Array.isArray(steps) &&
      steps.every(
        (step) =>
          [step?.id, step?.key, step?.label].every((s) => typeof s === "string") &&
          Number.isFinite(step.at) &&
          validCharacter(key, step.state),
      ),
  );
}
// Version 1 predates the combined turn and the equipment editor. Only upgrade
// recognizable older shapes, and run the same checks on them and their undo steps.
function upgradeLegacy(data: FileData) {
  for (const name of ["sheet", "inventory"] as const) {
    function upgrade(value: Json) {
      if (
        name === "sheet" &&
        record(value) &&
        value.turn === undefined &&
        value.grappleCount === undefined &&
        Number.isSafeInteger(value.tempHp) &&
        Number.isSafeInteger(value.hitDice) &&
        Number.isSafeInteger(value.exhaustion) &&
        typeof value.digDeep === "boolean" &&
        typeof value.swagger === "boolean"
      ) {
        const turn = JSON.parse(data[prefix + "turn"] ?? "null");
        const crit = JSON.parse(data[prefix + "crit"] ?? "false");
        return {
          ...DEFAULT_SHEET,
          ...value,
          hp: value.hp,
          moxie: value.moxie,
          conditions: value.conditions,
          grappleCount: Number(value.holdingGrapple === true),
          turn: turn ?? DEFAULT_SHEET.turn,
          crit,
        };
      }
      if (
        name === "inventory" &&
        record(value?.coins) &&
        COINS.every((c) => Object.hasOwn(value.coins, c)) &&
        Array.isArray(value.items) &&
        value.items.some(
          (item: Json) =>
            item &&
            item.effects === undefined &&
            item.equipped === undefined &&
            item.needsAttunement === undefined,
        )
      ) {
        return normalizeInventory(value);
      }
      return value;
    }
    const key = prefix + name;
    const raw = data[key];
    if (typeof raw !== "string") continue;
    const saved = JSON.parse(raw);
    const current = upgrade(saved);
    if (current !== saved) data[key] = JSON.stringify(current);
    const history = data[key + "-history"];
    if (typeof history !== "string") continue;
    const timeline = JSON.parse(history);
    if (timeline?.version !== undefined) continue;
    let changed = false;
    for (const step of [...timeline.past, ...timeline.future]) {
      const next = upgrade(step.state);
      if (next !== step.state) {
        step.state = next;
        changed = true;
      }
    }
    if (changed) data[key + "-history"] = JSON.stringify(timeline);
  }
}
function validEntry(key: string, raw: string) {
  if (key === "table-tools:last-tool") return raw === "gary-grapplesauce-combat";
  if (key === "table-tools:resume-last-tool") return raw === "true" || raw === "false";
  if (!key.startsWith(prefix)) return false;
  const name = key.slice(prefix.length);
  switch (name) {
    case "show-favorites":
    case "idle":
      return raw === "on" || raw === "off";
    case "reactions":
      return ["portrait", "full", "off"].includes(raw);
    case "inventory-history":
      return validHistory("inventory", raw);
    case "sheet-history":
      return validHistory("sheet", raw);
  }
  const v = JSON.parse(raw);
  switch (name) {
    case "journal":
      return (
        Array.isArray(v) &&
        v.every((row) => {
          const entry = checkedEntry(row);
          return (
            entry.kind === "recap" ||
            sections.every((k) => validCharacter(k, JSON.parse(entry.data[k])))
          );
        })
      );
    case "dice-hold":
      return !!parseDiceHold(v);
    case "dice-motion":
      return typeof v === "boolean" || v === "quick";
    case "dice-sound":
    case "crit":
    case "dice-hidden":
      return typeof v === "boolean";
    case "turn":
      return (
        record(v) &&
        ["action", "bonus", "reaction"].every((k) => typeof v[k] === "boolean")
      );
    case "moxie":
      return Number.isFinite(v);
    case "device-pins":
      return v === null || (typeof v.active === "boolean" && validPins(v.pins));
    case "tab":
    case "roll-page":
      return (
        typeof v === "string" &&
        (Object.hasOwn(tabFor, v) ||
          ["hit", "conds", "hp/damage", "roll/saves"].includes(v))
      );
    case "skill-filter":
      return ["all", "trained", "pinned"].includes(v);
    case "damage-ui":
      return (
        typeof v.amount === "string" &&
        DAMAGE_TYPES.includes(v.type) &&
        ["auto", "normal", "immune", "resistant", "vulnerable"].includes(v.effectiveness)
      );
    case "voice-log":
      return (
        Array.isArray(v) &&
        v.every((r) => [r.id, r.label, r.text].every((s) => typeof s === "string"))
      );
    default:
      return sections.includes(name as Section) && validCharacter(name as Section, v);
  }
}
function validate(data: FileData, recovery = false) {
  if (!record(data) || !Object.keys(data).length)
    throw new Error("This backup contains no saved data.");
  for (const [key, raw] of Object.entries(data)) {
    if (!key.startsWith("table-tools:")) throw new Error("Unexpected entry in backup.");
    if (recovery && raw === null) continue;
    try {
      if (typeof raw === "string" && validEntry(key, raw)) continue;
    } catch {
      /* Report the section without echoing personal data. */
    }
    throw new Error(
      "Invalid or unsupported section — " + key.split(":").at(-1) + ". Nothing changed.",
    );
  }
  for (const name of ["inventory", "sheet"]) {
    if (data[prefix + name + "-history"] && !data[prefix + name])
      throw new Error("Undo history is missing its " + name + ".");
  }
}

export function parseBackup(text: string): BackupFile {
  let file: BackupFile;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("That isn’t valid backup text.");
  }
  if (
    file?.app !== "table-tools" ||
    file.version !== 1 ||
    typeof file.exportedAt !== "string" ||
    !Number.isFinite(Date.parse(file.exportedAt))
  )
    throw new Error("That isn’t a supported Table Tools backup.");
  if (record(file.data)) {
    try {
      upgradeLegacy(file.data);
    } catch {
      throw new Error("Invalid combat sheet, Gear or Undo history. Nothing changed.");
    }
  }
  validate(file.data);
  return file;
}

function groupFor(key: string): Group {
  const name = key.slice(prefix.length).replace(/-history$/, "");
  return key.startsWith(prefix) && Object.hasOwn(titles, name)
    ? (name as Group)
    : "settings";
}

function review(data: FileData, exportedAt: string, recovery = false) {
  const groups = new Map<Group, StoreChange[]>();
  for (const [key, value] of Object.entries(data)) {
    const id = groupFor(key);
    const changes = groups.get(id) ?? [];
    changes.push({ key, expected: storeGet(key), value });
    // Undo belongs to its original snapshot. Never attach stale local steps
    // to an imported character, even if a partial file omitted its history.
    if (
      (id === "inventory" || id === "sheet") &&
      key === prefix + id &&
      !Object.hasOwn(data, key + "-history") &&
      storeGet(key) !== value
    )
      changes.push({
        key: key + "-history",
        expected: storeGet(key + "-history"),
        value: null,
      });
    groups.set(id, changes);
  }
  const options = Array.from(groups, ([id, changes]) => {
    const key = sections.find((k) => k === id);
    const parent = changes.find((c) => c.key === prefix + id);
    const rows =
      key && parent
        ? compare(key, parent.expected ?? defaults[key], parent.value ?? defaults[key])
        : [];
    const timeline = changes.find((c) => c.key.endsWith("-history"));
    const detail =
      timeline && timeline.expected !== timeline.value
        ? timeline.value
          ? "Includes saved Undo and Redo."
          : "Clears the previous Undo and Redo."
        : id === "journal"
          ? "Replaces the local list of saves and recaps."
          : "";
    return { id, label: titles[id], rows, detail, changes };
  }).filter((o) => o.changes.some((c) => c.expected !== c.value));
  return { options, exportedAt, recovery, previous: storeGet(RECOVERY) };
}
export function previewBackup(text: string) {
  const file = parseBackup(text);
  return review(file.data, file.exportedAt);
}
export function hasRecovery() {
  return !!storeGet(RECOVERY);
}
export function previewRecovery() {
  const copy = JSON.parse(storeGet(RECOVERY) ?? "null");
  validate(copy?.data, true);
  return review(copy.data, copy.exportedAt, true);
}
export type Review = ReturnType<typeof previewBackup>;

export async function restoreBackup(preview: Review, selected: string[]) {
  const changes = preview.options
    .filter((o) => selected.includes(o.id))
    .flatMap((o) => o.changes);
  if (!changes.length) throw new Error("Choose a section to restore.");
  const data = Object.fromEntries(changes.map((c) => [c.key, c.expected]));
  const value = JSON.stringify({ data, exportedAt: new Date().toISOString() });
  await restoreAtomically([
    ...changes,
    { key: RECOVERY, expected: preview.previous, value },
  ]);
}
