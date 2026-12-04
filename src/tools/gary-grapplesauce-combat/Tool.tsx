import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Ban,
  Backpack,
  Dices,
  ExternalLink,
  Footprints,
  HeartCrack,
  ScrollText,
  ShieldAlert,
  ShieldHalf,
  Skull,
  Swords,
  Tent,
  UserRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { storeGet, storeRemove } from "../../lib/kv";
import { usePersistentState } from "../../lib/usePersistentState";
import { useUndoableState } from "../../lib/useUndoableState";
import { DiceShow } from "../../ui/DiceShow";
import { playDiceSound } from "../../ui/diceSound";
import { useDicePrefs } from "../../lib/dicePrefs";
import { UndoBar } from "../../ui/History";
import { Callout, Card, CardBody, CardHeader, Stack, Segmented, Stat } from "../../ui";
import { cx } from "../../lib/cx";
import { PUGILIST_POST_URL, RULES_GLOSSARY_URL } from "./rules/conditions";
import { acBonus, buffName } from "./rules/buffs";
import { resolveD20, rollDie, withEdge } from "./rules/d20";
import {
  FRESH_TURN,
  TurnContext,
  normalizeTurn,
  type TurnApi,
  type TurnTrack,
} from "./rules/turn";
import { InventoryPanel } from "./screens/Gear";
import {
  DEFAULT_INVENTORY,
  describeInventory,
  normalizeInventory,
  type Inventory,
} from "./rules/inventoryData";
import { PersonaPanel } from "./screens/Bio";
import { GaryContext, computeGary, type GaryStats } from "./rules/stats";
import { reasonText, signed } from "./rules/format";
import { edgeFrame, effectWithBuff, modeNote, shownMode } from "./rules/advantage";
import { EdgeSwitch } from "./screens/advantage";
import { DamageAdjuster } from "./screens/Hit";
import { Play } from "./screens/Play";
import { ConditionsPanel } from "./screens/Conds";
import { RestPanel } from "./screens/Rest";
import { DiceRoller, RollPanel } from "./screens/Roll";
import { ConditionEffectsCard, StatusBar } from "./screens/Status";
import {
  ROLL_LOG_MAX,
  RollLogContext,
  rollId,
  type RollEdge,
  type RollLogApi,
  type RollLogEntry,
} from "./rules/rollLog";
import {
  DEFAULT_SHEET,
  MOXIE_MAX,
  activeConditions,
  clamp,
  describeSheetChange,
  diedOf,
  effectsFor,
  emptyConditions,
  isBloodied,
  normalizeSheet,
  type Sheet,
} from "./rules/sheet";

/** A result line that includes a die face, held until that throw stops. */

type MainTab = "play" | "hit" | "roll" | "conds" | "rest" | "gear" | "bio";

/** Plain-language state for the AI voice prompt. */
function personaStatus(sheet: Sheet, gary: GaryStats) {
  const effects = effectsFor(sheet, gary);
  if (diedOf(sheet) === "saves") return "Gary is dead (three failed death saves).";
  if (effects.dead) return "Gary is dead (Exhaustion 6).";
  const parts = [
    `HP ${sheet.hp} of ${gary.hpMax}${isBloodied(sheet.hp, gary) ? " (bloodied, hurting)" : ""}`,
    `Moxie ${sheet.moxie} of ${MOXIE_MAX}`,
  ];
  if (sheet.tempHp > 0) parts.push(`${sheet.tempHp} temp HP`);
  if (sheet.digDeepActive) parts.push("Dig Deep active (gritting through it)");
  if (sheet.exhaustion > 0) parts.push(`Exhaustion ${sheet.exhaustion}`);
  if (sheet.buffs.length > 0) {
    parts.push(`buffs: ${sheet.buffs.map((buff) => buffName(buff)).join(", ")}`);
  }
  const conditions = activeConditions(sheet).map((c) => c.label);
  parts.push(
    conditions.length > 0 ? `conditions: ${conditions.join(", ")}` : "no conditions",
  );
  return `${parts.join("; ")}.`;
}

