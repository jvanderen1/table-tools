import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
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
  ExternalLink,
  HeartCrack,
  ScrollText,
  ShieldAlert,
  Skull,
  Star,
  Swords,
  Tent,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { lazyPage, onIntent, warmWhenIdle } from "../../lib/pages";
import { Favorites } from "./screens/Favorites";
import type { Shortcut } from "./rules/shortcut";
import { storeGet, storeRemove, storeSet } from "../../lib/kv";
import { usePersistentState } from "../../lib/usePersistentState";
import { checkpoint } from "../../lib/sync/journal";
import { trackAction } from "./rules/sessionStats";
import { useUndoableState } from "../../lib/useUndoableState";
import { animatedDice, diceIntent, prepareDice } from "../../ui/diceEngine";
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
import { PUGILIST_POST_URL, RULES_GLOSSARY_URL } from "./rules/conditions";
import { meta } from "./meta";
import type { ToolProps } from "../types";
import { usePortraitMode } from "./portraitMode";
import { buffName } from "./rules/buffs";
import { resolveD20, rollDie, withEdge } from "./rules/d20";
import { TurnContext, normalizeTurn, type TurnApi, type TurnTrack } from "./rules/turn";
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
  prepareTab,
  resolvePage,
  tabFor,
  TAB_KEY,
  type MainTab,
  type Page,
} from "./pages";
import { CompactStatus, ConditionEffectsCard, StatusBar } from "./screens/Status";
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

const {
  play: Play,
  hp: DamageAdjuster,
  roll: RollPanel,
  status: ConditionsPanel,
  rest: RestPanel,
  gear: InventoryPanel,
  bio: PersonaPanel,
} = screens;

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

const Saves = lazyPage(() => import("./screens/Journal").then((m) => m.Saves));
const Sessions = lazyPage(() => import("./screens/Journal").then((m) => m.Sessions));
const GaryCompanion = lazy(async () => {
  // A failed dynamic import can be remembered by the browser for this whole
  // visit. Keep the regular portrait until the first download is possible.
  if (!navigator.onLine && navigator.serviceWorker?.controller) {
    const cached = await caches.has("gary-reactions").catch(() => false);
    if (!cached && !navigator.onLine) {
      await new Promise<void>((resolve) => {
        window.addEventListener("online", () => resolve(), { once: true });
      });
    }
  }
  return import("./screens/GaryCompanion").catch(() => ({
    default: ({ fallback }: { fallback: React.ReactNode }) => fallback,
  }));
});

