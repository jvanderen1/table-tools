/** @vitest-environment happy-dom */
import { createElement, Suspense } from "react";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as diceEngine from "../../ui/diceEngine";
import App from "../../App";
import { resetStoreForTests } from "../../lib/kv";
import { TableDisplay } from "./TableDisplay";
import { resolvePage } from "../pages";
import { type Sheet, DEFAULT_SHEET } from "../rules/sheet";
import { beginSession } from "../rules/sessionStats";
import { turnDamage } from "../rules/sheet";
import { makeBuff } from "../rules/buffs";
import { rollDie } from "../rules/d20";

vi.mock("../rules/d20", async (original) => ({
  ...(await original<typeof import("../rules/d20")>()),
  rollDie: vi.fn(() => 14),
}));

const prefix = "table-tools:gary-grapplesauce-combat:";
const saved = (): Sheet => JSON.parse(localStorage.getItem(prefix + "sheet")!);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const tap = (name: string | RegExp) => fireEvent.click(button(name));

async function mountSheet(path = "/") {
  resetStoreForTests();
  const router = createMemoryRouter([{ path: "*", Component: App }], {
    initialEntries: [path],
  });
  const result = render(
    createElement(
      Suspense,
      { fallback: null },
      createElement(RouterProvider, { router }),
    ),
  );
  await screen.findAllByRole("tab", { name: "Play" });
  return { ...result, router };
}

beforeEach(() => {
  resetStoreForTests();
  localStorage.clear();
  localStorage.setItem(prefix + "dice-motion", "false");
  vi.mocked(rollDie).mockReset().mockReturnValue(14);
});
afterEach(cleanup);

it("waits for the stored tab on bare links and honors explicit pages immediately", () => {
  const old = "/tools/gary-grapplesauce-combat";
  localStorage.setItem(prefix + "tab", JSON.stringify("roll/skills"));
  for (const root of ["", old]) {
    expect(resolvePage(root + "/", false)).toBeNull();
    expect(resolvePage(root + "/hit", false)).toBeNull();
    expect(resolvePage(root + "/")).toBe("roll/skills");
    expect(resolvePage(root + "/hp/heal", false)).toBe("hp/heal");
    expect(resolvePage(root + "/display/", false)).toBe("display");
    expect(resolvePage(root + "/conds")).toBe("status");
    expect(resolvePage(root + "/roll/saves")).toBe("roll");
  }
  expect(resolvePage(old + "-other/display")).toBe("play");
  localStorage.setItem(prefix + "tab", JSON.stringify("display"));
  expect(resolvePage("/")).toBe("play");
});

it("resumes old HP links, prefers explicit subpages and safely handles unknown routes", () => {
  localStorage.setItem(prefix + "tab", JSON.stringify("hit"));
  localStorage.setItem(prefix + "damage-ui", JSON.stringify({ intent: "heal" }));
  expect(resolvePage("")).toBe("hp/heal");
  expect(resolvePage("hp")).toBe("hp");
  expect(resolvePage("roll/skills/")).toBe("roll/skills");
  expect(resolvePage("roll/unknown")).toBe("play");
  expect(resolvePage("constructor")).toBe("play");
  localStorage.setItem(prefix + "tab", "invalid");
  expect(resolvePage("")).toBe("play");
});

