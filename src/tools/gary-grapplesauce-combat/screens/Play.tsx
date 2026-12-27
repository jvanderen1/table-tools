import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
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
  Zap,
  type LucideIcon,
  Lightbulb,
  Droplet,
  Footprints,
  Target,
  CircleCheck,
  Flame,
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
  actionCue,
  cueHeading,
  cueHint,
  type CustomAction,
  type GameAction,
  ruleBits,
} from "../rules/actions";
import { recordMove, resolveSwagger, blockReason, changesSheet } from "../rules/spend";
import { PLAYBOOKS, type CustomPlaybook } from "../rules/playbooks";
import { rollDie } from "../rules/d20";
import { dieFaces, useRollLog } from "../rules/rollLog";
import { withModifier, reasonText, signed } from "../rules/format";
import { EXHAUSTION_DEATH, PUGILIST_POST_URL } from "../rules/conditions";
import { actionChips } from "../rules/cost";
import { CostChips } from "./CostChips";
import { Explain, GlossaryList, RuleChips, Tip } from "./Tip";
import { ActionBrowser, ActionCatalog } from "./Catalog";
import {
  reactionPlan,
  type Plan,
  type PlanChoice,
  type PlanPart,
  type ReactionKind,
} from "../rules/plan";
import { MOXIE_MAX, effectsFor, isBloodied, type Sheet } from "../rules/sheet";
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