export function GaryCombatTool({ portraitHost }: ToolProps = {}) {
  const mode = usePortraitMode();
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
  const [played, setPlayed] = useState(tab === "play");
  if (tab === "play" && !played) setPlayed(true);
  useEffect(() => {
    if (path !== page) {
      void go(`/tools/${meta.id}/${page}`, { replace: true });
    } else {
      storeSet(TAB_KEY, JSON.stringify(page));
    }
  }, [go, path, page]);
  useEffect(() => warmWhenIdle([Play, DamageAdjuster, RollPanel, ConditionsPanel]), []);
  const focusBreakdown = useRef(false);
  useLayoutEffect(() => {
    document.getElementById("root")?.scrollTo({ top: 0 });
    if (tab === "status" && focusBreakdown.current) showEffects();
    focusBreakdown.current = false;
  }, [tab]);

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
        const shown = dicePrefs.motion ? animatedDice(entry.faces) : 0;
        setPremiere(shown ? entry : null);
        if (shown && dicePrefs.sound) playDiceSound(shown, entry.flag);
        return entry.id;
      },
      clear: () => setRollLog([]),
      edgeFor,
      setEdge,
    }),
    [rollLog, setRollLog, edgeFor, setEdge, dicePrefs.motion, dicePrefs.sound, pendingId],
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

  const [more, setMore] = useState(false);
  const [pins, setPins] = usePersistentState<string[]>("gary-grapplesauce-combat:pins", [
    "roll:athletics",
    "move:haymaker",
    "move:compression-lock",
  ]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [request, send] = useState<{ page: Page; shortcut: Shortcut }>();
  function openPage(next: Page, replace = false) {
    if (next !== page) void go(`/tools/${meta.id}/${next}`, { replace });
  }
  function favorite(destination: Page, id: string) {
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

  function navigate(id: MainTab) {
    if (id === "roll") prepareDice();
    if (id !== tab) openPage(id === "hp" ? hpPage() : id);
    else {
      document.getElementById("root")?.scrollTo({ top: 0 });
    }
    setMore(false);
  }
  const initiative = effects.dead ? (
    <div className="flex min-h-12 items-center justify-center gap-2 text-sm font-semibold text-crimson-soft">
      <Skull className="size-4" aria-hidden />
      {diedOf(sheet) === "saves" ? "Dead · three failed saves" : "Dead · Exhaustion 6"}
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
      sheet={sheet}
      onMoxie={(moxie) => setSheet((current) => ({ ...current, moxie }))}
      onHp={() => navigate("hp")}
      onSummary={navigate}
    />
  );
  const statusControls = (
    <StatusBar
      sheet={sheet}
      setSheet={setSheet}
      onEffectsDetails={() => {
        if (tab === "status") showEffects();
        else {
          focusBreakdown.current = true;
          navigate("status");
        }
      }}
    />
  );
  const portrait = (
    <img
      src={meta.portrait}
      alt=""
      width={64}
      height={64}
      className="size-16 shrink-0 rounded-full border border-gold/80 object-cover ring-1 ring-gold/40 ring-offset-2 ring-offset-void"
    />
  );
  const secondary = MAIN_TABS.slice(4);
  const current = secondary.find((option) => option.id === tab);
  return (
    <GaryContext.Provider value={gary}>
      <RollLogContext.Provider value={rollApi}>
        <TurnContext.Provider value={turnApi}>
          {dicePrefs.motion && (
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
            <div className="hidden lg:sticky lg:top-0 lg:block lg:max-h-[calc(100dvh-var(--toolbar-height))] lg:overflow-y-auto">
              <Stack gap={14}>
                <header className="flex items-center gap-4 px-1.5 py-1">
                  {mode === "off" ? (
                    portrait
                  ) : (
                    <Suspense fallback={portrait}>
                      <GaryCompanion
                        mode={mode}
                        portraitHost={portraitHost}
                        sheet={sheet}
                        history={sheetHistory}
                        bloodiedAt={gary.bloodiedAt}
                        fallback={portrait}
                      />
                    </Suspense>
                  )}
                  <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-gold-soft">
                      {meta.shortTitle}
                    </h1>
                    <div className="mt-1 text-sm text-muted">{meta.subtitle}</div>
                  </div>
                </header>
                {stats}
                {initiative}
                <Favorites
                  pins={pins}
                  setPins={setPins}
                  inventory={inventory.value}
                  open={favoritesOpen}
                  show={setFavoritesOpen}
                  run={favorite}
                  onUse={(item) =>
                    updateBag((bag) => ({
                      ...bag,
                      items: bag.items.map((i) =>
                        i.id === item.id ? { ...i, qty: Math.max(0, i.qty - 1) } : i,
                      ),
                    }))
                  }
                />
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
                      ...MAIN_TABS.slice(0, 4),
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
                    options={MAIN_TABS}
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
                  <div className="hidden lg:block">
                    <CardHeader icon={Dices}>Roll</CardHeader>
                  </div>
                  <CardBody>
                    <RollPanel
                      pins={pins}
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
                    <CardHeader icon={ShieldAlert}>Conditions</CardHeader>
                    <CardBody>
                      <ConditionsPanel sheet={sheet} setSheet={setSheet} />
                    </CardBody>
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

            <UndoBar
              shortcuts={
                <button
                  type="button"
                  className="toolbar-action sm:px-4"
                  aria-haspopup="dialog"
                  aria-expanded={favoritesOpen}
                  onClick={() => setFavoritesOpen(true)}
                >
                  <Star aria-hidden className="size-[1.125rem] shrink-0 text-gold-soft" />
                  <span>Favorites</span>
                </button>
              }
              recording={!!sheet.session}
              saves={
                <Suspense fallback={<span>Opening saves…</span>}>
                  <Saves
                    onRestore={() => {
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
                { name: "Sheet", timeline: sheetHistory },
                { name: "Gear", timeline: inventory },
              ]}
              onTravel={() => playApi.current.onUndo()}
            >
              <DiceRoller showing={!!premiere} onDismiss={dismissDice} />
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
