import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { TeachingMessage, TeachingStage } from "@/lib/api";
import { stageLabel } from "./BloomLadder";
import { outlineLabel } from "../utility/outline";

type Entry = { id: string; label: string; level: TeachingStage; replied: boolean };

/** Entries from one level, in the order the tutor asked them. */
type Group = { level: TeachingStage; entries: Entry[] };

type Props = {
  messages: TeachingMessage[];
  /** Called after the view has scrolled to a question, so a sheet can close. */
  onNavigate?: () => void;
};

/**
 * A table of contents for a session: one entry per tutor question, grouped by level. The entry nearest the top of the
 * conversation is highlighted as the learner scrolls. Only the list scrolls.
 */
export function ConversationOutline({ messages, onNavigate }: Props) {
  const entries = useMemo<Entry[]>(
    () =>
      messages.flatMap((m, i) =>
        m.role === "assistant"
          ? [{ id: m.id, label: outlineLabel(m.text), level: m.level, replied: messages[i + 1]?.role === "user" }]
          : [],
      ),
    [messages],
  );

  const groups = useMemo(
    () =>
      entries.reduce<Group[]>((acc, e) => {
        const last = acc[acc.length - 1];
        if (last && last.level === e.level) last.entries.push(e);
        else acc.push({ level: e.level, entries: [e] });
        return acc;
      }, []),
    [entries],
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const idKey = entries.map((e) => e.id).join("\n");

  // Highlights the earliest tutor question still in the upper part of the conversation as the learner scrolls.
  useEffect(() => {
    const ids = idKey ? idKey.split("\n") : [];
    const targets = new Map<Element, string>();
    for (const id of ids) {
      const el = document.getElementById(`msg-${id}`);
      if (el) targets.set(el, id);
    }
    if (targets.size === 0) return;

    const root = [...targets.keys()][0].closest<HTMLElement>("[data-message-log]");
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (records) => {
        for (const r of records) {
          const id = targets.get(r.target);
          if (!id) continue;
          if (r.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        // Ids are in conversation order, so the first visible one is the topmost.
        const top = ids.find((id) => visible.has(id));
        if (top) setActiveId(top);
      },
      { root, rootMargin: "0px 0px -60% 0px" },
    );
    for (const el of targets.keys()) observer.observe(el);
    return () => observer.disconnect();
  }, [idKey]);

  const jump = (id: string) => {
    setActiveId(id);
    document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    onNavigate?.();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Outline</h3>
        <span className="text-xs text-muted-foreground">{entries.length}</span>
      </div>

      {entries.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">The outline fills in as the tutor asks questions.</p>
      ) : (
        <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {groups.map((g, gi) => (
            <div key={`${gi}-${g.level}`} className="flex flex-col gap-1">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{stageLabel(g.level)}</p>
              {g.entries.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => jump(e.id)}
                  aria-current={activeId === e.id ? "location" : undefined}
                  className={cn(
                    "flex items-start gap-2 border-l-2 py-1 pl-3 text-left text-xs hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    activeId === e.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground",
                  )}
                >
                  <span className="min-w-0 flex-1 line-clamp-2">{e.label}</span>
                  {e.replied && (
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden title="Answered" />
                  )}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
