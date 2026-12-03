import { useState } from "react";
import { BookOpen, FileText, GraduationCap, Info, Layers, Link2, Pencil, type LucideIcon } from "lucide-react";
import type { KeyPoint } from "@/lib/domain/types";
import { SUBJECT_ROOT_ID } from "@/features/tree/utility/expansion";
import { kpHref } from "@/lib/stores/tabs";
import type { KpSection } from "@/lib/stores/tabs";
import { cn, shortDate } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TeachingPanel } from "@/features/teaching/components/TeachingPanel";
import { NotesPanel } from "@/features/notes/components/NotesPanel";
import { FlashcardsPanel } from "@/features/flashcards/components/FlashcardsPanel";
import { SourcesPanel } from "@/features/attachments/components/SourcesPanel";
import { LinksPanel } from "@/features/attachments/components/LinksPanel";
import { EditKeyPointDialog } from "@/features/tree/components/dialog/EditKeyPointDialog";

type Ancestor = { id: string; title: string };

/** Count shown as a badge on a tab; omitted for tabs without a count. */
const SECTIONS: { id: KpSection; label: string; icon: LucideIcon; count?: (kp: KeyPoint) => number }[] = [
  { id: "notes", label: "Notes", icon: FileText, count: (kp) => kp.noteCount },
  { id: "flashcards", label: "Flashcards", icon: Layers },
  { id: "sources", label: "Sources", icon: BookOpen, count: (kp) => kp.sourceCount },
  { id: "links", label: "Links", icon: Link2, count: (kp) => kp.linkCount },
  { id: "teach", label: "Teach", icon: GraduationCap },
];

type Props = {
  subjectId: string;
  keyPoint: KeyPoint;
  /** Ancestors from the top down, not including this key point. */
  ancestors: Ancestor[];
  descendantCount: number;
  section: KpSection;
};

/** Full view of one key point, shown in its own tab. */
export function KpDetailsView({ subjectId, keyPoint, ancestors, descendantCount, section }: Props) {
  const active = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0];
  const [editing, setEditing] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const isSubject = keyPoint.id === SUBJECT_ROOT_ID;
  const meta = `${descendantCount} ${descendantCount === 1 ? "key point" : "key points"} inside · Created ${shortDate(keyPoint.createdAt)}`;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex min-w-0 flex-col gap-1">
        {ancestors.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 overflow-hidden text-xs text-muted-foreground">
            {ancestors.map((a) => (
              <span key={a.id} className="inline-flex min-w-0 shrink items-center gap-1">
                <a href={kpHref(subjectId, a.id, "notes")} className="truncate hover:text-foreground hover:underline">
                  {a.title}
                </a>
                <span aria-hidden className="shrink-0">›</span>
              </span>
            ))}
            <span className="min-w-0 shrink-0 truncate text-foreground/70 md:shrink" aria-current="page">
              {keyPoint.title}
            </span>
          </nav>
        )}
        <div className="flex min-w-0 items-start gap-2">
          <h2 className="min-w-0 truncate text-xl font-semibold md:whitespace-normal md:break-words">
            {keyPoint.title}
          </h2>
          {!isSubject && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              aria-label="Edit key point"
              className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          )}
          {keyPoint.description && (
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-label="Key point details"
              className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
            >
              <Info className="size-4" aria-hidden />
            </button>
          )}
        </div>
        {keyPoint.description && (
          <p className="hidden text-sm text-muted-foreground md:block">{keyPoint.description}</p>
        )}
        {keyPoint.covers?.length > 0 && (
          <details className="mt-1 rounded-lg border bg-muted/20 px-3 py-2 text-sm">
            <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground">
              What this covers ({keyPoint.covers.length})
            </summary>
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {keyPoint.covers.map((c) => (
                <li key={c.id} className="rounded border bg-background px-2.5 py-1.5">
                  <p className="text-xs font-medium leading-snug">{c.title}</p>
                  {c.description && <p className="mt-0.5 text-[11px] text-muted-foreground">{c.description}</p>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </header>

      {keyPoint.description && (
        <Sheet open={infoOpen} onOpenChange={setInfoOpen}>
          <SheetContent side="bottom">
            <SheetTitle>{keyPoint.title}</SheetTitle>
            <SheetDescription asChild>
              <div className="flex flex-col gap-2">
                <p className="text-sm text-foreground">{keyPoint.description}</p>
                <p className="text-xs text-muted-foreground">{meta}</p>
              </div>
            </SheetDescription>
          </SheetContent>
        </Sheet>
      )}

      {editing && (
        <EditKeyPointDialog
          subjectId={subjectId}
          keyPoint={keyPoint}
          open={editing}
          onClose={() => setEditing(false)}
        />
      )}

      <div className="flex min-w-0 items-end justify-between gap-3 border-b">
        <div role="tablist" className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
          {SECTIONS.map((s) => {
            const selected = s.id === active.id;
            const count = s.count?.(keyPoint);
            const Icon = s.icon;
            return (
              <a
                key={s.id}
                href={kpHref(subjectId, keyPoint.id, s.id)}
                role="tab"
                aria-selected={selected}
                // On narrow screens the tab row scrolls; keep the open tab in view.
                ref={selected ? (el) => el?.scrollIntoView({ block: "nearest", inline: "nearest" }) : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  selected
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {s.label}
                {count !== undefined && (
                  <span className="rounded-full bg-muted px-1.5 text-[11px] leading-4 tabular-nums text-muted-foreground">
                    {count}
                  </span>
                )}
              </a>
            );
          })}
        </div>
        <p className="hidden shrink-0 pb-2 text-xs text-muted-foreground md:block">{meta}</p>
      </div>

      <div role="tabpanel">
        {isSubject ? (
          <p className="text-sm text-muted-foreground">
            {`Subject-level ${active.label.toLowerCase()} aren't available yet. Open a key point to use them.`}
          </p>
        ) : active.id === "notes" ? (
          <NotesPanel kpId={keyPoint.id} />
        ) : active.id === "flashcards" ? (
          <FlashcardsPanel subjectId={subjectId} kpId={keyPoint.id} />
        ) : active.id === "teach" ? (
          <TeachingPanel subjectId={subjectId} kpId={keyPoint.id} />
        ) : active.id === "sources" ? (
          <SourcesPanel kpId={keyPoint.id} />
        ) : (
          <LinksPanel kpId={keyPoint.id} />
        )}
      </div>
    </div>
  );
}
