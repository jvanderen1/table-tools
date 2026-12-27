import type { ButtonHTMLAttributes, ReactNode } from "react";
import { type LucideIcon } from "lucide-react";
import { cx } from "../lib/cx";

/**
 * Shared class strings. Reach for a component first.
 * These exist so a one-off field still matches the library.
 */
export const fieldClass =
  "w-full appearance-none rounded-lg border border-line bg-well px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-faint focus:border-gold/70";

const CHIP =
  "inline-flex h-6 shrink-0 items-center rounded-full border px-1.5 text-[0.8125rem] font-semibold tracking-wide tabular-nums";

const CHIP_TONE = {
  plain: "border-line bg-well/80 text-muted",
  spend: "border-gold/40 bg-gold/10 text-gold-soft",
  ready: "border-verdant/40 bg-verdant/10 text-verdant",
  spent: "border-line bg-well/50 text-faint",
  on: "border-verdant/50 bg-verdant/15 text-verdant",
} as const;

export type ChipTone = keyof typeof CHIP_TONE;

/** Dense count or cost. Status words that can wrap use Pill. */
export function Chip({
  children,
  tone = "plain",
}: {
  children: ReactNode;
  tone?: ChipTone;
}) {
  return <span className={cx(CHIP, CHIP_TONE[tone])}>{children}</span>;
}

/** Small caps label above a control or a status group. */
export function Eyebrow({
  icon: Icon,
  children,
  tone = "muted",
}: {
  icon?: LucideIcon;
  children: ReactNode;
  tone?: "muted" | "faint";
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 text-[0.72rem] font-semibold tracking-[0.12em] uppercase",
        tone === "faint" ? "text-faint" : "text-muted",
      )}
    >
      {Icon ? <Icon className="size-3.5 text-gold/80" aria-hidden /> : null}
      {children}
    </span>
  );
}

type SegmentedOption<T extends string> = {
  id: T;
  label: string;
  icon?: LucideIcon;
};

/**
 * One choice of a small set. The selected tab keeps a gold underline.
 * `icons` stacks the glyph over the word on a phone and beside it on a wider screen.
 */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  columns,
  icons = false,
}: {
  label: string;
  value: T;
  onChange: (id: T) => void;
  options: readonly SegmentedOption<T>[];
  columns: 2 | 3 | 4 | 5 | 7;
  icons?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx(
        "grid gap-1 rounded-xl border border-line bg-well/80 p-1",
        columns === 2 && "grid-cols-2",
        columns === 3 && "grid-cols-3",
        columns === 5 && "grid-cols-5",
        columns === 4 && "grid-cols-4",
        columns === 7 && "grid-cols-7",
      )}
    >
      {options.map((option) => {
        const selected = option.id === value;
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cx(
              "cursor-pointer rounded-lg font-semibold transition-colors",
              icons
                ? "flex min-h-12 flex-col items-center justify-center gap-0.5 text-[0.82rem] sm:flex-row sm:gap-1.5 sm:text-sm"
                : "inline-flex min-h-11 items-center justify-center gap-1.5 text-sm",
              selected
                ? "bg-surface text-gold-soft shadow-[inset_0_-2px_0_0_var(--color-gold)]"
                : "text-muted hover:bg-surface/60 hover:text-ink",
            )}
            onClick={() => onChange(option.id)}
          >
            {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** A tappable row. `quiet` is for a row inside a scrolling list. */
export function Choice({
  selected = false,
  quiet = false,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  quiet?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(
        "flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-left text-sm transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-40",
        quiet
          ? selected
            ? "border-transparent bg-gold/10 text-gold-soft"
            : "border-transparent text-ink hover:bg-raised/60"
          : selected
            ? "border-gold/70 bg-gold/10 text-gold-soft"
            : "border-line bg-well/50 text-ink hover:border-gold/40 hover:bg-raised/60",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** On/off control. Pass layout classes; the selected colors stay here. */
export function ToggleButton({
  pressed,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { pressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cx(
        "cursor-pointer rounded-lg border font-medium transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-40",
        pressed
          ? "border-gold/70 bg-gold/15 text-gold-soft"
          : "border-line bg-well/70 text-ink hover:border-gold/50",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** Square 44px control for a single icon. */
export function IconButton({
  label,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cx(
        "grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-line bg-well/70 text-ink hover:border-gold/50",
        "disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/**
 * A line that is always the same height. Fill it when there is news.
 * Empty and filled states must not move the controls around them.
 */
export function Reserved({
  children,
  active = false,
  className,
  live = false,
  busy = false,
}: {
  children: ReactNode;
  active?: boolean;
  className?: string;
  live?: boolean;
  busy?: boolean;
}) {
  return (
    <div
      className={cx(
        "flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm leading-snug",
        active
          ? "border-gold/30 bg-gold/[0.06] text-gold-soft"
          : "border-dashed border-line text-muted",
        className,
      )}
      aria-live={live ? "polite" : undefined}
      aria-busy={busy || undefined}
    >
      {children}
    </div>
  );
}
