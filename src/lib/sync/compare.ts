import type { Section } from "./sections";

const titles: Record<string, string> = {
  hp: "HP",
  tempHp: "Temporary HP",
  grappleCount: "Enemies held",
  hitDice: "Hit dice",
  digDeep: "Dig Deep available",
  guardedMind: "Guarded Mind available",
  bloodiedUnbowed: "Bloodied but Unbowed available",
  swagger: "Swagger available",
  downButNotOut: "Down but Not Out available",
  qty: "Quantity",
  gp: "GP",
  cp: "CP",
  sp: "SP",
  ep: "EP",
  pp: "PP",
};

function title(field: string) {
  return (
    titles[field] ??
    field.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())
  );
}

function describe(value: unknown): string {
  if (value == null || value === "") return "None";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(describe).join(", ") || "None";
  if (typeof value !== "object") return String(value);
  return (
    Object.entries(value)
      .filter(([key, v]) => key !== "id" && v !== "" && v !== false)
      .map(([key, v]) => `${title(key)} ${describe(v)}`)
      .join(" · ") || "None"
  );
}

type Row = { label: string; local: string; cloud: string };
type Entry = { id: string; name?: string; title?: string };
type Fields = Record<string, unknown>;

/** Show changed fields only. Match inventory entries and custom moves by stable id. */
export function compare(key: Section, local: string, cloud: string) {
  const rows: Row[] = [];
  function field(label: string, a: unknown, b: unknown) {
    if (JSON.stringify(a) !== JSON.stringify(b))
      rows.push({ label, local: describe(a), cloud: describe(b) });
  }
  function fields(a: Fields, b: Fields, group = "") {
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (name === "id") continue;
      if (name === "items") entries(a[name] as Entry[], b[name] as Entry[]);
      else if (["conditions", "turn", "coins"].includes(name) && a[name] && b[name])
        fields(a[name] as Fields, b[name] as Fields, title(name) + " · ");
      else field(group + title(name), a[name], b[name]);
    }
  }
  function entries(a: Entry[], b: Entry[]) {
    const left = new Map(a.map((item) => [item.id, item]));
    const right = new Map(b.map((item) => [item.id, item]));
    for (const id of new Set([...left.keys(), ...right.keys()])) {
      const here = left.get(id),
        there = right.get(id);
      const item = here ?? there;
      const name = item?.name || item?.title || "Entry";
      if (here && there) fields(here, there, name + " · ");
      else field(name, here, there);
    }
  }
  const a = JSON.parse(local),
    b = JSON.parse(cloud);
  if (key === "pins") {
    const name = (id?: string) =>
      id
        ?.replace(/^(roll|move|item):/, "")
        .replace(/[:-]/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
    for (let i = 0; i < Math.max(a.length, b.length); i++)
      field(`Favorite ${i + 1}`, name(a[i]), name(b[i]));
  } else if (key === "roll-log") {
    const rolls = (history: { label: string; total: number }[]) =>
      history.map((r) => `${r.label} ${r.total}`);
    field("Rolls", rolls(a), rolls(b));
  } else if (Array.isArray(a)) entries(a, b);
  else fields(a, b);
  return rows;
}
