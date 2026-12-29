import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CircleMinus,
  Dices,
  Grab,
  ShieldHalf,
  Play,
  PersonStanding,
} from "lucide-react";
import { syncAvailable, useSyncStatus } from "../../../lib/sync";
import { storeGet, subscribeWrites } from "../../../lib/kv";
import { cx } from "../../../lib/cx";
import { prefix } from "../../../lib/sync/data";
import { ToggleButton } from "../../../ui";
import { usePortraitMode, useIdleMotion, useStillPoses } from "../portraitMode";
import { GaryAvatar } from "./GaryAvatar";
import { meta } from "../meta";
import {
  DEFAULT_SHEET,
  MOXIE_MAX,
  normalizeSheet,
  armorClass,
  activeConditions,
  diedOf,
  effectsFor,
  isBloodied,
} from "../rules/sheet";
import { buffName } from "../rules/buffs";
import { DEFAULT_INVENTORY, normalizeInventory } from "../rules/inventoryData";
import { computeGary } from "../rules/stats";
import type { Cue } from "../useReaction";
import type { RollLogEntry } from "../rules/rollLog";
import { economyLabel } from "../rules/turn";

function watch(fn: () => void) {
  return subscribeWrites(fn);
}
function useValue<T>(key: string, fallback: T): T {
  const text = useSyncExternalStore(watch, () => storeGet(prefix + key));
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

// A closed phone or a lost connection must never leave the table waiting.
// Only a live, observed throw can trigger a gesture. History stays silent.
function useTableRoll(latest: RollLogEntry | undefined, animated: boolean) {
  const [expired, setExpired] = useState<string>();
  const [reaction, setReaction] = useState<{ id: string; cue: Cue }>();
  const waiting = useRef<string | null>(null);
  const id = latest?.id;
  const at = latest?.at;
  const held = latest?.revealing && expired !== id;
  useEffect(() => {
    if (!id || !held || !at) return;
    waiting.current = id;
    const limit = 6000;
    const delay = Math.max(0, Math.min(limit, at + limit - Date.now()));
    const timeout = window.setTimeout(() => setExpired(id), delay);
    return () => window.clearTimeout(timeout);
  }, [held, id, at]);

  const flag = latest?.flag;
  const attack = latest?.attack;
  useEffect(() => {
    if (held) return;
    const observed = waiting.current;
    waiting.current = null;
    if (
      !id ||
      id !== observed ||
      expired === id ||
      !animated ||
      document.hidden ||
      !attack ||
      (flag !== "crit" && flag !== "miss")
    )
      return;
    const frame = requestAnimationFrame(() => {
      setReaction({
        id,
        cue: { action: flag === "crit" ? "punch" : "miss", at: Date.now() },
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [id, held, expired, animated, attack, flag]);
  return { held, cue: !held && reaction && reaction.id === id ? reaction.cue : null };
}

/** A projection of the local mirror. No control, preference or history writers mount here. */
export function TableDisplay() {
  const sync = useSyncStatus();
  const mode = usePortraitMode();
  const idle = useIdleMotion();
  const still = useStillPoses();
  const [override, setOverride] = useState<boolean>();
  const animated = override ?? (mode !== "off" && idle);
  const AnimationIcon = animated ? Check : still ? PersonStanding : Play;
  const sheet = normalizeSheet(useValue("sheet", DEFAULT_SHEET));
  const gary = computeGary(
    normalizeInventory(useValue("inventory", DEFAULT_INVENTORY)).items,
  );
  const rolls = useValue<RollLogEntry[]>("roll-log", []);
  const latest = rolls[0];
  const { held, cue } = useTableRoll(latest, animated && !still);
  const hp = Math.min(sheet.hp, gary.hpMax);
  const { base, covered } = armorClass(sheet, gary);
  const down = diedOf(sheet);
  const locked = effectsFor(sheet, gary).cantAct.length > 0;
  const conditions = [
    ...(down
      ? ["Dead"]
      : !hp
        ? [sheet.stable ? "Stable" : "Dying", "Unconscious"]
        : isBloodied(hp, gary)
          ? ["Bloodied"]
          : []),
    ...activeConditions(sheet).map((c) => c.label),
    ...(sheet.exhaustion ? ["Exhaustion " + sheet.exhaustion] : []),
  ];
  const buffs = [
    ...sheet.buffs.map(buffName),
    ...(sheet.digDeepActive ? ["Dig Deep"] : []),
  ];
  const status =
    sync.status === "synced"
      ? "Live"
      : sync.status === "offline"
        ? "Offline · Last saved"
        : sync.status === "conflict" || sync.status === "error"
          ? "Sync paused · Exit display to review"
          : sync.email || sync.status === "loading"
            ? "Connecting"
            : syncAvailable
              ? "Device only · Exit display to sign in"
              : "Device only";
  return (
    <main
      aria-label="Table display"
      className="mx-auto grid min-h-dvh max-w-6xl grid-cols-[min(36%,10rem)_minmax(0,1fr)] content-center gap-3 px-4 py-3 sm:gap-6 sm:px-8 sm:py-5 md:grid-cols-[min(31%,20rem)_minmax(0,1fr)] lg:gap-x-10"
    >
      <div className="self-center md:row-span-2">
        <GaryAvatar
          table
          animated={animated}
          cue={cue}
          sheet={sheet}
          bloodiedAt={gary.bloodiedAt}
          painting={
            <img
              src={`${import.meta.env.BASE_URL}brand/gary-guard.jpg`}
              alt=""
              width={560}
              height={750}
              className="size-full object-cover"
            />
          }
        />
      </div>
      <header className="flex flex-col items-start justify-center gap-1 sm:gap-2 md:flex-row md:items-center md:justify-between md:border-b md:border-line md:pb-4">
        <div>
          <h1 className="text-lg font-semibold leading-tight text-gold-soft sm:text-2xl lg:text-3xl">
            {meta.shortTitle}
          </h1>
          <span
            className={cx(
              "text-sm",
              sync.status === "synced" ? "text-verdant" : "text-muted",
            )}
          >
            Read only · {status}
            {sheet.initiative &&
              ` · Initiative ${held && sheet.initiative.id === latest?.id ? "…" : sheet.initiative.total}`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 md:shrink-0">
          <ToggleButton
            pressed={animated}
            onClick={() => setOverride(!animated)}
            className="inline-flex items-center gap-2 px-3 text-sm"
          >
            <AnimationIcon className="size-4" aria-hidden />
            {still ? "Live pose" : "Animate Gary"}
          </ToggleButton>
          <Link
            to={"/tools/" + meta.id}
            className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink"
          >
            <ArrowLeft className="size-4" />
            Exit display
          </Link>
        </div>
      </header>
      <div className="col-span-full grid min-w-0 gap-3 sm:gap-6 md:col-span-1">
        <section
          aria-label="Vitals"
          className="grid grid-cols-3 divide-x divide-line text-center text-muted"
        >
          <div>
            <div>HP</div>
            <strong
              className={cx(
                "text-4xl tabular-nums sm:text-6xl lg:text-7xl",
                isBloodied(hp, gary) ? "text-crimson-soft" : "text-ink",
              )}
            >
              {hp}
            </strong>
            <p>
              of {gary.hpMax}
              {sheet.tempHp > 0 ? " · +" + sheet.tempHp + " temp" : ""}
            </p>
          </div>
          <div>
            <div className="flex items-center justify-center gap-1">
              <ShieldHalf aria-hidden className="size-4" />
              AC
            </div>
            <strong className="text-4xl text-ink tabular-nums sm:text-6xl lg:text-7xl">
              {base}
            </strong>
            {covered !== null && <p className="text-verdant">{covered} vs others</p>}
          </div>
          <div>
            <div>Moxie</div>
            <strong className="text-4xl text-gold-soft tabular-nums sm:text-6xl lg:text-7xl">
              {sheet.moxie}
            </strong>
            <p>of {MOXIE_MAX}</p>
          </div>
        </section>
        <section
          aria-label="This turn"
          className="grid grid-cols-2 gap-x-2 rounded-xl bg-surface p-2 sm:grid-cols-4 sm:p-3 lg:p-5"
        >
          {(["action", "bonus", "reaction"] as const).map((part) => {
            const available = !locked && !sheet.turn[part];
            const Icon = available ? Check : CircleMinus;
            return (
              <div key={part} className="py-1 text-center">
                <p className="text-sm text-muted">{economyLabel(part)}</p>
                <strong
                  className={cx(
                    "flex items-center justify-center gap-1 text-lg lg:text-2xl",
                    available ? "text-verdant" : "text-muted",
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                  {sheet.turn[part] ? "Used" : locked ? "Blocked" : "Ready"}
                </strong>
              </div>
            );
          })}
          <div className="py-1 text-center">
            <div className="text-sm text-muted">Grapples</div>
            <strong className="flex items-center justify-center gap-2 text-lg lg:text-2xl">
              <Grab aria-hidden className="size-5 text-gold-soft" />
              {sheet.grappleCount} / 2
            </strong>
          </div>
        </section>
        <div className="grid grid-cols-[1fr_1.25fr] gap-3 sm:gap-4 lg:gap-8">
          <section className="min-w-0 space-y-1 wrap-anywhere sm:space-y-3">
            <h2 className="font-semibold text-gold-soft sm:text-lg">Conditions</h2>
            <p
              className={cx(
                "text-base sm:text-lg",
                conditions.length ? "text-crimson-soft" : "text-muted",
              )}
            >
              {[...new Set(conditions)].join(" · ") || "None"}
            </p>
            <h2 className="font-semibold text-gold-soft sm:text-lg">Buffs</h2>
            <p
              className={cx(
                "text-base sm:text-lg",
                buffs.length ? "text-verdant" : "text-muted",
              )}
            >
              {buffs.join(" · ") || "None"}
            </p>
          </section>
          <section
            aria-label="Latest roll"
            aria-live="polite"
            className="flex min-h-32 min-w-0 flex-col justify-center gap-1 rounded-xl border border-gold/30 bg-well p-2 text-center sm:min-h-44 sm:p-4"
          >
            <div className="flex items-center justify-center gap-2 text-sm text-muted">
              <Dices className="size-4" aria-hidden />
              Latest roll
            </div>
            {held ? (
              <p className="text-xl text-gold-soft">Rolling…</p>
            ) : latest ? (
              <div key={latest.id} className="animate-pop-in [overflow-wrap:anywhere]">
                <h2 className="text-base sm:text-xl">{latest.label}</h2>
                <p
                  className={cx(
                    "text-5xl font-bold sm:text-6xl",
                    latest.flag === "crit"
                      ? "text-verdant"
                      : latest.flag
                        ? "text-crimson-soft"
                        : "text-gold-soft",
                  )}
                >
                  {latest.result ?? latest.total}
                </p>
                <p className="mt-2 text-sm text-muted sm:text-base">{latest.breakdown}</p>
              </div>
            ) : (
              <p className="text-sm text-muted sm:text-base">Waiting for a roll</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
