import { ArrowRight, History } from "lucide-react";
import { kpHref } from "@/lib/stores/tabs";

export function ResumeCard({ subjectId, kpId, path }: { subjectId: string; kpId: string; path: string[] }) {
  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-primary/20 bg-accent px-4 py-3.5">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <History className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-accent-foreground">Pick up where you left off</p>
        <p className="truncate text-sm font-medium">{path.join(" / ")}</p>
      </div>
      <a
        href={kpHref(subjectId, kpId, "notes")}
        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Resume
        <ArrowRight className="size-4" aria-hidden />
      </a>
    </div>
  );
}