function armorClass(gary: GaryStats, sheet: Sheet) {
  return gary.ac + (sheet.holdingGrapple ? 2 : 0) + acBonus(sheet.buffs ?? []);
}

export function GaryCombatTool() {
  const sheetHistory = useUndoableState<Sheet>(
    "gary-grapplesauce-combat:sheet",
    DEFAULT_SHEET,
    { normalize: normalizeSheet, describe: describeSheetChange },
  );
  const inventory = useUndoableState<Inventory>(
    "gary-grapplesauce-combat:inventory",
    DEFAULT_INVENTORY,
    {
      normalize: normalizeInventory,
      describe: describeInventory,
      coalesceMs: 4000,
    },
  );
  const gary = useMemo(() => computeGary(inventory.value.items), [inventory.value.items]);
  const hpMax = gary.hpMax;
  const sheetRaw = sheetHistory.value;
  const setSheetRaw = sheetHistory.set;
  // Taking off a Con item can drop max HP below current HP.
  const sheet = useMemo(
    () => (sheetRaw.hp > hpMax ? { ...sheetRaw, hp: hpMax } : sheetRaw),
    [sheetRaw, hpMax],
  );
  const setSheet = useCallback(
    (next: Sheet | ((prev: Sheet) => Sheet)) =>
      setSheetRaw((prev) => {
        const current = prev.hp > hpMax ? { ...prev, hp: hpMax } : prev;
        const value = typeof next === "function" ? next(current) : next;
        return value.hp > hpMax ? { ...value, hp: hpMax } : value;
      }),
    [setSheetRaw, hpMax],
  );
  const [tab, setTab] = usePersistentState<MainTab>(
    "gary-grapplesauce-combat:tab",
    "play",
  );
  const playApi = useRef({
    reset() {},
    onUndo() {},
  });
  const bindPlay = useCallback((next: { reset: () => void; onUndo: () => void }) => {
    playApi.current = next;
  }, []);
  const [rollLog, setRollLog] = usePersistentState<RollLogEntry[]>(
    "gary-grapplesauce-combat:roll-log",
    [],
  );
  const [crit, setCrit] = usePersistentState("gary-grapplesauce-combat:crit", false);
  const [edges, setEdges] = useState<Record<string, RollEdge>>({});
  const edgeFor = useCallback((id: string) => edges[id] ?? "normal", [edges]);
  const setEdge = useCallback((id: string, next: RollEdge) => {
    setEdges((current) => {
      if ((current[id] ?? "normal") === next) return current;
      if (next === "normal") {
        if (!(id in current)) return current;
        const rest = { ...current };
        delete rest[id];
        return rest;
      }
      return { ...current, [id]: next };
    });
  }, []);
  const [dicePrefs] = useDicePrefs();
  const [premiere, setPremiere] = useState<RollLogEntry | null>(null);
  const [settledRollId, setSettledRollId] = useState<string | null>(null);
  const noteSettled = useCallback((id: string) => setSettledRollId(id), []);
  const pendingId = premiere && settledRollId !== premiere.id ? premiere.id : null;
  const [motionSeen, setMotionSeen] = useState(dicePrefs.motion);
  if (dicePrefs.motion !== motionSeen) {
    setMotionSeen(dicePrefs.motion);
    if (!dicePrefs.motion) setPremiere(null);
  }
  const dismissDice = useCallback(() => setPremiere(null), []);
  const rollApi = useMemo<RollLogApi>(
    () => ({
      log: rollLog,
      pendingId,
      record: (roll) => {
        const entry: RollLogEntry = { ...roll, id: rollId(), at: Date.now() };
        setRollLog((prev) => [entry, ...prev].slice(0, ROLL_LOG_MAX));
        if (dicePrefs.motion && entry.faces && entry.faces.length > 0) {
          setPremiere(entry);
          if (dicePrefs.sound) {
            const shown = entry.faces.reduce(
              (count, face) => count + (face.sides === 100 ? 2 : 1),
              0,
            );
            playDiceSound(shown, entry.flag);
          }
        }
        return entry.id;
      },
      clear: () => setRollLog([]),
      crit,
      setCrit,
      edgeFor,
      setEdge,
    }),
    [
      rollLog,
      setRollLog,
      crit,
      setCrit,
      edgeFor,
      setEdge,
      dicePrefs.motion,
      dicePrefs.sound,
      pendingId,
    ],
  );
  const [turnRaw, setTurnRaw] = usePersistentState<TurnTrack>(
    "gary-grapplesauce-combat:turn",
    FRESH_TURN,
  );
  const turnTrack = normalizeTurn(turnRaw);
  const setTurn = useCallback(
    (next: TurnTrack | ((prev: TurnTrack) => TurnTrack)) => {
      setTurnRaw((prev) => {
        const current = normalizeTurn(prev);
        return typeof next === "function" ? next(current) : next;
      });
    },
    [setTurnRaw],
  );
  const turnApi = useMemo<TurnApi>(
    () => ({
      turn: turnTrack,
      setTurn,
      mark: (part) => setTurn((current) => ({ ...current, [part]: true })),
      toggle: (part) => setTurn((current) => ({ ...current, [part]: !current[part] })),
      reset: () => setTurn({ ...FRESH_TURN }),
    }),
    [turnTrack, setTurn],
  );

  // Migrate the old moxie-only key once. The sheet in the store wins.
  useEffect(() => {
    const hidden = "table-tools:gary-grapplesauce-combat:dice-hidden";
    const moxieKey = "table-tools:gary-grapplesauce-combat:moxie";
    const sheetKey = "table-tools:gary-grapplesauce-combat:sheet";
    try {
      localStorage.removeItem(hidden);
      storeRemove(hidden);
      const legacy = storeGet(moxieKey);
      if (legacy != null && storeGet(sheetKey) == null) {
        const moxie = clamp(JSON.parse(legacy) as number, 0, MOXIE_MAX);
        setSheet((s) => ({ ...s, moxie }));
        storeRemove(moxieKey);
        localStorage.removeItem(moxieKey);
      }
    } catch {
      // ignore
    }
  }, [setSheet]);

  const effects = effectsFor(sheet, gary);
  const cantAct = effects.cantAct.length > 0;
  const penalty = effects.d20Penalty;
  const initEffect = effectWithBuff(effects.initiative, sheet.buffs, "initiative", "dex");
  const initMode = shownMode(initEffect, edgeFor("initiative"));
  const initNote = modeNote(initEffect, edgeFor("initiative"));

  return (
    <GaryContext.Provider value={gary}>
      <RollLogContext.Provider value={rollApi}>
        <TurnContext.Provider value={turnApi}>
          <DiceShow
            holdMs={
              dicePrefs.hold.stay || !Number.isFinite(dicePrefs.hold.seconds)
                ? null
                : dicePrefs.hold.seconds * 1000
            }
            onDismiss={dismissDice}
            onSettled={noteSettled}
            roll={
              premiere?.faces?.length
                ? {
                    id: premiere.id,
                    label: premiere.label,
                    total: premiere.total,
                    result: premiere.result,
                    flag: premiere.flag,
                    faces: premiere.faces,
                  }
                : null
            }
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <Stack gap={14} className="lg:sticky lg:top-4">
              <header className="flex flex-col gap-3">
                <div>
                  <div className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-faint">
                    Pugilist 9 · Squared Circle
                  </div>
                  <h1 className="text-[1.9rem] leading-tight font-semibold text-gold-soft sm:text-4xl">
                    Gary Grapplesauce
                  </h1>
                </div>
                <div className="relative">
                  {effects.dead ? (
                    <div className="absolute inset-0 z-10 flex animate-pop-in items-center justify-center gap-2 rounded-lg border border-crimson/60 bg-void/85 text-sm font-semibold text-crimson-soft backdrop-blur-[2px]">
                      <Skull className="size-4" aria-hidden />
                      {diedOf(sheet) === "saves"
                        ? "Dead · three failed saves"
                        : "Dead · Exhaustion 6"}
                    </div>
                  ) : null}
                  <div
                    className={cx("flex flex-col gap-1.5", effects.dead && "opacity-30")}
                    aria-hidden={effects.dead || undefined}
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <Stat
                        icon={ShieldHalf}
                        label="AC"
                        value={
                          <span
                            key={armorClass(gary, sheet)}
                            className="inline-block animate-pop-in"
                          >
                            {armorClass(gary, sheet)}
                          </span>
                        }
                      />
                      <Stat
                        icon={Footprints}
                        label="Speed"
                        tone={effects.speed.value !== gary.speed ? "bad" : "normal"}
                        value={
                          <span
                            key={effects.speed.value}
                            className="inline-block animate-pop-in"
                          >
                            {effects.speed.value} ft
                          </span>
                        }
                      />
                    </div>
                    <div
                      className={cx(
                        "flex min-h-11 items-center gap-1 rounded-lg border-2 bg-well/70 pr-1 pl-2",
                        edgeFrame(initMode),
                      )}
                    >
                      <button
                        type="button"
                        title={initNote || undefined}
                        aria-label={`Roll initiative ${signed(gary.initiative - penalty)}`}
                        className="inline-flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-inherit"
                        onClick={() => {
                          const built = resolveD20({
                            label: "Initiative",
                            bonus: gary.initiative - penalty,
                            effect: withEdge(initEffect, edgeFor("initiative")),
                            kind: "initiative",
                            ability: "dex",
                            buffs: sheet.buffs,
                            roll: rollDie,
                          });
                          rollApi.record(built.entry);
                          if (edgeFor("initiative") !== "normal") {
                            setEdge("initiative", "normal");
                          }
                          if (built.nextBuffs !== sheet.buffs) {
                            setSheet((current) => ({
                              ...current,
                              buffs: built.nextBuffs,
                            }));
                          }
                        }}
                      >
                        <Zap className="size-3.5 shrink-0 text-gold/80" aria-hidden />
                        <span className="text-[0.68rem] font-semibold tracking-[0.12em] text-faint uppercase">
                          Init
                        </span>
                        <span className="text-lg font-semibold tabular-nums">
                          {signed(gary.initiative - penalty)}
                          {initMode === "advantage"
                            ? " Adv"
                            : initMode === "disadvantage"
                              ? " Dis"
                              : ""}
                        </span>
                      </button>
                      <EdgeSwitch id="initiative" label="Initiative" />
                    </div>
                  </div>
                </div>
              </header>

              <StatusBar
                sheet={sheet}
                setSheet={setSheet}
                onEffectsDetails={() => {
                  setTab("conds");
                  requestAnimationFrame(() =>
                    document
                      .getElementById(EFFECTS_CARD_ID)
                      ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                  );
                }}
              />
            </Stack>

            <Stack gap={14} className="min-w-0">
              <Segmented
                label="Main mode"
                columns={7}
                icons
                value={tab}
                onChange={(id) => {
                  if (id === "play" && tab === "play") playApi.current.reset();
                  else setTab(id);
                }}
                options={MAIN_TABS}
              />

              {(effects.dead && tab !== "conds" && tab !== "gear" && tab !== "bio") ||
              (tab === "play" && cantAct) ? (
                <Callout
                  title={
                    diedOf(sheet) === "saves"
                      ? "Gary is dead — three failed death saves"
                      : effects.dead
                        ? "Gary is dead — Exhaustion 6"
                        : "Gary can’t act"
                  }
                  tone="warning"
                  icon={effects.dead ? Skull : Ban}
                >
                  {diedOf(sheet) === "saves"
                    ? "Three failures. The decision tree is off. If a spell restores him to life, use Brought back on Heal."
                    : effects.dead
                      ? "Exhaustion 6 is instant death (no death saves). The decision tree is off. If the DM revives him, lower Exhaustion on the Conds tab."
                      : `${reasonText(effects.cantAct)}: no Action, Bonus Action, or Reaction — Moxie options are off until this ends.`}
                </Callout>
              ) : null}

              <Play
                hidden={tab !== "play"}
                sheet={sheet}
                setSheet={setSheet}
                onBind={bindPlay}
              />

              {tab === "hit" ? (
                <Card>
                  <CardHeader icon={HeartCrack}>Hit points</CardHeader>
                  <CardBody>
                    <DamageAdjuster sheet={sheet} setSheet={setSheet} />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "roll" ? (
                <Card>
                  <CardHeader icon={Dices}>Roll</CardHeader>
                  <CardBody>
                    <RollPanel sheet={sheet} setSheet={setSheet} />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "conds" ? (
                <Stack gap={12}>
                  <Card>
                    <CardHeader icon={ShieldAlert}>Conditions</CardHeader>
                    <CardBody>
                      <ConditionsPanel sheet={sheet} setSheet={setSheet} />
                    </CardBody>
                  </Card>
                  <div id={EFFECTS_CARD_ID} className="scroll-mt-4">
                    <Card>
                      <CardHeader icon={Activity}>Effects on Gary right now</CardHeader>
                      <CardBody>
                        <ConditionEffectsCard sheet={sheet} />
                      </CardBody>
                    </Card>
                  </div>
                </Stack>
              ) : null}

              {tab === "rest" ? (
                <Card>
                  <CardHeader icon={Tent}>Rests & limited uses</CardHeader>
                  <CardBody>
                    <RestPanel
                      sheet={sheet}
                      setSheet={setSheet}
                      onResetSheet={() => {
                        setSheet({
                          ...DEFAULT_SHEET,
                          hp: gary.hpMax,
                          conditions: emptyConditions(),
                        });
                        playApi.current.reset();
                      }}
                    />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "gear" ? (
                <InventoryPanel
                  inventory={inventory.value}
                  setInventory={inventory.set}
                />
              ) : null}

              {tab === "bio" ? (
                <PersonaPanel status={personaStatus(sheet, gary)} />
              ) : null}

              <footer className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[0.8rem] text-faint">
                <span className="inline-flex items-center gap-1.5">
                  <ScrollText className="size-3.5 text-gold/70" aria-hidden />
                  Rules:
                </span>
                <a
                  className="inline-flex items-center gap-1"
                  href={PUGILIST_POST_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Pugilist class on D&D Beyond
                  <ExternalLink className="size-3" aria-hidden />
                </a>
                <a
                  className="inline-flex items-center gap-1"
                  href={RULES_GLOSSARY_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Conditions (2024 Rules Glossary)
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </footer>
            </Stack>

            <DiceRoller />
            <UndoBar
              tracks={[
                { name: "Sheet", timeline: sheetHistory },
                { name: "Gear", timeline: inventory },
              ]}
              onTravel={() => playApi.current.onUndo()}
            />
          </div>
        </TurnContext.Provider>
      </RollLogContext.Provider>
    </GaryContext.Provider>
  );
}

const EFFECTS_CARD_ID = "gary-effects-now";

const MAIN_TABS: { id: MainTab; label: string; icon: LucideIcon }[] = [
  { id: "play", label: "Play", icon: Swords },
  { id: "hit", label: "Hit", icon: HeartCrack },
  { id: "roll", label: "Roll", icon: Dices },
  { id: "conds", label: "Conds", icon: ShieldAlert },
  { id: "rest", label: "Rest", icon: Tent },
  { id: "gear", label: "Gear", icon: Backpack },
  { id: "bio", label: "Bio", icon: UserRound },
];
