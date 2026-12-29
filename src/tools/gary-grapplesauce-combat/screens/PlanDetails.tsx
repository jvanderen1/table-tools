import {
  Check,
  CircleCheck,
  Flame,
  Hand,
  Lightbulb,
  ScrollText,
  Sparkles,
  Sword,
  Swords,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  Row,
  Button,
  Card,
  CardHeader,
  CardBody,
  Stack,
  Text,
  Divider,
} from "../../../ui";
import { GLOSSARY } from "../rules/glossary";
import { type Plan, type PlanChoice, type PlanPart } from "../rules/plan";
import { cueHint, cueHeading, ruleBits } from "../rules/actions";
import { actionChips } from "../rules/cost";
import { type Sheet } from "../rules/sheet";
import { type moveAvailability } from "../rules/spend";
import { noteMove } from "../rules/sessionStats";
import { rollDie } from "../rules/d20";
import { dieFaces, useRollLog } from "../rules/rollLog";
import { diceText, useGary } from "../rules/stats";
import { withModifier } from "../rules/format";
import { Tip, RuleChips } from "./Tip";
import { CostChips } from "./CostChips";
import { RollHold } from "./Dice";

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

const SECTION_ICONS: Record<string, LucideIcon> = {
  Action: Swords,
  "Bonus Action": Zap,
  Reaction: Hand,
  "No action": Sparkles,
};

export function PlanDetails({
  plan,
  supportingPlan,
  activePlaybook,
  strike,
  sheet,
  setSheet,
  availability,
  commitChoice,
  settleHaymaker,
  settleSwagger,
  receipt,
  receiptFor,
  receiptRoll,
}: {
  plan: Plan;
  supportingPlan: Plan;
  activePlaybook: boolean;
  strike: boolean;
  sheet: Sheet;
  setSheet: (change: (current: Sheet) => Sheet) => void;
  availability: (choice: PlanChoice) => ReturnType<typeof moveAvailability>;
  commitChoice: (choice: PlanChoice) => void;
  settleHaymaker: (hit: boolean) => void;
  settleSwagger: (outcome: "failed" | "succeeded") => void;
  receipt: string | null;
  receiptFor: string;
  receiptRoll: { id: string; hold: string } | null;
}) {
  const turn = sheet.turn;
  return (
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
                  const { paid, pending, tracked, blocked } = availability(choice);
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
                            paid || pending ? CircleCheck : choice.cost ? Flame : Check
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