describe("a guided strike", () => {
  it.each([
    [1, "miss", "miss"],
    [20, "Crit", "punch"],
  ] as const)(
    "reveals a natural %i and its reaction together",
    async (face, stamp, action) => {
      localStorage.setItem(prefix + "reactions", "full");
      localStorage.setItem(prefix + "dice-motion", "true");
      localStorage.setItem(prefix + "dice-sound", "false");
      vi.mocked(rollDie).mockReturnValueOnce(face);
      // Keep the throw pending until the player clears it, without loading WebGL.
      const loader = vi
        .spyOn(diceEngine, "loadDiceBox")
        .mockReturnValue(new Promise(() => {}));
      try {
        const { container } = await mountSheet();
        const reaction = () =>
          container.querySelector("svg[data-stance]")?.getAttribute("data-reaction");
        await waitFor(() => expect(reaction()).toBe("idle"));
        tap(/^Attack \+9/);
        tap("Roll to hit");
        expect(screen.getByText("Rolling to hit…")).toBeTruthy();
        const logged = () => JSON.parse(localStorage.getItem(prefix + "roll-log")!)[0];
        expect(logged()).toMatchObject({ revealing: true, total: face + 9 });
        expect(reaction()).toBe("idle");
        tap("Show result");
        expect(logged().revealing).toBeUndefined();
        expect(container.querySelector(".strike-stamp")?.textContent).toBe(stamp);
        await waitFor(() => expect(reaction()).toBe(action));
      } finally {
        loader.mockRestore();
      }
    },
  );

  it("only animates the live reveal on the table, never a saved critical hit", async () => {
    localStorage.setItem(prefix + "reactions", "full");
    const row = {
      id: "swing",
      at: Date.now(),
      total: 29,
      attack: true,
      flag: "crit",
      label: "Attack",
      breakdown: "d20 (20) + 9",
    };
    const display = () => createElement(MemoryRouter, null, createElement(TableDisplay));
    const key = prefix + "roll-log";
    localStorage.setItem(key, JSON.stringify([row]));
    const { container, rerender } = render(display());
    const reaction = () =>
      container.querySelector("svg[data-stance]")?.getAttribute("data-reaction");
    const latest = screen.getByRole("region", { name: "Latest roll" });
    await waitFor(() => expect(reaction()).toBe("idle"));
    expect(latest.textContent).toContain("29");
    const live = { ...row, id: "new", at: Date.now() };
    localStorage.setItem(key, JSON.stringify([{ ...live, revealing: true }, row]));
    rerender(display());
    expect(latest.textContent).toContain("Rolling…");
    expect(latest.textContent).not.toMatch(/29|20/);
    expect(reaction()).toBe("idle");
    localStorage.setItem(key, JSON.stringify([live, row]));
    rerender(display());
    expect(latest.textContent).toContain("29");
    await waitFor(() => expect(reaction()).toBe("punch"));
  });

  it("does not offer to review an attack when the Action was spent elsewhere", async () => {
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({
        ...DEFAULT_SHEET,
        turn: { ...DEFAULT_SHEET.turn, action: true },
      }),
    );
    await mountSheet();
    expect(button(/^Attack .*Action used/).hasAttribute("disabled")).toBe(true);
    expect(button("Guided plans").hasAttribute("disabled")).toBe(false);
  });

  it("previews the effective attack and bonus dice without spending the roll", async () => {
    const paused = { ...makeBuff("bardic"), armed: false };
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({
        ...DEFAULT_SHEET,
        exhaustion: 1,
        conditions: { poisoned: true },
        buffs: [makeBuff("bless"), makeBuff("guidance"), paused],
      }),
    );
    await mountSheet();
    tap(/^Attack \+7 Disadvantage \+d4 1 Action 2 strikes/);
    fireEvent.click(
      within(screen.getByRole("region", { name: "Attack" })).getByRole("button", {
        name: "Add advantage",
      }),
    );
    tap("Play menu");
    const attack = button(/^Attack \+7 Normal \+d4/);
    expect(attack.title).toContain("cancel");
    expect(attack.textContent).not.toContain("d8");
    expect(rollDie).not.toHaveBeenCalled();
    expect(saved().buffs).toHaveLength(3);
    fireEvent.click(attack);
    vi.mocked(rollDie).mockReturnValueOnce(12).mockReturnValueOnce(2);
    tap("Roll to hit");
    expect(saved().swings[0]?.roll).toMatchObject({ total: 21 });
    expect(rollDie).toHaveBeenCalledTimes(2);
  });

  it("keeps unresolved calls and critical damage safe across Next turn and Undo", async () => {
    await mountSheet();
    tap(/^Attack \+9/);
    tap("Use my dice");
    tap("Next turn");
    expect(
      screen.getByRole("dialog", { name: "Unfinished strikes" }).textContent,
    ).toContain("Call hit or miss");
    tap("Keep playing");
    tap("Hit");
    tap(/^Critical hit,/);
    expect(screen.getByRole("status", { name: "Recent action" }).textContent).toContain(
      "Critical hit",
    );
    tap("Play menu");
    tap("Next turn");
    expect(
      screen.getByRole("dialog", { name: "Unfinished strikes" }).textContent,
    ).toContain("Damage due");
    tap("Keep playing");
    tap(/^Damage due.*Strike 1 of 2/);
    expect(button(/^Damage at table 2d10/)).toBeTruthy();
    tap("Next turn");
    tap("Skip rolls and start next turn");
    expect(saved().swings).toEqual([]);
    tap("Undo");
    tap(/^Damage due.*Strike 1 of 2/);
    tap(/^Damage at table 2d10/);
    const feedback = screen.getByRole("status", { name: "Recent action" });
    expect(feedback.textContent).toContain("Critical damage at table");
    expect(feedback.textContent).not.toContain("damage off");
    tap("Next turn");
    expect(saved().swings).toEqual([]);
    expect(rollDie).not.toHaveBeenCalled();
  });

  it("continues a table strike from Play without spending or rolling again", async () => {
    await mountSheet();
    tap(/^Attack \+9/);
    tap("Use my dice");
    tap("Play menu");
    tap(/^Call hit or miss.*Attack/);
    tap("Hit");
    tap("Play menu");
    tap(/^Damage due.*Attack/);
    tap(/^Damage at table/);
    tap("Play menu");
    tap(/^Next strike.*Attack/);
    expect(screen.getByText("Strike 2 of 2")).toBeTruthy();
    expect(saved().swings).toHaveLength(1);
    expect(rollDie).not.toHaveBeenCalled();
    tap("Use my dice");
    tap("Miss");
    tap("Play menu");
    expect(button(/^Review attack/)).toBeTruthy();
    expect(saved().swings.map((s) => s.spends)).toEqual([true, false]);
  });

  it("finishes a pending bonus strike before returning to a paid Attack", async () => {
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({
        ...DEFAULT_SHEET,
        turn: { ...DEFAULT_SHEET.turn, action: true, bonus: true },
        moxie: 4,
        swings: [
          {
            id: "a",
            part: "action",
            choiceId: "attack",
            spends: true,
            roll: "table",
            call: "miss",
          },
          {
            id: "b",
            part: "bonus",
            choiceId: "one-two",
            spends: true,
            roll: "table",
            call: "hit",
          },
        ],
      }),
    );
    await mountSheet();
    tap(/^Damage due.*One-Two Punch/);
    tap(/^Damage at table/);
    tap("Play menu");
    tap(/^Next strike.*One-Two Punch/);
    tap("Use my dice");
    tap("Miss");
    tap("Play menu");
    expect(button(/^Next strike.*Attack/)).toBeTruthy();
    expect(saved().moxie).toBe(4);
  });

  it("calls each hit, rolls damage once, and resumes after the roll log is cleared", async () => {
    const view = await mountSheet();
    tap("Guided plans");
    fireEvent.click(await screen.findByRole("button", { name: "Deal damage" }));
    tap("Roll to hit");
    expect(
      within(screen.getByRole("region", { name: "Attack" })).getByText("23"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /On-hit options/ })).toBeNull();
    tap("Hit");
    vi.mocked(rollDie).mockReturnValueOnce(1).mockReturnValueOnce(7);
    tap(/Roll damage/);
    expect(saved().swings[0]?.damage).toMatchObject({ total: 12 });
    expect(screen.queryByRole("button", { name: /Roll damage/ })).toBeNull();
    view.unmount();
    localStorage.removeItem(prefix + "roll-log");
    await mountSheet();
    expect(saved().swings[0]?.damage).toMatchObject({ total: 12 });
    tap(/^Next strike.*Attack/);
    expect(screen.getByText("Strike 2 of 2")).toBeTruthy();
    tap("Use my dice");
    tap("Miss");
    expect(saved().swings.map((s) => s.spends)).toEqual([true, false]);
    expect(screen.queryByRole("button", { name: "Next strike" })).toBeNull();
    tap("Next turn");
    expect(saved().swings).toEqual([]);
    tap("Undo");
    expect(saved().swings[1]).toMatchObject({ roll: "table", call: "miss" });
  });

  it("resolves natural rolls, consumes Haymaker once and restores it on Undo", async () => {
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({ ...DEFAULT_SHEET, buffs: [makeBuff("bardic")] }),
    );
    await mountSheet();
    tap(/^Attack \+9/);
    tap(/^Use Haymaker/);
    vi.mocked(rollDie).mockReturnValueOnce(20);
    tap("Roll to hit");
    expect(saved()).toMatchObject({ moxie: 5, crit: true, turn: { haymaker: false } });
    expect(saved().buffs).toHaveLength(1);
    tap("Undo");
    expect(saved()).toMatchObject({ moxie: 4, turn: { haymaker: true }, swings: [] });
    tap(/^Redo/);
    tap(/Max damage/);
    expect(saved().swings[0]?.damage).toMatchObject({ total: 25 });
    expect(rollDie).toHaveBeenCalledTimes(1);
    tap("Next strike");
    tap(/^Use Haymaker/);
    vi.mocked(rollDie).mockReturnValueOnce(1);
    tap("Roll to hit");
    expect(saved().swings[1]?.call).toBe("miss");
    expect(saved().moxie).toBe(4);
    expect(screen.queryByRole("button", { name: /damage/i })).toBeNull();
  });

  it("pays for One-Two only once and reserves the last Moxie for the move", async () => {
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({ ...DEFAULT_SHEET, moxie: 1 }),
    );
    await mountSheet();
    tap("Guided plans");
    fireEvent.click(await screen.findByRole("button", { name: "Deal damage" }));
    tap("Other strikes");
    tap(/^One-Two Punch Bonus/);
    expect(button(/^Use Haymaker/).hasAttribute("disabled")).toBe(true);
    tap("Use my dice");
    tap("Miss");
    tap("Next strike");
    tap("Use my dice");
    tap("Hit");
    tap(/^Damage at table/);
    expect(saved().moxie).toBe(0);
    expect(saved().swings.map((s) => [s.part, s.spends])).toEqual([
      ["bonus", true],
      ["bonus", false],
    ]);
    tap("Undo");
    expect(saved().swings.at(-1)?.damage).toBeUndefined();
    tap(/On-hit options/);
    await screen.findByRole("button", { name: "Shove" });
    tap("Grapple");
    tap("Shove");
    tap("Done");
    expect(saved().grappleCount).toBe(1);
    expect(screen.getByText(/Hug the problem/)).toBeTruthy();
    expect(saved().swings.at(-1)?.shoved).toBe(true);
    tap("Undo");
    expect(saved().swings.at(-1)?.shoved).toBeUndefined();
  });

  it("holds two enemies on separate hits and remembers which hits were used", async () => {
    const view = await mountSheet();
    tap(/^Attack \+9/);
    tap("Use my dice");
    tap("Hit");
    tap(/On-hit options/);
    await screen.findByRole("button", { name: "Shove" });
    expect(screen.getByText(/DC 17 STR or DEX/)).toBeTruthy();
    tap("Grapple");
    expect(button("Grappled").hasAttribute("disabled")).toBe(true);
    tap("Done");
    tap(/^Damage at table/);
    tap("Next strike");
    tap("Use my dice");
    tap("Hit");
    tap(/On-hit options/);
    await screen.findByRole("button", { name: "Shove" });
    tap("Grapple second");
    expect(button("Hands full").hasAttribute("disabled")).toBe(true);
    tap("Done");
    expect(saved().grappleCount).toBe(2);
    expect(saved().swings.map((s) => s.grappled)).toEqual([true, true]);
    tap("Undo");
    expect(saved().grappleCount).toBe(1);
    expect(saved().swings[1]?.grappled).toBeUndefined();
    tap(/^Redo/);
    view.unmount();
    await mountSheet();
    expect(button("Add a grapple").hasAttribute("disabled")).toBe(true);
    tap("Release one grapple");
    expect(saved().grappleCount).toBe(1);
    tap(/^Damage due.*Attack/);
    tap(/On-hit options/);
    await screen.findByRole("button", { name: "Shove" });
    expect(button("Grappled").hasAttribute("disabled")).toBe(true);
    tap("Done");
    tap("Release one grapple");
    expect(saved().grappleCount).toBe(0);
    expect(button("Release one grapple").hasAttribute("disabled")).toBe(true);
    expect(saved().swings.map((s) => s.spends)).toEqual([true, false]);
  });

  it("carries both grapples into the next turn and rolls Compression Lock once for both", async () => {
    await mountSheet();
    tap("Add a grapple");
    tap("Add a grapple");
    tap(/^Attack \+9/);
    tap("Use my dice");
    tap("Hit");
    tap(/On-hit options/);
    await screen.findByRole("button", { name: "Shove" });
    expect(button("Hands full").hasAttribute("disabled")).toBe(true);
    tap("Done");
    tap("Next turn");
    tap("Skip rolls and start next turn");
    expect(saved().grappleCount).toBe(2);
    expect(saved().swings).toEqual([]);
    tap(/^Compression Lock/);
    vi.mocked(rollDie).mockReturnValueOnce(1);
    fireEvent.click(await screen.findByRole("button", { name: "Roll 1d10+5 for both" }));
    const log = JSON.parse(localStorage.getItem(prefix + "roll-log")!);
    expect(log[0]).toMatchObject({
      label: expect.stringContaining("Compression Lock"),
      total: 6,
    });
    expect(rollDie).toHaveBeenCalledTimes(1);
    expect(saved().turn.action).toBe(false);
    expect(saved().moxie).toBe(5);
    tap("Release one grapple");
    expect(button("Rolled this turn").hasAttribute("disabled")).toBe(true);
    tap("Release one grapple");
    expect(button("Rolled this turn").hasAttribute("disabled")).toBe(true);
    expect(saved().turn.extraDamage).toBe(12);
    tap("Undo");
    tap("Undo");
    tap("Undo");
    tap("Play menu");
    expect(button(/^Compression Lock/)).toBeTruthy();
    expect(saved().turn.extraDamage).toBeUndefined();
  });

  it("refunds a table Haymaker on a hit only once, including after Undo and Redo", async () => {
    await mountSheet();
    tap(/^Attack \+9/);
    tap(/^Use Haymaker/);
    tap("Use my dice");
    expect(saved().moxie).toBe(4);
    tap("Hit");
    expect(saved().moxie).toBe(5);
    tap("Undo");
    expect(saved().moxie).toBe(4);
    tap(/^Redo/);
    expect(saved().moxie).toBe(5);
    tap(/^Max damage/);
    expect(saved().swings[0]?.damage).toMatchObject({ total: 15 });
    expect(rollDie).not.toHaveBeenCalled();
  });

  it("keeps the attack cost, one-use buff and roll together through Undo", async () => {
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({ ...DEFAULT_SHEET, buffs: [makeBuff("bardic")] }),
    );
    await mountSheet();
    tap(/^Attack \+9/);
    vi.mocked(rollDie).mockReturnValueOnce(9).mockReturnValueOnce(3);
    tap("Roll to hit");
    expect(saved().swings[0]?.roll).toMatchObject({ total: 21 });
    expect(saved().buffs).toEqual([]);
    tap("Undo");
    expect(saved().buffs[0]?.kind).toBe("bardic");
    expect(saved().swings).toEqual([]);
    expect(button("Roll to hit").hasAttribute("disabled")).toBe(false);
  });
});

