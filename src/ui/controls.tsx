import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";
import { cx } from "../lib/cx";
import { onIntent } from "../lib/pages";

const CHIP =
  "inline-flex h-6 shrink-0 items-center rounded-md px-1.5 text-[0.8125rem] font-medium tabular-nums";

const CHIP_TONE = {
  plain: "bg-well/70 text-muted",
  spend: "bg-well/70 text-gold-soft",
  ready: "bg-verdant/10 text-verdant",
  spent: "bg-well/50 text-faint",
  on: "bg-verdant/15 text-verdant",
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
        "inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.06em] uppercase",
        tone === "faint" ? "text-faint" : "text-muted",
      )}
    >
      {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
      {children}
    </span>
  );
}

type SegmentedOption<T extends string> = {
  id: T;
  label: string;
  icon?: LucideIcon;
  notice?: string;
};

/**
 * Main navigation uses an underline. Within a mode, selection sits on a raised surface.
 * `icons` stacks the glyph over the word on a phone and beside it on a wider screen.
 */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  onPrepare,
  options,
  columns,
  icons = false,
}: {
  label: string;
  value: T;
  onChange: (id: T) => void;
  onPrepare?: (id: T) => void;
  options: readonly SegmentedOption<T>[];
  columns: 2 | 3 | 4 | 5 | 7;
  icons?: boolean;
}) {
  // Manual activation lets users explore lazy screens (including More) without
  // changing the route or opening a dialog until they press Enter or Space.
  const [focused, setFocused] = useState<T | null>(null);
  const tabStop = options.some((option) => option.id === focused) ? focused : value;
  return (
    <div
      role="tablist"
      aria-label={label}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const tabs = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:enabled'),
        );
        const index = tabs.findIndex((tab) => tab === event.target);
        if (index < 0) return;
        let next: number;
        switch (event.key) {
          case "ArrowLeft":
            next = (index + tabs.length - 1) % tabs.length;
            break;
          case "ArrowRight":
            next = (index + 1) % tabs.length;
            break;
          case "Home":
            next = 0;
            break;
          case "End":
            next = tabs.length - 1;
            break;
          default:
            return;
        }
        event.preventDefault();
        tabs[next]?.focus();
      }}
      className={cx(
        "relative isolate grid gap-1",
        icons ? "border-b border-line" : "rounded-xl bg-well p-1",
        columns === 2 && "grid-cols-2",
        columns === 3 && "grid-cols-3",
        columns === 5 && "grid-cols-5",
        columns === 4 && "grid-cols-4",
        columns === 7 && "grid-cols-7",
      )}
    >
      {/* One track moves between the grid cells while the tap targets stay put. */}
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute col-start-1 col-end-2 row-start-1 row-end-2 -z-10 transition-transform duration-200",
          icons ? "inset-x-0 bottom-0 h-0.5 bg-gold" : "inset-0 rounded-lg bg-raised",
        )}
        style={{
          transform: `translateX(calc(${options.findIndex((option) => option.id === value)} * (100% + 0.25rem)))`,
        }}
      />
      {options.map((option) => {
        const selected = option.id === value;
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-description={option.notice}
            title={option.notice}
            tabIndex={tabStop === option.id ? 0 : -1}
            {...onIntent(onPrepare && !selected ? () => onPrepare(option.id) : undefined)}
            onFocusCapture={() => setFocused(option.id)}
            className={cx(
              "cursor-pointer font-semibold transition-colors focus-visible:-outline-offset-2",
              icons
                ? "flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 text-[0.8125rem] leading-none sm:flex-row sm:gap-1.5 sm:text-sm"
                : "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm",
              selected
                ? icons
                  ? "text-gold-soft"
                  : "text-ink"
                : "text-muted hover:bg-surface/60 hover:text-ink",
            )}
            onClick={() => onChange(option.id)}
          >
            {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
            <span className="relative min-w-0 leading-tight">
              {option.label}
              {option.notice && (
                <span
                  aria-hidden
                  className="absolute -right-2 -top-0.5 size-1.5 rounded-full bg-gold-soft"
                />
              )}
            </span>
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
            ? "border-transparent bg-raised text-ink"
            : "border-transparent text-ink hover:bg-raised/60"
          : selected
            ? "border-gold/70 bg-raised text-ink"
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
        "min-h-11 cursor-pointer rounded-lg border font-medium transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-40",
        pressed
          ? "border-verdant/60 bg-verdant/10 text-verdant"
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
