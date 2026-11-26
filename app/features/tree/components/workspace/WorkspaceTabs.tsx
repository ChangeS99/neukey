import { Network, X } from "lucide-react";
import { navigate } from "vike/client/router";
import { kpHref, useTabsStore } from "@/lib/stores/tabs";
import { cn } from "@/lib/utils";

type Props = { subjectId: string; subjectTitle: string; activeKpId?: string; titleOf: (kpId: string) => string };

/** Top tab bar: the subject graph first, then one closable tab per opened key point. Each tab is a real link. */
export function WorkspaceTabs({ subjectId, subjectTitle, activeKpId, titleOf }: Props) {
  const tabs = useTabsStore((s) => s.tabs);
  const closeTab = useTabsStore((s) => s.closeTab);

  const tab = "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm";
  const on = "border-foreground font-medium";
  const off = "border-transparent text-muted-foreground hover:text-foreground";

  return (
    <nav aria-label="Open tabs" className="flex flex-wrap gap-0.5 border-b">
      <a
        href={`/subjects/${subjectId}`}
        aria-current={!activeKpId ? "page" : undefined}
        className={cn(tab, !activeKpId ? on : off)}
      >
        <Network className="size-4" aria-hidden />
        {subjectTitle}
      </a>
      {tabs.map(({ kpId, section }) => {
        const active = activeKpId === kpId;
        return (
          <div key={kpId} className={cn(tab, "py-0 pr-1", active ? on : off)}>
            <a href={kpHref(subjectId, kpId, section)} aria-current={active ? "page" : undefined} className="py-2">
              {titleOf(kpId)}
            </a>
            <button
              type="button"
              aria-label={`Close ${titleOf(kpId)}`}
              onClick={() => {
                closeTab(kpId);
                if (active) void navigate(`/subjects/${subjectId}`);
              }}
              className="rounded p-0.5 hover:bg-muted"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        );
      })}
    </nav>
  );
}
