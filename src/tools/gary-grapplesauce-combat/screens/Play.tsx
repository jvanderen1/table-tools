import { useEffect, useMemo, useRef, useState } from "react";
import { type ActiveBuff } from "../rules/buffs";
import { GLOSSARY } from "../rules/glossary";
import {
  ArrowLeft,
  BookOpen,
  Compass,
  ExternalLink,
  Grab,
  Hand,
  ListOrdered,
  RotateCcw,
  Sparkles,
  Swords,
  Undo2,
  Zap,
  type LucideIcon,
  Lightbulb,
  Droplet,
  Footprints,
  Target,
  CircleCheck,
  Flame,
  Pickaxe,
  TriangleAlert,
  Check,
  Lock,
  ScrollText,
  WandSparkles,
} from "lucide-react";
import { usePersistentState } from "../../../lib/usePersistentState";
import { cx } from "../../../lib/cx";
import {
  Button,
  Callout,
  Card,
  CardBody,
  CardHeader,
  Drawer,
  Stack,
  Text,
  Row,
  Divider,
} from "../../../ui";
import {
  ACTIONS,
  PART_LABEL,
  actionAvailable,
  actionCue,
  cueHeading,
  cueHint,
  type CustomAction,
  type GameAction,
  ruleBits,
} from "../rules/actions";
import { applySpend, blockReason, toSpendTarget } from "../rules/spend";
import { PLAYBOOKS, type CustomPlaybook } from "../rules/playbooks";
import { rollDie } from "../rules/d20";
import { dieFaces, useRollLog } from "../rules/rollLog";
import { withModifier, reasonText } from "../rules/format";
import { EXHAUSTION_DEATH, PUGILIST_POST_URL } from "../rules/conditions";
import { actionChips } from "../rules/cost";
import { CostChips } from "./CostChips";
import { Explain, GlossaryList, RuleChips, Tip } from "./Tip";
import { ActionBrowser, ActionCatalog } from "./Catalog";
import {
  GOAL_OPTIONS,
  headerChips,
  planFor,
  reactionPlan,
  type Goal,
  type Plan,
  type PlanChoice,
  type PlanPart,
  type ReactionKind,
} from "../rules/plan";
import {
  MOXIE_MAX,
  canDigDeepAgain,
  clamp,
  effectsFor,
  isBloodied,
  revertSnap,
  type PlaySnap,
  type Sheet,
} from "../rules/sheet";
import { useGary } from "../rules/stats";
import {
  FRESH_TURN,
  economyKey,
  swingSpends,
  useTurn,
  type Swing,
  type Economy,
} from "../rules/turn";
import { ActionRolls, RollHold } from "./Roll";

type Phase = "timing" | "reaction" | "goal" | "result";
type Timing = "turn" | "reaction" | "check-fail";

type HeldRoll = { id: string; hold: string } | null;

type LineDie = "attack" | "damage" | "brace" | "swagger";

/** Dice buttons that belong on one Action / Bonus / Reaction line. */
function lineDice(text: string): LineDie[] {
  const dice: LineDie[] = [];
  const noAction = /^(no action|no forced|—)/i.test(text.trim());
  if (!noAction && /unarmed|attack|punch/i.test(text)) {
    dice.push("attack", "damage");
  }
  if (/brace up/i.test(text) && !/locked/i.test(text)) dice.push("brace");
  if (/add 1d10/i.test(text)) dice.push("swagger");
  return dice;
}

function PlanTips({ plan }: { plan: Plan }) {
  const ids: (keyof typeof GLOSSARY)[] = [];
  const blob = `${plan.title} ${plan.action} ${plan.bonus} ${plan.reaction ?? ""}`;
  if (/Dig Deep/i.test(blob)) ids.push("dig-deep");
  if (/Brace Up/i.test(blob)) ids.push("brace-up");
  if (/Bloodied But Unbowed|Bloodied/i.test(blob)) ids.push("bloodied-but-unbowed");
  if (/One-Two/i.test(blob)) ids.push("one-two");
  if (/Stick and Move/i.test(blob)) ids.push("stick-and-move");
  if (/Heavy Hitter/i.test(blob)) ids.push("heavy-hitter");
  if (/Fisticuffs/i.test(blob)) ids.push("fisticuffs");
  if (/Stop and Drop/i.test(blob)) ids.push("stop-and-drop");
  if (/Inescapable/i.test(blob)) ids.push("inescapable");
  if (/Compression Lock/i.test(blob)) ids.push("compression-lock");
  if (/Swagger/i.test(blob)) ids.push("swagger-streak");
  if (/Moxie/i.test(blob)) ids.push("moxie");

  const unique = [...new Set(ids)];
  if (unique.length === 0) return null;

  return (
    <Row gap={8} wrap>
      <span className="inline-flex items-center gap-1 text-[0.85rem] text-faint">
        <Lightbulb className="size-3.5 text-gold/80" aria-hidden />
        Tips:
      </span>
      {unique.map((id) => {
        const entry = GLOSSARY[id];
        if (!entry) return null;
        return (
          <Tip key={id} id={id}>
            {entry.label}
          </Tip>
        );
      })}
    </Row>
  );
}

function planSections(plan: Plan) {
  const free = (plan.choices ?? []).filter((choice) => choice.part === "No action");
  const sections: {
    heading: PlanPart;
    text: string;
    dice: LineDie[];
    cue?: "open" | "on-hit" | "prompted";
  }[] = [];
  const hasCue = (cue: "open" | "on-hit" | "prompted") =>
    free.some((choice) => (choice.cue ?? "open") === cue);
  if (hasCue("open")) {
    sections.push({ heading: "No action", text: "", dice: [], cue: "open" });
  }
  sections.push(
    { heading: "Action", text: plan.action, dice: lineDice(plan.action) },
    { heading: "Bonus Action", text: plan.bonus, dice: lineDice(plan.bonus) },
  );
  if (plan.reaction || plan.choices?.some((choice) => choice.part === "Reaction")) {
    sections.push({
      heading: "Reaction",
      text: plan.reaction ?? "",
      dice: lineDice(plan.reaction ?? ""),
    });
  }
  if (hasCue("on-hit")) {
    sections.push({ heading: "No action", text: "", dice: [], cue: "on-hit" });
  }
  if (hasCue("prompted")) {
    sections.push({ heading: "No action", text: "", dice: [], cue: "prompted" });
  }
  return sections;
}

