import { Button, Stack, Text } from "../../../ui";
import {
  buffName,
  buffRules,
  makeBuff,
  removeBuff,
  setBuffArmed,
  upsertBuff,
  type BuffKind,
} from "../rules/buffs";
import { type Ability, ABILITIES } from "../rules/conditions";
import { type Sheet } from "../rules/sheet";

const BARDIC_DICE = [6, 8, 10, 12] as const;

export function BuffEditor({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const buffs = sheet.buffs ?? [];
  function add(kind: BuffKind, extra?: { die?: number; ability?: Ability }) {
    setSheet((current) => ({
      ...current,
      buffs: upsertBuff(current.buffs ?? [], makeBuff(kind, extra)),
    }));
  }

  return (
    <Stack gap={12}>
      <Text tone="secondary">
        Tap a spell someone cast on him. One-shot dice (Guidance, Resistance, Bardic
        Inspiration) ride the next roll they fit and then drop off. Pause one if that roll
        should not spend it. Bless and Shield of Faith stay until you remove them.
      </Text>
      <Stack gap={6}>
        {buffs.length === 0 ? (
          <Text tone="tertiary">Nothing on him right now.</Text>
        ) : (
          buffs.map((buff) => (
            <div
              key={buff.id}
              className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-2"
            >
              <span className="min-w-0 flex-1 truncate text-sm">
                {buffName(buff)}
                {buff.armed ? "" : " · paused"}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setSheet((current) => ({
                    ...current,
                    buffs: setBuffArmed(current.buffs ?? [], buff.id, !buff.armed),
                  }))
                }
              >
                {buff.armed ? "Pause" : "Arm"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setSheet((current) => ({
                    ...current,
                    buffs: removeBuff(current.buffs ?? [], buff.id),
                  }))
                }
              >
                Remove
              </Button>
            </div>
          ))
        )}
      </Stack>
      <Stack gap={6}>
        {(
          [
            ["guidance", "Guidance"],
            ["resistance", "Resistance"],
            ["bless", "Bless"],
            ["shield", "Shield of Faith +2 AC"],
          ] as const
        ).map(([kind, label]) => (
          <div key={kind} className="flex flex-col gap-1">
            <Button variant="secondary" onClick={() => add(kind)}>
              {label}
            </Button>
            <Text tone="tertiary">{buffRules(kind)}</Text>
          </div>
        ))}
        <Text tone="tertiary">Bardic Inspiration die</Text>
        <div className="grid grid-cols-4 gap-1">
          {BARDIC_DICE.map((die) => (
            <Button key={die} variant="secondary" onClick={() => add("bardic", { die })}>
              d{die}
            </Button>
          ))}
        </div>
        <Text tone="tertiary">{buffRules("bardic")}</Text>
        <Text tone="tertiary">Advantage on checks</Text>
        <div className="grid grid-cols-3 gap-1">
          {ABILITIES.map((ability) => (
            <Button
              key={ability.id}
              variant="secondary"
              onClick={() => add("advantage", { ability: ability.id })}
            >
              {ability.label}
            </Button>
          ))}
        </div>
        <Text tone="tertiary">{buffRules("advantage")}</Text>
      </Stack>
    </Stack>
  );
}
