import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import {
  DICE_HOLD_MAX,
  DICE_HOLD_MIN,
  clampHoldSeconds,
  readDicePrefs,
  useDicePrefs,
} from "./lib/dicePrefs";
import { Eyebrow, IconButton, Stack, Text, ToggleButton, Segmented } from "./ui";
import { syncAvailable } from "./lib/sync";
import { usePersistentState } from "./lib/usePersistentState";
import {
  setIdleMotion,
  setPortraitMode,
  useIdleMotion,
  usePortraitMode,
  useStillPoses,
} from "./tools/gary-grapplesauce-combat/portraitMode";
import {
  setShowFavorites,
  useShowFavorites,
} from "./tools/gary-grapplesauce-combat/rules/useFavoritePins";
import { SyncSettings } from "./SyncSettings";

export function SettingsPanel() {
  return (
    <Stack gap={16}>
      {!syncAvailable && <SyncSettings />}
      <GarySettings />
      <DiceSettings />
      <LaunchSettings />
    </Stack>
  );
}

function GarySettings() {
  const mode = usePortraitMode();
  const favorites = useShowFavorites();
  const still = useStillPoses();
  const idle = useIdleMotion();
  return (
    <section className="space-y-2 border-b border-line pb-4">
      <h3 className="font-sans text-sm font-semibold text-ink">Gary’s reactions</h3>
      <Segmented
        label="Gary’s reactions"
        columns={3}
        value={mode}
        onChange={setPortraitMode}
        options={[
          { id: "off", label: "Off" },
          { id: "portrait", label: "Portrait" },
          { id: "full", label: "Full body" },
        ]}
      />
      <p className="text-xs leading-5 text-muted">
        {still
          ? "Reduced motion is on. Gary holds a still pose."
          : "Short, silent reactions to moves, hits and conditions."}{" "}
        Tap Gary to try a move, even when reactions are off.
      </p>
      <div className="flex items-center gap-3">
        <span id="gary-idle" className="grow text-sm font-medium text-ink">
          Breathing between moves
        </span>
        <ToggleButton
          aria-labelledby="gary-idle"
          className="h-11 w-16 shrink-0 text-sm"
          disabled={still}
          pressed={idle && !still}
          onClick={() => setIdleMotion(!idle)}
        >
          {idle && !still ? "On" : "Off"}
        </ToggleButton>
      </div>
      <div className="flex items-center gap-3 border-t border-line pt-3">
        <div className="grow">
          <span id="gary-favorites" className="text-sm font-medium text-ink">
            Show Favorites
          </span>
          <p className="text-xs leading-5 text-muted">
            Show pinned actions and skills on this device.
          </p>
        </div>
        <ToggleButton
          aria-labelledby="gary-favorites"
          className="h-11 w-16 shrink-0 text-sm"
          pressed={favorites}
          onClick={() => setShowFavorites(!favorites)}
        >
          {favorites ? "On" : "Off"}
        </ToggleButton>
      </div>
    </section>
  );
}

function LaunchSettings() {
  const [resume, setResume] = usePersistentState("resume-last-tool", false);
  return (
    <div className="flex items-center gap-3 border-t border-line pt-3">
      <div className="min-w-0 flex-1">
        <p id="resume-label" className="text-sm font-medium text-ink">
          Resume last tool on launch
        </p>
        <p id="resume-help" className="mt-1 text-xs leading-5 text-muted">
          Opens your last tab when you launch the installed app.
        </p>
      </div>
      <ToggleButton
        pressed={resume}
        aria-labelledby="resume-label"
        aria-describedby="resume-help"
        onClick={() => setResume(!resume)}
        className="h-11 w-16 shrink-0 text-sm"
      >
        {resume ? "On" : "Off"}
      </ToggleButton>
    </div>
  );
}