it("previews a resisted hit against temp HP and applies the same result on Enter", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, hp: 65, tempHp: 3, digDeepActive: true }),
  );
  await mountSheet("/hp");
  const amount = await screen.findByRole("textbox", { name: "Damage amount" });
  const preview = screen.getByRole("status", { name: "Resulting hit points" });
  tap("Increase amount by 10");
  tap("Increase amount by 5");
  expect(preview.textContent).toContain("HP 65 → 61");
  expect(saved()).toMatchObject({ hp: 65, tempHp: 3 });
  fireEvent.keyDown(amount, { key: "Enter" });
  expect(saved()).toMatchObject({ hp: 61, tempHp: 0 });
  tap("Undo");
  expect(saved()).toMatchObject({ hp: 65, tempHp: 3 });
});

it("ends both holds when Gary is stunned and restores them together on Undo", async () => {
  localStorage.setItem(prefix + "tab", JSON.stringify("conds"));
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, grappleCount: 2 }),
  );
  await mountSheet();
  tap("Stunned");
  expect(saved().grappleCount).toBe(0);
  expect(
    screen
      .getAllByRole("button", { name: "Add a grapple" })
      .every((control) => control.hasAttribute("disabled")),
  ).toBe(true);
  tap("Undo");
  expect(saved().grappleCount).toBe(2);
  expect(saved().conditions.stunned).toBe(false);
});

