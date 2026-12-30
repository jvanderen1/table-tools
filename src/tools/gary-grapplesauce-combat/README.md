# Gary Grapplesauce — combat tool

Phone-friendly play aid for **Gary Grapplesauce** at the table. Live at [jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat).

## Gary’s reactions

Tap Gary’s avatar to open the full-body viewer and try a move without editing the sheet. This works even with **Gary’s reactions** set to **Off**, the default on each device. Choose **Portrait** or **Full body** in Settings to see reactions on the sheet.

Gary breathes and glances around between moves. Turn off **Breathing between moves** to keep just the reactions. The idle animation pauses when Gary is offscreen, behind a drawer or in a hidden tab. With reduced motion on, Gary holds still. Tap a move to see its pose and tap again to return to his current stance.

Gary waits for **Hit** or **Miss** before he swings. Only a hit gets an impact flash. On a natural 1 or 20, he reacts when the dice reveal the result. Recording damage, Undo and Redo never replay the swing.

**Table display** shows Gary from head to toe. It starts with a still portrait if reactions or breathing are off. Otherwise, Gary follows the saved sheet’s stance without replaying moves. Use **Animate Gary** to switch views until you leave or reload the display. With reduced motion on, **Live pose** follows his condition without animation.

Conditions change his stance. A bruised eye and split lip show when he’s bloodied. Each level of exhaustion weighs him down unless Dig Deep is active. An unconscious Gary still breathes. Death, paralysis and petrification leave him motionless.

The app saves both still portraits for offline play. The first time you open the viewer or turn on animation, it downloads and saves the viewer and front painting too. The other three views in `art/` are references. The viewer and wide Table displays use WebGPU when available. Small views, still poses and the fallback renderer draw the same mesh on the CPU.

Edit `rules/poses.ts` for timing and poses, `figure/mesh.ts` for the rig and `rules/reactions.ts` for sheet events. The hand mesh includes a fist and an open grip. The full-body thumbnail uses the original eight-point rings of each finger. The portrait and viewer use the subdivided mesh.

To rebuild the hands from the repository root with Blender 4.5 LTS, run `blender -b -t 2 -P scripts/gary-hands.py`. The script also runs with Python 3.11 and `bpy==4.5.18`. Commit the updated `art/Gary-hand.json` with the script. The app build reads the export directly.

`figure/towel.ts` shapes the shoulder folds, knot and two loose ends. `figure/swing.ts` tracks the knot so the shorter end settles first. It uses the reaction clock, so a dropped frame or a still preview lands on the same pose. `figure/materials.ts` copies the fabric into unused parts of the front painting and fills in the skin underneath. `figure/belt.ts` keeps the buckle on the hips. The wrist wraps turn with the hands in `figure/mesh.ts`.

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

On phones, the four main tabs are **Play**, **HP**, **Roll** and **Status**. Open **More** for Rest, Gear and Bio. Desktop shows all seven tabs beside the character panel.

| Tab        | Job                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Play**   | Continue a strike, start an attack, follow a guided plan or find a move.                                                                                   |
| **HP**     | Preview damage, heal, manage temporary HP and roll death saves.                                                                                            |
| **Roll**   | Choose Saves, Checks or Skills. Tap the name to roll or the mode to adjust advantage.                                                                      |
| **Status** | Track up to two grapples, manage buffs and conditions, and check their effects.                                                                            |
| **Rest**   | Once-per-rest toggles + Short / Long rest                                                                                                                  |
| **Gear**   | Gary’s numbers from gear, plus inventory (`screens/Gear.tsx`): coins, items with quantity, nickname → real item, effects, equip switch, attunement (max 3) |
| **Bio**    | Personality & biography, plus optional AI “Say it like Gary” lines (`screens/Bio.tsx`)                                                                     |

### Bio tab behavior (`screens/Bio.tsx`)

