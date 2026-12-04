# Gary Grapplesauce — combat tool

Phone-friendly play aid for **Gary Grapplesauce** at the table. Live at [jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat).

## Who is Gary?

- **Player:** ClericOfWisdom (this tool’s owner)
- **Campaign:** Anthology — Tomb of Annihilation (DM Devaio)
- **Sheet:** [D&D Beyond 173364108](https://www.dndbeyond.com/characters/173364108) — **use the live sheet**, not PDF exports (items often don’t print)
- **Class:** Pugilist 9 · Squared Circle (Sterling Vermin / Partnered Content)
- **Species / background:** Human · Farmer
- **Feats:** Tavern Brawler (origin), Grappler, Mage Slayer, Tough
- **Vibe:** Bald gym-bro farmer, soft-looking, empty kind stare. Gym lexicon (Cardio, spot, hug). Soft comedy, not mean.

### Live numbers (magic items on)

These are computed, not typed in: `rules/stats.ts` builds them from base stats (Str 8, Dex 16, Con 17, Int 10, Wis 14, Cha 12; proficiency +4; Str/Con save proficiency; Athletics expertise; Iron Chin 12 + Con; HP 76 + 9 × Con) plus whatever is equipped in the Gear tab. With the belt, wraps, and towel on, they come out to:

|                                   |                                                   |
| --------------------------------- | ------------------------------------------------- |
| Str / Dex / Con / Int / Wis / Cha | **21** / 16 / 17 / 10 / 14 / 12                   |
| HP                                | **103**                                           |
| AC                                | **18** (Iron Chin 15 + Wrist Wraps +2 + Towel +1) |
| Unarmed                           | **+9 / 1d10+5** (Fisticuffs d10)                  |
| Athletics                         | **+13** (expertise)                               |
| Saves                             | Str **+10**, Con **+8**, others include Cloak +1  |
| Moxie                             | **5** (short rest)                                |

### Attuned items (3/3)

| Item                        | Rename       | Effect                  |
| --------------------------- | ------------ | ----------------------- |
| Belt of Hill Giant Strength | Lifting Belt | Str → 21                |
| Bracers of Defense          | Wrist Wraps  | +2 AC (no armor/shield) |
| Cloak of Protection         | The Towel    | +1 AC and saves         |

Inventory flavor (no attunement): Pull-up Bar (Immovable Rod), Brass Knuckles, Water Bottle.

Point-buy joke: **Str 8 without the belt.**

## UI layout (keep this shape)

Three tabs so the screen isn’t a wall of controls:

| Tab       | Job                                                                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Play**  | Combat decision tree (timing → goal/reaction → Action / BA / Reaction)                                                                                     |
| **Hit**   | Hit points, split into Damage and Heal                                                                                                                     |
| **Roll**  | Saves, checks, unarmed attack, and hit dice — bonuses include conditions                                                                                   |
| **Conds** | Effects on Gary (auto-calculated) + 2024 conditions + Exhaustion 0–6                                                                                       |
| **Rest**  | Once-per-rest toggles + Short / Long rest                                                                                                                  |
| **Gear**  | Gary’s numbers from gear, plus inventory (`screens/Gear.tsx`): coins, items with quantity, nickname → real item, effects, equip switch, attunement (max 3) |
| **Bio**   | Personality & biography, plus optional AI “Say it like Gary” lines (`screens/Bio.tsx`)                                                                     |

### Bio tab behavior (`screens/Bio.tsx`)

- **Personality & biography**: concept, personality, voice/catchphrases, ideals, bonds, flaws, backstory. Seeded from “Who is Gary?” above; ideals/bonds/flaws start blank for the player. Persisted under `bio` (in backups).
- **Say it like Gary**: optional situation text + six quick asks (battle cry, taunt, hype ally, reply, took a hit, victory) or a free “fits the situation” line. The prompt includes the whole bio plus live state (`personaStatus`: HP/bloodied, Moxie, temp HP, Dig Deep, Exhaustion, conditions). Last 20 lines persisted under `voice-log`.
- **AI is bring-your-own-key**, called straight from the browser (`src/lib/ai.ts`). The free default is **Groq** (`openai/gpt-oss-120b` on the Free plan; no card). Also: **Gemini** (Google AI Studio key — a Gemini Pro subscription is the chat app, not the API), Anthropic, OpenAI, **Grok / xAI** (API is prepaid, not the free grok.com chat; CORS may block the browser), or any **OpenAI-compatible** URL (OpenRouter, Ollama, LM Studio). The key is stored under `table-tools-secret:ai`, outside the `table-tools:` prefix, so backups never include it. No server, no key in the repo. The live HTTPS site cannot call a plain HTTP host (mixed content), so a Pi running Ollama on `http://` will not work from GitHub Pages.

### Gear tab behavior

- **Gary’s numbers** card: all six scores, then AC, to hit, damage, Str save, Athletics, initiative, speed, max HP. Each tile shows how much gear adds (“+13 gear” / “base”). Hover or long-press a tile to see which items are responsible. Values pop when they change.
- Items can carry **effects**: AC, all saves, all ability checks (also skills and initiative), unarmed attack, unarmed damage, speed, initiative, “Str becomes N” (no effect if already higher), or “Str ±N”. Effects count only while the item is **equipped**, has quantity > 0, and is **attuned** if it requires attunement.
- The **switch** on a row equips / takes off an item (only shown on items with effects). Equipping an attunement item also attunes it if a slot is free; otherwise the row says “Not attuned (3/3 used)”.
- Typing or picking a known magic item (Belt of Giant Strength, Gauntlets of Ogre Power, Amulet of Health, Headband of Intellect, Bracers of Defense, Cloak/Ring of Protection, Stone of Good Luck, Ioun Stones) as the name or real item fills in its effects (`MAGIC_ITEMS` in `rules/inventoryData.ts`).
- Everything downstream follows: header stats, Roll tab bonuses, plan text (Brace Up, Compression Lock, Mage Slayer), dice buttons, bloodied threshold, and max HP (Con items). If max HP drops below current HP, current HP is capped.
- Seeded from the attuned items above; saved inventories from before effects existed get them filled in by item id / real-item name (`normalizeInventory`). Persisted under `inventory` (with undo history).
- Add box on top; new items go to the top of a fixed-height list that scrolls on its own, so adding never moves the page.
- Tap an item to edit name, real item, effects, notes, attunement, or remove it (no confirm; Undo brings it back). Quantity 0 keeps the item, dimmed.

Always visible above tabs: **HP bar**, **Moxie dots**, and three status sections, all fixed-size so changes never move the page (no sideways carousels; everything is visible at a glance):

- **Ready** — three permanent tiles (Unbowed, Swagger, Dig Deep): green check = ready, dim + struck = used, gold = Dig Deep on. Tap for the rules.
- **Now** — Bloodied, Exhaustion, and conditions in a 3 × 2 slot grid. More than 6 → the last slot becomes “+N more” (opens Conds details).
- **Effects** — what those mean for Gary’s numbers, 2 × 2 slots, same “+N more” rule, plus **Details**.

**Resistance and temp HP** (the disclosure under the outcome): how the hit lands (Auto / Full / Half / None / Double), add the typed amount as temp HP, clear temp, or fill HP.

### Persistence

Everything important is in IndexedDB under `table-tools:gary-grapplesauce-combat:*` (sheet, damage UI prefs, active tab, undo history). The first open copies an older `localStorage` copy and leaves it in place. Same browser and phone keep the last session. A failed save stays on a banner until reload; use Backup before closing the page.

### Undo / history

The sheet and the inventory use `useUndoableState` (`src/lib/useUndoableState.ts`), so every change (damage, rests, plan “Spend” buttons, Moxie taps, conditions, gear edits) lands on a timeline saved next to the value (`sheet-history`, `inventory-history`, last 40 steps each).

- Floating pill, bottom left: **Undo**, **Redo**, **History**. Always rendered; disabled when there’s nothing to do. A short toast says what was undone.
- **History** drawer merges both timelines by time, labelled in plain words (“HP 103 → 88”, “Added Torch”). **Go back** undoes that change and everything after it; undone steps stay listed with **Redo** until a new change replaces them. **Clear history** drops the whole stack (undo and redo) and leaves the current sheet and gear alone.
- Quick repeat taps on the same thing merge into one step (sheet within 0.6 s, gear within 4 s, so typing a note is one step).
- ⌘Z / Ctrl+Z undo, ⇧⌘Z / Ctrl+Y redo (ignored while typing in a field).
- Undo/redo re-enables the plan’s apply button. Roll log, dice, tab, and Bio aren’t tracked.
- Labels come from `describeSheetChange` (`rules/sheet.ts`) and `describeInventory` (`rules/inventoryData.ts`); add new sheet fields there.

### Decision tree behavior

- **Abilities** (`rules/ability.ts`) are one record per move: cost, trigger, effects, chips, and the glossary line. `rules/actions.ts` re-exports that catalog. A trigger of `choose` or `as-you-attack` is “Before you swing.” `on-hit` is “When you hit.” Anything else is “When it comes up.” Haymaker is called as you attack, before you know the result. Hard Knocks, the push, and Stop and Drop wait for a hit. Dig Deep can be taken with nothing having happened. The glossary copies those records, and keeps separate entries only for things that are not buttons (Moxie, Iron Chin, Bloodied, Squared Circle). Every move is in at least one plan. **All actions** on the Play tab adds custom moves.
- **Playbooks** (`rules/playbooks.ts`) are situations that only name those action ids. My turn lists them (including Meat Shield, caster shutdown, comeback). Reaction and Failed roll use the same list. Custom playbooks show up beside the built-in ones.
- The Play landing also lists every move under Action, Bonus, Reaction, and Other. Each move shows short named chips; tap one for the rules. The same ⓘ sits on Hard Knocks, Endanger, Provoke, Push, Grapple, and Shove after a hit, and on every move in the list, even when the button is off. Playbook buttons are the situation name, with ⓘ for what is inside. Meat Shield’s half cover is free while **Holding a grapple** is on (status card): +2 AC and +2 Dex saves against anyone you are not grappling. The Meat Shield button only spends 1 Moxie to redirect a miss. Rolling a move’s dice the first time spends that move (Moxie included). Another swing of the same move does not spend it again. Undo puts Action, Bonus, or Reaction back only when the undone step is that first roll. Attack and One-Two allow two to-hit rolls; after the second is called, To hit and Hit stay off until New turn. **Straight / Adv / Dis** beside a d20 sets advantage or disadvantage for that next roll, then returns to Straight. It cancels with advantage or disadvantage Gary already has.
- Each plan’s moves are buttons under the part of the turn they belong to (Action, Bonus Action, or Reaction). “Shut down the caster” puts Stick and Move and One-Two under Bonus Action, above the free Mage Slayer reaction. Tapping one spends the cost and shows the result there: Brace Up and Swagger roll and apply immediately; attack moves then offer to-hit and damage.
- Live plans recompute when Moxie changes (e.g. Damage focus ↔ free Fisticuffs).

### Hit tab behavior

- **Damage** and **Heal** are separate. The amount carries across. Enter applies the one you’re on.
- Keyboard amount field (↑/↓ = ±1).
- Damage types: all 13 5e types, on Damage only.
- **Auto** effectiveness: if Dig Deep is active and type is B/P/S → resistant (½), magical or not. While it is active, Exhaustion below 6 does not change Gary’s numbers.
- **Magical** toggle (B/P/S only, remembered like the type): notes the hit. It does not bypass Dig Deep. Petrified still resists everything.
- Manual override: normal / resistant / immune / vulnerable.
- Temp HP absorbs before real HP; alerts explain immune / resist / vuln / bloodied.
- At 0 HP, Heal shows death saves (3 successes stabilize, 3 failures kill, a 20 wakes him at 1 HP, a 1 is two failures). Healing that raises HP clears them. A hit while already at 0 HP is one failure, or two if Critical hit is on. Damage equal to his max HP kills outright.
- **Rest:** Spend hit die rolls 1d10 + Con (minimum 0), adds it to HP, and uses one of 9 dice. Short rest does not refill them. Long rest does. **Reset sheet** (tap twice) restores the fresh sheet, including Exhaustion 0 and death saves. Gear and biography stay. Undo can take the reset back.

### Conditions behavior

`rules/conditions.ts` holds the 2024 condition text ([Rules Glossary](https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary)) and `computeConditionEffects`, which turns active conditions + Exhaustion into Gary’s numbers:

- Attack, Athletics, all six saves, Initiative: Exhaustion −2 × level; Advantage/Disadvantage sources listed (they cancel per the rules).
- Str/Dex auto-fail (Paralyzed, Petrified, Stunned, Unconscious); Dex save Disadvantage (Restrained).
- Attacks vs. Gary split by within / beyond 5 ft (Prone), auto-crit within 5 ft (Paralyzed, Unconscious).
- Speed: 30 − 5 × Exhaustion, 0 from Grappled/Restrained/Paralyzed/Petrified/Unconscious.
- Incapacitated family → no Action/BA/Reaction: Play tab warns, Bloodied But Unbowed is locked.
- Petrified → Hit tab auto-resists all damage.
- **Exhaustion 6 = death** (2024 rule). At 6 the decision tree hides, the header/status say dead, and Long rest is disabled. At 5 the Play tab warns “one level from death”.
- **Dig Deep again** restores the use with no action and costs 1 Exhaustion. Turning the resistance on is still a Bonus Action. Refused when the Exhaustion would reach 6.

### Roll tab

Buttons use the same condition math as the effects card (Exhaustion −2 per level, Advantage / Disadvantage, auto-fail saves). Each button shows the bonus you’ll actually roll.

| Button         | Bonus before Exhaustion                                          |
| -------------- | ---------------------------------------------------------------- |
| Saves          | Str +10, Dex +4, Con +8, Int +1, Wis +3, Cha +2 (Towel included) |
| Ability checks | Str +5, Dex +3, Con +3, Int +0, Wis +2, Cha +1                   |
| Skills         | Athletics +13, Perception +6, Insight +6                         |

Initiative is the row under AC and Speed, with its own advantage switch. A condition or an ally advantage buff colors that row, and the save and check tiles, even when the switch is still on Straight. Hover the bonus to see why. To hit, damage, and crit stay on the Play swing.

A **Dice** button floats in the bottom-right corner. Each die is one tile: − on the left, + on the right, and the count in the middle, so a die is added or removed without leaving that tile. Up to 20 of each of d4, d6, d8, d10, d12, d20, and d100, then a modifier, then roll. The tray has a fixed height and only the log scrolls, so nothing moves while you build or roll. **Reset** empties the pool and **Clear log** empties the history. It does not change HP.

Every roll also throws 3D dice across the screen (`src/ui/DiceShow.tsx`, `@3d-dice/dice-box-threejs`) with a short synthesized clatter (`src/ui/diceSound.ts`). The box is the build that can be told which face to land on; `@3d-dice/dice-box` lets the physics pick the number. The faces come from the same `crypto.getRandomValues` roll that is written to the log (`faces` on the entry); the animation only lands on those faces. It is a fixed overlay that does not take clicks, so the next button still works while the dice are up. Press Escape to clear them early. Stay keeps them up until the next roll or Escape. **Settings** in the header (not the tray) remembers **Show dice** (`dice-motion`), **Sound** (`dice-sound`), and how long they stay after they land (`dice-hold`, at least 3 seconds, default 5, or **Stay** until the next roll). Every place that prints a roll — the log, the Roll tab, What you can do, hit dice, death saves, Brace Up, and Swagger — shows a spinner and the dice notation until those dice stop. Then the face and the total appear. The total stays in the log either way, and the closed Dice button in the bottom-right shows that same total. Advantage shows both d20s. A d100 is two dice, as at the table: a tens die (00–90) and a ones die (0–9). 00 and 0 is 100. There is no server — the sheet stays offline.

**Every roll is logged in one place.** Roll tab saves/checks/attacks/damage/Swagger, the Play-plan dice (to-hit, damage, Brace Up, Swagger), and the tray all write to the shared log in `rules/rollLog.ts` (React context provided by `GaryCombatTool`, persisted under `roll-log`, last 50). The tray's **Latest roll** box shows the newest roll from anywhere with how long ago it was. The **Roll log** under it lists every roll including that one (gold-outlined, tagged “Latest”), each with its time ago; hover or long-press a row for the exact time. Crits are gold, misses and auto-fails red.

**Crit toggle.** One shared flag (persisted under `crit`) shown as a **Crit** button next to every Damage button. A natural 20 on an attack turns it on, any other attack roll turns it off, and a damage roll uses it (2d10+5) and then turns it off. Tap it to set it by hand (e.g. hitting a Paralyzed target within 5 ft).

On a Play plan, to-hit, damage, Brace Up, and Swagger sit under the action they belong to.

Str/Dex/Con/Cha checks (including Athletics) offer **Add Swagger +1d10** while that use is ready. Blinded/Deafened don’t auto-fail every check — the tab says which ones need sight or hearing.

The status card shows short “Effects” chips. Under Gary’s name the glance row is AC, initiative, and speed. **Init**, under AC and Speed, rolls initiative (a Dexterity check, so Guidance can ride it) and has the advantage switch. Athletics is with the other checks on the Roll tab. The attack bonus and damage die are printed on the Play swing. Base stats live in `BASE` in `rules/stats.ts` (update on level-up or ASI); item bonuses come from the Gear tab.

**Buffs** (the row under the grapple switch) are spells other people put on Gary: Guidance, Resistance, Bless, Bardic Inspiration, advantage on one ability’s checks, and Shield of Faith (+2 AC). Armed buffs are added on the roll they match: Guidance on a check or initiative, Resistance on a save (including a death save), Bless on an attack or save, Bardic Inspiration on any of those, advantage on checks with that ability. One-shot dice then drop off. Pause a chip first if that roll should not spend it. A natural 1 or natural 20 on an attack or death save does not spend a one-shot die. Bless and Shield of Faith stay until removed. A short or long rest clears them.

**This turn** on the Play tab is Action / Bonus / Reaction, each Ready or Used. Tap a chip to mark it yourself. Using a move marks its part, and **New turn** clears the three plus Hard Knocks and the tavern push. The sheet does not know a target’s AC or a check’s DC. After an attack roll, a natural 20 counts as a hit and a natural 1 as a miss; otherwise tap Hit or Miss. A hit unlocks Hard Knocks (once), Push 5 ft (once), Grapple, and Shove.

## Limited uses (track in Rest)

| Feature              | Cadence                    | Notes                                                                                                                          |
| -------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Moxie                | Short rest                 | Pool of 5                                                                                                                      |
| Bloodied But Unbowed | 1 / short or long rest     | Reaction when you take damage → refill Moxie. Temp HP 36 only if bloodied                                                      |
| Swagger Streak       | until a still-failed check | Spend 1 Moxie to add 1d10 to a failed Str/Dex/Con/Cha check. Refund and lock only if it still fails                            |
| Dig Deep             | 1 / long rest              | BA → resist B/P/S and ignore Exhaustion below 6 for 10 min. Restoring the use is no action and costs 1 Exhaustion (never to 6) |

Short rest: Moxie full, Bloodied + Swagger ready, clear Dig Deep active, temp HP, and buffs (conditions stay).  
Long rest: full HP/uses reset, clear conditions, Exhaustion −1 (2024-style).

## Table voice (optional)

When unsure: punch, then offer a spot. Signature lines live on the DDB notes (“Cardio.”, “HEY.”, “Sit Down.”).

## Tooltips / glossary

Tap any **ⓘ** next to a feature name (or open the **Rules glossary** drawer on the Play tab). Copy lives in `rules/glossary.ts`, primarily from the official Sterling Vermin Pugilist 2024 D&D Beyond announcement:

https://www.dndbeyond.com/posts/2130-the-pugilist-class-comes-brawling-onto-d-d-beyond

Gary-specific math (e.g. Brace Up `1d10+12`, Bloodied temp HP 36) is annotated in those blurbs. If the live class text on DDB differs, prefer the character sheet and update `rules/glossary.ts`.

## Editing this tool

`Tool.tsx` is the front door: the sheet, the gear, the open tab, and the roll log. It renders the header and one screen.

| Folder     | What lives there                                                                                                                                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rules/`   | No markup. The sheet, damage, plans, abilities, playbooks, conditions, buffs, dice, the turn, spending, costs, stats, gear numbers, and the glossary. Tests sit next to the file. `rules/stats.ts`, `rules/turn.ts`, and `rules/rollLog.ts` also hold the React context the screens read.          |
| `screens/` | One file per thing on the phone. `Play.tsx` is the timing and goal flow. `Hit.tsx`, `Roll.tsx`, `Status.tsx`, `Conds.tsx`, `Rest.tsx`, `Gear.tsx`, and `Bio.tsx` are the other tabs and the header. `advantage.tsx` is the Straight / Adv / Dis switch, shared by the header, Hit, Roll, and Play. |

- Home card: `meta.ts`
- Shared chrome: `src/ui` (Card, Button, Stat, Accordion, Drawer…), persistence: `src/lib/usePersistentState.ts`
- Styling: Tailwind v4 utilities in markup; palette and fonts are `@theme` tokens in `src/styles.css` (`void` #0B0C10, `surface` #1F2833, `gold` #C5A059, `crimson`; Cinzel headings, Inter body). Icons are `lucide-react`.
- Long reference text (cheat sheet, Pugilist glossary, condition reference) lives in slide-out drawers, not inline
- Register only via `src/tools/registry.ts` (already registered)
- After changes in this repo: `jj describe`, move `main` to `@`, then `bun run push -- --bookmark main`

Do not rely on Cursor `.canvas.tsx` copies — this React tool is the source of truth for the hosted UI.
