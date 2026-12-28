import {
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X, type LucideIcon } from "lucide-react";
import { cx } from "../lib/cx";
import { usePresence } from "./usePresence";

export function Stack({
  children,
  gap = 12,
  style,
  className,
}: {
  children: ReactNode;
  gap?: number;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col", className)} style={{ gap, ...style }}>
      {children}
    </div>
  );
}

export function Row({
  children,
  gap = 8,
  wrap = false,
  align = "center",
  style,
  className,
}: {
  children: ReactNode;
  gap?: number;
  wrap?: boolean;
  align?: CSSProperties["alignItems"];
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <div
      className={cx("flex flex-row", wrap && "flex-wrap", className)}
      style={{ gap, alignItems: align, ...style }}
    >
      {children}
    </div>
  );
}

export function Grid({
  children,
  columns = 1,
  gap = 12,
}: {
  children: ReactNode;
  columns?: 1 | 3;
  gap?: number;
}) {
  return (
    <div
      className={cx("grid grid-cols-1", columns === 3 && "sm:grid-cols-3")}
      style={{ gap }}
    >
      {children}
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("overflow-hidden rounded-xl bg-surface/80", className)}>
      {children}
    </section>
  );
}

export function CardHeader({
  children,
  trailing,
  icon: Icon,
}: {
  children: ReactNode;
  trailing?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 pt-3 sm:px-4 sm:pt-4">
      <h2 className="flex min-w-0 items-center gap-2 font-sans text-base leading-snug font-semibold">
        {Icon ? <Icon className="size-4 shrink-0 text-gold-soft" aria-hidden /> : null}
        <span className="min-w-0">{children}</span>
      </h2>
      {trailing}
    </div>
  );
}

export function CardBody({ children }: { children: ReactNode }) {
  return <div className="p-3 sm:p-4">{children}</div>;
}

export function Text({
  children,
  tone = "primary",
  className,
}: {
  children: ReactNode;
  tone?: "primary" | "secondary" | "tertiary";
  className?: string;
}) {
  return (
    <p
      className={cx(
        "m-0",
        tone === "secondary" && "text-muted",
        tone === "tertiary" && "text-[0.85rem] text-faint",
        className,
      )}
    >
      {children}
    </p>
  );
}

export function Stat({
  value,
  label,
  icon: Icon,
  tone = "normal",
  onClick,
  ariaLabel,
  plain = false,
  className: extraClass,
}: {
  value: ReactNode;
  label: string;
  icon?: LucideIcon;
  tone?: "normal" | "bad" | "good";
  onClick?: () => void;
  ariaLabel?: string;
  /** Drop the tile chrome so a parent frame can own the border. */
  plain?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
        {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
        {label}
      </div>
      <div
        className={cx(
          "mt-0.5 truncate text-lg font-semibold tabular-nums",
          tone === "bad" && "text-crimson-soft",
          tone === "good" && "text-verdant",
          tone === "normal" && "text-ink",
        )}
      >
        {value}
      </div>
    </>
  );
  const className = cx(
    "min-w-0 px-3 py-2 text-left",
    !plain && "rounded-lg bg-well/70",
    onClick && !extraClass && "w-full cursor-pointer",
    onClick && extraClass && "cursor-pointer",
    !plain && onClick && "hover:bg-raised",
    extraClass,
  );
  if (!onClick) return <div className={className}>{body}</div>;
  return (
    <button type="button" className={className} aria-label={ariaLabel} onClick={onClick}>
      {body}
    </button>
  );
}

export function Pill({
  children,
  active = false,
}: {
  children: ReactNode;
  active?: boolean;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.8125rem] leading-snug",
        active ? "bg-verdant/10 text-verdant" : "bg-well/70 text-muted",
      )}
    >
      {children}
    </span>
  );
}