function planChoiceFrom(action: GameAction | CustomAction): PlanChoice {
  return {
    id: action.id,
    label: action.name,
    detail: action.summary,
    part: PART_LABEL[action.part],
    cost: action.moxie,
    apply: "apply" in action ? action.apply : "moxie",
    group: "group" in action ? action.group : undefined,
    dice: "dice" in action && action.dice ? [...action.dice] : undefined,
    auto: "auto" in action ? action.auto : undefined,
    cue: actionCue(action.id),
  };
}

function replaceLastSnap(list: PlaySnap[], id: string, after: Sheet): PlaySnap[] {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]?.id === id) {
      return list.map((snap, index) => (index === i ? { ...snap, after } : snap));
    }
  }
  return list;
}

function moveLine(ids: string[], custom: { id: string; name: string }[]) {
  return ids
    .map(
      (id) =>
        ACTIONS.find((action) => action.id === id)?.name ??
        custom.find((action) => action.id === id)?.name ??
        id,
    )
    .join(" · ");
}

function PlayPick({
  title,
  detail,
  moves,
  variant = "secondary",
  icon: Icon,
  disabled,
  onClick,
}: {
  title: string;
  detail: string;
  moves?: string;
  variant?: "primary" | "secondary" | "ghost";
  icon: LucideIcon;
  disabled?: boolean;
  onClick: () => void;
}) {
  const text = [detail, moves].filter(Boolean).join(" ");
  return (
    <div className="flex items-center gap-1">
      <Button
        variant={variant}
        icon={Icon}
        disabled={disabled}
        onClick={onClick}
        className="min-h-11 min-w-0 flex-1"
      >
        {title}
      </Button>
      {text ? <Explain label={title} text={text} size="md" iconOnly /> : null}
    </div>
  );
}

