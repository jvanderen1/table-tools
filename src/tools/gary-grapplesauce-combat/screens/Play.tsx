import { Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { GLOSSARY } from "../rules/glossary";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Pencil,
  ChevronRight,
  Grab,
  Hand,
  ListOrdered,
  RotateCcw,
  Sparkles,
  Sword,
  Swords,
  Zap,
  type LucideIcon,
  Lightbulb,
  Droplet,
  Footprints,
  Target,
  CircleCheck,
  CircleMinus,
  Ban,
  Flame,
  TriangleAlert,
  Check,
  Lock,
  ScrollText,
  WandSparkles,
} from "lucide-react";
import { usePersistentState } from "../../../lib/usePersistentState";
import { noteMove } from "../rules/sessionStats";
import { useShortcut, type Shortcut } from "../rules/shortcut";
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
  actionCue,
  cueHeading,
  cueHint,
  type CustomAction,
  type GameAction,
  ruleBits,
} from "../rules/actions";
import { recordMove, resolveSwagger, moveAvailability } from "../rules/spend";
import { PLAYBOOKS, type CustomPlaybook } from "../rules/playbooks";
import { rollDie } from "../rules/d20";
import { modeNote, shownMode } from "../rules/advantage";
import { bonusDice } from "../rules/buffs";
import { dieFaces, useRollLog } from "../rules/rollLog";
import { withModifier, reasonText, signed } from "../rules/format";
import { EXHAUSTION_DEATH } from "../rules/conditions";
import { actionChips } from "../rules/cost";
import { CostChips } from "./CostChips";
import { Explain, RuleChips, Tip } from "./Tip";
import { lazyPage, onIntent } from "../../../lib/pages";
import {
  reactionPlan,
  type Plan,
  type PlanChoice,
  type PlanPart,
  type ReactionKind,
} from "../rules/plan";
import {
  MOXIE_MAX,
  effectsFor,
  isBloodied,
  hasTurnActivity,
  turnDamage,
  type Sheet,
} from "../rules/sheet";
import { diceText, useGary } from "../rules/stats";
import {
  FRESH_TURN,
  STRIKE_STEP,
  economyKey,
  swingSpends,
  swingMax,
  nextStrike,
  useTurn,
  type Economy,
} from "../rules/turn";
import { RollHold } from "./Dice";
import { Strike, TableTotal } from "./Strike";

const ActionBrowser = lazyPage(() =>
  import("./MoveBrowser").then((m) => m.ActionBrowser),
);
const ActionCatalog = lazyPage(() => import("./Catalog").then((m) => m.ActionCatalog));

type Phase = "timing" | "reaction" | "goal" | "result";
type Timing = "turn" | "reaction" | "check-fail";

type HeldRoll = { id: string; hold: string } | null;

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
    cue?: "open" | "on-hit" | "prompted";
  }[] = [];
  const hasCue = (cue: "open" | "on-hit" | "prompted") =>
    free.some((choice) => (choice.cue ?? "open") === cue);
  if (hasCue("open")) {
    sections.push({ heading: "No action", text: "", cue: "open" });
  }
  sections.push(
    { heading: "Action", text: plan.action },
    { heading: "Bonus Action", text: plan.bonus },
  );
  if (plan.reaction || plan.choices?.some((choice) => choice.part === "Reaction")) {
    sections.push({
      heading: "Reaction",
      text: plan.reaction ?? "",
    });
  }
  if (hasCue("on-hit")) {
    sections.push({ heading: "No action", text: "", cue: "on-hit" });
  }
  if (hasCue("prompted")) {
    sections.push({ heading: "No action", text: "", cue: "prompted" });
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

const HAYMAKER = planChoiceFrom(ACTIONS.find((action) => action.id === "haymaker")!);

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

function PendingMoves({
  sheet,
  pendingId,
  onHaymaker,
  onSwagger,
}: {
  sheet: Sheet;
  pendingId: string | null;
  onHaymaker: (hit: boolean) => void;
  onSwagger: (result: "failed" | "succeeded") => void;
}) {
  const { turn } = sheet;
  const { log } = useRollLog();
  const [initial] = useState(turn);
  const check = log.find((entry) => entry.id === (turn.swagger ?? initial.swagger));
  const waiting = !!turn.swagger && pendingId === turn.swagger;
  if (!(initial.haymaker || initial.swagger || turn.haymaker || turn.swagger))
    return null;
  return (
    <Stack>
      <Text>Skipping a decision leaves the Moxie spent.</Text>
      {(turn.haymaker || initial.haymaker) && (
        <Stack gap={8}>
          <h3 className="font-semibold text-gold-soft">
            Haymaker · {turn.haymaker ? "1 Moxie paid" : "Resolved"}
          </h3>
          <Text tone="secondary">
            Keep playing to roll, or call the result of a punch at the table.
          </Text>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!turn.haymaker} onClick={() => onHaymaker(true)}>
              Hit · refund 1
            </Button>
            <Button disabled={!turn.haymaker} onClick={() => onHaymaker(false)}>
              Miss
            </Button>
          </div>
        </Stack>
      )}
      {(turn.swagger || initial.swagger) && (
        <Stack gap={8}>
          <h3 className="font-semibold text-gold-soft">
            {check?.label ?? "Swagger"} ·{" "}
            {!turn.swagger
              ? "Resolved"
              : waiting
                ? "Rolling…"
                : (check?.total ?? "Result due")}
          </h3>
          <Text tone="secondary">
            If the check still failed, recover 1 Moxie and mark Swagger used.
          </Text>
          <div className="grid grid-cols-2 gap-2">
            <Button
              disabled={!turn.swagger || waiting}
              onClick={() => onSwagger("failed")}
            >
              Still failed
            </Button>
            <Button
              disabled={!turn.swagger || waiting}
              onClick={() => onSwagger("succeeded")}
            >
              Succeeded
            </Button>
          </div>
        </Stack>
      )}
    </Stack>
  );
}

