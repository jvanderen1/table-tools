import {
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Activity,
  Ban,
  Backpack,
  Dices,
  Ellipsis,
  BookOpen,
  ChevronRight,
  Grab,
  HeartCrack,
  HeartPulse,
  ShieldAlert,
  Skull,
  Star,
  Swords,
  Tent,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { fitPageControls, lazyPage, onIntent, warmWhenIdle } from "../../lib/pages";
import { useFavoritePins, useShowFavorites } from "./rules/useFavoritePins";
import type { Shortcut } from "./rules/shortcut";
import { storeGet, storeRemove, storeSet } from "../../lib/kv";
import { inventoryHistory } from "./rules/inventoryHistory";
import { usePersistentState } from "../../lib/usePersistentState";
import { checkpoint } from "../../lib/sync/journal";
import { trackAction } from "./rules/sessionStats";
import { useUndoableState, type HistoryEntry } from "../../lib/useUndoableState";
import {
  animatedDice,
  diceIntent,
  prepareDice,
  useOfflineDice,
} from "../../ui/diceEngine";
import { DiceShow } from "../../ui/DiceShow";
import { playDiceSound } from "../../ui/diceSound";
import { useDicePrefs } from "../../lib/dicePrefs";
import { UndoBar } from "../../ui/History";
import {
  Button,
  Drawer,
  Callout,
  Card,
  CardBody,
  CardHeader,
  Stack,
  Segmented,
  TableDisplayLink,
} from "../../ui";
import { cx } from "../../lib/cx";
import { meta } from "./meta";
import type { ToolProps } from "../types";
import { GaryAvatar } from "./screens/GaryAvatar";
import { buffName } from "./rules/buffs";
import { resolveD20, rollDie, withEdge } from "./rules/d20";
import {
  TurnContext,
  normalizeTurn,
  nextStrike,
  STRIKE_STEP,
  type TurnApi,
  type TurnTrack,
} from "./rules/turn";
import {
  DEFAULT_INVENTORY,
  describeInventory,
  normalizeInventory,
  type Inventory,
} from "./rules/inventoryData";
import { GaryContext, computeGary, type GaryStats } from "./rules/stats";
import { reasonText, signed } from "./rules/format";
import { edgeFrame, effectWithBuff, modeNote, shownMode } from "./rules/advantage";
import { EdgeSwitch } from "./screens/advantage";
import { DiceRoller } from "./screens/Dice";
import {
  Display,
  screens,
  hpPage,
  rollPage,
  ROLL_PAGE_KEY,
  prepareTab,
  resolvePage,
  tabFor,
  TAB_KEY,
  type MainTab,
  type Page,
} from "./pages";
import type { StrikePreview } from "./rules/advantage";
import type { ShownRoll } from "./screens/Roll";
import { CompactStatus, StatusBar } from "./screens/Status";
import {
  ROLL_LOG_MAX,
  RollLogContext,
  rollId,
  type RollEdge,
  type RollLogApi,
  type RollLogEntry,
  revealRoll,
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
  meatShieldCover,
  normalizeSheet,
  type Sheet,
} from "./rules/sheet";

const {
  play: Play,
  hp: DamageAdjuster,
  roll: RollPanel,
  status: ConditionsPanel,
  rest: RestPanel,
  gear: InventoryPanel,
  bio: PersonaPanel,
} = screens;

/** Keep the full history entry. Only the short-lived receipt is specific to the play. */
function combatFeedback(step: HistoryEntry<Sheet> | undefined, next: Sheet) {
  if (!step || step.label.endsWith("rest complete")) return;
  const prev = step.state;
  if (prev.hp !== next.hp) {
    const delta = `${signed(next.hp - prev.hp)} HP`;
    const down = !next.hp && !diedOf(next);
    return {
      text: down ? "Knocked out · 0 HP" : `${delta} · ${prev.hp} → ${next.hp}`,
      compact: down ? "0 HP" : delta,
      color: next.hp > prev.hp ? "text-verdant" : "text-crimson-soft",
      icon: next.hp > prev.hp ? HeartPulse : HeartCrack,
    };
  }
  if (next.grappleCount > prev.grappleCount) {
    return {
      text: `Grapple secured · ${next.grappleCount} held`,
      compact: `${next.grappleCount} held`,
      icon: Grab,
      color: "text-verdant",
    };
  }
  for (const [i, swing] of next.swings.entries()) {
    if (swing.call !== "hit" || !swing.critical) continue;
    const before = prev.swings?.[i];
    const accent = { icon: Star, color: "text-gold-soft" };
    if (!before?.critical) return { text: "Critical hit", ...accent };
    // The critical toggle resets after a roll. Show what the hit dealt.
    if (swing.damage && !before.damage) {
      const result = swing.damage === "table" ? "at table" : swing.damage.total;
      return {
        text: `Critical damage ${result}`,
        compact: `Crit ${result}`,
        ...accent,
      };
    }
  }
  return undefined;
}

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
  if (sheet.grappleCount) parts.push(`grappling ${sheet.grappleCount}`);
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

// Older saves kept the turn and critical-hit toggle outside sheet history.
function loadSheet(raw: Sheet) {
  if (raw.turn != null) return normalizeSheet(raw);
  const read = (key: string): unknown => {
    try {
      return JSON.parse(
        storeGet(`table-tools:gary-grapplesauce-combat:${key}`) ?? "null",
      );
    } catch {
      return null;
    }
  };
  return normalizeSheet({
    ...raw,
    turn: normalizeTurn(read("turn")),
    crit: read("crit") === true,
  });
}

const QuickHealth = lazyPage(() => import("./screens/Hit").then((m) => m.QuickHealth));
const ActiveEffects = lazyPage(() =>
  import("./screens/Conds").then((m) => m.ActiveEffects),
);
const ConditionEffectsCard = lazyPage(() =>
  import("./screens/ConditionEffects").then((m) => m.ConditionEffectsCard),
);
const Reference = lazyPage(() => import("./screens/Reference").then((m) => m.Reference));
const Favorites = lazyPage(() => import("./screens/Favorites").then((m) => m.Favorites));
const Saves = lazyPage(() => import("./screens/Journal").then((m) => m.Saves));
const Sessions = lazyPage(() => import("./screens/Journal").then((m) => m.Sessions));
export function GaryCombatTool({ portraitHost }: ToolProps = {}) {
  // Publish the roll before any related sheet change, including initiative.
  const [rollLog, setRollLog] = usePersistentState<RollLogEntry[]>(
    "gary-grapplesauce-combat:roll-log",
    [],
  );
  // Visiting another tab shouldn't discard a check or a pending Swagger call.
  // Its details belong to this sheet view and expire with the logged roll.
  const [lastCheck, setLastCheck] = useState<ShownRoll | null>(null);
  if (lastCheck && !rollLog.some((row) => row.id === lastCheck.rollId)) {
    setLastCheck(null);
  }
  const sheetHistory = useUndoableState<Sheet>(
    "gary-grapplesauce-combat:sheet",
    DEFAULT_SHEET,
    { normalize: loadSheet, describe: describeSheetChange, coalesceMs: 0 },
  );
  const inventory = useUndoableState<Inventory>(
    "gary-grapplesauce-combat:inventory",
    DEFAULT_INVENTORY,
    {
      normalize: normalizeInventory,
      history: inventoryHistory,
      describe: describeInventory,
      coalesceMs: 4000,
    },
  );
  const gary = useMemo(() => computeGary(inventory.value.items), [inventory.value.items]);
  const hpMax = gary.hpMax;
  function updateBag(change: Inventory | ((inv: Inventory) => Inventory)) {
    const next = typeof change === "function" ? change(inventory.value) : change;
    if (computeGary(next.items).hpMax !== hpMax) checkpoint("Before max HP change");
    inventory.set(next);
  }
  const sheetRaw = sheetHistory.value;
  const setSheetRaw = sheetHistory.set;
  // Taking off a Con item can drop max HP below current HP.
  const sheet = useMemo(
    () => (sheetRaw.hp > hpMax ? { ...sheetRaw, hp: hpMax } : sheetRaw),
    [sheetRaw, hpMax],
  );
  const setSheet = useCallback(
    (next: Sheet | ((prev: Sheet) => Sheet), label?: string) =>
      setSheetRaw((prev) => {
        const current = prev.hp > hpMax ? { ...prev, hp: hpMax } : prev;
        const value = typeof next === "function" ? next(current) : next;
        return trackAction(current, value.hp > hpMax ? { ...value, hp: hpMax } : value);
      }, label),
    [setSheetRaw, hpMax],
  );
  const path = useParams()["*"] ?? "";
  const go = useNavigate();
  const page = resolvePage(path);
  const tab = tabFor[page];
  // Leave an active playbook mounted across subroutes without blocking a direct link.
  const [preview, setPreview] = useState<StrikePreview>();
  const activeStrike = tab === "play" ? preview : undefined;
  const [played, setPlayed] = useState(tab === "play");
  if (tab === "play" && !played) setPlayed(true);
  useEffect(() => {
    if (path !== page) {
      void go(`/tools/${meta.id}/${page}`, { replace: true });
    } else {
      storeSet(TAB_KEY, JSON.stringify(page));
      if (tab === "roll") storeSet(ROLL_PAGE_KEY, JSON.stringify(page));
    }
  }, [go, path, page, tab]);
  useEffect(() => warmWhenIdle([Play, DamageAdjuster, RollPanel, ConditionsPanel]), []);
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const [health, setHealth] = useState(false);
  const [reviewEffects, setReviewEffects] = useState(false);
  const focusBreakdown = useRef(false);
  useLayoutEffect(() => {
    // Play frames its own active strike on entry.
    if (tab !== "play") document.getElementById("root")?.scrollTo({ top: 0 });
    if (tab === "status" && focusBreakdown.current) showEffects();
    focusBreakdown.current = false;
  }, [tab]);

  const rollGroup = tab === "roll" ? page : null;
  useLayoutEffect(() => {
    if (!rollGroup) return;
    const root = document.getElementById("root");
    const panel = root?.querySelector("[data-roll-panel]");
    if (!root || !panel) return;
    return fitPageControls(root, panel, { keepStart: true });
  }, [rollGroup]);

  const playApi = useRef({
    reset() {},
    onUndo() {},
  });
  const bindPlay = useCallback((next: { reset: () => void; onUndo: () => void }) => {
    playApi.current = next;
  }, []);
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
  useOfflineDice(dicePrefs.mode === "cinematic");
  const [premiere, setPremiere] = useState<RollLogEntry | null>(null);
  const noteSettled = useCallback(
    (id: string) => {
      setRollLog((log) => revealRoll(log, id));
    },
    [setRollLog],
  );
  const pendingId =
    premiere && rollLog.some((row) => row.id === premiere.id && row.revealing)
      ? premiere.id
      : null;
  // Navigating to the read-only display unmounts the renderer. Only release
  // our own throw, and never rewrite a newer log received from another device.
  const releaseOnExit = useEffectEvent(() => {
    if (!pendingId) return;
    const key = `table-tools:${meta.id}:roll-log`;
    if (storeGet(key) === JSON.stringify(rollLog))
      storeSet(key, JSON.stringify(revealRoll(rollLog, pendingId)));
  });
  useEffect(() => () => releaseOnExit(), []);
  const dismissDice = useCallback(() => {
    if (premiere) noteSettled(premiere.id);
    setPremiere(null);
  }, [premiere, noteSettled]);
  const [modeSeen, setModeSeen] = useState(dicePrefs.mode);
  if (dicePrefs.mode !== modeSeen) {
    setModeSeen(dicePrefs.mode);
    dismissDice();
  }
  useEffect(() => {
    if (dicePrefs.mode !== "quick" || !premiere) return;
    const timer = window.setTimeout(dismissDice, 380);
    return () => window.clearTimeout(timer);
  }, [premiere, dicePrefs.mode, dismissDice]);
  const rollApi = useMemo<RollLogApi>(
    () => ({
      log: rollLog,
      pendingId,
      record: (roll) => {
        const shown = dicePrefs.mode !== "instant" ? animatedDice(roll.faces) : 0;
        const entry: RollLogEntry = {
          ...roll,
          id: rollId(),
          at: Date.now(),
          ...(shown && { revealing: true as const }),
        };
        setRollLog((prev) =>
          [entry, ...(pendingId ? revealRoll(prev, pendingId) : prev)].slice(
            0,
            ROLL_LOG_MAX,
          ),
        );
        setPremiere(shown ? entry : null);
        if (shown && dicePrefs.sound) playDiceSound(shown, entry.flag);
        return entry.id;
      },
      clear: () => setRollLog([]),
      edgeFor,
      setEdge,
    }),
    [rollLog, setRollLog, edgeFor, setEdge, dicePrefs.mode, dicePrefs.sound, pendingId],
  );
  const turnTrack = sheet.turn;
  const setTurn = useCallback(
    (next: TurnTrack | ((prev: TurnTrack) => TurnTrack)) =>
      setSheet((current) => ({
        ...current,
        turn: typeof next === "function" ? next(current.turn) : next,
      })),
    [setSheet],
  );
  const turnApi = useMemo<TurnApi>(
    () => ({
      turn: turnTrack,
      setTurn,

      toggle: (part) =>
        setTurn((current) => {
          const moves = { ...current.moves };
          delete moves[part];
          return { ...current, moves, [part]: !current[part] };
        }),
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

  const [reference, setReference] = useState(false);
  const [more, setMore] = useState(false);
  const favorites = useFavoritePins();
  const showFavorites = useShowFavorites();
  const [ignoreCover, setIgnoreCover] = useState(false);
  if (ignoreCover && (tab !== "roll" || !meatShieldCover(sheet))) setIgnoreCover(false);
  const [request, send] = useState<{ page: Page; shortcut: Shortcut }>();
  function openPage(next: Page, replace = false) {
    if (next !== page) void go(`/tools/${meta.id}/${next}`, { replace });
  }
  function openShortcut(destination: Page, id: string) {
    let pending = true;
    send({
      page: destination,
      shortcut: {
        take() {
          if (!pending) return;
          pending = false;
          return id;
        },
      },
    });
    openPage(destination);
    document.getElementById("root")?.scrollTo({ top: 0 });
  }

  const pendingStrike =
    tab !== "play" && !cantAct ? nextStrike(sheet.swings, pendingId) : null;
  const playNotice = pendingStrike
    ? pendingStrike.step === "next"
      ? "Second strike available"
      : STRIKE_STEP[pendingStrike.step]
    : tab !== "play" && (sheet.turn.haymaker || sheet.turn.swagger)
      ? "Unfinished moves"
      : undefined;
  const tabs = playNotice
    ? MAIN_TABS.map((entry) =>
        entry.id === "play" ? { ...entry, notice: playNotice } : entry,
      )
    : MAIN_TABS;

  function navigate(id: MainTab) {
    if (id === "roll") prepareDice();
    if (id !== "status") setReviewEffects(false);
    if (id === "play" && pendingStrike) openShortcut("play", "resume-strike");
    else if (id !== tab)
      openPage(id === "hp" ? hpPage() : id === "roll" ? rollPage() : id);
    else {
      document.getElementById("root")?.scrollTo({ top: 0 });
    }
    setMore(false);
  }
  const initiativeRolling = sheet.initiative?.id === pendingId;
  const initiative = effects.dead ? (
    <div className="flex min-h-12 items-center justify-center gap-2 text-sm font-semibold text-crimson-soft">
      <Skull className="size-4" aria-hidden />
      {diedOf(sheet) === "saves" ? "Dead · three failed saves" : "Dead · Exhaustion 6"}
    </div>
  ) : sheet.initiative ? (
    <div className="flex h-12 items-center gap-2 rounded-lg border-2 border-line bg-well/70 pl-2 pr-1 sm:h-13 lg:h-12 xl:h-13">
      <Dices className="size-4 text-gold" aria-hidden />
      <span className="text-sm font-semibold">Initiative</span>
      <output
        aria-label="Current initiative"
        className="text-xl font-bold text-gold-soft tabular-nums"
      >
        {initiativeRolling ? "…" : sheet.initiative.total}
      </output>
      <button
        type="button"
        className="ml-auto min-h-11 rounded-md px-3 text-sm font-medium text-muted hover:bg-raised hover:text-ink"
        disabled={initiativeRolling}
        aria-label="Clear initiative"
        onClick={() => setSheet((current) => ({ ...current, initiative: undefined }))}
      >
        Clear
      </button>
    </div>
  ) : (
    <div
      className={cx(
        "flex min-h-11 items-center gap-1 rounded-lg border-2 bg-well/70 pr-1 pl-2",
        edgeFrame(initMode),
      )}
    >
      <button
        type="button"
        {...diceIntent}
        title={initNote || undefined}
        aria-label={`Roll initiative ${signed(gary.initiative - penalty)}`}
        className="inline-flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-md text-left text-inherit hover:text-gold-soft focus-visible:text-gold-soft"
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
          const id = rollApi.record(built.entry);
          setSheet((current) => ({
            ...current,
            initiative: { id, total: built.entry.total },
            buffs: built.nextBuffs,
          }));
          if (edgeFor("initiative") !== "normal") {
            setEdge("initiative", "normal");
          }
        }}
      >
        <Dices className="size-4 shrink-0 text-gold" aria-hidden />
        <span className="text-sm font-semibold">Roll initiative</span>
        <span className="font-semibold tabular-nums">
          {signed(gary.initiative - penalty)}
        </span>
      </button>
      <EdgeSwitch id="initiative" label="Initiative" effect={initEffect} />
    </div>
  );
  const stats = (
    <CompactStatus
      preview={activeStrike}
      sheet={sheet}
      initiativeRolling={initiativeRolling}
      onMoxie={(moxie) => setSheet((current) => ({ ...current, moxie }))}
      onHp={() => setHealth(true)}
      onSummary={(id) => (id === "status" ? setReviewEffects(true) : navigate(id))}
    />
  );
  const statusControls = (
    <StatusBar
      preview={activeStrike}
      sheet={sheet}
      setSheet={setSheet}
      onReview={() => setReviewEffects(true)}
      onEffectsDetails={() => {
        if (tab === "status") showEffects();
        else {
          focusBreakdown.current = true;
          navigate("status");
        }
      }}
    />
  );
  const secondary = MAIN_TABS.slice(4);
  const current = secondary.find((option) => option.id === tab);
  return (
    <GaryContext.Provider value={gary}>
      <RollLogContext.Provider value={rollApi}>
        <TurnContext.Provider value={turnApi}>
          <Drawer
            title="Hit points"
            icon={HeartCrack}
            open={health}
            onClose={() => setHealth(false)}
          >
            <Suspense fallback={<span role="status">Opening hit points…</span>}>
              <QuickHealth sheet={sheet} setSheet={setSheet} />
            </Suspense>
          </Drawer>
          <Drawer
            title="Active effects"
            icon={Activity}
            open={reviewEffects}
            onClose={() => setReviewEffects(false)}
          >
            <Suspense fallback={<span role="status">Opening effects…</span>}>
              <ActiveEffects sheet={sheet} setSheet={setSheet} />
              <Button
                className="mt-3 w-full"
                onClick={() => {
                  setReviewEffects(false);
                  navigate("status");
                }}
              >
                Manage conditions
              </Button>
            </Suspense>
          </Drawer>
          {dicePrefs.mode === "cinematic" && (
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
          )}
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="character-rail hidden lg:sticky lg:top-0 lg:block lg:max-h-[calc(100dvh-var(--toolbar-height))] lg:overflow-y-auto">
              <Stack gap={14}>
                <header className="flex items-center gap-4 px-1.5 py-1">
                  <GaryAvatar
                    portraitHost={portraitHost}
                    sheet={sheet}
                    history={sheetHistory}
                    bloodiedAt={gary.bloodiedAt}
                  />
                  <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-gold-soft">
                      {meta.shortTitle}
                    </h1>
                    <div className="mt-1 text-sm text-muted">{meta.subtitle}</div>
                  </div>
                </header>
                {stats}
                <div ref={setDock} className="dice-dock empty:hidden" />
                {initiative}
                {statusControls}
              </Stack>
            </div>
            <Stack gap={8} className="min-w-0">
              <div className="contents lg:hidden">{stats}</div>
              <div className="combat-nav sticky top-0 z-20 bg-void py-1">
                <div className="lg:hidden">
                  <Segmented<MainTab | "more">
                    label="Main mode"
                    onPrepare={prepareTab}
                    columns={5}
                    icons
                    value={current ? "more" : tab}
                    onChange={(id) => (id === "more" ? setMore(true) : navigate(id))}
                    options={[
                      ...tabs.slice(0, 4),
                      { id: "more", label: "More", icon: Ellipsis },
                    ]}
                  />
                </div>
                <div className="hidden lg:block">
                  <Segmented
                    label="Main mode"
                    onPrepare={prepareTab}
                    columns={7}
                    icons
                    value={tab}
                    onChange={navigate}
                    options={tabs}
                  />
                </div>
              </div>
              <Drawer
                open={more}
                onClose={() => setMore(false)}
                title="More"
                icon={Ellipsis}
              >
                <Stack>
                  {secondary.map((item) => (
                    <Button
                      key={item.id}
                      icon={item.icon}
                      {...onIntent(screens[item.id].preload)}
                      onClick={() => navigate(item.id)}
                      aria-current={item.id === tab ? "page" : undefined}
                      className="aria-[current=page]:text-verdant"
                    >
                      {item.label}
                    </Button>
                  ))}
                  <TableDisplayLink toolId={meta.id} onPrepare={Display.preload} />
                </Stack>
              </Drawer>
              {(effects.dead && tab !== "status" && tab !== "gear" && tab !== "bio") ||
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
                    ? "Three failures. The decision tree is off. If a spell restores him to life, use Brought back on the HP tab."
                    : effects.dead
                      ? "Exhaustion 6 is instant death (no death saves). The decision tree is off. If the DM revives him, lower Exhaustion on the Status tab."
                      : sheet.hp === 0
                        ? sheet.stable
                          ? "Gary is stable at 0 HP. Heal him to wake him up."
                          : "Gary is unconscious at 0 HP. Roll a death save at the start of his turn or restore HP."
                        : `${reasonText(effects.cantAct)}. Actions, bonus actions, reactions and Moxie moves are unavailable.`}
                </Callout>
              ) : null}

              {tab === "play" && sheet.hp <= 0 && !effects.dead && (
                <Button
                  variant="primary"
                  icon={HeartCrack}
                  {...onIntent(DamageAdjuster.preload)}
                  onClick={() => openPage("hp/heal")}
                >
                  {sheet.stable ? "Heal Gary" : "Death saves & healing"}
                </Button>
              )}
              {played && (
                <Play
                  onPreview={setPreview}
                  shortcut={
                    page === "play" && request?.page === page
                      ? request.shortcut
                      : undefined
                  }
                  hidden={tab !== "play"}
                  sheet={sheet}
                  setSheet={setSheet}
                  onBind={bindPlay}
                  initiative={<div className="lg:hidden">{initiative}</div>}
                />
              )}

              {tab === "hp" ? (
                <Card>
                  <div className="hidden lg:block">
                    <CardHeader icon={HeartCrack}>Hit points</CardHeader>
                  </div>
                  <CardBody>
                    <DamageAdjuster
                      sheet={sheet}
                      setSheet={setSheet}
                      intent={page === "hp/heal" ? "heal" : "hit"}
                      onIntentChange={(intent, replace) =>
                        openPage(intent === "heal" ? "hp/heal" : "hp", replace)
                      }
                    />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "roll" ? (
                <Card>
                  <div className="hidden lg:[@media(min-height:42rem)]:block">
                    <CardHeader icon={Dices}>Roll</CardHeader>
                  </div>
                  <CardBody>
                    <RollPanel
                      result={lastCheck}
                      setResult={setLastCheck}
                      pins={showFavorites ? favorites.pins : undefined}
                      ignoreCover={ignoreCover}
                      setIgnoreCover={setIgnoreCover}
                      shortcut={request?.page === page ? request.shortcut : undefined}
                      sheet={sheet}
                      setSheet={setSheet}
                      group={
                        page === "roll/skills"
                          ? "skills"
                          : page === "roll/checks"
                            ? "checks"
                            : "saves"
                      }
                      onGroupChange={(group) =>
                        openPage(group === "saves" ? "roll" : `roll/${group}`)
                      }
                    />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "status" ? (
                <Stack gap={12} className="animate-fade-in">
                  <div className="lg:hidden">{statusControls}</div>
                  <Card>
                    <ConditionsPanel
                      sheet={sheet}
                      setSheet={setSheet}
                      showRules={reviewEffects}
                      setShowRules={setReviewEffects}
                    />
                  </Card>
                  <div id={EFFECTS_CARD_ID} tabIndex={-1} className="scroll-mt-4">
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
                <Card className="animate-fade-in">
                  <CardHeader icon={Tent}>Rests & limited uses</CardHeader>
                  <CardBody>
                    <RestPanel
                      onLongRest={() => checkpoint("Before long rest")}
                      sheet={sheet}
                      setSheet={setSheet}
                      onResetSheet={() => {
                        checkpoint("Before sheet reset");
                        setSheetRaw({
                          ...DEFAULT_SHEET,
                          session: sheet.session,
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
                <InventoryPanel inventory={inventory.value} setInventory={updateBag} />
              ) : null}

              {tab === "bio" ? (
                <PersonaPanel status={personaStatus(sheet, gary)} />
              ) : null}

              <button
                type="button"
                aria-haspopup="dialog"
                {...onIntent(Reference.preload)}
                onClick={() => setReference(true)}
                className="flex min-h-11 items-center gap-2 rounded-lg px-1.5 text-sm font-medium text-muted hover:bg-well hover:text-gold-soft"
              >
                <BookOpen className="size-4 text-gold-soft" aria-hidden />
                Reference
                <span
                  aria-hidden
                  className="ml-auto text-[0.8125rem] font-normal text-faint"
                >
                  Cheat sheet &amp; rules
                </span>
                <ChevronRight className="size-4" aria-hidden />
              </button>
              <Drawer
                open={reference}
                onClose={() => setReference(false)}
                title="Reference"
                icon={BookOpen}
              >
                <Suspense fallback={<p role="status">Opening reference…</p>}>
                  <Reference />
                </Suspense>
              </Drawer>
            </Stack>

            <UndoBar
              holdFeedback={!!pendingId}
              shortcuts={
                showFavorites && (
                  <Suspense fallback={<div className="flex-1" />}>
                    <Favorites
                      {...favorites}
                      ignoreCover={ignoreCover}
                      sheet={sheet}
                      inventory={inventory.value}
                      run={openShortcut}
                      onUse={(item) =>
                        updateBag((bag) => ({
                          ...bag,
                          items: bag.items.map((i) =>
                            i.id === item.id ? { ...i, qty: Math.max(0, i.qty - 1) } : i,
                          ),
                        }))
                      }
                    />
                  </Suspense>
                )
              }
              recording={!!sheet.session}
              saves={
                <Suspense fallback={<span>Opening saves…</span>}>
                  <Saves
                    onRestore={() => {
                      setLastCheck(null);
                      playApi.current.reset();
                      dismissDice();
                    }}
                  />
                </Suspense>
              }
              sessions={
                <Suspense fallback={<span>Opening sessions…</span>}>
                  <Sessions sheet={sheet} setSheet={setSheetRaw} />
                </Suspense>
              }
              tracks={[
                {
                  name: "Sheet",
                  timeline: sheetHistory,
                  feedback: combatFeedback(sheetHistory.past.at(-1), sheet),
                },
                { name: "Gear", timeline: inventory },
              ]}
              onTravel={() => playApi.current.onUndo()}
            >
              <DiceRoller
                dock={dock}
                compact={showFavorites}
                quick={dicePrefs.mode === "quick"}
                showing={!!premiere && dicePrefs.mode === "cinematic"}
                onDismiss={dismissDice}
              />
            </UndoBar>
          </div>
        </TurnContext.Provider>
      </RollLogContext.Provider>
    </GaryContext.Provider>
  );
}

const EFFECTS_CARD_ID = "gary-effects-now";

function showEffects() {
  const details = document.getElementById(EFFECTS_CARD_ID);
  details?.focus({ preventScroll: true });
  details?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
    block: "start",
  });
}

const MAIN_TABS: { id: MainTab; label: string; icon: LucideIcon }[] = [
  { id: "play", label: "Play", icon: Swords },
  { id: "hp", label: "HP", icon: HeartCrack },
  { id: "roll", label: "Roll", icon: Dices },
  { id: "status", label: "Status", icon: ShieldAlert },
  { id: "rest", label: "Rest", icon: Tent },
  { id: "gear", label: "Gear", icon: Backpack },
  { id: "bio", label: "Bio", icon: UserRound },
];