it("shows both grapple AC values with Shield of Faith and applies cover only against others", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({
      ...DEFAULT_SHEET,
      grappleCount: undefined,
      holdingGrapple: true,
      buffs: [makeBuff("shield")],
    }),
  );
  localStorage.setItem(prefix + "tab", JSON.stringify("roll"));
  await mountSheet();
  expect(saved().grappleCount).toBe(1);
  expect(
    screen.getAllByRole("button", {
      name: /AC 20 against the grappled target, 22 against others/,
    }).length,
  ).toBeGreaterThan(0);
  expect(button(/^Roll Dexterity save \+6/)).toBeTruthy();
  tap("Held target");
  tap(/^Roll Dexterity save \+4/);
  expect(button(/^Roll Dexterity save \+6/)).toBeTruthy();
  const log = JSON.parse(localStorage.getItem(prefix + "roll-log")!);
  expect(log[0].total).toBe(18);
  tap("Add a grapple");
  expect(
    screen.getAllByRole("button", {
      name: /AC 20 against both grappled targets, 22 against others/,
    }).length,
  ).toBeGreaterThan(0);
  expect(button(/^Roll Dexterity save \+6/)).toBeTruthy();
  tap("Held targets");
  expect(button(/^Roll Dexterity save \+4/)).toBeTruthy();
  tap("Release one grapple");
  tap("Release one grapple");
  expect(screen.queryByRole("group", { name: "Dexterity save against" })).toBeNull();
  expect(button(/^Roll Dexterity save \+4/)).toBeTruthy();
});