function TurnStrip({
  swings,
  canAct,
  onNewTurn,
}: {
  swings: Swing[];
  canAct: boolean;
  onNewTurn: () => void;
}) {
  const { turn, toggle } = useTurn();
  const parts: { id: Economy; label: string }[] = [
    { id: "action", label: "Action" },
    { id: "bonus", label: "Bonus" },
    { id: "reaction", label: "Reaction" },
  ];
  return (
    <div className="grid grid-cols-4 gap-1" aria-label="This turn">
      {parts.map((part) => {
        const fromRoll = swings.some((swing) => swing.part === part.id);
        const used = turn[part.id] || fromRoll;
        return (
          <button
            key={part.id}
            type="button"
            aria-pressed={used}
            disabled={fromRoll || !canAct}
            title={fromRoll ? "Undo the attack to restore this action" : undefined}
            className={cx(
              "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg border px-1 text-sm font-semibold",
              used
                ? "border-line bg-well/40 text-faint"
                : "border-line bg-surface text-ink",
            )}
            onClick={() => {
              if (!fromRoll) toggle(part.id);
            }}
          >
            {part.label}
            <span
              className={cx(
                "text-[0.8rem] font-medium",
                !used && canAct && "text-verdant",
                !canAct && "text-crimson-soft",
              )}
            >
              {used ? "Used" : canAct ? "Ready" : "Blocked"}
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
  initiative,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  hidden: boolean;
  initiative: ReactNode;
  onBind: (api: { reset: () => void; onUndo: () => void }) => void;
}) {
  const gary = useGary();
  const rollApi = useRollLog();
  const turn = sheet.turn;
  const [browser, setBrowser] = useState(false);
  const [reference, setReference] = useState<"cheat" | "glossary" | null>(null);

  const [phase, setPhase] = useState<Phase>("timing");
  const [timing, setTiming] = useState<Timing | null>(null);
  const [staticPlan, setStaticPlan] = useState<Plan | null>(null);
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
  const [receiptFor, setReceiptFor] = useState("");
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

  function clearPlayReceipt() {
    setReceipt(null);
    setReceiptRoll(null);
    setReceiptFor("");
  }

  function resetDecision() {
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
      choices: [planChoiceFrom(action)],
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
    const paid =
      !!part &&
      (turn.moves[part] === choice.id ||
        sheet.swings.some((swing) => swing.choiceId === choice.id && swing.spends));
    const pending =
      (choice.id === "haymaker" && turn.haymaker) ||
      (choice.id === "swagger" && !!turn.swagger);
    const tracked = changesSheet(target);
    const blocked =
      part && (turn[part] || swingSpends(sheet.swings, part))
        ? `${choice.part} already used`
        : pending
          ? "Choose the outcome below"
          : tracked
            ? blockReason(target, sheet, {
                cantAct,
                bloodied: isBloodied(sheet.hp, gary),
              })
            : null;
    return { part, paid, pending, tracked, blocked };
  }

  function commitChoice(
    choice: PlanChoice,
    swing?: Swing,
    buffs?: ActiveBuff[],
    critical = false,
  ) {
    const { blocked, tracked } = availability(choice);
    if (blocked || !tracked) return;
    const moxieBefore = sheet.moxie;
    const tempBefore = sheet.tempHp;
    const auto = rollAuto(choice, tempBefore);

    const nextSheet = recordMove(sheet, choice, {
      bloodied: isBloodied(sheet.hp, gary),
      braceTemp: choice.auto === "brace" ? auto.nextTemp : undefined,
      swaggerRoll: auto.held?.id,
      swing,
      buffs,
      critical,
    });
    setSheet(nextSheet);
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
    setSheet({
      ...sheet,
      moxie: sheet.moxie + Number(hit),
      turn: { ...turn, haymaker: false },
    });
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
  const attackCount = sheet.swings.filter((swing) => swing.choiceId === "attack").length;
  const attackCost = cantAct
    ? "Blocked"
    : attackCount === 1
      ? "1 strike left"
      : turn.action || swingSpends(sheet.swings, "action")
        ? "Action used"
        : "1 Action";
  const bloodiedBlockedReason = cantAct
    ? `Can’t take Reactions (${reasonText(effects.cantAct)})`
    : !sheet.bloodiedUnbowed
      ? "Already used this short rest"
      : null;

  useLayoutEffect(() => {
    if (!hidden) document.getElementById("root")?.scrollTo({ top: 0 });
  }, [phase, hidden]);

  useEffect(() => {
    onBind({
      reset: resetDecision,
      onUndo: () => {
        clearPlayReceipt();
        setHistoryVersion((value) => value + 1);
      },
    });
  });

  return (
    <div hidden={hidden}>
      <Stack gap={8}>
        {!effects.dead ? (
          <TurnStrip
            swings={sheet.swings}
            canAct={!cantAct}
            onNewTurn={() => {
              setSheet((current) => ({
                ...current,
                turn: FRESH_TURN,
                swings: [],
                crit: false,
              }));
              clearPlayReceipt();
              setHistoryVersion((value) => value + 1);
            }}
          />
        ) : null}
        {!effects.dead && phase !== "timing" ? (
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              icon={ArrowLeft}
              className="w-full px-2"
              onClick={goBack}
            >
              Back
            </Button>
            <Button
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
          <Stack gap={6}>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-gold-soft">
              <Compass className="size-4" aria-hidden />
              What just happened?
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Button
                variant="primary"
                className="col-span-2 sm:col-span-1"
                icon={Swords}
                onClick={() => pickTiming("turn")}
              >
                My turn
              </Button>
              <Button
                variant="secondary"
                icon={Zap}
                className="px-1! text-sm!"
                onClick={() => pickTiming("reaction")}
              >
                Reaction
              </Button>
              <Button
                variant="secondary"
                icon={RotateCcw}
                className="px-1! text-sm!"
                onClick={() => pickTiming("check-fail")}
              >
                Failed check
              </Button>
            </div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gold-soft">Quick actions</h2>
              <button
                type="button"
                className="min-h-11 px-2 text-sm font-semibold text-gold hover:underline"
                onClick={() => setBrowser(true)}
              >
                All moves →
              </button>
            </div>
            <button
              type="button"
              onClick={() => pickMove(ACTIONS.find((a) => a.id === "attack")!)}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-gold/40 bg-surface px-3 text-left font-semibold text-ink hover:border-gold"
            >
              <Swords className="size-4 text-gold" aria-hidden />
              Attack {signed(gary.attack - effects.d20Penalty)}
              <span className="ml-auto text-sm font-medium text-muted">
                {attackCost} ›
              </span>
            </button>
            {initiative}
          </Stack>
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

        <Drawer
          open={browser}
          title="All moves"
          icon={BookOpen}
          onClose={() => setBrowser(false)}
        >
          <ActionBrowser
            sheet={sheet}
            customActions={customActions}
            onPick={pickMove}
            onEdit={() => {
              setBrowser(false);
              setCatalogOpen(true);
            }}
          />
        </Drawer>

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
            <CardHeader icon={ScrollText}>{plan.title}</CardHeader>
            <CardBody>
              <Stack gap={14}>
                {planSections(plan).map((section, index) => {
                  const singleMove = plan.choices?.length === 1 && !activePlaybook;
                  const Icon = SECTION_ICONS[section.heading] ?? Swords;
                  const choices = (plan.choices ?? []).filter((choice) => {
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
                        const { part, paid, pending, tracked, blocked } =
                          availability(choice);
                        const swing = choice.dice?.includes("attack");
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
                            {choice.dice && (
                              <ActionRolls
                                key={historyVersion}
                                dice={choice.dice}
                                sheet={sheet}
                                setSheet={setSheet}
                                economy={part}
                                spent={paid}
                                locked={!paid && !!blocked}
                                choiceId={choice.id}
                                onSpend={
                                  tracked
                                    ? (roll, buffs, critical) =>
                                        commitChoice(choice, roll, buffs, critical)
                                    : undefined
                                }
                              />
                            )}
                            {tracked && (
                              <Button
                                variant={swing ? "ghost" : "secondary"}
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
                                {swing ? `Mark ${choice.label} used` : label}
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
                                  (blocked ??
                                  (swing
                                    ? "Roll here or mark it used if you rolled at the table."
                                    : choice.detail))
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
                {plan.gym && (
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

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            icon={ListOrdered}
            onClick={() => setReference("cheat")}
          >
            Cheat sheet
          </Button>
          <Button
            variant="secondary"
            icon={BookOpen}
            onClick={() => setReference("glossary")}
          >
            Rules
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