function DiceSettings() {
  const [prefs, update] = useDicePrefs();
  const [draft, setDraft] = useState<string | null>(null);
  const seconds = typedSeconds(draft, prefs.hold.seconds);

  function commit(raw: string) {
    const parsed = Number(raw);
    update({
      hold: {
        seconds: Number.isFinite(parsed) ? clampHoldSeconds(parsed) : prefs.hold.seconds,
        stay: prefs.hold.stay,
      },
    });
    setDraft(null);
  }

  function nudge(delta: number) {
    update({
      hold: { seconds: clampHoldSeconds(seconds + delta), stay: prefs.hold.stay },
    });
    setDraft(null);
  }

  return (
    <Stack gap={14}>
      <div className="flex flex-col gap-1.5 border-t border-line pt-3">
        <Eyebrow>Dice animation</Eyebrow>
        <Segmented
          label="Dice animation"
          columns={3}
          value={prefs.mode}
          onChange={(mode) => update({ mode })}
          options={[
            { id: "instant", label: "Instant" },
            { id: "quick", label: "Quick" },
            { id: "cinematic", label: "Cinematic" },
          ]}
        />
        <p className="min-h-10 text-xs leading-5 text-muted">
          {prefs.mode === "instant"
            ? "Show the total immediately, without sound or animation."
            : prefs.mode === "quick"
              ? "A short roll in the dice bar, with no 3D download."
              : "Throw 3D dice across the sheet. Tap Show result to skip the animation."}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Dice sound</span>
        <ToggleButton
          pressed={prefs.sound && prefs.mode !== "instant"}
          disabled={prefs.mode === "instant"}
          className="h-11 w-16 text-sm"
          aria-label="Dice sound"
          onClick={() => update({ sound: !prefs.sound })}
        >
          {prefs.sound && prefs.mode !== "instant" ? "On" : "Off"}
        </ToggleButton>
      </div>
      {prefs.mode === "cinematic" && (
        <>
          <div className="flex flex-col gap-1.5">
            <Eyebrow>How long they stay</Eyebrow>
            <div className="flex h-11 items-center gap-2">
              <IconButton
                label="One second shorter"
                disabled={seconds <= DICE_HOLD_MIN}
                onClick={() => nudge(-1)}
              >
                <Minus className="size-4" aria-hidden />
              </IconButton>
              <label className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-well/70 px-2">
                <input
                  className="w-14 bg-transparent text-center text-sm font-medium tabular-nums outline-none"
                  inputMode="numeric"
                  aria-label="Seconds the dice stay"
                  value={draft ?? String(prefs.hold.seconds)}
                  onChange={(event) => {
                    const raw = event.target.value.replace(/[^\d]/g, "");
                    setDraft(raw);
                    const parsed = Number(raw);
                    if (raw !== "" && parsed >= DICE_HOLD_MIN) {
                      update({
                        hold: {
                          seconds: clampHoldSeconds(parsed),
                          stay: prefs.hold.stay,
                        },
                      });
                    }
                  }}
                  onBlur={(event) => commit(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                <span className="text-sm text-muted">s</span>
              </label>
              <IconButton
                label="One second longer"
                disabled={seconds >= DICE_HOLD_MAX}
                onClick={() => nudge(1)}
              >
                <Plus className="size-4" aria-hidden />
              </IconButton>
              <ToggleButton
                pressed={prefs.hold.stay}
                className="h-11 w-16 shrink-0 text-sm"
                aria-label={
                  prefs.hold.stay
                    ? "Dice stay until dismissed"
                    : "Keep dice until dismissed"
                }
                onClick={() => {
                  const current = readDicePrefs().hold;
                  const parsed =
                    draft == null || draft === "" ? current.seconds : Number(draft);
                  update({
                    hold: {
                      seconds: Number.isFinite(parsed)
                        ? clampHoldSeconds(parsed)
                        : current.seconds,
                      stay: !current.stay,
                    },
                  });
                  setDraft(null);
                }}
              >
                Stay
              </ToggleButton>
            </div>
          </div>
          <Text tone="tertiary">
            Dice clear after the timer or the next roll. Choose Stay to turn off the
            timer. Tap Clear dice or press Escape to dismiss them. Taps through the dice
            still use the sheet.
          </Text>
        </>
      )}
    </Stack>
  );
}

function typedSeconds(draft: string | null, saved: number) {
  if (draft == null || draft === "") return saved;
  const parsed = Number(draft);
  return Number.isFinite(parsed) ? parsed : saved;
}