it("remembers the skill filter without inventing pins when Favorites is empty", async () => {
  localStorage.setItem(prefix + "show-favorites", "on");
  localStorage.setItem(prefix + "pins", "[]");
  const view = await mountSheet("/roll/skills");
  await screen.findByRole("region", { name: "Skill checks" });
  tap("Pinned 0");
  expect(screen.getByText(/Pin skills in Favorites/)).toBeTruthy();
  tap("All 18");
  view.unmount();
  await mountSheet("/roll/skills");
  const checks = await screen.findByRole("region", { name: "Skill checks" });
  expect(button("All 18").getAttribute("aria-pressed")).toBe("true");
  expect(within(checks).getAllByRole("button")).toHaveLength(18);
});

it("rolls new skills with Exhaustion, ability-specific buffs and one-use Guidance", async () => {
  localStorage.setItem(prefix + "tab", JSON.stringify("roll"));
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({
      ...DEFAULT_SHEET,
      exhaustion: 1,
      buffs: [makeBuff("advantage", { ability: "int" }), makeBuff("guidance")],
    }),
  );
  await mountSheet();
  fireEvent.click(screen.getByRole("tab", { name: "Skills" }));
  await screen.findByRole("region", { name: "Skill checks" });
  vi.mocked(rollDie)
    .mockReturnValueOnce(5)
    .mockReturnValueOnce(16)
    .mockReturnValueOnce(3);
  tap(/^Roll Nature \+2/);
  expect(button(/Nature.*Roll details/)).toBeTruthy();
  tap("All 18");
  tap(/^Roll Sleight of Hand \+1/);
  expect(button(/Sleight of Hand.*Details & Swagger/)).toBeTruthy();
  const log = JSON.parse(localStorage.getItem(prefix + "roll-log")!);
  expect(log).toMatchObject([
    { label: "Sleight of Hand", expression: "1d20 + 1", total: 15 },
    { label: "Nature", expression: "1d20 + 2 + 1d4 (adv)", total: 21 },
  ]);
});

it("restores the same active strike and sheet through Back and Forward", async () => {
  const { router } = await mountSheet("/play");
  tap(/^Attack \+9/);
  tap("Use my dice");
  tap("Hit");
  const strike = saved().swings[0];
  await act(() => router.navigate("/roll/skills"));
  await screen.findByRole("region", { name: "Skill checks" });
  expect(screen.queryByRole("button", { name: /^Damage at table/ })).toBeNull();
  await act(() => router.navigate(-1));
  expect(button(/^Damage at table/)).toBeTruthy();
  expect(saved().swings[0]).toEqual(strike);
  await act(() => router.navigate(1));
  expect(screen.getByRole("region", { name: "Skill checks" })).toBeTruthy();
  tap("Undo");
  expect(saved().swings[0]?.call).toBeUndefined();
});

it("uses the explicit HP route and clears the amount on Back to damage", async () => {
  localStorage.setItem(prefix + "tab", JSON.stringify("gear"));
  const { router } = await mountSheet("/hp");
  const amount = screen.getByLabelText("Damage amount") as HTMLInputElement;
  fireEvent.change(amount, { target: { value: "7" } });
  fireEvent.click(screen.getByRole("tab", { name: "Heal" }));
  const heal = (await screen.findByLabelText("Healing amount")) as HTMLInputElement;
  expect(router.state.location.pathname).toBe("/hp/heal");
  expect(heal.value).toBe("0");
  fireEvent.change(heal, { target: { value: "4" } });
  await act(() => router.navigate(-1));
  expect((screen.getByLabelText("Damage amount") as HTMLInputElement).value).toBe("0");
});

it("clears HP input, repeats deliberately, and keeps confirmations in step with undo", async () => {
  await mountSheet("/hp");
  const amount = await screen.findByRole("textbox", { name: "Damage amount" });
  tap("Increase amount by 10");
  tap("Take 10 damage");
  expect(saved().hp).toBe(93);
  expect((amount as HTMLInputElement).value).toBe("0");
  expect(
    screen.getByRole("status", { name: "Resulting hit points" }).textContent,
  ).toContain("HP 103 → 93");
  expect(screen.getByRole("status", { name: "Recent action" }).textContent).toContain(
    "−10 HP · 103 → 93",
  );
  fireEvent.keyDown(amount, { key: "Enter" });
  expect(saved().hp).toBe(93);
  tap("Repeat 10 damage");
  expect(saved().hp).toBe(83);
  tap("Undo");
  expect(saved().hp).toBe(93);
  expect(screen.queryByText("Damage applied")).toBeNull();
  expect(screen.queryByRole("button", { name: "Repeat 10 damage" })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Heal" }));
  const healing = await screen.findByRole("textbox", { name: "Healing amount" });
  tap("Increase amount by 5");
  tap("Heal");
  expect(screen.getByRole("status", { name: "Recent action" }).textContent).toContain(
    "+5 HP · 93 → 98",
  );
  expect((healing as HTMLInputElement).value).toBe("0");
  expect(saved().hp).toBe(98);
  tap("Repeat 5 healing");
  expect(saved().hp).toBe(103);
  expect(screen.queryByRole("button", { name: "Repeat 5 healing" })).toBeNull();
  tap("Undo");
  expect(screen.queryByText("Healed")).toBeNull();
});

it("marks a knockout once and keeps undo feedback separate", async () => {
  localStorage.setItem(prefix + "sheet", JSON.stringify({ ...DEFAULT_SHEET, hp: 4 }));
  await mountSheet("/hp");
  const amount = await screen.findByRole("textbox", { name: "Damage amount" });
  fireEvent.change(amount, { target: { value: "4" } });
  tap("Take 4 damage");
  const feedback = screen.getByRole("status", { name: "Recent action" });
  expect(feedback.textContent).toContain("Knocked out · 0 HP");
  tap("Undo");
  expect(feedback.textContent).toContain("Undid");
  expect(saved().hp).toBe(4);
});

it("stores initiative and consumed buffs as one step, independent of turn and roll history", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, buffs: [makeBuff("guidance")] }),
  );
  const view = await mountSheet();
  vi.mocked(rollDie).mockReturnValueOnce(14).mockReturnValueOnce(3);
  fireEvent.click(screen.getAllByRole("button", { name: /^Roll initiative/ })[0]!);
  expect(saved().initiative?.total).toBe(20);
  expect(saved().buffs).toHaveLength(0);
  tap("Undo");
  expect(saved().initiative).toBeUndefined();
  expect(saved().buffs).toHaveLength(1);
  tap(/^Redo/);
  tap(/^Attack \+9/);
  tap("Use my dice");
  tap("Miss");
  tap("Next turn");
  view.unmount();
  localStorage.removeItem(prefix + "roll-log");
  await mountSheet();
  expect(saved().initiative?.total).toBe(20);
  fireEvent.click(screen.getAllByRole("button", { name: "Clear initiative" })[0]!);
  expect(saved().initiative).toBeUndefined();
});

