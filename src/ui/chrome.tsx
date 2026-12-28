import type { ReactNode } from "react";
import { ArrowLeft, ChevronRight, Monitor } from "lucide-react";
import { Link } from "react-router-dom";
import { onIntent } from "../lib/pages";
import { Stack, Text } from "./index";

/** Home-screen card for one play aid. The whole card is the link. */
export function ToolCard({
  to,
  onPrepare,
  title,
  summary,
  meta,
}: {
  to: string;
  onPrepare?: () => void;
  title: string;
  summary: string;
  meta?: string;
}) {
  return (
    <Link
      to={to}
      {...onIntent(onPrepare)}
      className="group flex items-center gap-4 rounded-xl border border-line bg-surface/85 p-4 text-ink no-underline transition-colors hover:border-gold/60 hover:no-underline"
    >
      <Stack gap={4} className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Text tone="secondary">{summary}</Text>
        {meta ? <Text tone="tertiary">{meta}</Text> : null}
      </Stack>
      <ChevronRight
        className="size-5 shrink-0 text-faint transition-colors group-hover:text-gold"
        aria-hidden
      />
    </Link>
  );
}

/** Quiet way back to the tool list. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 w-fit items-center gap-1.5 text-sm text-faint no-underline hover:text-gold-soft"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

export function TableDisplayLink({
  toolId,
  onPrepare,
}: {
  toolId: string;
  onPrepare: () => void;
}) {
  return (
    <Link
      to={`/tools/${toolId}/display`}
      {...onIntent(onPrepare)}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-raised/85 px-3.5 text-[0.95rem] font-semibold text-ink no-underline hover:bg-raised hover:no-underline lg:border-transparent lg:bg-transparent lg:px-2 lg:text-sm lg:font-medium lg:text-muted lg:hover:text-gold-soft"
    >
      <Monitor className="size-4 shrink-0" aria-hidden />
      Table display
    </Link>
  );
}