- **Personality & biography**: concept, personality, voice/catchphrases, ideals, bonds, flaws, backstory. Seeded from “Who is Gary?” above; ideals/bonds/flaws start blank for the player. Persisted under `bio` (in backups).
- **Say it like Gary**: optional situation text + six quick asks (battle cry, taunt, hype ally, reply, took a hit, victory) or a free “fits the situation” line. The prompt includes the whole bio plus live state (`personaStatus`: HP/bloodied, Moxie, temp HP, Dig Deep, Exhaustion, conditions). Last 20 lines persisted under `voice-log`.
- **AI is bring-your-own-key**, called straight from the browser (`src/lib/ai.ts`). The free default is **Groq** (`openai/gpt-oss-120b` on the Free plan; no card). Also: **Gemini** (Google AI Studio key — a Gemini Pro subscription is the chat app, not the API), Anthropic, OpenAI, **Grok / xAI** (API is prepaid, not the free grok.com chat; CORS may block the browser), or any **OpenAI-compatible** URL (OpenRouter, Ollama, LM Studio). The key is stored under `table-tools-secret:ai`, outside the `table-tools:` prefix, so backups never include it. No server, no key in the repo. The live HTTPS site cannot call a plain HTTP host (mixed content), so a Pi running Ollama on `http://` will not work from GitHub Pages.

### Gear tab behavior

