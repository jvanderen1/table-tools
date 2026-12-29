import { useState } from "react";
import {
  BookmarkPlus,
  CloudCheck,
  CloudOff,
  Flag,
  History,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { Button, Stack, Text, fieldClass } from "../../../ui";
import { useJournalStatus, retrySync } from "../../../lib/sync";
import {
  checkpoint,
  restoreSections,
  saveRecap,
  useJournal,
  KEEP,
  type Checkpoint,
} from "../../../lib/sync/journal";
import { labels } from "../../../lib/sync/sections";
import { readLocal, sections, type Section } from "../../../lib/sync/data";
import { compare } from "../../../lib/sync/compare";
import { beginSession, type SessionStats } from "../rules/sessionStats";
import type { Sheet } from "../rules/sheet";
import { saveFailed } from "../../../lib/kv";

function when(time: number) {
  return new Date(time).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
function CloudNote() {
  const status = useJournalStatus();
  if (status === "error")
    return (
      <Button onClick={retrySync} icon={CloudOff}>
        History sync paused · Retry
      </Button>
    );
  const Icon = status === "saved" ? CloudCheck : History;
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <Icon aria-hidden className="size-4" />
      {status === "saved"
        ? "Synced"
        : status === "pending"
          ? "Waiting for sync"
          : "This device"}{" "}
      · Latest {KEEP} kept
    </div>
  );
}
function Review({
  entry,
  done,
}: {
  entry: Checkpoint;
  done: (restored: boolean) => void;
}) {
  const [keys, setKeys] = useState<Section[]>([]);
  const [before, setBefore] = useState(readLocal);
  const [notice, setNotice] = useState("");
  const changed = sections.filter((k) => entry.data[k] !== before[k]);
  function restore() {
    const now = readLocal();
    if (keys.some((k) => now[k] !== before[k])) {
      setNotice("Your save changed. Check the new values and select again.");
      setBefore(now);
      setKeys([]);
      return;
    }
    restoreSections(entry, keys);
    done(true);
  }
  return (
    <Stack gap={12}>
      <div>
        <h3 className="font-semibold text-gold-soft">{entry.title}</h3>
        <Text tone="secondary">{when(entry.at)}</Text>
      </div>
      <Text>
        {changed.length
          ? "Choose the sections to restore. Your current save gets its own checkpoint first."
          : "This checkpoint matches the current save."}
      </Text>
      {changed.map((key) => {
        const diffs = compare(key, before[key], entry.data[key]);
        return (
          <div key={key} className="border-b border-line pb-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                className="size-4 accent-gold"
                checked={keys.includes(key)}
                onChange={() =>
                  setKeys(
                    keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key],
                  )
                }
              />
              {labels[key]}
            </label>
            <div className="max-h-48 overflow-y-auto text-sm [overflow-wrap:anywhere]">
              <div className="grid grid-cols-2 gap-3 text-xs text-muted">
                <span>Now</span>
                <span>Checkpoint</span>
              </div>
              {diffs.map(({ label, local, cloud }, index) => (
                <div key={index} className="pt-1">
                  <div className="text-gold-soft">{label}</div>
                  <div className="grid grid-cols-2 gap-3">
                    <span>{local}</span>
                    <span>{cloud}</span>
                  </div>
                </div>
              ))}
              {!diffs.length && <Text tone="secondary">Order or details differ.</Text>}
            </div>
          </div>
        );
      })}
      {notice && <p role="alert">{notice}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => done(false)}>Back</Button>
        <Button
          icon={RotateCcw}
          variant="primary"
          disabled={!keys.length || saveFailed()}
          onClick={restore}
        >
          Restore selected
        </Button>
      </div>
    </Stack>
  );
}