function TurnStrip({
  sheet,
  setSheet,
  canAct,
  pendingId,
  onHaymaker,
  onSwagger,
  onNewTurn,
}: {
  sheet: Sheet;
  setSheet: (next: (current: Sheet) => Sheet) => void;
  canAct: boolean;
  pendingId: string | null;
  onHaymaker: (hit: boolean) => void;
  onSwagger: (result: "failed" | "succeeded") => void;
  onNewTurn: () => void;
}) {
  const { turn, toggle } = useTurn();
  const parts: { id: Economy; label: string }[] = [
    { id: "action", label: "Action" },
    { id: "bonus", label: "Bonus" },
    { id: "reaction", label: "Reaction" },
  ];
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const unfinished = sheet.swings.filter(
    (s) => !s.call || (s.call === "hit" && !s.damage),
  );
  const pending = turn.haymaker || !!turn.swagger;
  const needsReview = pending || unfinished.length > 0;
  const rolling =
    (!!turn.swagger && turn.swagger === pendingId) ||
    sheet.swings.some((s) => {
      const result = s.damage ?? s.roll;
      return result && result !== "table" && result.id === pendingId;
    });
  const decisions = (
    <PendingMoves
      sheet={sheet}
      pendingId={pendingId}
      onHaymaker={onHaymaker}
      onSwagger={onSwagger}
    />
  );
  const fields = parts.map(({ id, label }) => {
    const rolled = sheet.swings.some((swing) => swing.part === id);
    const used = turn[id] || rolled;
    return {
      id,
      label,
      rolled,
      used,
      state: used ? "Used" : canAct ? "Ready" : "Blocked",
      Icon: used ? CircleMinus : canAct ? CircleCheck : Ban,
    };
  });
  return (
    <div className="flex items-center gap-1" role="group" aria-label="This turn">
      <button
        type="button"
        className="flex h-12 min-w-0 flex-1 items-center gap-1 rounded-lg hover:bg-raised/60"
        aria-haspopup="dialog"
        aria-label={`Edit turn usage. ${pending ? "Unfinished moves. " : ""}${fields.map(({ label, state }) => label + " " + state.toLowerCase()).join(", ")}`}
        onClick={() => setEditing(true)}
      >
        {fields.map(({ id, label, used, state, Icon }) => (
          <span key={id} className="flex flex-1 flex-col text-[0.8125rem] font-medium">
            {label}
            <span
              className={cx(
                "inline-flex items-center justify-center gap-0.5 text-xs",
                used ? "text-muted" : canAct ? "text-verdant" : "text-crimson-soft",
              )}
            >
              <Icon className="size-3 shrink-0" aria-hidden />
              {state}
            </span>
          </span>
        ))}
        {pending ? (
          <TriangleAlert
            className="mr-1 size-3.5 shrink-0 text-gold"
            aria-label="Unfinished moves"
          />
        ) : (
          <Pencil className="mr-1 size-3.5 shrink-0 text-muted" aria-hidden />
        )}
      </button>
      <Button
        variant="secondary"
        className="px-2! text-[0.8125rem]!"
        disabled={!hasTurnActivity(sheet) || rolling}
        aria-haspopup={needsReview ? "dialog" : undefined}
        onClick={() => (needsReview ? setConfirming(true) : onNewTurn())}
      >
        Next turn
      </Button>
      <Drawer
        open={confirming}
        title={
          pending
            ? "Unfinished moves"
            : needsReview
              ? "Unfinished strikes"
              : "Ready for next turn"
        }
        icon={Swords}
        onClose={() => setConfirming(false)}
      >
        <Stack>
          {decisions}
          {unfinished.length > 0 && (
            <Text>Starting the next turn clears these unfinished rolls.</Text>
          )}
          <ul className="divide-y divide-line">
            {unfinished.map((swing) => (
              <li key={swing.id} className="flex justify-between gap-2 py-2 text-sm">
                <span>
                  {ACTIONS.find((a) => a.id === swing.choiceId)?.name ?? "Strike"}
                </span>
                <span className="text-gold-soft">
                  {swing.call ? "Damage due" : "Call hit or miss"}
                </span>
              </li>
            ))}
          </ul>
          <Button variant="primary" onClick={() => setConfirming(false)}>
            Keep playing
          </Button>
          <Button
            variant={needsReview ? "danger" : "secondary"}
            disabled={rolling}
            onClick={() => {
              setConfirming(false);
              onNewTurn();
            }}
          >
            {pending
              ? "Skip decisions and start next turn"
              : needsReview
                ? "Skip rolls and start next turn"
                : "Start next turn"}
          </Button>
        </Stack>
      </Drawer>
      <Drawer
        open={editing}
        title="Edit turn usage"
        onClose={() => setEditing(false)}
        icon={Pencil}
      >
        <Stack>
          {decisions}
          <CombatRecap sheet={sheet} inDrawer />
          {sheet.swings.map(
            (swing, index) =>
              swing.damage === "table" && (
                <div
                  key={swing.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span>
                    Strike {index + 1} ·{" "}
                    {swing.tableTotal == null ? "At table" : swing.tableTotal + " damage"}
                  </span>
                  <TableTotal swing={swing} setSheet={setSheet} />
                </div>
              ),
          )}
          <Text tone="secondary">
            Mark moves you made at the table. Use Undo to restore a move you rolled here.
          </Text>
          {fields.map(({ id, label, used, rolled }) => (
            <Button
              key={id}
              disabled={rolled || !canAct}
              className="justify-between!"
              aria-pressed={used}
              onClick={() => toggle(id)}
            >
              <span>{label}</span>
              <span>{used ? "Mark ready" : "Mark used"}</span>
            </Button>
          ))}
          <Button onClick={() => setEditing(false)}>Done</Button>
        </Stack>
      </Drawer>
    </div>
  );
}

function CombatRecap({ sheet, inDrawer = false }: { sheet: Sheet; inDrawer?: boolean }) {
  const { log, pendingId } = useRollLog();
  const { dealt, manual } = turnDamage(sheet);
  return (
    <section
      aria-label="Combat recap"
      className={cx(
        "border-y border-line py-3 text-sm tabular-nums",
        inDrawer ? "grid gap-3" : "mt-2 hidden grid-cols-[1fr_1.4fr] gap-6 md:grid",
      )}
    >
      <div>
        <h3 className="mb-1 text-base font-semibold text-gold-soft">This turn</h3>
        <dl className="grid grid-cols-[1fr_auto] gap-x-1 leading-6">
          <dt className="text-muted">Damage dealt</dt>
          <dd className="text-right font-semibold">
            {pendingId ? "…" : manual && !dealt ? "—" : dealt}
          </dd>
          <dt className="text-muted">Moxie spent</dt>
          <dd className="text-right font-semibold">{sheet.turn.moxieSpent ?? 0}</dd>
        </dl>
        {manual > 0 && (
          <p className="text-xs leading-6 text-muted">
            {manual} {manual === 1 ? "roll" : "rolls"} at the table excluded
          </p>
        )}
      </div>
      <div className="min-w-0">
        <h3 className="mb-1 text-base font-semibold text-gold-soft">Recent rolls</h3>
        <ol className="h-[4.5rem] leading-6">
          {!log.length && <li className="text-muted">No rolls yet</li>}
          {log.slice(0, 3).map((roll) => (
            <li key={roll.id} className="flex justify-between gap-2">
              <span className="min-w-0 truncate text-muted" title={roll.label}>
                {roll.label}
              </span>
              <span
                className={cx(
                  "font-semibold",
                  roll.id !== pendingId && roll.flag === "crit" && "text-gold-soft",
                )}
              >
                {roll.id === pendingId ? "…" : (roll.result ?? roll.total)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const SECTION_ICONS: Record<string, LucideIcon> = {
  Action: Swords,
  "Bonus Action": Zap,
  Reaction: Hand,
  "No action": Sparkles,
};

export function Play({
  shortcut,
  sheet,
  setSheet,
  hidden,
  onBind,
  initiative,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet), label?: string) => void;
  hidden: boolean;
  initiative: ReactNode;
  onBind: (api: { reset: () => void; onUndo: () => void }) => void;
  shortcut?: Shortcut;
}) {
  const gary = useGary();
  const rollApi = useRollLog();
  const turn = sheet.turn;
  const [browser, setBrowser] = useState(false);

  const [phase, setPhase] = useState<Phase>("timing");
  const [timing, setTiming] = useState<Timing | null>(null);
  const [staticPlan, setStaticPlan] = useState<Plan | null>(null);
  const [playbookId, setPlaybookId] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState<boolean>();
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
  const [receiptFor, setReceiptFor] = useState("");
  const [resumeAfter, setResumeAfter] = useState<string>();
  const [strikeId, setStrikeId] = useState<string | null>(null);
  const [showStrikes, setShowStrikes] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);

  const activePlaybook = [...customPlaybooks, ...PLAYBOOKS].find(
    (book) => book.id === playbookId,
  );
  const actions = [...ACTIONS, ...customActions];
  const plan: Plan | null = activePlaybook
    ? {
        title: activePlaybook.title,
        action: "",
        bonus: "",
        cost: 0,
        costLabel: "",
        why: activePlaybook.blurb,
        gym:
          PLAYBOOKS.find((book) => book.id === playbookId)?.gym ?? activePlaybook.blurb,
        choices: activePlaybook.actionIds.flatMap((id) => {
          const action = actions.find((item) => item.id === id);
          return action ? [planChoiceFrom(action)] : [];
        }),
      }
    : staticPlan;

  const strikes =
    plan?.choices?.filter((choice) => choice.dice?.includes("attack")) ?? [];
  const strike = strikes.find((choice) => choice.id === strikeId) ?? strikes[0];
  const otherChoices = plan?.choices?.filter(
    (choice) =>
      !strike ||
      (!choice.dice?.includes("attack") &&
        !["haymaker", "hard-knocks", "push", "stop-and-drop"].includes(choice.id)),
  );
  const supportingPlan = plan && strike ? { ...plan, choices: otherChoices } : plan;

  function clearPlayReceipt() {
    setReceipt(null);
    setReceiptRoll(null);
    setReceiptFor("");
  }

  function resetDecision() {
    setResumeAfter(undefined);
    setStrikeId(null);
    setShowStrikes(false);
    setPhase("timing");
    setTiming(null);
    setPlaybookId(null);
    setStaticPlan(null);
    clearPlayReceipt();
  }

  function goBack() {
    if (phase === "result" && (timing === "turn" || timing === "reaction")) {
      setPhase(timing === "turn" ? "goal" : "reaction");
      setPlaybookId(null);
      setStaticPlan(null);
      clearPlayReceipt();
    } else resetDecision();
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

  function pickTiming(next: Timing) {
    resetDecision();
    setTiming(next);
    setPlaybookId(next === "check-fail" ? "failed-roll" : null);
    setPhase(next === "check-fail" ? "result" : next === "turn" ? "goal" : "reaction");
  }

  function pickPlaybook(id: string) {
    setStrikeId(null);
    setPlaybookId(id);
    setPhase("result");
  }

  function pickReaction(kind: ReactionKind) {
    setStaticPlan(reactionPlan(kind, gary));
    setPhase("result");
  }

  function pickMove(action: GameAction | CustomAction) {
    resetDecision();
    setBrowser(false);
    setStaticPlan({
      title: action.name,
      action: "",
      bonus: "",
      cost: action.moxie,
      costLabel: "",
      why: "",
      gym: "",
      choices:
        action.id === "attack"
          ? [
              action,
              ...ACTIONS.filter(
                (move) => move.id === "one-two" || move.id === "fisticuffs",
              ),
            ].map(planChoiceFrom)
          : [planChoiceFrom(action)],
    });
    setPhase("result");
  }

  function availability(choice: PlanChoice) {
    const part = economyKey(choice.part);
    const target = {
      id: choice.id,
      part: part ?? ("free" as const),
      moxie: choice.cost,
      apply: choice.apply,
      auto: choice.auto,
    };
    return moveAvailability(target, sheet, {
      cantAct,
      bloodied: isBloodied(sheet.hp, gary),
    });
  }

  function commitChoice(choice: PlanChoice) {
    const { blocked, tracked } = availability(choice);
    if (blocked || !tracked) return;
    const moxieBefore = sheet.moxie;
    const tempBefore = sheet.tempHp;
    const auto = rollAuto(choice, tempBefore);

    const nextSheet = recordMove(sheet, choice, {
      bloodied: isBloodied(sheet.hp, gary),
      braceTemp: choice.auto === "brace" ? auto.nextTemp : undefined,
      swaggerRoll: auto.held?.id,
    });
    setSheet(noteMove(nextSheet, choice.label));
    setReceiptFor(choice.id);

    const moxieAfter = nextSheet.moxie;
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
  }

  function settleHaymaker(hit: boolean) {
    if (!turn.haymaker) return;
    setSheet(
      {
        ...sheet,
        moxie: Math.min(MOXIE_MAX, sheet.moxie + Number(hit)),
        turn: { ...turn, haymaker: false },
      },
      hit ? "Haymaker hit" : "Haymaker missed",
    );
    setReceiptFor("haymaker");
    setReceiptRoll(null);
    setReceipt(
      hit ? "Hit. Moxie refunded. Deal maximum damage." : "Miss. The Moxie stays spent.",
    );
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (!turn.swagger) return;
    const failed = kind === "failed";
    const id = turn.swagger;
    setSheet((current) => resolveSwagger(current, id, failed));
    setReceiptFor("swagger");
    setReceiptRoll(null);
    setReceipt(
      failed
        ? "Moxie refunded. Swagger returns after a rest."
        : "Success. Swagger stays ready.",
    );
  }

  const effects = effectsFor(sheet, gary);
  const cantAct = effects.cantAct.length > 0;
  const next = nextStrike(sheet.swings, rollApi.pendingId);
  const resume = next && actions.find((action) => action.id === next.swing.choiceId);
  useShortcut(shortcut, (id) => {
    if (id === "resume-strike") {
      if (!resume || !next || cantAct) return;
      // Keep the original guided plan when the pending move belongs to it.
      if (strikes.some((item) => item.id === resume.id)) {
        setStrikeId(resume.id);
      } else pickMove(resume);
      setResumeAfter(next.step === "next" ? next.swing.id : undefined);
      return;
    }
    const entry = [...customActions, ...ACTIONS].find((a) => a.id === id);
    if (entry && !effects.dead) pickMove(entry);
  });

  const attackUsed = turn.action || swingSpends(sheet.swings, "action");
  const hasAttack = sheet.swings.some((swing) => swing.choiceId === "attack");
  const promptLock = !cantAct && !!turn.lockReady && sheet.grappleCount > 0;
  const recommendAttack = !cantAct && !promptLock && (!!resume || !attackUsed);
  const move = resume || ACTIONS.find((a) => a.id === "attack")!;
  const showRoll = resume ? next?.step === "next" : !attackUsed;
  const edge = rollApi.edgeFor(move.id);
  const mode = shownMode(effects.attack, edge);
  const reason = modeNote(effects.attack, edge);
  const modifiers =
    showRoll && !cantAct
      ? [
          mode === "advantage"
            ? "Advantage"
            : mode === "disadvantage"
              ? "Disadvantage"
              : reason
                ? "Normal"
                : "",
          ...bonusDice(sheet.buffs, "attack").map((buff) => `+d${buff.die}`),
        ]
          .filter(Boolean)
          .join(" ")
      : "";
  const strikeCount = sheet.swings.filter((s) => s.choiceId === move.id).length;
  const strikeNumber = strikeCount + Number(showRoll);
  const strikeLimit = swingMax(move.id);
  const attackLabel =
    resume && next
      ? STRIKE_STEP[next.step]
      : hasAttack
        ? "Review attack"
        : `Attack ${signed(gary.attack - effects.d20Penalty)}`;
  const attackCost = cantAct
    ? "Blocked"
    : resume
      ? resume.name
      : attackUsed
        ? "Action used"
        : "1 Action";
  const strikeStatus = strike ? availability(strike) : null;
  const canSwitch = strikes.length > 1;
  const canFollowUp = strikes.some((item) => {
    if (item.id === strike?.id) return false;
    const { blocked, paid } = availability(item);
    if (!paid) return !blocked;
    const moves = sheet.swings.filter((swing) => swing.choiceId === item.id);
    const last = moves.at(-1);
    return (
      moves.length < swingMax(item.id) ||
      !last?.call ||
      (last.call === "hit" && !last.damage)
    );
  });
  const bloodiedBlockedReason = cantAct
    ? `Can’t take Reactions (${reasonText(effects.cantAct)})`
    : !sheet.bloodiedUnbowed
      ? "Already used this short rest"
      : null;

  const showingStrike = phase === "result" && !!strike;
  useLayoutEffect(() => {
    if (hidden) return;
    const root = document.getElementById("root");
    if (!root) return;
    // On short screens scroll just enough chrome away when entering a strike.
    // Subsequent rolls keep every target in the same place.
    const panel = showingStrike && root.querySelector("[data-strike]");
    const top = panel
      ? root.scrollTop +
        panel.getBoundingClientRect().bottom -
        root.getBoundingClientRect().bottom +
        8
      : 0;
    root.scrollTo({ top: Math.max(0, top) });
  }, [phase, hidden, strikeId, showingStrike]);

  useEffect(() => {
    onBind({
      reset: resetDecision,
      onUndo: () => {
        setResumeAfter(undefined);
        clearPlayReceipt();
        setHistoryVersion((value) => value + 1);
      },
    });
  });

  // Keep an in-progress plan mounted for its drafts and selected strike.
  // An idle Play screen needs no hidden roll log, controls or drawers.
  if (hidden && phase === "timing") return null;

  return (
    <div
      hidden={hidden}
      data-play-initiative={
        !hidden && !effects.dead && phase === "timing" ? "" : undefined
      }
    >
      <Stack gap={8}>
        {!effects.dead ? (
          <TurnStrip
            sheet={sheet}
            setSheet={setSheet}
            pendingId={rollApi.pendingId}
            canAct={!cantAct}
            onHaymaker={settleHaymaker}
            onSwagger={settleSwagger}
            onNewTurn={() => {
              resetDecision();
              setSheet(
                (current) => ({
                  ...current,
                  turn: current.grappleCount
                    ? { ...FRESH_TURN, lockReady: true }
                    : FRESH_TURN,
                  swings: [],
                  crit: false,
                }),
                "Next turn",
              );
              setHistoryVersion((value) => value + 1);
            }}
          />
        ) : null}
        {!effects.dead && phase !== "timing" && (
          <div className="flex h-11 items-center justify-between gap-1">
            <Button
              variant="ghost"
              icon={ArrowLeft}
              className="px-1! text-sm!"
              onClick={goBack}
            >
              Back
            </Button>
            {strike && activePlaybook && (
              <span className="min-w-0 truncate text-sm font-medium text-muted">
                {activePlaybook.title}
              </span>
            )}
            {phase === "result" && (
              <Button variant="ghost" className="px-1! text-sm!" onClick={resetDecision}>
                Play menu
              </Button>
            )}
          </div>
        )}
        {!effects.dead && phase === "timing" && (
          <Stack gap={6} className="animate-fade-in">
            <div className="flex h-11 items-center justify-between gap-1">
              {sheet.grappleCount > 0 && !cantAct ? (
                <Button
                  variant={promptLock ? "primary" : "secondary"}
                  icon={Grab}
                  className="px-2! text-[0.8125rem]! sm:text-sm!"
                  onClick={() => {
                    pickTiming("turn");
                    pickPlaybook("while-grappling");
                  }}
                >
                  {promptLock ? "Compression Lock" : "While grappling"} ·{" "}
                  {sheet.grappleCount}
                </Button>
              ) : (
                <h2 className="text-base font-semibold text-gold-soft">
                  {resume ? "Continue turn" : "Your turn"}
                </h2>
              )}
              <button
                type="button"
                className="inline-flex min-h-11 items-center shrink-0 gap-1 px-1 text-[0.8125rem] font-semibold text-gold hover:underline sm:px-2 sm:text-sm"
                {...onIntent(ActionBrowser.preload)}
                onClick={() => setBrowser(true)}
              >
                Find a move <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
            <Button
              variant={recommendAttack ? "primary" : "secondary"}
              icon={Swords}
              title={showRoll && !cantAct && reason ? reason : undefined}
              onClick={() => {
                pickMove(move);
                if (resume && next?.step === "next") setResumeAfter(next.swing.id);
              }}
              disabled={cantAct || (attackUsed && !hasAttack && !resume)}
              className="h-13 min-w-0 px-3! text-left text-base!"
            >
              <span className="shrink-0 leading-5">
                {attackLabel}
                {resume && showRoll && ` ${signed(gary.attack - effects.d20Penalty)}`}
                {modifiers && (
                  <span className="block text-xs font-medium">{modifiers}</span>
                )}
              </span>
              <span
                className={cx(
                  "ml-auto inline-flex min-w-0 items-center gap-1 text-[0.8125rem] font-medium sm:text-sm",
                  !recommendAttack && "text-muted",
                )}
              >
                <span className="min-w-0 text-right leading-4">
                  <span className="block truncate">{attackCost}</span>
                  {!cantAct && (resume || !attackUsed) && (
                    <span className="block text-xs tabular-nums">
                      {resume
                        ? `Strike ${strikeNumber} of ${strikeLimit}`
                        : `${strikeLimit} strikes`}
                    </span>
                  )}
                </span>
                <ChevronRight className="size-4 shrink-0" aria-hidden />
              </span>
            </Button>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Button
                variant={
                  !recommendAttack && !promptLock && !cantAct ? "primary" : "secondary"
                }
                disabled={cantAct}
                className="col-span-2 sm:col-span-1"
                icon={ListOrdered}
                onClick={() => pickTiming("turn")}
              >
                Guided plans
              </Button>
              <Button
                variant="secondary"
                icon={Zap}
                disabled={cantAct}
                className="gap-1! px-1! text-[0.8125rem]!"
                onClick={() => pickTiming("reaction")}
              >
                Reaction options
              </Button>
              <Button
                variant="secondary"
                icon={RotateCcw}
                className="gap-1! px-1! text-[0.8125rem]!"
                onClick={() => pickTiming("check-fail")}
              >
                Failed check
              </Button>
            </div>
            {initiative}
            <CombatRecap sheet={sheet} />
          </Stack>
        )}

        <Drawer
          open={browser}
          title="Find a move"
          icon={BookOpen}
          onClose={() => setBrowser(false)}
        >
          <Suspense fallback={<p role="status">Finding moves…</p>}>
            <ActionBrowser
              prepareEditor={ActionCatalog.preload}
              sheet={sheet}
              customActions={customActions}
              onPick={pickMove}
              onEdit={() => {
                setBrowser(false);
                setCatalogOpen(true);
              }}
            />
          </Suspense>
        </Drawer>

        {!effects.dead && phase === "reaction" && (
          <Card className="animate-fade-in">
            <CardHeader icon={Zap}>Reaction</CardHeader>
            <CardBody>
              <Stack gap={12}>
                <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                  {(
                    [
                      {
                        id: "react-bloodied",
                        title: "Took damage",
                        icon: Droplet,
                        variant:
                          !cantAct &&
                          !sheet.turn.reaction &&
                          sheet.bloodiedUnbowed &&
                          (sheet.moxie < MOXIE_MAX ||
                            (isBloodied(sheet.hp, gary) && sheet.tempHp < 36))
                            ? "primary"
                            : "secondary",
                        disabled: cantAct || !sheet.bloodiedUnbowed,
                      },
                      {
                        id: "react-meat-shield",
                        title: "Meat Shield",
                        icon: Grab,
                        variant: "secondary" as const,
                        disabled: cantAct || !sheet.grappleCount,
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
          <Card className="animate-fade-in">
            <CardHeader icon={Target}>What are you trying to do?</CardHeader>
            <CardBody>
              <Stack gap={14}>
                {sheet.grappleCount ? (
                  <div className="flex flex-col gap-2 rounded-lg border border-gold/50 bg-gold/10 p-3">
                    <Text>
                      {sheet.grappleCount === 2
                        ? "Both hands are full."
                        : "Holding one enemy."}{" "}
                      You have Advantage against anyone you hold.
                    </Text>
                    <PlayPick
                      title="While you have them"
                      detail="Compression Lock damages each enemy you hold at the start of your turn. Use Inescapable when one tries to escape."
                      moves={moveLine(
                        ["compression-lock", "inescapable", "stop-and-drop"],
                        customActions,
                      )}
                      variant={cantAct ? "secondary" : "primary"}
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
                  variant="secondary"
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
                            variant={
                              !cantAct && !sheet.grappleCount && book.id === "deal-damage"
                                ? "primary"
                                : "secondary"
                            }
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
                  {...onIntent(ActionCatalog.preload)}
                  onClick={() => setCatalogOpen(true)}
                >
                  Manage moves
                </Button>
              </Stack>
            </CardBody>
          </Card>
        )}

        {!effects.dead && phase === "result" && strike && strikeStatus && (
          <>
            <Strike
              key={`${strike.id}-${historyVersion}-${resumeAfter ?? ""}`}
              resumeAfter={resumeAfter}
              choice={strike}
              sheet={sheet}
              setSheet={setSheet}
              spent={strikeStatus.paid}
              blocked={strikeStatus.blocked}
              useHaymaker={() => commitChoice(HAYMAKER)}
              finish={canFollowUp ? () => setShowStrikes(true) : resetDecision}
              finishLabel={canFollowUp ? "Choose follow-up" : "Finish attack"}
            />
            {canSwitch && (
              <Button
                variant="secondary"
                className="justify-between!"
                onClick={() => setShowStrikes(true)}
                aria-haspopup="dialog"
              >
                Other strikes <ChevronRight className="size-4" aria-hidden />
              </Button>
            )}
            <Drawer
              open={showStrikes}
              title="Choose a strike"
              icon={Swords}
              onClose={() => setShowStrikes(false)}
            >
              <Stack>
                {strikes.map((item) => {
                  const status = availability(item);
                  const made = sheet.swings.filter(
                    (swing) => swing.choiceId === item.id,
                  ).length;
                  const count = swingMax(item.id);
                  const cost = status.paid
                    ? `${made} of ${count} used`
                    : (status.blocked ??
                      `${item.part}${item.cost ? " · " + item.cost + " Moxie" : ""}`);
                  return (
                    <div key={item.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        className="flex min-h-16 min-w-0 flex-1 items-center justify-between gap-1 rounded-lg bg-raised px-3 text-left hover:bg-surface disabled:opacity-60"
                        aria-current={item.id === strike.id}
                        disabled={!status.paid && !!status.blocked}
                        onClick={() => {
                          setStrikeId(item.id);
                          setShowStrikes(false);
                        }}
                      >
                        <span>
                          <span className="font-semibold">{item.label}</span>
                          <span className="block text-sm text-muted">{cost}</span>
                        </span>
                        <ChevronRight className="size-4 shrink-0" aria-hidden />
                      </button>
                      <Explain label={item.label} text={item.detail} iconOnly size="md" />
                    </div>
                  );
                })}
                <Button onClick={resetDecision}>Return to Play</Button>
              </Stack>
            </Drawer>
          </>
        )}
        {!effects.dead &&
          phase === "result" &&
          plan &&
          supportingPlan &&
          (!strike || !!otherChoices?.length) && (
            <Card className="animate-fade-in">
              <CardHeader icon={ScrollText}>{plan.title}</CardHeader>
              <CardBody>
                <Stack gap={14}>
                  {planSections(supportingPlan).map((section, index) => {
                    const singleMove = plan.choices?.length === 1 && !activePlaybook;
                    const Icon = SECTION_ICONS[section.heading] ?? Swords;
                    const choices = (supportingPlan.choices ?? []).filter((choice) => {
                      if (choice.part !== section.heading) return false;
                      if (section.heading !== "No action") return true;
                      return (choice.cue ?? "open") === section.cue;
                    });
                    if (!section.text && choices.length === 0) {
                      return null;
                    }
                    return (
                      <Stack key={`${section.heading}-${section.cue ?? ""}`} gap={6}>
                        {!singleMove && index > 0 ? <Divider /> : null}
                        {!singleMove && (
                          <h3 className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold uppercase tracking-[0.14em] text-gold-soft">
                            <Icon className="size-3.5 text-gold" aria-hidden />
                            {section.heading === "No action" && section.cue
                              ? cueHeading(section.cue)
                              : section.heading}
                          </h3>
                        )}
                        {section.heading === "No action" && section.cue ? (
                          <Text tone="tertiary">{cueHint(section.cue)}</Text>
                        ) : null}
                        {section.text ? <Text>{section.text}</Text> : null}
                        {choices.map((choice) => {
                          const { paid, pending, tracked, blocked } =
                            availability(choice);
                          const label =
                            choice.auto === "brace"
                              ? "Roll Brace Up"
                              : choice.auto === "swagger"
                                ? "Roll Swagger"
                                : choice.cost > 0
                                  ? `Use ${choice.label}`
                                  : `Mark ${choice.label} used`;
                          return (
                            <div
                              key={choice.id}
                              className="flex min-w-0 flex-col gap-2 border-t border-line py-2 first:border-0"
                            >
                              {(plan.choices?.length ?? 0) > 1 && (
                                <h4 className="font-semibold text-ink">{choice.label}</h4>
                              )}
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
                              {choice.id === "compression-lock" && (
                                <CompressionLockRoll
                                  result={turn.lockRoll}
                                  onDamage={(lockRoll) =>
                                    setSheet((current) =>
                                      current.turn.lockRoll
                                        ? current
                                        : noteMove(
                                            {
                                              ...current,
                                              turn: { ...current.turn, lockRoll },
                                            },
                                            "Compression Lock",
                                            lockRoll.total * lockRoll.count,
                                          ),
                                    )
                                  }
                                  count={sheet.grappleCount}
                                />
                              )}
                              {tracked && (
                                <Button
                                  variant="secondary"
                                  icon={
                                    paid || pending
                                      ? CircleCheck
                                      : choice.cost
                                        ? Flame
                                        : Check
                                  }
                                  disabled={!!blocked}
                                  onClick={() => commitChoice(choice)}
                                >
                                  {label}
                                  {choice.cost ? ` · ${choice.cost} Moxie` : ""}
                                </Button>
                              )}
                              {choice.id === "haymaker" && (
                                <div className="grid grid-cols-2 gap-2">
                                  <Button
                                    aria-label="Haymaker hit"
                                    disabled={!turn.haymaker}
                                    onClick={() => settleHaymaker(true)}
                                  >
                                    Hit
                                  </Button>
                                  <Button
                                    aria-label="Haymaker miss"
                                    disabled={!turn.haymaker}
                                    onClick={() => settleHaymaker(false)}
                                  >
                                    Miss
                                  </Button>
                                </div>
                              )}
                              {choice.id === "swagger" && (
                                <div className="grid grid-cols-2 gap-2">
                                  <Button
                                    disabled={!turn.swagger}
                                    onClick={() => settleSwagger("failed")}
                                  >
                                    Still failed
                                  </Button>
                                  <Button
                                    disabled={!turn.swagger}
                                    onClick={() => settleSwagger("succeeded")}
                                  >
                                    Succeeded
                                  </Button>
                                </div>
                              )}
                              {tracked && (
                                <div
                                  aria-live="polite"
                                  className="h-12 overflow-y-auto text-sm leading-5 text-muted"
                                >
                                  {receiptFor === choice.id && receipt ? (
                                    <RollHold
                                      rollId={receiptRoll?.id}
                                      hold={receiptRoll?.hold ?? receipt}
                                    >
                                      {receipt}
                                    </RollHold>
                                  ) : (
                                    (blocked ?? choice.detail)
                                  )}
                                </div>
                              )}
                              <RuleChips
                                bits={ruleBits({
                                  id: choice.id,
                                  name: choice.label,
                                  summary: choice.detail,
                                })}
                              />
                            </div>
                          );
                        })}
                      </Stack>
                    );
                  })}
                  {!strike && plan.gym && (
                    <div className="py-2 text-sm text-gold-soft italic">{plan.gym}</div>
                  )}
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
      </Stack>
      {catalogOpen !== undefined && (
        <Suspense
          fallback={
            <Drawer
              open={catalogOpen}
              onClose={() => setCatalogOpen(false)}
              title="Actions"
              icon={BookOpen}
            >
              <p role="status">Opening moves…</p>
            </Drawer>
          }
        >
          <ActionCatalog
            open={catalogOpen}
            onClose={() => setCatalogOpen(false)}
            customActions={customActions}
            setCustomActions={setCustomActions}
            customPlaybooks={customPlaybooks}
            setCustomPlaybooks={setCustomPlaybooks}
            sheet={sheet}
          />
        </Suspense>
      )}
    </div>
  );
}

/** Roll once for all held creatures. This is not an attack or a critical hit. */
function CompressionLockRoll({
  count,
  onDamage,
  result,
}: {
  count: number;
  result: Sheet["turn"]["lockRoll"];
  onDamage: (result: NonNullable<Sheet["turn"]["lockRoll"]>) => void;
}) {
  const gary = useGary();
  const { record } = useRollLog();
  const die = gary.fisticuffsDie;
  const bonus = gary.mods.str;
  const expression = diceText(die, bonus);
  function roll() {
    const face = rollDie(die);
    const total = Math.max(0, face + bonus);
    const id = record({
      label: count > 1 ? "Compression Lock · per enemy" : "Compression Lock",
      expression,
      breakdown: withModifier(`d${die} (${face})`, bonus),
      total,
      faces: dieFaces(die, [face]),
    });
    onDamage({ id, total, count });
  }
  return (
    <div className="grid grid-cols-[1fr_4rem] items-center gap-2">
      <Button
        icon={Sword}
        disabled={count === 0 || !!result}
        onClick={roll}
        className="h-12 px-1! text-sm!"
      >
        {result
          ? "Rolled this turn"
          : count
            ? `Roll ${expression}${count > 1 ? " for both" : ""}`
            : "Grapple first"}
      </Button>
      <span
        aria-live="polite"
        className="text-center text-2xl font-bold leading-6 tabular-nums"
      >
        <RollHold rollId={result?.id} hold="…">
          {result?.total ?? "—"}
          {(result?.count ?? count) > 1 && (
            <span className="block text-xs font-medium text-muted">each</span>
          )}
        </RollHold>
      </span>
    </div>
  );
}
