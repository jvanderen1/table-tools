import { useState, type ReactNode } from "react";
import { Drawer } from "../../../ui";
import { BookOpen, ChevronDown, ExternalLink, Info } from "lucide-react";
import { cx } from "../../../lib/cx";
import { GLOSSARY } from "../rules/glossary";

export function Tip({
  id,
  children,
  fill = false,
  icon = true,
}: {
  id: keyof typeof GLOSSARY;
  children: ReactNode;
  /** Stretch to the parent's width and truncate the label (grid cells). */
  fill?: boolean;
  /** Show the ⓘ marker; drop it where the whole tile is obviously tappable. */
  icon?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const entry = GLOSSARY[id];
  if (!entry) return <>{children}</>;

  return (
    <>
      <button
        type="button"
        className={cx(
          "group/tip inline-flex cursor-pointer items-center gap-1.5 rounded border-0 bg-transparent p-0 text-left text-[inherit]",
          fill ? "h-full w-full min-w-0 justify-between" : "min-h-11",
          children === null && "size-11 shrink-0 justify-center hover:bg-raised",
        )}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${entry.label} — show rules`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {children === null ? null : (
          <span className={cx(fill && "min-w-0 truncate")}>{children}</span>
        )}
        {icon ? (
          <Info
            className={cx(
              "size-3.5 shrink-0 transition-colors",
              open ? "text-gold" : "text-faint group-hover/tip:text-gold",
            )}
            aria-hidden
          />
        ) : null}
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={entry.label}
        icon={BookOpen}
      >
        <p className="mb-4 leading-relaxed">{entry.summary}</p>
        <SourceLine source={entry.source} href={entry.href} />
      </Drawer>
    </>
  );
}

export function Explain({
  label,
  text,
  size = "sm",
  iconOnly = false,
}: {
  label: string;
  text: string;
  size?: "sm" | "md";
  /** Icon only, for a control that already shows the name. */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={cx(
          "inline-flex min-h-11 min-w-11 max-w-full shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg font-medium text-muted hover:bg-raised hover:text-ink",
          !iconOnly && "bg-well/60 px-2",
          size === "md" ? "text-sm" : "text-[0.82rem]",
        )}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${label} — show rules`}
        onClick={() => setOpen((value) => !value)}
      >
        {iconOnly ? null : <span className="truncate">{label}</span>}
        <Info
          className={cx(
            iconOnly ? "size-4" : "size-3.5",
            "shrink-0",
            open && "text-gold",
          )}
          aria-hidden
        />
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title={label} icon={BookOpen}>
        <p className="leading-relaxed whitespace-pre-line">{text}</p>
      </Drawer>
    </>
  );
}

export function RuleChips({ bits }: { bits: { label: string; text: string }[] }) {
  if (bits.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {bits.map((bit) => (
        <Explain key={bit.label} label={bit.label} text={bit.text} />
      ))}
    </div>
  );
}

export function SourceLine({ source, href }: { source?: string; href?: string }) {
  if (!source) return null;
  if (!href) return <div className="text-xs text-faint">{source}</div>;
  return (
    <a
      className="inline-flex min-h-11 w-fit items-center gap-1 text-sm text-gold-soft"
      href={href}
      target="_blank"
      rel="noreferrer"
    >
      <BookOpen className="size-3.5" aria-hidden />
      {source}
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

export function GlossaryItem({
  label,
  summary,
  source,
  href,
}: {
  label: string;
  summary: string;
  source?: string;
  href?: string;
}) {
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.92rem] font-medium hover:text-gold-soft">
        <span className="flex-1">{label}</span>
        <ChevronDown
          className="size-4 text-faint transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="flex flex-col gap-2 pb-2.5">
        <p className="m-0 text-[0.9rem] leading-snug text-ink/90">{summary}</p>
        <SourceLine source={source} href={href} />
      </div>
    </details>
  );
}

export function GlossaryList({ kind = "feature" }: { kind?: "feature" | "condition" }) {
  const entries = Object.values(GLOSSARY).filter((e) => e.kind === kind);
  return (
    <div className="flex flex-col divide-y divide-line">
      {entries.map((entry) => (
        <GlossaryItem
          key={entry.id}
          label={entry.label}
          summary={entry.summary}
          source={entry.source}
          href={entry.href}
        />
      ))}
    </div>
  );
}
