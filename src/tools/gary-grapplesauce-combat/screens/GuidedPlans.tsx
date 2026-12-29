import {
  BookOpen,
  Droplet,
  Footprints,
  Grab,
  Hand,
  Lock,
  Sparkles,
  Target,
  WandSparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Button, Card, CardBody, CardHeader, Stack, Text } from "../../../ui";
import { onIntent } from "../../../lib/pages";
import { ACTIONS, type CustomAction } from "../rules/actions";
import { PLAYBOOKS, type CustomPlaybook } from "../rules/playbooks";
import { reactionPlan, type Plan } from "../rules/plan";
import { reasonText } from "../rules/format";
import { effectsFor, isBloodied, MOXIE_MAX, type Sheet } from "../rules/sheet";
import { useGary } from "../rules/stats";
import { Explain } from "./Tip";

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
  prepare,
}: {
  title: string;
  detail: string;
  moves?: string;
  variant?: "primary" | "secondary" | "ghost";
  icon: LucideIcon;
  disabled?: boolean;
  onClick: () => void;
  prepare: () => void;
}) {
  const text = [detail, moves].filter(Boolean).join(" ");
  return (
    <div className="flex items-center gap-1">
      <Button
        variant={variant}
        icon={Icon}
        disabled={disabled}
        {...onIntent(prepare)}
        onClick={onClick}
        className="min-h-11 min-w-0 flex-1"
      >
        {title}
      </Button>
      {text ? <Explain label={title} text={text} size="md" iconOnly /> : null}
    </div>
  );
}

export function GuidedPlans({
  phase,
  sheet,
  customActions,
  customPlaybooks,
  pickPlaybook,
  onPlan,
  prepareDetails,
  prepareEditor,
  openEditor,
}: {
  phase: "goal" | "reaction";
  sheet: Sheet;
  customActions: CustomAction[];
  customPlaybooks: CustomPlaybook[];
  pickPlaybook: (id: string) => void;
  onPlan: (plan: Plan) => void;
  prepareDetails: () => void;
  prepareEditor: () => void;
  openEditor: () => void;
}) {
  const gary = useGary();
  const effects = effectsFor(sheet, gary);
  const cantAct = effects.cantAct.length > 0;
  const bloodiedBlockedReason = cantAct
    ? `Can’t take Reactions (${reasonText(effects.cantAct)})`
    : !sheet.bloodiedUnbowed
      ? "Already used this short rest"
      : null;

  return (
    <>
      {phase === "reaction" && (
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
                      prepare={prepareDetails}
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
                  prepare={prepareDetails}
                  title="Hold reaction"
                  detail="Keep the reaction for Bloodied But Unbowed or Mage Slayer unless an opportunity attack is clearly better."
                  variant="ghost"
                  icon={Hand}
                  onClick={() => onPlan(reactionPlan("other", gary))}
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

      {phase === "goal" && (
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
                    prepare={prepareDetails}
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
                prepare={prepareDetails}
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
                          prepare={prepareDetails}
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
                        prepare={prepareDetails}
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
                {...onIntent(prepareEditor)}
                onClick={openEditor}
              >
                Manage moves
              </Button>
            </Stack>
          </CardBody>
        </Card>
      )}
    </>
  );
}
