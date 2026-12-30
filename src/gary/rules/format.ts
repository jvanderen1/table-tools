import { type Reason } from "./conditions";

export function signed(n: number) {
  return n >= 0 ? `+${n}` : `−${Math.abs(n)}`;
}

export function reasonText(reasons: Reason[]) {
  return reasons.map((x) => (x.note ? `${x.label} (${x.note})` : x.label)).join(", ");
}

export function withModifier(text: string, modifier: number) {
  if (modifier === 0) return text;
  return `${text} ${modifier > 0 ? "+" : "−"} ${Math.abs(modifier)}`;
}
