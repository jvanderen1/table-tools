import type { Sheet } from "./sheet";

/** The tally travels with the sheet so undo, redo and sync never count an action twice. */
export type SessionStats = {
  started: number;
  title: string;
  dealt: number;
  taken: number;
  critical: number;
  misses: number;
  spent: number;
  grapples: number;
  manual: number;
  moves: { name: string; count: number }[];
};

export function beginSession(title: string, started = Date.now()): SessionStats {
  return {
    title:
      title.trim() ||
      new Date(started).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }) + " session",
    started,
    dealt: 0,
    taken: 0,
    critical: 0,
    misses: 0,
    spent: 0,
    grapples: 0,
    manual: 0,
    moves: [],
  };
}

export function validStats(value: unknown): value is SessionStats {
  const s = value as SessionStats;
  return (
    !!s &&
    typeof s.title === "string" &&
    [
      s.started,
      s.dealt,
      s.taken,
      s.critical,
      s.misses,
      s.spent,
      s.grapples,
      s.manual,
    ].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    Array.isArray(s.moves) &&
    s.moves.every(
      (m) => typeof m?.name === "string" && Number.isSafeInteger(m.count) && m.count > 0,
    )
  );
}

export function noteMove(next: Sheet, name: string, dealt = 0): Sheet {
  if (dealt > 0) {
    next = {
      ...next,
      turn: { ...next.turn, extraDamage: (next.turn.extraDamage ?? 0) + dealt },
    };
  }
  const stats = next.session;
  if (!stats) return next;
  const moves = stats.moves.filter((m) => m.name !== name);
  moves.push({ name, count: 1 + (stats.moves.find((m) => m.name === name)?.count ?? 0) });
  return {
    ...next,
    session: {
      ...stats,
      dealt: stats.dealt + Math.max(0, dealt),
      moves: moves.sort((a, b) => b.count - a.count),
    },
  };
}

export function trackAction(before: Sheet, next: Sheet): Sheet {
  const spent = Math.max(0, before.moxie - next.moxie);
  if (spent) {
    next = {
      ...next,
      turn: { ...next.turn, moxieSpent: (next.turn.moxieSpent ?? 0) + spent },
    };
  }
  if (!before.session || before.session.started !== next.session?.started) return next;
  const stats = { ...next.session };
  stats.spent += spent;
  stats.grapples += Math.max(0, next.grappleCount - before.grappleCount);
  for (const hit of next.swings) {
    const old = before.swings.find((r) => r.id === hit.id);
    stats.misses += Number(hit.call === "miss") - Number(old?.call === "miss");
    stats.critical +=
      Number(hit.critical && hit.call === "hit") -
      Number(!!old?.critical && old.call === "hit");
    if (hit.damage === "table") {
      if (!old?.damage) {
        stats.manual += Number(hit.tableTotal == null);
        stats.dealt += hit.tableTotal ?? 0;
      } else if (hit.tableSession === stats.started) {
        stats.manual += Number(hit.tableTotal == null) - Number(old.tableTotal == null);
        stats.dealt += (hit.tableTotal ?? 0) - (old.tableTotal ?? 0);
      }
    } else if (hit.damage && !old?.damage) stats.dealt += Math.max(0, hit.damage.total);
  }
  stats.misses = Math.max(0, stats.misses);
  stats.critical = Math.max(0, stats.critical);
  return { ...next, session: stats };
}
