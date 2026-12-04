import { describe, expect, it } from "vitest";
import { ABILITIES, actionCue, glossaryKey, glossarySummary } from "./ability";
import { ACTIONS } from "./actions";
import { GLOSSARY, TIP_ALIASES } from "./glossary";
import { PLAYBOOKS } from "./playbooks";
import { getTool, tools } from "../../registry";

describe("playbooks and glossary", () => {
  it("covers every action in at least one plan", () => {
    const covered = new Set(PLAYBOOKS.flatMap((book) => book.actionIds));
    const missing = ACTIONS.map((action) => action.id).filter((id) => !covered.has(id));
    expect(missing).toEqual([]);
  });

  it("only names actions that exist in the catalog", () => {
    const ids = new Set(ACTIONS.map((action) => action.id));
    for (const book of PLAYBOOKS) {
      for (const id of book.actionIds) {
        expect(ids.has(id), `${book.id} names ${id}`).toBe(true);
      }
    }
  });

  it("builds glossary lines from the ability record", () => {
    for (const entry of ABILITIES) {
      const key = glossaryKey(entry);
      expect(GLOSSARY[key]?.summary, key).toBe(glossarySummary(entry));
      expect(GLOSSARY[key]?.label, key).toBe(entry.name);
    }
    expect(GLOSSARY["bloodied"]?.label).toBe("Bloodied");
    expect(actionCue("haymaker")).toBe("open");
    expect(actionCue("dig-deep")).toBe("open");
    expect(actionCue("hard-knocks")).toBe("on-hit");
    expect(actionCue("push")).toBe("on-hit");
    expect(actionCue("stop-and-drop")).toBe("on-hit");
    expect(actionCue("inescapable")).toBe("prompted");
    expect(actionCue("compression-lock")).toBe("prompted");
    expect(actionCue("swagger")).toBe("prompted");
  });

  it("points every tooltip alias at a glossary entry", () => {
    for (const [label, id] of Object.entries(TIP_ALIASES)) {
      expect(GLOSSARY[id]?.summary, label).toBeTruthy();
    }
    expect(GLOSSARY["haymaker"]?.summary).toMatch(/on a miss, the Moxie stays spent/i);
  });
});

describe("tool registry", () => {
  it("publishes Gary and nothing else under that id", () => {
    expect(tools.map((tool) => tool.meta.id)).toContain("gary-grapplesauce-combat");
    expect(getTool("gary-grapplesauce-combat")?.meta.title).toMatch(/Gary/);
    expect(getTool("missing")).toBeUndefined();
  });
});