const BUTTON_VARIANTS = {
  primary:
    "border-transparent enabled:bg-gradient-to-b from-gold-soft to-gold text-void hover:to-gold-soft",
  secondary:
    "border-line bg-raised/85 text-ink enabled:hover:border-gold/50 enabled:hover:bg-raised",
  ghost:
    "border-transparent bg-transparent text-muted enabled:hover:bg-raised/50 enabled:hover:text-ink",
  danger: "border-crimson/70 bg-crimson/85 text-ink enabled:hover:bg-crimson",
} as const;

export function Button({
  variant = "secondary",
  icon: Icon,
  size = "md",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON_VARIANTS;
  icon?: LucideIcon;
  size?: "sm" | "md";
}) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex min-h-11 cursor-pointer select-none items-center justify-center gap-2 rounded-lg border font-semibold transition-colors",
        "disabled:cursor-not-allowed disabled:border-transparent disabled:bg-well/40 disabled:text-faint",
        size === "md" ? "px-3.5 text-[0.95rem]" : "px-2.5 text-sm",
        BUTTON_VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Callout({
  title,
  children,
  tone = "info",
  icon: Icon,
  className,
}: {
  title: string;
  children: ReactNode;
  tone?: "info" | "warning" | "success";
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex gap-3 rounded-xl px-3.5 py-3",
        tone === "warning" && "bg-crimson/20 text-crimson-soft",
        tone === "info" && "bg-well/50 text-ink",
        tone === "success" && "bg-verdant/10 text-verdant",
        className,
      )}
    >
      {Icon ? <Icon className="mt-0.5 size-5 shrink-0" aria-hidden /> : null}
      <div className="min-w-0">
        <div className="mb-0.5 font-semibold">{title}</div>
        <div className="text-[0.92rem] text-ink/90">{children}</div>
      </div>
    </div>
  );
}

export function Divider() {
  return <hr className="m-0 h-px border-0 bg-line" />;
}

export function Spacer() {
  return <div className="flex-1" />;
}

/** Collapsible segment for secondary controls that should stay on the page. */
export function Accordion({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-xl border border-line bg-well/50">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3.5 text-sm font-medium text-muted hover:text-ink group-open:text-ink">
        {Icon ? <Icon className="size-4 text-gold/80" aria-hidden /> : null}
        <span className="flex-1">{title}</span>
        <ChevronDown
          className="size-4 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="border-t border-line px-3.5 py-3">{children}</div>
    </details>
  );
}

/** Right-hand slide-out panel for long reference text. */
export function Drawer({
  open,
  onClose,
  title,
  icon: Icon,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const present = usePresence(open, sheet);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!present || !dialog) return;
    // A menu can swap directly to another drawer. Transfer the modal before
    // paint so the backdrops never stack and focus returns to the first opener.
    const previous = document.querySelector<HTMLDialogElement>(
      "dialog.drawer[open][data-closing]",
    );
    previous?.close();
    dialog.toggleAttribute("data-replacing", !!previous);
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      // React may have removed the portal before the browser can restore focus.
      if (
        document.activeElement === document.body &&
        trigger instanceof HTMLElement &&
        trigger.isConnected
      ) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [present]);

  if (!present) return null;

  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      data-closing={!open || undefined}
      className="drawer fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-clip overscroll-contain bg-transparent p-0 text-ink"
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        if (open) onClose();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (open && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet}
        inert={!open}
        className="drawer-sheet relative ml-auto flex h-full w-full max-w-md flex-col bg-surface shadow-2xl"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-2">
          {Icon ? <Icon className="size-5 shrink-0 text-gold-soft" aria-hidden /> : null}
          <h2 className="flex-1 font-sans text-lg leading-snug font-semibold">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            className="grid size-11 cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink"
            onClick={onClose}
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className="drawer-body min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

/** Shared styles for native inputs and selects. */
export const fieldClass =
  "min-h-11 w-full min-w-0 appearance-none rounded-lg border border-line bg-well px-3 py-2 text-base text-ink transition-colors placeholder:text-faint focus:border-gold/70";

export {
  Chip,
  Choice,
  Eyebrow,
  IconButton,
  Reserved,
  Segmented,
  ToggleButton,
  type ChipTone,
} from "./controls";
export { BackLink, ToolCard, TableDisplayLink } from "./chrome";
