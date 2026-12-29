import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Segmented, Stack, fieldClass } from "../../../ui";
import { PUGILIST_POST_URL, RULES_GLOSSARY_URL } from "../rules/conditions";
import { GLOSSARY } from "../rules/glossary";
import { GlossaryItem } from "./Tip";

export function Reference() {
  const [section, setSection] = useState<"cheat" | "rules">("cheat");
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const entries = Object.values(GLOSSARY).filter((entry) =>
    (entry.label + " " + entry.summary).toLowerCase().includes(term),
  );
  return (
    <Stack gap={14}>
      <Segmented
        label="Reference view"
        columns={2}
        value={section}
        onChange={setSection}
        options={[
          { id: "cheat", label: "Cheat sheet" },
          { id: "rules", label: "Glossary" },
        ]}
      />
      {section === "cheat" ? (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {[
            "After taking damage, check Bloodied But Unbowed.",
            "Check Mage Slayer when a creature within 5 ft casts a spell with a slot.",
            "Low on HP? Try Brace Up or Dig Deep.",
            "Need to move? Use Stick and Move.",
            "Attack → Heavy Hitter → free punch.",
            "Use Stop and Drop to hold a target for Compression Lock next turn.",
            "Spend Moxie on One-Two Punch for two more strikes.",
          ].map((line, index) => {
            return (
              <li
                key={line}
                className="flex items-start gap-3 rounded-lg border border-line bg-well/60 px-3 py-2.5"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-gold/50 font-display text-xs font-semibold text-gold-soft">
                  {index + 1}
                </span>
                <span className="text-[0.92rem]">{line}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <Stack gap={8}>
          <input
            type="search"
            className={fieldClass}
            aria-label="Search rules"
            placeholder="Search moves and conditions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div
            className="h-[min(45dvh,26rem)] divide-y divide-line overflow-y-auto overscroll-contain"
            key={term}
          >
            {!entries.length && (
              <p role="status" className="py-3 text-sm text-muted">
                No matching rules. Try a move or condition.
              </p>
            )}
            {entries.map((entry) => (
              <GlossaryItem key={entry.id} {...entry} />
            ))}
          </div>
        </Stack>
      )}
      <nav aria-label="Rule sources" className="flex flex-col border-t border-line pt-2">
        {[
          [PUGILIST_POST_URL, "Pugilist class on D&D Beyond"],
          [RULES_GLOSSARY_URL, "Conditions (2024 Rules Glossary)"],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 text-sm text-gold-soft"
          >
            {label} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
          </a>
        ))}
      </nav>
    </Stack>
  );
}
