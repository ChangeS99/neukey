import { BookOpen, FileText, Link2, Maximize2, MoreHorizontal, Network } from "lucide-react";
import { NODE_H, NODE_W } from "@/lib/domain/graph-layout";
import { useUiStore } from "@/lib/stores/ui";
import { useViewportStore } from "@/lib/stores/viewport";
import { cn } from "@/lib/utils";

export type BoxData = {
  id: string;
  title: string;
  description: string;
  childCount: number;
  noteCount: number;
  sourceCount: number;
  linkCount: number;
  isRoot: boolean;
  hasChildren: boolean;
};

type Props = {
  boxRef: (id: string, el: HTMLElement | null) => void;
  data: BoxData;
  x: number;
  y: number;
  opacity: number;
  expanded: boolean;
  onToggle: () => void;
  /** Leaf boxes have nothing to expand; the graph tells the user it's the last one. */
  onLeaf: () => void;
  onInspect: () => void;
  onMenu: (x: number, y: number) => void;
};

function Stat({ icon: Icon, value, label }: { icon: typeof FileText; value: number; label: string }) {
  return (
    <span className="flex items-center gap-0.5" title={`${value} ${label}`}>
      <Icon className="size-3" aria-hidden />
      <span aria-hidden>{value}</span>
      <span className="sr-only">{`${value} ${label}`}</span>
    </span>
  );
}

/** One key point (or the subject itself) drawn as a graph box. */
export function KeyPointBox({ boxRef, data, x, y, opacity, expanded, onToggle, onLeaf, onInspect, onMenu }: Props) {
  const selected = useUiStore((s) => s.selectedNodeId === data.id);
  const selectNode = useUiStore((s) => s.selectNode);
  const compact = useViewportStore((s) => s.compact);

  const activate = () => {
    selectNode(data.id);
    if (data.hasChildren) onToggle();
    else if (!data.isRoot) onLeaf();
  };

  return (
    <div
      ref={(el) => boxRef(data.id, el)}
      role="button"
      tabIndex={0}
      aria-expanded={data.hasChildren ? expanded : undefined}
      aria-label={data.title}
      onClick={activate}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        } else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          onMenu(r.left, r.bottom);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        selectNode(data.id);
        onMenu(e.clientX, e.clientY);
      }}
      style={{ transform: `translate(${x}px, ${y}px)`, opacity, width: NODE_W, height: NODE_H }}
      className={cn(
        "graph-box absolute left-0 top-0 flex cursor-pointer select-none flex-col justify-between rounded-xl border bg-card px-3 py-2 text-sm outline-none transition-colors",
        "hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring/50",
        data.isRoot && "border-primary/30 bg-primary/5",
        expanded && data.hasChildren && "border-foreground/30",
        selected && "ring-2 ring-ring/40",
        compact && "justify-center",
      )}
    >
      <div className="flex items-center gap-1">
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 font-medium",
            (compact || data.isRoot) && "text-base",
            data.isRoot && "font-semibold",
          )}
        >
          {data.isRoot && <BookOpen className="size-4 shrink-0 text-primary" aria-hidden />}
          <span className="truncate">{data.title}</span>
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label={`Details for ${data.title}`}
            title="View details"
            onClick={(e) => {
              e.stopPropagation();
              selectNode(data.id);
              onInspect();
            }}
            className="graph-box rounded-md p-0.5 text-muted-foreground hover:bg-muted"
          >
            <Maximize2 className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Options for ${data.title}`}
            aria-haspopup="menu"
            onClick={(e) => {
              e.stopPropagation();
              selectNode(data.id);
              const r = e.currentTarget.getBoundingClientRect();
              onMenu(r.left, r.bottom + 4);
            }}
            className="graph-box rounded-md p-0.5 text-muted-foreground hover:bg-muted"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      {!compact && (
        <>
          <p className="truncate text-xs text-muted-foreground">{data.description}</p>
          <div className="flex gap-2 text-[11px] text-muted-foreground">
            {data.hasChildren && <Stat icon={Network} value={data.childCount} label="key points inside" />}
            <Stat icon={FileText} value={data.noteCount} label="notes" />
            <Stat icon={BookOpen} value={data.sourceCount} label="sources" />
            <Stat icon={Link2} value={data.linkCount} label="links" />
          </div>
        </>
      )}
    </div>
  );
}
