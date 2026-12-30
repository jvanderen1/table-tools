import { Monitor } from "lucide-react";
import { Link } from "react-router-dom";
import { onIntent } from "../lib/pages";

export function TableDisplayLink({ onPrepare }: { onPrepare: () => void }) {
  return (
    <Link
      to="/display"
      {...onIntent(onPrepare)}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-raised/85 px-3.5 text-[0.95rem] font-semibold text-ink no-underline hover:bg-raised hover:no-underline lg:border-transparent lg:bg-transparent lg:px-2 lg:text-sm lg:font-medium lg:text-muted lg:hover:text-gold-soft"
    >
      <Monitor className="size-4 shrink-0" aria-hidden />
      Table display
    </Link>
  );
}
