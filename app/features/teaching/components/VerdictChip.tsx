import { cn } from "@/lib/utils";
import type { Verdict } from "@/lib/api";

const STYLES: Record<Verdict, { label: string; className: string }> = {
  solid: { label: "Solid", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  shaky: { label: "Shaky", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  missing: { label: "Missing", className: "bg-red-500/15 text-red-700 dark:text-red-400" },
};

/** A small chip for Review's verdict on a level. Null means the level was not judged. */
export function VerdictChip({ verdict }: { verdict: Verdict | null }) {
  if (verdict === null) {
    return (
      <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        Not reviewed
      </span>
    );
  }
  const style = STYLES[verdict];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
        style.className,
      )}
    >
      {style.label}
    </span>
  );
}