it.each([
  [64, 2, 0, 40, 36],
  [95, 2, 0, 71, 0],
  [48, 2, 70, 48, 46],
  [52, 5, 0, 28, 36],
])(
  "offers Unbowed only for the current hit at %i HP, keeping Undo separate",
  async (hp, moxie, tempHp, after, tempAfter) => {
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({
        ...DEFAULT_SHEET,
        hp,
        moxie,
        tempHp,
        session: beginSession("Encounter"),
      }),
    );
    await mountSheet("/hp");
    const amount = await screen.findByLabelText("Damage amount");
    fireEvent.change(amount, { target: { value: "24" } });
    tap("Take 24 damage");
    const offer = button(/^Use Unbowed/);
    expect(offer.textContent?.includes("Temp HP")).toBe(
      tempAfter > Math.max(0, tempHp - 24),
    );
    expect(saved().turn.reaction).toBe(false);
    fireEvent.click(offer);
    expect(saved()).toMatchObject({
      hp: after,
      moxie: 5,
      tempHp: tempAfter,
      bloodiedUnbowed: false,
      turn: { reaction: true },
      session: { taken: 24, moves: [{ name: "Bloodied But Unbowed", count: 1 }] },
    });
    tap("Undo");
    expect(saved()).toMatchObject({
      hp: after,
      moxie,
      tempHp: Math.max(0, tempHp - 24),
      bloodiedUnbowed: true,
      turn: { reaction: false },
    });
    expect(screen.queryByRole("button", { name: /^Use Unbowed/ })).toBeNull();
    tap("Undo");
    expect(saved()).toMatchObject({ hp, moxie, tempHp });
  },
);

it.each([
  { hp: 24 },
  { moxie: 5 },
  { bloodiedUnbowed: false },
  { turn: { ...DEFAULT_SHEET.turn, reaction: true } },
  { conditions: { ...DEFAULT_SHEET.conditions, stunned: true } },
])("hides ineligible or empty reaction offers after damage (%j)", async (change) => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, moxie: 2, ...change }),
  );
  await mountSheet("/hp");
  const amount = await screen.findByLabelText("Damage amount");
  fireEvent.change(amount, { target: { value: "24" } });
  tap("Take 24 damage");
  expect(screen.queryByRole("button", { name: /^Use Unbowed/ })).toBeNull();
});

it("shows the active target, penalty and roll sources without changing the sheet", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({
      ...DEFAULT_SHEET,
      grappleCount: 1,
      exhaustion: 1,
      conditions: { grappled: true, poisoned: true },
    }),
  );
  await mountSheet();
  tap(/^Attack \+7/);
  const effects = screen.getByRole("region", { name: "Active effects" });
  expect(effects.textContent).toContain("Strike +7 Dis");
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  tap("Mutual grapple");
  expect(effects.textContent).toContain("Strike +7 Normal");
  expect(effects.textContent).not.toContain("Attack +7 Dis");
  tap(/To hit \+7 .*Show calculation/);
  const panel = screen.getByRole("dialog", { name: "Attack roll" });
  await within(panel).findByText("Strength");
  for (const source of [
    "+5",
    "Proficiency",
    "+4",
    "Exhaustion",
    "−2",
    "Grappler",
    "Poisoned",
    "cancel",
  ])
    expect(panel.textContent).toContain(source);
  fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
  tap("My grappler");
  expect(effects.textContent).toContain("Strike +7 Dis");
  fireEvent.click(
    within(screen.getByRole("region", { name: "Attack" })).getByRole("button", {
      name: "Add advantage",
    }),
  );
  expect(effects.textContent).toContain("Strike +7 Normal");
  tap("Play menu");
  expect(effects.textContent).toContain("Attack +7 Dis");
  expect(saved().swings).toHaveLength(0);
  expect(rollDie).not.toHaveBeenCalled();
});

