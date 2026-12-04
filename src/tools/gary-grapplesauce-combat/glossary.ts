/**
 * Feature blurbs for tooltips.
 * Primary source: Sterling Vermin Pugilist (2024) on D&D Beyond —
 * https://www.dndbeyond.com/posts/2130-the-pugilist-class-comes-brawling-onto-d-d-beyond
 * Gary-specific numbers (level 9, Con +3, Fisticuffs d10) called out where relevant.
 */

import { ABILITIES, glossaryKey, glossarySummary } from "./ability";
import {
  CONDITION_DEFS,
  EXHAUSTION_SUMMARY,
  PUGILIST_POST_URL,
  RULES_GLOSSARY_URL,
  conditionHref,
} from "./conditions";

export type GlossaryEntry = {
  id: string;
  label: string;
  summary: string;
  source?: string;
  href?: string;
  kind?: "feature" | "condition";
};

const abilityEntries: Record<string, GlossaryEntry> = Object.fromEntries(
  ABILITIES.map((entry) => {
    const id = glossaryKey(entry);
    const row: GlossaryEntry = {
      id,
      label: entry.name,
      summary: glossarySummary(entry),
      source: entry.source,
      kind: "feature",
    };
    return [id, row];
  }),
);

/** Features that are not a button: the pool, the subclass, and riders. Moves come from the ability catalog. */
export const GLOSSARY: Record<string, GlossaryEntry> = {
  ...abilityEntries,
  "iron-chin": {
    id: "iron-chin",
    label: "Iron Chin",
    summary:
      "While wearing Light or no armor (and no shield), you can use Constitution instead of Dexterity for AC. Gary’s Iron Chin is 12 + Con (+ wraps/towel on top).",
    source: "Pugilist 2024 · DDB post",
  },
  moxie: {
    id: "moxie",
    label: "Moxie",
    summary:
      "A pool of 5 points. You spend them on Brace Up, One-Two Punch, Stick and Move, Haymaker, Swagger Streak, Inescapable, and Meat Shield. You regain all expended points on a Short or Long Rest, and when you use Bloodied But Unbowed.",
    source: "Pugilist 2024 · DDB post",
  },
  "heavy-hitter": {
    id: "heavy-hitter",
    label: "Heavy Hitter",
    summary:
      "When you hit with an Unarmed Strike, you deal damage and can also Grapple or Shove the target (so fists still get a mastery-like rider).",
    source: "Pugilist 2024 · DDB post",
  },
  "squared-circle": {
    id: "squared-circle",
    label: "Squared Circle",
    summary:
      "Grappling subclass. Groundwork tools lock foes down (grapple/shove riders, escape pressure, ongoing damage while holding). Built to wrestle the biggest threat and keep them stuck.",
    source: "Pugilist 2024 · Squared Circle / DDB post",
  },
  bloodied: {
    id: "bloodied",
    label: "Bloodied",
    summary:
      "A creature is Bloodied while it has half its Hit Points or fewer. Gary’s threshold is half of current max HP (51 with his usual gear). Many Pugilist comeback features key off this.",
    source: "2024 Rules Glossary · Bloodied",
    href: `${RULES_GLOSSARY_URL}#Bloodied`,
  },
  exhaustion: {
    id: "exhaustion",
    label: "Exhaustion",
    summary: `${EXHAUSTION_SUMMARY} Dig Deep’s extra uses cost 1 level each.`,
    source: "2024 Rules Glossary · Exhaustion",
    href: conditionHref("Exhaustion"),
  },
  ...Object.fromEntries(
    CONDITION_DEFS.map((c) => [
      `cond-${c.id}`,
      {
        id: `cond-${c.id}`,
        label: c.label,
        summary: c.summary,
        source: `2024 Rules Glossary · ${c.label}`,
        href: conditionHref(c.label),
        kind: "condition",
      } satisfies GlossaryEntry,
    ]),
  ),
};

for (const entry of Object.values(GLOSSARY)) {
  entry.kind ??= "feature";
  entry.href ??= PUGILIST_POST_URL;
}

/** Keys that appear in UI labels → glossary id */
export const TIP_ALIASES: Record<string, keyof typeof GLOSSARY> = {
  "Dig Deep": "dig-deep",
  "Brace Up": "brace-up",
  "Bloodied But Unbowed": "bloodied-but-unbowed",
  Bloodied: "bloodied",
  Moxie: "moxie",
  "Swagger Streak": "swagger-streak",
  "Guarded Mind": "guarded-mind",
  "Down But Not Out": "down-but-not-out",
  "One-Two": "one-two",
  "One-Two Punch": "one-two",
  "Stick and Move": "stick-and-move",
  "Heavy Hitter": "heavy-hitter",
  Fisticuffs: "fisticuffs",
  "Iron Chin": "iron-chin",
  Haymaker: "haymaker",
  "Stop and Drop": "stop-and-drop",
  Inescapable: "inescapable",
  "Compression Lock": "compression-lock",
  Exhaustion: "exhaustion",
  "Squared Circle": "squared-circle",
};