- Expand **Gary’s numbers** below the bag to see all six scores, then AC, to hit, damage, Str save, Athletics, initiative, speed, max HP. Each tile shows how much gear adds (“+13 gear” / “base”). Hover or long-press a tile to see which items are responsible. Values pop when they change.
- Items can carry **effects**: AC, all saves, all ability checks (also skills and initiative), unarmed attack, unarmed damage, speed, initiative, “Str becomes N” (no effect if already higher), or “Str ±N”. Effects count only while the item is **equipped**, has quantity > 0, and is **attuned** if it requires attunement.
- **Add item** searches the [SRD 5.2.1](https://www.dndbeyond.com/srd) offline. Tap a name for details and a link to the rules. Tap **+** to put a copy in Gary’s bag. If he already carries the item, even under a nickname, the quantity goes up. Adding gear costs no coins.
- For a custom item, type a name and tap **Create**. To link it to the catalog later, tap its name in the bag and choose **Find** beside **Real item**. Gary keeps the nickname, notes and custom effects.
- **Boosts** shows items with automatic stat changes. New items go into the bag unequipped. Use **Preview equip** or tap an item’s switch to see what would change. When all three slots are full, choose an item to take off. Undo reverses both sides of a swap.
- The catalog in `rules/srdItems.json` draws on the equipment tables (pp. 91–102) and Magic Items A–Z (pp. 209–253). It lists variants separately and shortens descriptions. Gear loads this file separately from combat. Keep automatic effects in `MAGIC_ITEMS` in `rules/inventoryData.ts`. The catalog shows the source and license under **SRD 5.2.1**.
- Everything downstream follows: header stats, Roll tab bonuses, plan text (Brace Up, Compression Lock, Mage Slayer), dice buttons, bloodied threshold, and max HP (Con items). If max HP drops below current HP, current HP is capped.
- Seeded from the attuned items above; saved inventories from before effects existed get them filled in by item id / real-item name (`normalizeInventory`). Persisted under `inventory` (with undo history).
- Add box on top; new items go to the top of a fixed-height list that scrolls on its own, so adding never moves the page.
- Tap an item to edit name, real item, effects, notes, attunement, or remove it (no confirm; Undo brings it back). Quantity 0 keeps the item, dimmed.

Tap the **HP** number to take damage or heal without leaving a strike. The **HP** tab keeps its own draft amount. Tap **AC** to check Armor Class or **Moxie** to set a value from 0 to 5.

- **Limited uses** shows Unbowed, Swagger and Dig Deep. A check means ready, a strike through the name means used, and a shield means Dig Deep is active. Tap a name for the rules.
- Tap the effect summary under **Limited uses** on desktop or the status line on a phone to remove a condition or buff. You can also lower exhaustion one level at a time or release a grapple. Close the drawer to resume your turn. Choose **Manage conditions** to open **Status**. Gary stays unconscious at 0 HP.

Open **Auto** on the Damage screen to override resistance or mark a magical hit. **Heal** includes temporary HP and Full HP. After Gary takes damage, **Use Unbowed** appears above the damage button if he can react and would gain Moxie or temporary HP. Tap it to spend his Reaction. **Undo** reverses the reaction and leaves the hit in place.

### Persistence

Look for **Ready offline** in the desktop header or the Settings and backup menu on a phone. You can then reopen your sheet and roll dice without an internet connection. In **Cinematic** mode, the sheet downloads the 3D dice separately while you’re online. If the animation is unavailable, you still get the roll total. **Device sync** shows the last time the cloud confirmed your sheet during this session. Check **History saves** separately for checkpoints and session recaps.

Everything important is in IndexedDB under `table-tools:gary-grapplesauce-combat:*` (sheet, damage UI prefs, active tab, undo history). The first open copies an older `localStorage` copy and leaves it in place. Same browser and phone keep the last session. A failed save stays on a banner until reload; use Backup before closing the page.

### Undo / history

The sheet and the inventory use `useUndoableState` (`src/lib/useUndoableState.ts`), so every change (damage, rests, plan “Spend” buttons, Moxie taps, conditions, gear edits) lands on a timeline saved next to the value (`sheet-history`, `inventory-history`, last 40 steps each).

- The bottom bar shows Undo, Redo, History and the latest roll. It briefly shows what changed. Tap **Undo** to reverse the change or tap the roll to open or close the dice tray.
- Turn on **Settings → Show Favorites** for up to three shortcuts on desktop and one or two on a phone. Turning it off keeps both pin lists. Tap a skill to roll it, a move to open its plan or an item to review it before use. The star opens all favorites. Use the up arrow to move a favorite to the first slot.
- In **Edit favorites**, turn on **Customize on this device** to keep a separate list here. Shared favorites sync with your sheet when you sign in.
- With Favorites on, narrow phones keep **Redo** in **History → Undo log**. A short message names the change you reversed. Open **Table display** above the tabs or from **More** on a phone.
- **History → Undo log** merges both timelines by time, labelled in plain words (“HP 103 → 88”, “Added Torch”). **Go back** undoes that change and everything after it; undone steps stay listed with **Redo** until a new change replaces them. **Clear history** drops the whole stack (undo and redo) and leaves the current sheet and gear alone.
- **Saves** keeps a checkpoint before long rests, sheet resets, gear changes that alter max HP and selective restores. Resolving a sync conflict saves both versions. **Sessions** tracks combat from start to finish across reloads. Damage dealt includes in-app strike and follow-up damage. For physical dice, the recap adds the damage you enter and lists rolls without a total separately.
- Each sheet edit gets its own step. Gear edits to the same field within four seconds share one step.
- ⌘Z / Ctrl+Z undo, ⇧⌘Z / Ctrl+Y redo (ignored while typing in a field).
- A move’s cost, turn usage, consumed buffs and first attack roll travel together. Undo and Redo leave the roll log, selected tab and biography alone.
- Labels come from `describeSheetChange` (`rules/sheet.ts`) and `describeInventory` (`rules/inventoryData.ts`); add new sheet fields there.

### Decision tree behavior

- **Abilities** (`rules/ability.ts`) are one record per move: cost, trigger, effects, chips, and the glossary line. `rules/actions.ts` re-exports that catalog. A trigger of `choose` or `as-you-attack` is “Before you swing.” `on-hit` is “When you hit.” Anything else is “When it comes up.” Haymaker is called as you attack, before you know the result. Hard Knocks, the push, and Stop and Drop wait for a hit. Dig Deep can be taken with nothing having happened. The glossary copies those records, and keeps separate entries only for things that are not buttons (Moxie, Iron Chin, Bloodied, Squared Circle). Every move is in at least one plan. To add custom moves, open **Guided plans → Manage moves**.
- A gold dot on **Play** marks an unfinished strike. Tap **Play** from another tab to pick up where you left off. Tap it again to scroll to the top of your current plan. The arrow on a direct attack returns to the **Play menu** without resetting your turn. In a guided plan, **Back** takes you up one step and **Play menu** takes you to the start. The main button takes you back to a pending hit or miss, damage roll or remaining strike. Opening it never rolls or spends a resource. On a phone, **More** opens Rest, Gear, Bio and the table display.
- **Guided plans** lists the turn plans from `rules/playbooks.ts` alongside custom plans. **Reaction options** and **Failed check** use the same catalog.
- **Find a move** lets you search by name or browse by action type. Tap ⓘ to read a rule, even if the move is unavailable.
- **Attack** shows the bonus and dice for the selected target. Tap **To hit** to see how gear, conditions and bonus dice affect the roll. If advantage and disadvantage cancel, roll one d20. **Attack** and **Deal damage** show one strike at a time. Call **Haymaker** before rolling. It costs 1 Moxie. A hit refunds the point and deals maximum damage. A miss spends it.
- **Roll to hit** and **Use my dice** both spend the move on the first strike. If you used Bardic Inspiration at the table, check **Used Bardic** before calling **Hit** or **Miss**. Leave it unchecked on a natural 1 or 20. Attack and One-Two Punch each allow two strikes for one payment. Open **Other strikes** for bonus or reaction choices in the plan.
- **Other strikes** shows where you left off. For example, **Damage due · 1 of 2** returns to the first hit. You can switch tabs or strikes without losing the number you typed. Save it before reloading or switching devices. If you have another move available after your last strike, tap **Choose follow-up** above your damage total.
- After a hit, enter the damage including modifiers in **Total** and tap **Save** or press Enter. A zero counts as a result. Leave the field blank and tap **Damage at table** to record a hit without a total. You can add, edit or clear the total in **Edit turn usage** until the next turn. **Undo** reverses the damage and updates the session recap.
- Gary can [grapple one enemy per free hand](https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary#Grappling). His [Heavy Hitter feature](https://www.dndbeyond.com/posts/2130-the-pugilist-class-comes-brawling-onto-d-d-beyond) lets him try on each hit. After the enemy fails its Strength or Dexterity save, tap **On-hit options → Grapple**. On a separate hit against another enemy, tap **Grapple second**. Before rolling, choose **Held target** for advantage against either enemy Gary holds. Choose **My grappler** to ignore the attack penalty from being grappled by that enemy. Choose **Mutual grapple** if they’re holding each other. Each strike starts on **Other**.
- Under **Status → Grapples**, tap **−** when one enemy escapes, moves out of reach or Gary lets go. Tap **+** to record a grapple you resolved at the table. **Next turn** keeps both holds. Incapacitation or a rest clears them. The **Grappled** condition tracks someone else grabbing Gary.
- With one or two enemies held, Meat Shield gives Gary +2 AC and +2 to Dexterity saves against everyone else. For a save against either enemy, select **Held target** or **Held targets**. If someone else misses Gary, he can spend his Reaction and 1 Moxie to redirect the attack to one held enemy.
- If Gary carries a hold into a new turn, Play highlights **Compression Lock**. Roll once, even when holding two enemies. Each enemy he holds takes the displayed damage.
- For physical dice, use **Mark … used** to spend the action without rolling. Brace Up and Swagger roll and apply their costs immediately.
- An unavailable move stays in place with the reason it’s blocked.

### HP tab behavior

- Switching between **Damage** and **Heal** clears the amount. Enter applies the current operation. Preview the changes to temporary HP and HP before taking damage.
- Keyboard amount field (↑/↓ = ±1).
- Damage types: all 13 5e types, on Damage only.
- **Auto** effectiveness: if Dig Deep is active and type is B/P/S → resistant (½), magical or not. While it is active, Exhaustion below 6 does not change Gary’s numbers.
- **Magical** toggle (B/P/S only, remembered like the type): notes the hit. It does not bypass Dig Deep. Petrified still resists everything.
- Manual override: normal / resistant / immune / vulnerable.
- Temporary HP absorbs damage first. Zero damage leaves HP and death saves unchanged, including when immunity or resistance reduces a hit to zero.
- At 0 HP, death saves appear above Damage and Heal (3 successes stabilize, 3 failures kill, a 20 wakes him at 1 HP, a 1 is two failures). Healing that raises HP clears them. A hit while already at 0 HP is one failure, or two if Critical hit is on. Damage equal to his max HP kills outright.
- To record a physical death save, tap **Use my dice**. Enter the d20 face you kept and the value of each bonus die you used. Leave unused dice blank. A natural 1 or 20 skips the bonuses. Tap **Record death save** to update HP, death saves and buffs in one step.
- **Rest:** Spend hit die rolls 1d10 + Con (minimum 0), adds it to HP, and uses one of 9 dice. Short rest does not refill them. Long rest does. **Reset sheet** (tap twice) restores the fresh sheet, including Exhaustion 0 and death saves. Gear and biography stay. Undo can take the reset back.

### Conditions behavior

`rules/conditions.ts` holds the 2024 condition text ([Rules Glossary](https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary)) and `computeConditionEffects`, which turns active conditions + Exhaustion into Gary’s numbers:

- Attack, Athletics, all six saves, Initiative: Exhaustion −2 × level; Advantage/Disadvantage sources listed (they cancel per the rules).
- Str/Dex auto-fail (Paralyzed, Petrified, Stunned, Unconscious); Dex save Disadvantage (Restrained).
- Attacks vs. Gary split by within / beyond 5 ft (Prone), auto-crit within 5 ft (Paralyzed, Unconscious).
- Speed: 30 − 5 × Exhaustion, 0 from Grappled/Restrained/Paralyzed/Petrified/Unconscious.
- Incapacitated family → no Action/BA/Reaction: Play tab warns, Bloodied But Unbowed is locked.
- Petrified → HP tab auto-resists all damage.
- **Exhaustion 6 = death** (2024 rule). At 6 the decision tree hides, the header/status say dead, and Long rest is disabled. At 5 the Play tab warns “one level from death”.
- **Dig Deep again** restores the use with no action and costs 1 Exhaustion. Turning the resistance on is still a Bonus Action. Refused when the Exhaustion would reach 6.

### Roll tab

Each row shows the current modifier and any bonus dice, such as +d4 from Bless. Exhaustion subtracts 2 per level. An automatic failure leaves your bonus dice available.

Tap the result to see which dice counted. You can switch tabs and come back to it until you make another roll here, clear the log or reload. For an eligible failed check, **Add Swagger** spends 1 Moxie and adds a d10. Choose **Still failed** to recover the point and mark Swagger used. Choose **Succeeded** to keep Swagger available.

| Button         | Bonus before Exhaustion                                          |
| -------------- | ---------------------------------------------------------------- |
| Saves          | Str +10, Dex +4, Con +8, Int +1, Wis +3, Cha +2 (Towel included) |
| Ability checks | Str +5, Dex +3, Con +3, Int +0, Wis +2, Cha +1                   |
| Skills         | All 18 skills in D&D Beyond order                                |

**Roll → Skills** starts on **Trained**. **All** lists all 18 skills in D&D Beyond order. With **Show Favorites** on, **Pinned** follows your favorite order. Each device remembers the last filter you used.

Tap a skill to roll it. Each row shows the ability and current bonus. Gary has expertise in Athletics (+13) and proficiency in Animal Handling (+6), Insight (+6), Nature (+4) and Perception (+6). The other skills use the corresponding ability check bonus.

Tap **Roll initiative** on Play or under the stats on desktop. The result stays on the sheet and Table display across turns and reloads. Tap **Clear** beside Initiative for a new encounter. Resting or ending a recorded session also clears it. The mode selector shows the effect of conditions, buffs and your manual choice. A manual choice lasts one roll.

Tap **Dice tray** or the latest roll in the toolbar to open or close the tray. Use − and + to remove or add dice, up to 20 of each size from d4 through d100. Set a modifier and roll. Tap a roll in the log to see its breakdown and which dice counted. For a custom roll, **Load dice into tray** restores the dice and modifier. You can adjust them before you tap **Roll**. **Reset pool** clears the dice selection and modifier. **Clear log** removes past rolls and leaves HP alone.

On desktop, the tray opens below the stats or beside the sheet if there’s room. On phones, tap the latest roll again to put the tray away.

On phones, open the top menu for Settings and Backup. Each device remembers the dice animation (`dice-motion`), sound (`dice-sound`) and timer (`dice-hold`).

**Quick** rolls dice in the bottom bar for 380 ms. It’s the default unless you’ve saved a preference or your device requests reduced motion. With reduced motion, the default is **Instant**, which shows the result immediately. Choose **Settings → Dice animation → Cinematic** for 3D dice across the sheet. The old **Show dice** setting maps to **Cinematic** when on and **Instant** when off.

During a cinematic throw, tap **Show result** to reveal the same roll early. Once the dice land, tap **Clear dice** to dismiss them. Taps pass through the dice to the sheet. The timer starts at one second unless you already set a duration or chose **Stay**. Set it to 1–600 seconds or choose **Stay** to leave the dice until you dismiss them or roll again. Escape closes the tray first, then dismisses the dice.

`src/ui/DiceShow.tsx` uses `@3d-dice/dice-box-threejs` to land on the faces from the same `crypto.getRandomValues` roll saved in the log (`faces`). The other build, `@3d-dice/dice-box`, lets physics pick the result. `src/ui/diceSound.ts` synthesizes the clatter. The sheet and **Table display** wait for the dice to settle before showing the total. With animation on, Gary reacts to a live natural 1 or 20 on an attack. If the rolling device disconnects, the display reveals the result after six seconds. Advantage shows both d20s. A d100 uses a tens die (00–90) and a ones die (0–9). Together, 00 and 0 mean 100. The roll log works offline even with animation and sound off.

**Every roll is logged in one place.** Roll tab saves/checks/skills/Swagger, the Play-plan dice (to-hit, damage, Brace Up, Swagger), and the tray all write to the shared log in `rules/rollLog.ts` (React context provided by `GaryCombatTool`, persisted under `roll-log`, last 50). The tray’s **Latest roll** box shows the newest roll from anywhere with how long ago it was. The **Roll log** under it lists every roll including that one (gold-outlined, tagged “Latest”), each with its time ago; hover or long-press a row for the exact time. Crits are gold, misses and auto-fails red.

**Critical hits.** A natural 20 automatically marks the strike as critical. Tap **Crit** to change it by hand before damage, including when using physical dice. A critical hit doubles the damage dice for that strike, normally to 2d10+5.

On a Play plan, to-hit, damage, Brace Up, and Swagger sit under the action they belong to.

Str/Dex/Con/Cha checks (including Athletics) offer **Add Swagger +1d10** in the roll details while that use is ready. Blinded/Deafened don’t auto-fail every check — the tab says which ones need sight or hearing.

Open **Status** for the effects on Gary’s rolls and movement. Athletics is under **Roll → Skills**. Each device remembers whether you last used Saves, Checks or Skills. A link to a specific group opens that group. Update the base stats in `BASE` in `rules/stats.ts` when Gary levels up. Item bonuses come from Gear.

**Buffs** (the row under Grapples) are spells other people put on Gary: Guidance, Resistance, Bless, Bardic Inspiration, advantage on one ability’s checks, and Shield of Faith (+2 AC). Armed buffs are added on the roll they match: Guidance on a check or initiative, Resistance on a save (including a death save), Bless on an attack or save, Bardic Inspiration on any of those, advantage on checks with that ability. One-shot dice then drop off. Pause a chip first if that roll should not spend it. A natural 1 or natural 20 on an attack or death save does not spend a one-shot die. Bless and Shield of Faith stay until removed. A short or long rest clears them.

**This turn** shows whether Gary’s Action, Bonus and Reaction are ready, used or blocked. Tap the pencil to record table actions. Use **Undo** to restore a move you rolled here.

**Next turn** resets all three, the strikes, Hard Knocks, the tavern push and the turn totals. If you still need to call a hit or miss or roll damage, choose **Keep playing** to finish the strike. The warning also covers a paid Haymaker and a pending Swagger check. You can resolve either in the warning or tap the triangle beside **Reaction** to review it later. If you skip a decision, Gary has still spent the Moxie. **Undo** restores the previous turn.

On a phone, tap the pencil beside **Reaction** to see damage dealt, Moxie spent this turn and the last three rolls. On tablets and desktop, the recap also appears below the Play controls. Damage includes Hard Knocks and every enemy hit by Compression Lock. It works even when you aren’t recording a session.

On an attack roll the app calls a natural 20 a hit and a natural 1 a miss. For any other result, compare the total with the target’s AC and tap **Hit** or **Miss**. Open **On-hit options** for Hard Knocks, Push 5 ft, Grapple and Shove.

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

Tap **ⓘ** next to a feature name for its rule. Open **Reference** at the foot of any tab for the cheat sheet, sources and searchable **Glossary**. The glossary lives in `rules/glossary.ts`, primarily from the official Sterling Vermin Pugilist 2024 D&D Beyond announcement:

https://www.dndbeyond.com/posts/2130-the-pugilist-class-comes-brawling-onto-d-d-beyond

Gary-specific math (e.g. Brace Up `1d10+12`, Bloodied temp HP 36) is annotated in those blurbs. If the live class text on DDB differs, prefer the character sheet and update `rules/glossary.ts`.

## Editing this tool

`Tool.tsx` is the front door: the sheet, the gear, the open tab, and the roll log. It renders the header and one screen.

| Folder     | What lives there                                                                                                                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rules/`   | No markup. The sheet, damage, plans, abilities, playbooks, conditions, buffs, dice, the turn, spending, costs, stats, gear numbers, and the glossary. Tests sit next to the file. `rules/stats.ts`, `rules/turn.ts`, and `rules/rollLog.ts` also hold the React context the screens read.                                                  |
| `screens/` | One file per thing on the phone. `Play.tsx` handles timing and goals. `Strike.tsx` handles the active strike. `Hit.tsx`, `Roll.tsx`, `Status.tsx`, `Conds.tsx`, `Rest.tsx`, `Gear.tsx`, and `Bio.tsx` are the other tabs and the header. `advantage.tsx` is the roll mode selector for initiative, death saves, attacks, saves and checks. |

- Home card: `meta.ts`
- Shared chrome: `src/ui` (Card, Button, Stat, Accordion, Drawer…), persistence: `src/lib/usePersistentState.ts`
- Styling: Tailwind v4 utilities in markup; palette and fonts are `@theme` tokens in `src/styles.css` (`void` #0B0C10, `surface` #1F2833, `gold` #C5A059, `crimson`; Cinzel headings, Inter body). Icons are `lucide-react`.
- Long reference text (cheat sheet, Pugilist glossary, condition reference) lives in slide-out drawers, not inline
- Register only via `src/tools/registry.ts` (already registered)
- After changes in this repo: `jj describe`, move `main` to `@`, then `bun run push -- --bookmark main`

Do not rely on Cursor `.canvas.tsx` copies — this React tool is the source of truth for the hosted UI.