it("keeps two physical entries separate and discards each draft when committed", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, buffs: [makeBuff("bardic")] }),
  );
  await mountSheet();
  const total = () =>
    screen.getByLabelText<HTMLInputElement>("Total damage including modifiers");
  const used = () =>
    screen.getByRole<HTMLInputElement>("checkbox", { name: /Used Bardic/ });
  tap(/^Attack \+9/);
  tap("Use my dice");
  fireEvent.click(used());
  tap("Other strikes");
  tap(/^Fisticuffs Bonus/);
  tap("Use my dice");
  expect(used().checked).toBe(false);
  tap("Hit");
  fireEvent.change(total(), { target: { value: "7" } });
  tap("Other strikes");
  tap(/^Attack Call hit or miss/);
  expect(used().checked).toBe(true);
  tap("Hit");
  expect(saved().buffs).toHaveLength(0);
  expect(total().value).toBe("");
  fireEvent.change(total(), { target: { value: "12" } });
  expect(saved().swings.every((s) => !s.damage)).toBe(true);
  tap("Other strikes");
  tap(/^Fisticuffs Damage due/);
  tap("Save 7 damage");
  tap("Choose follow-up");
  tap(/^Attack Damage due/);
  tap("Save 12 damage");
  expect(saved().swings.map((s) => s.tableTotal)).toEqual([12, 7]);
  tap("Undo");
  expect(total().value).toBe("");
  expect(saved().swings.map((s) => s.tableTotal)).toEqual([undefined, 7]);
  expect(rollDie).not.toHaveBeenCalled();
});

it("records a physical total and spends only confirmed inspiration, with separate Undo steps", async () => {
  const buffs = [makeBuff("bardic"), makeBuff("bless"), makeBuff("resistance")];
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, buffs, session: beginSession("Dungeon") }),
  );
  await mountSheet();
  tap(/^Attack \+9/);
  tap("Use my dice");
  fireEvent.click(screen.getByRole("checkbox", { name: /Used Bardic/ }));
  tap("Hit");
  expect(saved().buffs.map((b) => b.kind)).toEqual(["bless", "resistance"]);
  const input = screen.getByLabelText("Total damage including modifiers");
  fireEvent.change(input, { target: { value: "10000" } });
  expect(button("Enter 0–9999 damage").hasAttribute("disabled")).toBe(true);
  expect(saved().swings[0]?.damage).toBeUndefined();
  fireEvent.change(input, { target: { value: "12" } });
  tap("Save 12 damage");
  expect(saved().session).toMatchObject({ dealt: 12, manual: 0 });
  expect(saved().swings[0]).toMatchObject({ tableTotal: 12, damage: "table" });
  tap("Undo");
  expect(saved().session).toMatchObject({ dealt: 0, manual: 0 });
  expect(saved().swings[0]?.damage).toBeUndefined();
  tap("Undo");
  expect(saved().buffs).toHaveLength(3);
  tap("Hit");
  expect(saved().buffs).toHaveLength(3);
  fireEvent.change(screen.getByLabelText("Total damage including modifiers"), {
    target: { value: "0" },
  });
  tap("Save 0 damage");
  expect(saved().swings[0]?.tableTotal).toBe(0);
  expect(rollDie).not.toHaveBeenCalled();
});

it.each([
  [1, 0, 2],
  [20, 1, 0],
  [8, 0, 0],
])(
  "uses a physical death save of %i, its chosen bonuses, and Undo",
  async (face, hp, failures) => {
    const buffs = [makeBuff("resistance"), makeBuff("bless"), makeBuff("bardic")];
    localStorage.setItem(
      prefix + "sheet",
      JSON.stringify({
        ...DEFAULT_SHEET,
        hp: 0,
        buffs,
        conditions: { unconscious: true },
      }),
    );
    await mountSheet("/hp");
    fireEvent.click(await screen.findByRole("button", { name: "Use my dice" }));
    const input = screen.getByLabelText("Kept d20");
    const save = button("Record death save");
    fireEvent.change(input, { target: { value: "21" } });
    expect(save.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(/Resistance.*One use/), {
      target: { value: "5" },
    });
    fireEvent.change(input, { target: { value: "8" } });
    expect(save.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(/Resistance.*One use/), {
      target: { value: "2" },
    });
    fireEvent.change(input, { target: { value: String(face) } });
    fireEvent.click(save);
    expect(saved()).toMatchObject({
      hp,
      deathFailures: failures,
      deathSuccesses: face === 8 ? 1 : 0,
    });
    expect(saved().buffs.map((b) => b.kind)).toEqual(
      face === 8 ? ["bless", "bardic"] : ["resistance", "bless", "bardic"],
    );
    expect(rollDie).not.toHaveBeenCalled();
    const log = JSON.parse(localStorage.getItem(prefix + "roll-log")!);
    expect(log[0]).toMatchObject({
      label: "Death save · Table",
      total: face === 8 ? 10 : face,
    });
    expect(log[0].faces).toBeUndefined();
    tap("Undo");
    expect(saved()).toMatchObject({ hp: 0, deathFailures: 0, deathSuccesses: 0 });
    expect(saved().buffs).toHaveLength(3);
  },
);

