# Design system

Phone, dark, one hand. Colors and type live in `src/styles.css` (`@theme`). Components live in this folder. A new screen uses these instead of copying class strings.

## Color

| Token                     | Use                                    |
| ------------------------- | -------------------------------------- |
| `void`                    | Page background                        |
| `well`                    | Inputs, recessed rows, segmented shell |
| `surface`                 | Cards and grouped content              |
| `raised`                  | Selected segments and hover states     |
| `line`                    | Borders                                |
| `ink` / `muted` / `faint` | Primary, secondary, and tertiary text  |
| `gold` / `gold-soft`      | Titles, tab underline, primary action  |
| `crimson`                 | Danger, a bad number                   |
| `verdant`                 | Ready, active, or successful           |

Reserve a solid gold fill for the next recommended action. Use an underline for the active main tab and a raised background for a selected segment. Pair color with text or an icon so players can identify the state at a glance.

## Type

Use Cinzel (`font-display`) for names and major headings. Use Inter for card labels, controls and body text. `Eyebrow` sets small caps above a control. `Text` supports the default, `secondary` and `tertiary` tones.

## Space and targets

- A control someone taps is at least `min-h-11` (44px). `IconButton` is 44px square. Dense rows inside a fixed-height scroller may use `Choice` with `quiet`.
- Cards and segmented bars are `rounded-xl`. Fields, buttons, and rows are `rounded-lg`.
- Gaps are 8, 12, or 14. Do not add a new spacing step for one layout.
- Tapping must not move the control or the content around it. Results and notices use `Reserved` (the slot is always there). Disable a button instead of removing it. Opening a drawer, tab, or accordion is navigation and may change the page.

## Components

| Component                        | When                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| `Stack`, `Row`, `Grid`           | Layout                                                                                |
| `Card`, `CardHeader`, `CardBody` | A grouped block on the page                                                           |
| `Button`                         | An action. `primary` is the one next step, `secondary` is the rest, `danger` destroys |
| `IconButton`                     | One icon, no word (stepper, close-sized action)                                       |
| `ToggleButton`                   | On/off. The component supplies the active state in green.                             |
| `Segmented`                      | A few mutually exclusive modes (Damage/Heal, Play/HP/Roll)                            |
| `Choice`                         | A row in a list. `quiet` inside a scroller                                            |
| `Chip`                           | A dense cost or count. `Pill` is the larger status word                               |
| `Eyebrow`                        | The label above a field or a status group                                             |
| `fieldClass`                     | Text inputs and selects. Add `resize-none` or `font-mono` on top                      |
| `Stat`                           | One number with a label. Pass `onClick` when the number rolls                         |
| `Callout`                        | A warning or note that stays on the page                                              |
| `Reserved`                       | A one-line slot for a result that sometimes appears                                   |
| `Accordion`                      | Secondary controls that stay on the page                                              |
| `Drawer`                         | Long reference or settings. Escape and the scrim close it                             |
| `ToolCard`, `BackLink`           | Home card and the way back to the list                                                |
| `UndoBar`                        | Any tracker that should undo in one tap                                               |

## Adding a screen

Use the components above. If the same arrangement shows up on a second surface, add it here instead of copying the classes. Custom moves and one-off combat buttons can compose these; they should not restyle gold, borders, or type on their own.
