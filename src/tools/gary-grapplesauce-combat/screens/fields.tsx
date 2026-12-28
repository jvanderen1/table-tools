import { type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";

import { Eyebrow } from "../../../ui";

export function FieldLabel({
  icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return <Eyebrow icon={icon}>{children}</Eyebrow>;
}
