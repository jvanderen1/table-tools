import { type ToolMeta } from "../types";

export const meta = {
  id: "gary-grapplesauce-combat",
  hasDisplay: true,
  shortTitle: "Gary Grapplesauce",
  portrait: `${import.meta.env.BASE_URL}brand/gary-headshot.jpg`,
  subtitle: "Pugilist 9 · Squared Circle",
  title: "Gary Grapplesauce — combat tree",
  summary:
    "Turn-by-turn decision tree with Moxie tracker for Pugilist 9 / Squared Circle.",
  tags: ["Gary Grapplesauce", "combat", "Pugilist"],
} satisfies ToolMeta;
