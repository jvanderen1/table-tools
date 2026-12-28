import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, CircleMinus, Dices, Grab, ShieldHalf } from "lucide-react";
import { syncAvailable, useSyncStatus } from "../../../lib/sync";
import { storeGet, subscribeWrites } from "../../../lib/kv";
import { cx } from "../../../lib/cx";
import { prefix } from "../../../lib/sync/data";
import { meta } from "../meta";
import {
  DEFAULT_SHEET,
  MOXIE_MAX,
  normalizeSheet,
  meatShieldCover,
  activeConditions,
  diedOf,
  effectsFor,
  isBloodied,
} from "../rules/sheet";
import { acBonus, buffName } from "../rules/buffs";
import { DEFAULT_INVENTORY, normalizeInventory } from "../rules/inventoryData";
import { computeGary } from "../rules/stats";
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

/** A projection of the local mirror. No control, preference or history writers mount here. */
export function TableDisplay() {
  const sync = useSyncStatus();
  const sheet = normalizeSheet(useValue("sheet", DEFAULT_SHEET));
  const gary = computeGary(
    normalizeInventory(useValue("inventory", DEFAULT_INVENTORY)).items,
  );
  const rolls = useValue<RollLogEntry[]>("roll-log", []);
  const latest = rolls[0];
  const hp = Math.min(sheet.hp, gary.hpMax);
  const base = gary.ac + acBonus(sheet.buffs);
  const cover = meatShieldCover(sheet);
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
      className="mx-auto flex min-h-dvh max-w-6xl flex-col justify-center gap-5 px-4 py-6 sm:px-8"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <img
            alt=""
            src={meta.portrait}
            className="size-14 rounded-full border border-gold object-cover"
          />
          <div>
            <h1 className="text-xl font-semibold text-gold-soft sm:text-3xl">
              {meta.shortTitle}
            </h1>
            <span
              className={cx(
                "text-sm",
                sync.status === "synced" ? "text-verdant" : "text-muted",
              )}
            >
              Read only · {status}
            </span>
          </div>
        </div>
        <Link
          to={"/tools/" + meta.id}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          Exit display
        </Link>
      </header>
      <section
        aria-label="Vitals"
        className="grid grid-cols-3 divide-x divide-line text-center text-muted"
      >
        <div>
          <div>HP</div>
          <strong
            className={cx(
              "text-4xl tabular-nums sm:text-7xl",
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
          <strong className="text-4xl text-ink tabular-nums sm:text-7xl">{base}</strong>
          {cover > 0 && <p className="text-verdant">{base + cover} vs others</p>}
        </div>
        <div>
          <div>Moxie</div>
          <strong className="text-4xl text-gold-soft tabular-nums sm:text-7xl">
            {sheet.moxie}
          </strong>
          <p>of {MOXIE_MAX}</p>
        </div>
      </section>
      <section
        aria-label="This turn"
        className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-3 sm:grid-cols-4 sm:p-5"
      >
        {(["action", "bonus", "reaction"] as const).map((part) => {
          const available = !locked && !sheet.turn[part];
          const Icon = available ? Check : CircleMinus;
          return (
            <div key={part} className="py-1 text-center">
              <p className="text-sm text-muted">{economyLabel(part)}</p>
              <strong
                className={cx(
                  "flex items-center justify-center gap-1 text-lg sm:text-2xl",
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
          <strong className="flex items-center justify-center gap-2 text-lg sm:text-2xl">
            <Grab aria-hidden className="size-5 text-gold-soft" />
            {sheet.grappleCount} / 2
          </strong>
        </div>
      </section>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.25fr] sm:gap-8">
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-gold-soft">Conditions</h2>
          <p
            className={cx(
              "text-lg",
              conditions.length ? "text-crimson-soft" : "text-muted",
            )}
          >
            {[...new Set(conditions)].join(" · ") || "None"}
          </p>
          <h2 className="text-lg font-semibold text-gold-soft">Buffs</h2>
          <p className={cx("text-lg", buffs.length ? "text-verdant" : "text-muted")}>
            {buffs.join(" · ") || "None"}
          </p>
        </section>
        <section
          aria-label="Latest roll"
          aria-live="polite"
          className="flex min-h-44 min-w-0 flex-col justify-center gap-1 rounded-xl border border-gold/30 bg-well p-4 text-center"
        >
          <div className="flex items-center justify-center gap-2 text-sm text-muted">
            <Dices className="size-4" aria-hidden />
            Latest roll
          </div>
          {latest ? (
            <div key={latest.id} className="animate-pop-in [overflow-wrap:anywhere]">
              <h2 className="text-xl">{latest.label}</h2>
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
              <p className="mt-2 text-muted">{latest.breakdown}</p>
            </div>
          ) : (
            <p className="text-muted">Waiting for a roll</p>
          )}
        </section>
      </div>
    </main>
  );
}
