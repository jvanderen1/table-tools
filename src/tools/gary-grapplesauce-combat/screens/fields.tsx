import { type ReactNode, type SelectHTMLAttributes } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { cx } from "../../../lib/cx";
import { Eyebrow, fieldClass } from "../../../ui";

export function FieldLabel({
  icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return <Eyebrow icon={icon}>{children}</Eyebrow>;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cx(fieldClass, "pr-9", className)} {...props} />
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-faint"
        aria-hidden
      />
    </div>
  );
}
