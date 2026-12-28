import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X, type LucideIcon } from "lucide-react";
import { cx } from "../lib/cx";
import { fieldClass } from "./index";
import { usePresence } from "./usePresence";

type Option = {
  id: string;
  label: string;
  detail?: string;
  icon?: LucideIcon;
  keywords?: string;
};
type Props = {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (id: string) => void;
  className?: string;
  /** Free entry is allowed for nicknames and items outside the SRD. */
  placeholder?: string;
};

export function Picker({
  label,
  value,
  options,
  onChange,
  className,
  placeholder,
}: Props) {
  const trigger = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const present = usePresence(open, menu);
  const id = useId();
  const searchable = !!placeholder || options.length > 7;
  const selected = options.find((o) => o.id === value);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = query
    ? options.filter((o) => {
        const text = [o.label, o.detail, o.keywords].join(" ").toLowerCase();
        return terms.every((t) => text.includes(t));
      })
    : options;
  const index = Math.min(active, matches.length - 1);
  const Icon = selected?.icon;
  function show() {
    setQuery(placeholder && !selected ? value : "");
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.id === value),
      ),
    );
    setOpen(true);
  }
  function pick(item: Option) {
    onChange(item.id);
    setOpen(false);
  }
  useLayoutEffect(() => {
    const box = dialog.current,
      anchor = trigger.current,
      panel = menu.current;
    if (!present || !box || !anchor || !panel) return;
    const opener = button.current;
    const viewport = window.visualViewport;
    function position() {
      if (!anchor || !panel) return;
      const rect = anchor.getBoundingClientRect();
      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      const wide = window.innerWidth >= 640;
      const width = wide
        ? Math.min(window.innerWidth - 24, Math.max(rect.width, 310))
        : window.innerWidth;
      const left = wide
        ? Math.max(12, Math.min(window.innerWidth - width - 12, rect.left))
        : 0;
      const above = rect.top - top - 16;
      const below = top + height - rect.bottom - 16;
      const flip = below < 320 && above > below;
      const room = wide ? Math.max(130, flip ? above : below) : height * 0.85;
      Object.assign(panel.style, {
        width: width + "px",
        left: left + "px",
        maxHeight: Math.min(460, room) + "px",
        top: wide && !flip ? rect.bottom + 5 + "px" : "auto",
        bottom: wide
          ? flip
            ? window.innerHeight - rect.top + 5 + "px"
            : "auto"
          : Math.max(0, window.innerHeight - height - top) + "px",
      });
    }
    position();
    box.showModal();
    panel
      .querySelector<HTMLElement>("[data-picker-focus]")
      ?.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    viewport?.addEventListener("resize", position);
    return () => {
      window.removeEventListener("resize", position);
      viewport?.removeEventListener("resize", position);
      box.close();
      if (document.activeElement === document.body)
        opener?.focus({ preventScroll: true });
    };
  }, [present]);
  useLayoutEffect(() => {
    if (open)
      document.getElementById(id + "-" + index)?.scrollIntoView?.({ block: "nearest" });
  }, [id, index, open, query]);
  function keys(event: KeyboardEvent) {
    let next = index;
    switch (event.key) {
      case "ArrowDown":
        next++;
        break;
      case "ArrowUp":
        next--;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = matches.length - 1;
        break;
      case "Enter":
        if (matches[index]) pick(matches[index]);
        break;
      case " ":
        if (searchable) return;
        if (matches[index]) pick(matches[index]);
        break;
      default:
        return;
    }
    event.preventDefault();
    setActive(Math.max(0, Math.min(matches.length - 1, next)));
  }
  const listFocus = {
    "aria-activedescendant": index >= 0 ? id + "-" + index : undefined,
    "data-picker-focus": true,
    onKeyDown: keys,
  };
  return (
    <div className="relative min-w-0 flex-1" ref={trigger}>
      {placeholder && (
        <input
          aria-label={label}
          className={cx(fieldClass, "pr-12")}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              show();
            }
          }}
        />
      )}
      <button
        type="button"
        ref={button}
        onClick={show}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          placeholder ? "Browse " + label : label + ", " + (selected?.label ?? value)
        }
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            show();
          }
        }}
        className={cx(
          placeholder
            ? "absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-gold-soft"
            : cx(
                fieldClass,
                "flex cursor-pointer items-center gap-2 text-left hover:border-gold/60",
                className,
              ),
        )}
      >
        {!placeholder && (
          <>
            {Icon && <Icon className="size-4 shrink-0 text-gold-soft" aria-hidden />}
            <span className="min-w-0 flex-1 truncate">{selected?.label ?? value}</span>
          </>
        )}
        <ChevronDown className="size-4 shrink-0" aria-hidden />
      </button>
      {present &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label={label}
            data-closing={!open || undefined}
            className="picker fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-clip bg-transparent p-0 text-ink"
            onCancel={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              ref={menu}
              inert={!open}
              className="picker-body fixed flex flex-col overflow-clip rounded-t-2xl border border-line bg-surface p-1.5 pb-[max(6px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-xl"
            >
              <div className="flex min-h-11 shrink-0 items-center gap-1 pl-2">
                {searchable ? (
                  <>
                    <Search className="size-4 shrink-0 text-muted" aria-hidden />
                    <input
                      className="h-11 min-w-0 flex-1 rounded-md bg-transparent px-2"
                      aria-label={"Search " + label}
                      type="search"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded="true"
                      aria-controls={id}
                      {...listFocus}
                      value={query}
                      placeholder={"Search " + label.toLowerCase()}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setActive(0);
                      }}
                    />
                  </>
                ) : (
                  <span className="flex-1 text-sm font-semibold text-gold-soft">
                    {label}
                  </span>
                )}
                <button
                  type="button"
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised"
                  aria-label="Close choices"
                  onClick={() => setOpen(false)}
                >
                  <X className="size-4" />
                </button>
              </div>
              <div
                id={id}
                role="listbox"
                aria-label={label}
                className="min-h-0 overflow-y-auto overscroll-contain rounded-lg border-t border-line"
                {...(!searchable ? { ...listFocus, tabIndex: 0 } : {})}
              >
                {matches.map((o, i) => {
                  const Glyph = o.icon;
                  return (
                    <div
                      role="option"
                      key={o.id}
                      id={id + "-" + i}
                      aria-selected={o.id === value}
                      className={cx(
                        "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-raised",
                        i === index && "bg-raised",
                        o.id === value && "text-gold-soft",
                      )}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pick(o)}
                    >
                      {Glyph && (
                        <Glyph aria-hidden className="size-5 shrink-0 text-gold-soft" />
                      )}
                      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        <span className="font-semibold">{o.label}</span>
                        {o.detail && <div className="text-xs text-muted">{o.detail}</div>}
                      </div>
                      {value === o.id && (
                        <Check className="size-4 shrink-0" aria-hidden />
                      )}
                    </div>
                  );
                })}
              </div>
              {!matches.length && (
                <p className="p-4 text-sm text-muted">
                  No matches. Try a shorter search.
                </p>
              )}
            </div>
          </dialog>,
          document.body,
        )}
    </div>
  );
}