function TurnStrip({ swings, onNewTurn }: { swings: Swing[]; onNewTurn: () => void }) {
  const { turn, toggle } = useTurn();
  const parts: { id: Economy; label: string }[] = [
    { id: "action", label: "Action" },
    { id: "bonus", label: "Bonus" },
    { id: "reaction", label: "Reaction" },
  ];
  return (
    <div className="grid grid-cols-4 gap-1" aria-label="This turn">
      {parts.map((part) => {
        const fromRoll = swingSpends(swings, part.id);
        const used = turn[part.id] || fromRoll;
        return (
          <button
            key={part.id}
            type="button"
            aria-pressed={used}
            className={cx(
              "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg border px-1 text-sm font-semibold",
              used
                ? "border-line bg-well/40 text-faint"
                : "border-gold/40 bg-gold/10 text-gold-soft",
            )}
            onClick={() => {
              if (!fromRoll) toggle(part.id);
            }}
          >
            {part.label}
            <span className="text-[0.62rem] font-medium tracking-wide uppercase">
              {used ? "Used" : "Ready"}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        className="min-h-11 cursor-pointer rounded-lg border border-line bg-well/70 text-sm font-semibold text-ink hover:border-gold/50"
        onClick={onNewTurn}
      >
        New turn
      </button>
    </div>
  );
}

const SECTION_ICONS: Record<string, LucideIcon> = {
  Action: Swords,
  "Bonus Action": Zap,
  Reaction: Hand,
  "No action": Sparkles,
};

export function Play({
  sheet,
  setSheet,
  hidden,
  onBind,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  hidden: boolean;
  onBind: (api: { reset: () => void; onUndo: () => void }) => void;
}) {
  const gary = useGary();
  const rollApi = useRollLog();
  const { turn: turnTrack, setTurn, mark } = useTurn();
  const [reference, setReference] = useState<"cheat" | "glossary" | null>(null);

  const [phase, setPhase] = useState<Phase>("timing");
  const [timing, setTiming] = useState<Timing | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);
  const [staticPlan, setStaticPlan] = useState<Plan | null>(null);

  const [usedIds, setUsedIds] = useState<string[]>([]);
  const [snaps, setSnaps] = useState<PlaySnap[]>([]);
  const [listSnaps, setListSnaps] = useState<PlaySnap[]>([]);
  const [listNote, setListNote] = useState<string | null>(null);
  const [listRoll, setListRoll] = useState<HeldRoll>(null);
  const [listHaymaker, setListHaymaker] = useState<"pending" | "hit" | "miss" | null>(
    null,
  );
  const [listSwagger, setListSwagger] = useState<
    "pending" | "failed" | "succeeded" | null
  >(null);
  const [playbookId, setPlaybookId] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [customActions, setCustomActions] = usePersistentState<CustomAction[]>(
    "gary-grapplesauce-combat:custom-actions",
    [],
  );
  const [customPlaybooks, setCustomPlaybooks] = usePersistentState<CustomPlaybook[]>(
    "gary-grapplesauce-combat:custom-playbooks",
    [],
  );
  const [receipt, setReceipt] = useState<string | null>(null);
  const [receiptRoll, setReceiptRoll] = useState<HeldRoll>(null);
  const [haymakerCall, setHaymakerCall] = useState<"pending" | "hit" | "miss" | null>(
    null,
  );
  const [swaggerCall, setSwaggerCall] = useState<
    "pending" | "failed" | "succeeded" | null
  >(null);

  const swingKey = (sheet.swings ?? [])
    .filter((swing) => swing.spends)
    .map((swing) => swing.choiceId)
    .join("|");
  const swingSpentIds = useRef(swingKey);
  useEffect(() => {
    const now = new Set(swingKey.split("|").filter(Boolean));
    const before = new Set(swingSpentIds.current.split("|").filter(Boolean));
    swingSpentIds.current = swingKey;
    const dropped = [...before].filter((id) => !now.has(id));
    if (dropped.length === 0) return;
    setUsedIds((ids) => ids.filter((id) => !dropped.includes(id)));
  }, [swingKey]);

  const liveGoalPlan = useMemo(() => {
    if (!selectedGoal) return null;
    const option = GOAL_OPTIONS.find((g) => g.id === selectedGoal);
    if (!option || (usedIds.length === 0 && option.cost > sheet.moxie)) return null;
    // Keep the "you had Moxie" plan on screen after the tap spends the last point.
    const forPlan =
      usedIds.length > 0 ? { ...sheet, moxie: Math.max(sheet.moxie, 1) } : sheet;
    return planFor(selectedGoal, forPlan, gary);
  }, [selectedGoal, sheet, gary, usedIds.length]);

  const activePlaybook = [...customPlaybooks, ...PLAYBOOKS].find(
    (book) => book.id === playbookId,
  );
  const playbookPlan = useMemo(() => {
    if (!activePlaybook) return null;
    const choices: PlanChoice[] = [];
    for (const id of activePlaybook.actionIds) {
      const builtin = ACTIONS.find((action) => action.id === id);
      const custom = customActions.find((action) => action.id === id);
      if (builtin) {
        if (!usedIds.includes(builtin.id) && !actionAvailable(builtin, sheet)) continue;
        choices.push({
          id: builtin.id,
          label: builtin.name,
          detail: builtin.summary,
          part: PART_LABEL[builtin.part],
          cost: builtin.moxie,
          apply: builtin.apply,
          dice: builtin.dice ? [...builtin.dice] : undefined,
          auto: builtin.auto,
          group: builtin.group,
          cue: actionCue(builtin.id),
        });
      } else if (custom) {
        choices.push({
          id: custom.id,
          label: custom.name,
          detail: custom.summary || "Custom action.",
          part: PART_LABEL[custom.part],
          cost: custom.moxie,
          apply: "moxie",
          group:
            custom.part === "bonus"
              ? "bonus"
              : custom.part === "reaction"
                ? "reaction"
                : undefined,
        });
      }
    }
    const builtinBook = PLAYBOOKS.find((book) => book.id === activePlaybook.id);
    return {
      title: activePlaybook.title,
      action: "",
      bonus: "",
      reaction: "",
      cost: 0,
      costLabel: builtinBook?.tag ?? "Yours",
      why: activePlaybook.blurb,
      gym: builtinBook?.gym ?? activePlaybook.blurb,
      apply: "none" as const,
      choices,
    };
  }, [activePlaybook, customActions, sheet, usedIds]);

  const plan = playbookPlan ?? (selectedGoal ? liveGoalPlan : staticPlan);

  const selectedOption = GOAL_OPTIONS.find((g) => g.id === selectedGoal);
  const goalUnaffordable =
    phase === "result" &&
    selectedGoal != null &&
    usedIds.length === 0 &&
    (selectedOption == null || selectedOption.cost > sheet.moxie);
  if (goalUnaffordable) {
    setSelectedGoal(null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    setPhase("goal");
  }

  const planTitle = plan?.title ?? "";
  const [trackedTitle, setTrackedTitle] = useState(planTitle);
  if (planTitle !== trackedTitle) {
    setTrackedTitle(planTitle);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
  }

  function resetDecision() {
    setPhase("timing");
    setTiming(null);
    setSelectedGoal(null);
    setStaticPlan(null);
    setPlaybookId(null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
  }

  function goBack() {
    if (phase === "result" && timing === "turn") {
      setPhase("goal");
      setPlaybookId(null);
      setStaticPlan(null);
      setUsedIds([]);
      clearPlayReceipt();
      setHaymakerCall(null);
      setSwaggerCall(null);
      setSnaps([]);
      return;
    }
    if (phase === "result" && timing === "reaction") {
      setPhase("reaction");
      setPlaybookId(null);
      setStaticPlan(null);
      setUsedIds([]);
      clearPlayReceipt();
      setHaymakerCall(null);
      setSwaggerCall(null);
      setSnaps([]);
      return;
    }
    resetDecision();
  }

  function rollAuto(choice: PlanChoice, tempBefore: number) {
    let rolled = "";
    let nextTemp = tempBefore;
    let held: HeldRoll = null;
    if (choice.auto === "brace") {
      const die = rollDie(gary.fisticuffsDie);
      const total = die + gary.braceBonus;
      nextTemp = Math.max(tempBefore, total);
      const expression = withModifier(`1d${gary.fisticuffsDie}`, gary.braceBonus);
      rolled = `Rolled d${gary.fisticuffsDie} ${die} + ${gary.braceBonus} = ${total} temp HP${
        nextTemp === tempBefore
          ? ` (kept ${tempBefore})`
          : ` (${tempBefore} → ${nextTemp})`
      }.`;
      held = {
        id: rollApi.record({
          label: "Brace Up (temp HP)",
          expression,
          breakdown: withModifier(`d${gary.fisticuffsDie} (${die})`, gary.braceBonus),
          total,
          faces: dieFaces(gary.fisticuffsDie, [die]),
        }),
        hold: expression,
      };
    } else if (choice.auto === "swagger") {
      const die = rollDie(10);
      rolled = `Rolled +${die}. Add it to the failed check.`;
      held = {
        id: rollApi.record({
          label: "Swagger Streak",
          expression: "1d10",
          breakdown: `d10 (${die})`,
          total: die,
          faces: dieFaces(10, [die]),
        }),
        hold: "1d10",
      };
    }
    return { rolled, nextTemp, held };
  }

  function clearPlayReceipt() {
    setReceipt(null);
    setReceiptRoll(null);
  }

  function releaseEconomy(id: string) {
    const part =
      ACTIONS.find((action) => action.id === id)?.part ??
      customActions.find((action) => action.id === id)?.part;
    const key = economyKey(part);
    if (key) setTurn((current) => ({ ...current, [key]: false }));
  }

  function undoLastMove() {
    const snap = snaps[snaps.length - 1];
    if (!snap) return;
    releaseEconomy(snap.id);
    setSheet((current) => ({
      ...revertSnap(current, snap),
      swings: (current.swings ?? []).filter((swing) => swing.choiceId !== snap.id),
    }));
    setSnaps((list) => list.slice(0, -1));
    setUsedIds((ids) => ids.filter((id) => id !== snap.id));
    if (snap.id === "haymaker") setHaymakerCall(null);
    if (snap.id === "swagger") setSwaggerCall(null);
    clearPlayReceipt();
  }

  function pickTiming(next: Timing) {
    setTiming(next);
    setSelectedGoal(null);
    setStaticPlan(null);
    setPlaybookId(next === "check-fail" ? "failed-roll" : null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    if (next === "check-fail") {
      setPhase("result");
      return;
    }
    if (next === "reaction") {
      setPhase("reaction");
      return;
    }
    setPhase("goal");
  }

  function pickPlaybook(id: string) {
    setPlaybookId(id);
    setSelectedGoal(null);
    setStaticPlan(null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    setPhase("result");
  }

  function pickReaction(kind: ReactionKind) {
    setPlaybookId(null);
    setSelectedGoal(null);
    setStaticPlan(reactionPlan(kind, gary));
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    setPhase("result");
  }

  function commitChoice(choice: PlanChoice, swing?: Swing, buffs?: ActiveBuff[]) {
    if (usedIds.includes(choice.id)) return;
    if (
      choice.group &&
      usedIds.some(
        (id) => plan?.choices?.find((c) => c.id === id)?.group === choice.group,
      )
    ) {
      return;
    }
    const spent = economyKey(choice.part);
    if (spent && turnTrack[spent]) return;
    if (choice.apply === "moxie" && sheet.moxie < choice.cost) return;
    if (choice.apply === "dig-deep" && !sheet.digDeep) return;
    if (choice.apply === "dig-deep-exhaustion" && !canDigDeepAgain(sheet.exhaustion))
      return;
    if (choice.apply === "swagger" && (!sheet.swagger || sheet.moxie < 1)) return;
    if (choice.apply === "bloodied-unbowed" && !sheet.bloodiedUnbowed) return;
    if (choice.apply === "guarded-mind" && !sheet.guardedMind) return;
    if (
      choice.apply === "down-but-not-out" &&
      (!sheet.downButNotOut || !isBloodied(sheet.hp, gary))
    ) {
      return;
    }

    const moxieBefore = sheet.moxie;
    const tempBefore = sheet.tempHp;
    const auto = rollAuto(choice, tempBefore);

    const nextSheet = applySpend(sheet, choice, {
      bloodied: isBloodied(sheet.hp, gary),
      braceTemp: choice.auto === "brace" ? auto.nextTemp : undefined,
    });
    if (swing) nextSheet.swings = [...(sheet.swings ?? []), swing];
    if (buffs) nextSheet.buffs = buffs;
    setSheet(nextSheet);
    setSnaps((list) => [
      ...list.filter((snap) => snap.id !== choice.id),
      { id: choice.id, before: sheet, after: nextSheet },
    ]);

    const moxieAfter = clamp(
      moxieBefore - Math.max(choice.cost, choice.apply === "swagger" ? 1 : 0),
      0,
      MOXIE_MAX,
    );
    const bloodiedNow = isBloodied(sheet.hp, gary);
    const paid =
      choice.id === "haymaker"
        ? `Moxie ${moxieBefore} → ${moxieAfter}. On a hit, tap Hit and the point comes back. On a miss, tap Miss.`
        : choice.apply === "moxie"
          ? choice.cost > 0
            ? `Moxie ${moxieBefore} → ${moxieAfter}.`
            : ""
          : choice.apply === "bloodied-unbowed"
            ? bloodiedNow
              ? `Moxie ${moxieBefore} → ${MOXIE_MAX}. Temp HP ${tempBefore} → ${Math.max(tempBefore, 36)}.`
              : `Moxie ${moxieBefore} → ${MOXIE_MAX}. Not bloodied, so no temporary hit points.`
            : choice.apply === "dig-deep"
              ? "Dig Deep is on for 10 minutes: resist bludgeoning, piercing, and slashing, and ignore Exhaustion below 6."
              : choice.apply === "dig-deep-exhaustion"
                ? `Exhaustion ${sheet.exhaustion} → ${sheet.exhaustion + 1}. The use is restored. Turning it on is a Bonus Action.`
                : choice.apply === "guarded-mind"
                  ? "Guarded Mind: the save succeeds. Spent until a short rest."
                  : choice.apply === "down-but-not-out"
                    ? `Down But Not Out: unarmed damage +${3 + sheet.exhaustion} for 1 minute.`
                    : `Moxie ${moxieBefore} → ${moxieAfter}. If the check still fails, tap Still failed. If it succeeds, tap Succeeded.`;
    setReceipt([choice.label, auto.rolled, paid].filter(Boolean).join(" "));
    setReceiptRoll(auto.held);
    setUsedIds((ids) => (ids.includes(choice.id) ? ids : [...ids, choice.id]));
    if (spent && !swing) mark(spent);
    if (choice.id === "haymaker") setHaymakerCall("pending");
    if (choice.id === "swagger") setSwaggerCall("pending");
  }

  function settleHaymaker(hit: boolean) {
    if (haymakerCall !== "pending") return;
    if (hit) {
      const next = { ...sheet, moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX) };
      setSheet(next);
      setSnaps((list) =>
        list.map((snap) => (snap.id === "haymaker" ? { ...snap, after: next } : snap)),
      );
      setReceipt(
        "Haymaker hit. The Moxie point is back, and that attack deals maximum damage.",
      );
    } else {
      setReceipt("Haymaker missed. The Moxie point stays spent.");
    }
    setHaymakerCall(hit ? "hit" : "miss");
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (swaggerCall !== "pending") return;
    if (kind === "failed") {
      const next = {
        ...sheet,
        moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      };
      setSheet(next);
      setSnaps((list) =>
        list.map((snap) => (snap.id === "swagger" ? { ...snap, after: next } : snap)),
      );
      setReceipt(
        "The check still failed. The Moxie point is back, and Swagger is used until a rest.",
      );
    } else {
      setReceipt(
        "The check succeeded. The Moxie point stays spent, and Swagger is still ready.",
      );
    }
    setSwaggerCall(kind);
  }

  function spendFromList(
    action: GameAction | CustomAction,
    swing?: Swing,
    buffs?: ActiveBuff[],
  ) {
    const choice = planChoiceFrom(action);
    if (listHaymaker === "pending" && choice.id === "haymaker") return;
    if (listSwagger === "pending" && choice.id === "swagger") return;
    const spent = economyKey(choice.part);
    if (spent && turnTrack[spent]) return;
    if (
      blockReason(toSpendTarget(action), sheet, {
        cantAct: effectsFor(sheet, gary).cantAct.length > 0,
        bloodied: isBloodied(sheet.hp, gary),
      })
    ) {
      return;
    }

    const moxieBefore = sheet.moxie;
    const tempBefore = sheet.tempHp;
    const auto = rollAuto(choice, tempBefore);

    const nextSheet = applySpend(sheet, choice, {
      bloodied: isBloodied(sheet.hp, gary),
      braceTemp: choice.auto === "brace" ? auto.nextTemp : undefined,
    });
    if (swing) nextSheet.swings = [...(sheet.swings ?? []), swing];
    if (buffs) nextSheet.buffs = buffs;
    setSheet(nextSheet);
    setListSnaps((list) => [...list, { id: choice.id, before: sheet, after: nextSheet }]);

    const moxieAfter = clamp(
      moxieBefore - Math.max(choice.cost, choice.apply === "swagger" ? 1 : 0),
      0,
      MOXIE_MAX,
    );
    const bloodiedNow = isBloodied(sheet.hp, gary);
    const paid =
      choice.id === "haymaker"
        ? `Moxie ${moxieBefore} → ${moxieAfter}. On a hit, tap Hit and the point comes back. On a miss, tap Miss.`
        : choice.apply === "moxie"
          ? choice.cost > 0
            ? `Moxie ${moxieBefore} → ${moxieAfter}.`
            : ""
          : choice.apply === "bloodied-unbowed"
            ? bloodiedNow
              ? `Moxie ${moxieBefore} → ${MOXIE_MAX}. Temp HP ${tempBefore} → ${Math.max(tempBefore, 36)}.`
              : `Moxie ${moxieBefore} → ${MOXIE_MAX}. Not bloodied, so no temporary hit points.`
            : choice.apply === "dig-deep"
              ? "Dig Deep is on for 10 minutes: resist bludgeoning, piercing, and slashing, and ignore Exhaustion below 6."
              : choice.apply === "dig-deep-exhaustion"
                ? `Exhaustion ${sheet.exhaustion} → ${sheet.exhaustion + 1}. The use is restored. Turning it on is a Bonus Action.`
                : choice.apply === "guarded-mind"
                  ? "Guarded Mind: the save succeeds. Spent until a short rest."
                  : choice.apply === "down-but-not-out"
                    ? `Down But Not Out: unarmed damage +${3 + sheet.exhaustion} for 1 minute.`
                    : `Moxie ${moxieBefore} → ${moxieAfter}. If the check still fails, tap Still failed. If it succeeds, tap Succeeded.`;
    setListNote([choice.label, auto.rolled, paid].filter(Boolean).join(" "));
    setListRoll(auto.held);
    if (spent && !swing) mark(spent);
    if (choice.id === "haymaker") setListHaymaker("pending");
    if (choice.id === "swagger") setListSwagger("pending");
  }

  function undoListUse() {
    const snap = listSnaps[listSnaps.length - 1];
    if (!snap) return;
    releaseEconomy(snap.id);
    setSheet((current) => revertSnap(current, snap));
    setListSnaps((list) => list.slice(0, -1));
    if (snap.id === "haymaker") setListHaymaker(null);
    if (snap.id === "swagger") setListSwagger(null);
    const name =
      ACTIONS.find((item) => item.id === snap.id)?.name ??
      customActions.find((item) => item.id === snap.id)?.name ??
      "that move";
    setListNote(`Undid ${name}.`);
    setListRoll(null);
  }

  function settleListHaymaker(hit: boolean) {
    if (listHaymaker !== "pending") return;
    if (hit) {
      const next = { ...sheet, moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX) };
      setSheet(next);
      setListSnaps((list) => replaceLastSnap(list, "haymaker", next));
      setListNote(
        "Haymaker hit. The Moxie point is back, and that attack deals maximum damage.",
      );
    } else {
      setListNote("Haymaker missed. The Moxie point stays spent.");
    }
    setListHaymaker(hit ? "hit" : "miss");
  }

  function settleListSwagger(kind: "failed" | "succeeded") {
    if (listSwagger !== "pending") return;
    if (kind === "failed") {
      const next = {
        ...sheet,
        moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      };
      setSheet(next);
      setListSnaps((list) => replaceLastSnap(list, "swagger", next));
      setListNote(
        "The check still failed. The Moxie point is back, and Swagger is used until a rest.",
      );
    } else {
      setListNote(
        "The check succeeded. The Moxie point stays spent, and Swagger is still ready.",
      );
    }
    setListSwagger(kind);
  }

  const effects = effectsFor(sheet, gary);
  const cantAct = effects.cantAct.length > 0;
  const bloodiedBlockedReason = cantAct
    ? `Can’t take Reactions (${reasonText(effects.cantAct)})`
    : !sheet.bloodiedUnbowed
      ? "Already used this short rest"
      : null;

  useEffect(() => {
    onBind({
      reset: resetDecision,
      onUndo: () => {
        clearPlayReceipt();
        setHaymakerCall(null);
        setSwaggerCall(null);
      },
    });
  });

  return (
    <div hidden={hidden}>
      <Stack gap={12}>
        {!effects.dead ? (
          <TurnStrip
            swings={sheet.swings ?? []}
            onNewTurn={() => {
              setTurn({ ...FRESH_TURN });
              setSheet((current) =>
                (current.swings ?? []).length === 0
                  ? current
                  : { ...current, swings: [] },
              );
            }}
          />
        ) : null}
        {!effects.dead && phase !== "timing" ? (
          <div
            className={cx(
              "sticky top-0 z-20 grid gap-2 rounded-xl border border-line bg-void/95 p-1.5 backdrop-blur",
              phase === "result" ? "grid-cols-3" : "grid-cols-2",
            )}
          >
            <Button
              size="sm"
              variant="secondary"
              icon={ArrowLeft}
              className="w-full px-2"
              onClick={goBack}
            >
              Back
            </Button>
            {phase === "result" ? (
              <Button
                size="sm"
                variant="secondary"
                icon={Undo2}
                className="w-full px-2"
                disabled={snaps.length === 0}
                onClick={undoLastMove}
              >
                Undo
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              icon={RotateCcw}
              className="w-full px-2"
              onClick={resetDecision}
            >
              Start over
            </Button>
          </div>
        ) : null}
        {!effects.dead && phase === "timing" && (
          <Card>
            <CardHeader icon={Compass}>What just happened?</CardHeader>
            <CardBody>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
                <Button
                  variant="primary"
                  icon={Swords}
                  onClick={() => pickTiming("turn")}
                >
                  My turn
                </Button>
                <Button
                  variant="secondary"
                  icon={Zap}
                  onClick={() => pickTiming("reaction")}
                >
                  Reaction
                </Button>
                <Button
                  variant="secondary"
                  icon={RotateCcw}
                  onClick={() => pickTiming("check-fail")}
                >
                  Failed check
                </Button>
              </div>
            </CardBody>
          </Card>
        )}

        {!effects.dead && sheet.holdingGrapple && phase === "timing" ? (
          <Card>
            <CardHeader icon={Grab}>You're holding someone</CardHeader>
            <CardBody>
              <Stack gap={8}>
                <Text>
                  Compression Lock can deal 1d10+5 at the start of this turn. Inescapable
                  makes the escape harder.
                </Text>
                <Button
                  variant="primary"
                  icon={Grab}
                  onClick={() => {
                    pickTiming("turn");
                    pickPlaybook("while-grappling");
                  }}
                >
                  While you have them
                </Button>
              </Stack>
            </CardBody>
          </Card>
        ) : null}

        {!effects.dead && phase === "timing" ? (
          <ActionBrowser
            customActions={customActions}
            sheet={sheet}
            cantAct={cantAct}
            bloodied={isBloodied(sheet.hp, gary)}
            note={listNote}
            rollHold={listRoll}
            canUndo={listSnaps.length > 0}
            follow={
              listHaymaker === "pending"
                ? "haymaker"
                : listSwagger === "pending"
                  ? "swagger"
                  : null
            }
            onUse={spendFromList}
            onUndo={undoListUse}
            onHit={() => settleListHaymaker(true)}
            onMiss={() => settleListHaymaker(false)}
            onSwaggerFailed={() => settleListSwagger("failed")}
            onSwaggerKept={() => settleListSwagger("succeeded")}
            rolls={(action) => {
              const dice =
                "dice" in action
                  ? action.dice?.filter(
                      (die): die is "attack" | "damage" =>
                        die === "attack" || die === "damage",
                    )
                  : undefined;
              if (!dice || dice.length === 0) return null;
              const spentRoll = listSnaps.some((snap) => snap.id === action.id);
              const reason = blockReason(toSpendTarget(action), sheet, {
                cantAct,
                bloodied: isBloodied(sheet.hp, gary),
              });
              const part = economyKey(action.part);
              const costsSheet = reason !== "Nothing on the sheet changes.";
              const locked =
                !spentRoll &&
                ((reason != null && costsSheet) ||
                  (costsSheet &&
                    part != null &&
                    (turnTrack[part] || swingSpends(sheet.swings ?? [], part))));
              return (
                <ActionRolls
                  dice={dice}
                  sheet={sheet}
                  setSheet={setSheet}
                  economy={economyKey(action.part)}
                  spent={spentRoll}
                  locked={locked}
                  choiceId={action.id}
                  onSpend={(swing, buffs) => spendFromList(action, swing, buffs)}
                />
              );
            }}
          />
        ) : null}

        {!effects.dead && phase === "reaction" && (
          <Card>
            <CardHeader icon={Zap}>Reaction</CardHeader>
            <CardBody>
              <Stack gap={12}>
                <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                  {(
                    [
                      {
                        id: "react-bloodied",
                        title: "Bloodied + damage",
                        icon: Droplet,
                        variant: "primary" as const,
                        disabled: cantAct || !sheet.bloodiedUnbowed,
                      },
                      {
                        id: "react-meat-shield",
                        title: "Meat Shield",
                        icon: Grab,
                        variant: "secondary" as const,
                        disabled: cantAct,
                      },
                      {
                        id: "react-mage",
                        title: "Spell within 5 ft",
                        icon: WandSparkles,
                        variant: "secondary" as const,
                        disabled: false,
                      },
                      {
                        id: "react-opportunity",
                        title: "Left my reach",
                        icon: Footprints,
                        variant: "secondary" as const,
                        disabled: cantAct,
                      },
                    ] as const
                  ).map((item) => {
                    const book = PLAYBOOKS.find((entry) => entry.id === item.id);
                    return (
                      <PlayPick
                        key={item.id}
                        title={item.title}
                        detail={book?.blurb ?? ""}
                        moves={book ? moveLine(book.actionIds, customActions) : undefined}
                        variant={item.variant}
                        icon={item.icon}
                        disabled={item.disabled}
                        onClick={() => pickPlaybook(item.id)}
                      />
                    );
                  })}
                  <PlayPick
                    title="Hold reaction"
                    detail="Keep the reaction for Bloodied But Unbowed or Mage Slayer unless an opportunity attack is clearly better."
                    variant="ghost"
                    icon={Hand}
                    onClick={() => pickReaction("other")}
                  />
                </div>
                {bloodiedBlockedReason ? (
                  <Text tone="tertiary" className="inline-flex items-center gap-1.5">
                    <Lock className="size-3.5 shrink-0" aria-hidden />
                    Bloodied locked: {bloodiedBlockedReason}
                  </Text>
                ) : null}
              </Stack>
            </CardBody>
          </Card>
        )}

        {!effects.dead && phase === "goal" && (
          <Card>
            <CardHeader icon={Target}>What are you trying to do?</CardHeader>
            <CardBody>
              <Stack gap={14}>
                {sheet.holdingGrapple ? (
                  <div className="flex flex-col gap-2 rounded-lg border border-gold/50 bg-gold/10 p-3">
                    <Text>
                      You're holding someone. Compression Lock and Inescapable live here,
                      not in a side menu.
                    </Text>
                    <PlayPick
                      title="While you have them"
                      detail="Compression Lock at the start of the turn. Inescapable when they try to get out."
                      moves={moveLine(
                        ["compression-lock", "inescapable", "stop-and-drop"],
                        customActions,
                      )}
                      variant="primary"
                      icon={Grab}
                      onClick={() => pickPlaybook("while-grappling")}
                    />
                  </div>
                ) : null}
                <PlayPick
                  title="Before you swing"
                  detail="Nothing has to hit first. Haymaker as you attack, and Dig Deep whenever you want it."
                  moves={moveLine(
                    ["haymaker", "dig-deep", "dig-deep-again"],
                    customActions,
                  )}
                  variant="primary"
                  icon={Sparkles}
                  onClick={() => pickPlaybook("before-swing")}
                />
                {(
                  [
                    {
                      title: "Hurt them",
                      prompt: "The swing, plus a bonus punch if you have one.",
                      ids: ["deal-damage", "shut-down-caster"],
                    },
                    {
                      title: "Hold them",
                      prompt: "Get the grapple, then keep it.",
                      ids: ["lock-down", "meat-shield"],
                    },
                    {
                      title: "Move or stay up",
                      prompt: "Close in, or spend the turn not going down.",
                      ids: ["close-gap", "stay-standing", "comeback", "default-loop"],
                    },
                  ] as const
                ).map((group) => (
                  <Stack key={group.title} gap={6}>
                    <div>
                      <h3 className="text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-gold-soft">
                        {group.title}
                      </h3>
                      <Text tone="tertiary">{group.prompt}</Text>
                    </div>
                    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                      {group.ids.map((id) => {
                        const book = PLAYBOOKS.find((entry) => entry.id === id);
                        if (!book) return null;
                        return (
                          <PlayPick
                            key={book.id}
                            title={book.title}
                            detail={book.blurb}
                            moves={moveLine(book.actionIds, customActions)}
                            variant={book.id === "deal-damage" ? "primary" : "secondary"}
                            icon={Target}
                            onClick={() => pickPlaybook(book.id)}
                          />
                        );
                      })}
                    </div>
                  </Stack>
                ))}
                {customPlaybooks.some((book) => book.when === "turn") ? (
                  <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                    {customPlaybooks
                      .filter((book) => book.when === "turn")
                      .map((book) => (
                        <PlayPick
                          key={book.id}
                          title={book.title}
                          detail={book.blurb}
                          moves={moveLine(book.actionIds, customActions)}
                          icon={Target}
                          onClick={() => pickPlaybook(book.id)}
                        />
                      ))}
                  </div>
                ) : null}
                <Button
                  variant="ghost"
                  icon={BookOpen}
                  className="w-fit"
                  onClick={() => setCatalogOpen(true)}
                >
                  All actions
                </Button>
              </Stack>
            </CardBody>
          </Card>
        )}

        {!effects.dead && phase === "result" && plan && (
          <Card>
            <CardHeader
              icon={ScrollText}
              trailing={<CostChips labels={headerChips(plan)} />}
            >
              {plan.title}
            </CardHeader>
            <CardBody>
              <Stack gap={14}>
                {planSections(plan).map((section, index) => {
                  const Icon = SECTION_ICONS[section.heading] ?? Swords;
                  const choices = (plan.choices ?? []).filter((choice) => {
                    if (choice.part !== section.heading) return false;
                    if (section.heading !== "No action") return true;
                    return (choice.cue ?? "open") === section.cue;
                  });
                  const sectionUsed = choices.some((choice) =>
                    usedIds.includes(choice.id),
                  );
                  if (
                    !section.text &&
                    section.dice.length === 0 &&
                    choices.length === 0
                  ) {
                    return null;
                  }
                  return (
                    <Stack key={`${section.heading}-${section.cue ?? ""}`} gap={6}>
                      {index > 0 ? <Divider /> : null}
                      <h3 className="inline-flex items-center gap-1.5 text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-gold-soft">
                        <Icon className="size-3.5 text-gold" aria-hidden />
                        {section.heading === "No action" && section.cue
                          ? cueHeading(section.cue)
                          : section.heading}
                      </h3>
                      {section.heading === "No action" && section.cue ? (
                        <Text tone="tertiary">{cueHint(section.cue)}</Text>
                      ) : null}
                      {section.text ? <Text>{section.text}</Text> : null}
                      {section.dice.length > 0 ? (
                        <ActionRolls
                          dice={section.dice}
                          sheet={sheet}
                          setSheet={setSheet}
                          economy={economyKey(section.heading)}
                          choiceId={`section-${section.heading}`}
                        />
                      ) : null}
                      {choices.map((choice) => {
                        const used = usedIds.includes(choice.id);
                        const groupTaken =
                          !!choice.group &&
                          choices.some(
                            (other) =>
                              other.group === choice.group &&
                              other.id !== choice.id &&
                              usedIds.includes(other.id),
                          );
                        const cantAfford =
                          choice.apply === "moxie" && sheet.moxie < choice.cost;
                        const partKey = economyKey(choice.part);
                        const partSpent =
                          partKey != null &&
                          (turnTrack[partKey] ||
                            swingSpends(sheet.swings ?? [], partKey));
                        return (
                          <div
                            key={choice.id}
                            className={cx(
                              "flex flex-col gap-1 rounded-lg border px-3 py-2.5",
                              used
                                ? "border-gold/50 bg-gold/[0.07]"
                                : "border-line bg-well/40",
                            )}
                          >
                            <Button
                              variant={used ? "primary" : "secondary"}
                              icon={used ? CircleCheck : choice.cost > 0 ? Flame : Check}
                              className="w-full"
                              disabled={
                                used ||
                                groupTaken ||
                                (partSpent && !used) ||
                                cantAfford ||
                                (choice.apply === "dig-deep" && !sheet.digDeep) ||
                                (choice.apply === "dig-deep-exhaustion" &&
                                  !canDigDeepAgain(sheet.exhaustion)) ||
                                (choice.apply === "swagger" &&
                                  (!sheet.swagger || sheet.moxie < 1)) ||
                                (choice.apply === "bloodied-unbowed" &&
                                  !sheet.bloodiedUnbowed) ||
                                (choice.apply === "guarded-mind" && !sheet.guardedMind) ||
                                (choice.apply === "down-but-not-out" &&
                                  (!sheet.downButNotOut || !isBloodied(sheet.hp, gary)))
                              }
                              onClick={() => commitChoice(choice)}
                            >
                              <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                                <span className="truncate">{choice.label}</span>
                                <CostChips
                                  labels={actionChips(
                                    {
                                      id: choice.id,
                                      part: choice.part,
                                      moxie: choice.cost,
                                      apply: choice.apply,
                                    },
                                    sheet,
                                  )}
                                />
                              </span>
                            </Button>
                            <RuleChips
                              bits={ruleBits({
                                id: choice.id,
                                name: choice.label,
                                summary: choice.detail,
                              })}
                            />
                            {choice.id === "haymaker" ? (
                              <div className="grid grid-cols-2 gap-2">
                                <Button
                                  variant="secondary"
                                  disabled={!used || haymakerCall !== "pending"}
                                  onClick={() => settleHaymaker(true)}
                                >
                                  Hit
                                </Button>
                                <Button
                                  variant="secondary"
                                  disabled={!used || haymakerCall !== "pending"}
                                  onClick={() => settleHaymaker(false)}
                                >
                                  Miss
                                </Button>
                              </div>
                            ) : null}
                            {choice.id === "swagger" ? (
                              <div className="grid grid-cols-2 gap-2">
                                <Button
                                  variant="secondary"
                                  disabled={!used || swaggerCall !== "pending"}
                                  onClick={() => settleSwagger("failed")}
                                >
                                  Still failed
                                </Button>
                                <Button
                                  variant="secondary"
                                  disabled={!used || swaggerCall !== "pending"}
                                  onClick={() => settleSwagger("succeeded")}
                                >
                                  Succeeded
                                </Button>
                              </div>
                            ) : null}
                            {choice.dice ? (
                              <ActionRolls
                                dice={choice.dice}
                                sheet={sheet}
                                setSheet={setSheet}
                                economy={economyKey(choice.part)}
                                spent={used}
                                locked={
                                  !used &&
                                  (groupTaken ||
                                    partSpent ||
                                    cantAfford ||
                                    (choice.apply === "dig-deep" && !sheet.digDeep) ||
                                    (choice.apply === "dig-deep-exhaustion" &&
                                      !canDigDeepAgain(sheet.exhaustion)) ||
                                    (choice.apply === "swagger" &&
                                      (!sheet.swagger || sheet.moxie < 1)) ||
                                    (choice.apply === "bloodied-unbowed" &&
                                      !sheet.bloodiedUnbowed) ||
                                    (choice.apply === "guarded-mind" &&
                                      !sheet.guardedMind) ||
                                    (choice.apply === "down-but-not-out" &&
                                      (!sheet.downButNotOut ||
                                        !isBloodied(sheet.hp, gary))))
                                }
                                choiceId={choice.id}
                                onSpend={(swing, nextBuffs) =>
                                  commitChoice(choice, swing, nextBuffs)
                                }
                              />
                            ) : null}
                          </div>
                        );
                      })}
                      {section.heading === "Bonus Action" &&
                      selectedGoal === "survive" &&
                      plan.apply === "moxie" ? (
                        <Button
                          variant="secondary"
                          icon={sheet.digDeep ? Pickaxe : CircleCheck}
                          disabled={!sheet.digDeep}
                          onClick={() => {
                            setSheet((s) => ({
                              ...s,
                              digDeep: false,
                              digDeepActive: true,
                            }));
                            setReceipt((current) =>
                              current
                                ? `${current} Dig Deep is also on.`
                                : "Dig Deep is on: bludgeoning, piercing, and slashing are resisted.",
                            );
                          }}
                        >
                          {sheet.digDeep ? "Also Dig Deep" : "Dig Deep used"}
                        </Button>
                      ) : null}
                      {choices.length > 0 ? (
                        <div
                          className={cx(
                            "flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm",
                            sectionUsed && receipt
                              ? "border-gold/30 bg-gold/[0.06] text-gold-soft"
                              : "border-dashed border-line text-faint",
                          )}
                          aria-live="polite"
                        >
                          {sectionUsed && receipt ? (
                            <RollHold
                              rollId={receiptRoll?.id}
                              hold={receiptRoll?.hold ?? receipt}
                            >
                              {receipt}
                            </RollHold>
                          ) : (
                            "Tap a move. The cost comes off immediately and the result shows here."
                          )}
                        </div>
                      ) : null}
                    </Stack>
                  );
                })}
                <div className="rounded-lg border-l-2 border-gold/60 bg-well/50 px-3 py-2 text-sm text-muted italic">
                  {plan.gym}
                </div>
                <PlanTips plan={plan} />
              </Stack>
            </CardBody>
          </Card>
        )}

        {!effects.dead && !cantAct && sheet.exhaustion === EXHAUSTION_DEATH - 1 ? (
          <Callout
            title="Exhaustion 5 — one level from death"
            tone="warning"
            icon={TriangleAlert}
            className="animate-pop-in"
          >
            Don’t Dig Deep again or take anything else that adds Exhaustion. A long rest
            drops it to 4.
          </Callout>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            icon={ListOrdered}
            onClick={() => setReference("cheat")}
          >
            Priority cheat sheet
          </Button>
          <Button
            variant="secondary"
            icon={BookOpen}
            onClick={() => setReference("glossary")}
          >
            Rules glossary
          </Button>
        </div>
      </Stack>
      <Drawer
        open={reference === "cheat"}
        onClose={() => setReference(null)}
        title="Priority cheat sheet"
        icon={ListOrdered}
      >
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {[
            "1. Bloodied But Unbowed if eligible.",
            "2. Mage Slayer if they cast within 5 ft.",
            "3. Live? Brace Up or Dig Deep.",
            "4. Move? Stick and Move.",
            "5. Else: Attack → Heavy Hitter → free punch.",
            "6. Lockdown: Stop and Drop → Compression Lock.",
            "7. Burst with One-Two when Moxie allows.",
          ].map((line) => {
            const [num, ...rest] = line.split(". ");
            return (
              <li
                key={line}
                className="flex items-start gap-3 rounded-lg border border-line bg-well/60 px-3 py-2.5"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-gold/50 font-display text-xs font-semibold text-gold-soft">
                  {num}
                </span>
                <span className="text-[0.92rem]">{rest.join(". ")}</span>
              </li>
            );
          })}
        </ol>
      </Drawer>

      <Drawer
        open={reference === "glossary"}
        onClose={() => setReference(null)}
        title="Rules glossary (Pugilist)"
        icon={BookOpen}
      >
        <Stack gap={10}>
          <Text tone="tertiary">
            Summaries from the Sterling Vermin Pugilist 2024 write-up, with Gary’s level-9
            numbers where useful. Tap any ⓘ in the UI for the same blurbs.{" "}
            <a
              className="inline-flex items-center gap-1"
              href={PUGILIST_POST_URL}
              target="_blank"
              rel="noreferrer"
            >
              Pugilist on D&D Beyond
              <ExternalLink className="size-3" aria-hidden />
            </a>
          </Text>
          <GlossaryList />
        </Stack>
      </Drawer>

      <ActionCatalog
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        customActions={customActions}
        setCustomActions={setCustomActions}
        customPlaybooks={customPlaybooks}
        setCustomPlaybooks={setCustomPlaybooks}
        sheet={sheet}
      />
    </div>
  );
}
