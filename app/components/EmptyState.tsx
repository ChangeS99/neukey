import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Props = {
  icon: LucideIcon;
  headline: string;
  /** One line, shown under the headline. */
  body: string;
  /** Usually a button that starts the first item. */
  action?: ReactNode;
};

/** Placeholder for a list with nothing in it yet. */
export function EmptyState({ icon: Icon, headline, body, action }: Props) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="text-sm font-medium">{headline}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