it("counts a physical total once and corrects it after reload without inventing a roll", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, session: beginSession("Dungeon") }),
  );
  const view = await mountSheet();
  tap(/^Attack \+9/);
  tap("Use my dice");
  tap("Hit");
  tap(/^Damage at table/);
  expect(saved().session).toMatchObject({ dealt: 0, manual: 1 });
  const enter = (n: string) => {
    fireEvent.change(screen.getByLabelText("Total damage including modifiers"), {
      target: { value: n },
    });
    tap("Save total");
  };
  tap("Enter total");
  enter("12");
  expect(turnDamage(saved())).toEqual({ dealt: 12, manual: 0 });
  expect(saved().session).toMatchObject({ dealt: 12, manual: 0 });
  view.unmount();
  await mountSheet();
  tap(/^Edit turn usage/);
  tap("Edit total");
  enter("0");
  expect(turnDamage(saved())).toEqual({ dealt: 0, manual: 0 });
  expect(saved().session).toMatchObject({ dealt: 0, manual: 0 });
  tap("Edit total");
  tap("Clear total");
  expect(saved().session).toMatchObject({ dealt: 0, manual: 1 });
  tap("Done");
  tap("Undo");
  expect(saved().swings[0]?.tableTotal).toBe(0);
  tap("Undo");
  expect(saved().session).toMatchObject({ dealt: 12, manual: 0 });
  tap("Next turn");
  expect(saved().session).toMatchObject({ dealt: 12, manual: 0 });
  expect(turnDamage(saved())).toEqual({ dealt: 0, manual: 0 });
  expect(rollDie).not.toHaveBeenCalled();
  expect(localStorage.getItem(prefix + "roll-log")).toBe("[]");
});

it("resumes the exact pending step from the Play tab, including a second strike", async () => {
  const { router } = await mountSheet();
  async function resume(label: string) {
    await act(() => router.navigate("/hp"));
    await screen.findByLabelText("Damage amount");
    const play = screen.getAllByRole("tab", { name: "Play" })[0]!;
    expect(play.getAttribute("aria-description")).toBe(label);
    await act(async () => {
      fireEvent.click(play);
    });
  }
  tap(/^Attack \+9/);
  tap("Use my dice");
  tap("Play menu");
  await resume("Call hit or miss");
  tap("Hit");
  await resume("Damage due");
  tap(/^Damage at table/);
  await resume("Second strike available");
  expect(screen.getByText("Strike 2 of 2")).toBeTruthy();
  expect(saved().swings).toHaveLength(1);
  expect(rollDie).not.toHaveBeenCalled();
});

it("protects a paid Haymaker before the first roll, even after reopening", async () => {
  const view = await mountSheet();
  tap(/^Attack \+9/);
  tap(/^Use Haymaker/);
  tap("Next turn");
  expect(screen.getByRole("dialog", { name: "Unfinished moves" }).textContent).toContain(
    "1 Moxie paid",
  );
  tap("Keep playing");
  expect(saved()).toMatchObject({ moxie: 4, turn: { haymaker: true } });
  view.unmount();
  await mountSheet();
  tap("Next turn");
  tap("Hit · refund 1");
  expect(saved()).toMatchObject({ moxie: 5, turn: { haymaker: false } });
  tap("Start next turn");
  expect(rollDie).not.toHaveBeenCalled();
  expect(saved().moxie).toBe(5);
});

it("can settle Swagger without repeating the check, or explicitly skip and undo", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({
      ...DEFAULT_SHEET,
      moxie: 4,
      turn: { ...DEFAULT_SHEET.turn, swagger: "saved" },
    }),
  );
  await mountSheet();
  tap("Next turn");
  tap("Skip decisions and start next turn");
  expect(saved()).toMatchObject({ moxie: 4, turn: { swagger: null } });
  tap("Undo");
  tap(/^Edit turn usage/);
  tap("Still failed");
  expect(saved()).toMatchObject({ moxie: 5, swagger: false, turn: { swagger: null } });
  expect(rollDie).not.toHaveBeenCalled();
});

it("applies both sides of a grapple to one strike and marks a tie's dropped die", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, grappleCount: 2, conditions: { grappled: true } }),
  );
  await mountSheet();
  tap(/^Attack \+9/);
  tap("Held target");
  expect(screen.getByText("Advantage and disadvantage cancel")).toBeTruthy();
  tap("Mutual grapple");
  expect(screen.getByText(/Advantage: Grappler/)).toBeTruthy();
  tap("Roll to hit");
  const entry = JSON.parse(localStorage.getItem(prefix + "roll-log")!)[0];
  expect(entry.faces).toEqual([
    { sides: 20, value: 14 },
    { sides: 20, value: 14, dropped: true },
  ]);
  expect(saved().swings[0]).toMatchObject({ targetHeld: true, targetGrappler: true });
  tap("Miss");
  tap("Next strike");
  expect(button("Other").getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText(/Disadvantage: Grappled/)).toBeTruthy();
});

it("ignores only the grappler penalty and keeps disadvantage from Poisoned", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({ ...DEFAULT_SHEET, conditions: { poisoned: true, grappled: true } }),
  );
  await mountSheet();
  tap(/^Attack \+9 Disadvantage/);
  tap("My grappler");
  expect(screen.getByText("Disadvantage: Poisoned")).toBeTruthy();
  vi.mocked(rollDie).mockReturnValueOnce(8).mockReturnValueOnce(12);
  tap("Roll to hit");
  expect(saved().swings[0]?.roll).toMatchObject({ total: 17 });
});

it("lets active effects be removed independently while unconscious at zero HP", async () => {
  localStorage.setItem(
    prefix + "sheet",
    JSON.stringify({
      ...DEFAULT_SHEET,
      hp: 0,
      exhaustion: 2,
      buffs: [makeBuff("bless")],
      conditions: { poisoned: true },
    }),
  );
  await mountSheet("/status");
  fireEvent.click(await screen.findByRole("button", { name: /^Active effects/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Remove Poisoned" }));
  tap("Remove a level of exhaustion");
  tap(/^Remove Bless/);
  expect(saved()).toMatchObject({
    hp: 0,
    exhaustion: 1,
    buffs: [],
    conditions: { poisoned: false },
  });
  expect(screen.queryByRole("button", { name: "Remove Unconscious" })).toBeNull();
  expect(
    within(screen.getByRole("dialog", { name: "Active effects" })).getByText("At 0 HP"),
  ).toBeTruthy();
});