export function Saves({ onRestore }: { onRestore: () => void }) {
  const entries = useJournal().filter((e) => e.kind === "save");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, select] = useState<Checkpoint>();
  if (selected)
    return (
      <Review
        entry={selected}
        done={(restored) => {
          select(undefined);
          if (restored) {
            onRestore();
            setNotice("Selected sections restored.");
          }
        }}
      />
    );
  return (
    <Stack gap={12}>
      <CloudNote />
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          checkpoint(name);
          setName("");
          setNotice("Checkpoint saved.");
        }}
      >
        <input
          className={fieldClass}
          maxLength={60}
          placeholder="Checkpoint name"
          aria-label="Checkpoint name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          type="submit"
          icon={BookmarkPlus}
          disabled={saveFailed()}
          variant="primary"
        >
          Save
        </Button>
      </form>
      <p className="min-h-5 text-sm text-verdant" role="status">
        {notice}
      </p>
      <Text tone="secondary">
        Automatic saves protect long rests, resets, max HP changes and sync conflicts.
        Open a save to compare and restore.
      </Text>
      {entries.map((entry) => {
        const { hp, moxie } = JSON.parse(entry.data.sheet);
        return (
          <button
            className="flex min-h-16 items-center justify-between gap-2 rounded-lg bg-well p-3 text-left hover:bg-raised"
            key={entry.id}
            onClick={() => select(entry)}
          >
            <span className="min-w-0 flex-1">
              <strong className="block truncate">{entry.title}</strong>
              <span className="text-xs text-muted">
                {when(entry.at)} · {hp} HP · {moxie} Moxie
              </span>
            </span>
            <span className="text-sm text-gold-soft">Compare</span>
          </button>
        );
      })}
    </Stack>
  );
}
function Totals({ stats }: { stats: SessionStats }) {
  const top = stats.moves[0];
  return (
    <Stack gap={8}>
      <dl className="grid grid-cols-3 gap-y-3 rounded-xl bg-well py-3 text-center">
        {[
          ["Dealt", stats.dealt],
          ["Taken", stats.taken],
          ["Grapples", stats.grapples],
          ["Critical hits", stats.critical],
          ["Misses", stats.misses],
          ["Moxie spent", stats.spent],
        ].map(([label, total]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{total}</dd>
          </div>
        ))}
      </dl>
      {stats.moves.length > 0 && (
        <p className="text-sm [overflow-wrap:anywhere]">
          Top moves ·{" "}
          {stats.moves
            .slice(0, 3)
            .map((m) => m.name + " ×" + m.count)
            .join(", ")}
        </p>
      )}
      {stats.manual > 0 && (
        <Text tone="secondary">
          Damage excludes {stats.manual} unrecorded physical dice{" "}
          {stats.manual === 1 ? "roll" : "rolls"}.
        </Text>
      )}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-gold-soft">
          <Trophy className="size-4" aria-hidden />
          Gary’s recap
        </summary>
        <p className="text-sm text-muted">
          “
          {stats.grapples
            ? (stats.grapples === 1 ? "One hug." : stats.grapples + " hugs.") +
              " Good grip day."
            : "Skipped hugs. Still got the reps in."}{" "}
          {top
            ? "Did " +
              top.name +
              (top.count === 1 ? " once. " : " " + top.count + " times. ")
            : ""}
          {stats.critical ? "Even the dice hit the gym." : "See you at the next set."}”
        </p>
      </details>
    </Stack>
  );
}
export function Sessions({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet) => void;
}) {
  const rows = useJournal().filter((e) => e.kind === "recap");
  const [name, setName] = useState("");
  const [last, setLast] = useState("");
  const active = sheet.session;
  return (
    <Stack gap={12}>
      <CloudNote />
      {active ? (
        <>
          <div>
            <h3 className="font-semibold text-verdant [overflow-wrap:anywhere]">
              {active.title} · Live
            </h3>
            <Text tone="secondary">Started {when(active.started)}</Text>
          </div>
          <Totals stats={active} />
          <Button
            icon={Flag}
            variant="primary"
            disabled={saveFailed()}
            onClick={() => {
              const row = saveRecap(active);
              setLast(row.id);
              setSheet({ ...sheet, session: undefined, initiative: undefined });
            }}
          >
            End session & save
          </Button>
        </>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSheet({ ...sheet, session: beginSession(name) });
            setName("");
            setLast("");
          }}
        >
          <input
            aria-label="Session name"
            className={fieldClass}
            value={name}
            maxLength={60}
            placeholder="Session name (optional)"
            onChange={(e) => setName(e.target.value)}
          />
          <Button variant="primary" type="submit" icon={Flag}>
            Start session
          </Button>
        </form>
      )}
      <Text tone="secondary">
        Tracks attack outcomes, damage rolled in combat, damage applied to Gary, Moxie
        spent and new grapples until you end the session.
      </Text>
      {rows.map((r) => (
        <details key={r.id} open={last === r.id} className="border-t border-line pt-1">
          <summary className="min-h-12 cursor-pointer py-2 font-semibold [overflow-wrap:anywhere]">
            {r.title}
            <span className="block text-xs font-normal text-muted">
              {when(r.data.started)} ·{" "}
              {Math.max(1, Math.round((r.at - r.data.started) / 60000))} min
            </span>
          </summary>
          <Totals stats={r.data} />
        </details>
      ))}
    </Stack>
  );
}
