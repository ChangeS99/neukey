import { useMemo, useState } from "react";
import { BookOpen, ChevronRight, GraduationCap, Layers, Sparkles } from "lucide-react";
import type { LayoutNode } from "@/lib/domain/graph-layout";
import { layoutGraph, NODE_H, NODE_W } from "@/lib/domain/graph-layout";
import { buildTree } from "@/lib/domain/tree";
import type { KeyPoint, KeyPointNode } from "@/lib/domain/types";
import { ZoomViewport } from "@/features/tree/components/ZoomViewport";
import { connectorPath, useGraphAnimation } from "@/features/tree/hooks/use-graph-animation";
import { resolveExpanded, SUBJECT_ROOT_ID } from "@/features/tree/utility/expansion";
import { cn } from "@/lib/utils";
import { formatInterval } from "../../utility/interval";
import type { KpReviewMetrics } from "../../utility/review-metrics";

type BoxData = {
  id: string;
  title: string;
  subtitle: string;
  isRoot: boolean;
  hasChildren: boolean;
  metrics: KpReviewMetrics;
};

function toLayout(node: KeyPointNode): LayoutNode {
  return { id: node.id, children: node.children.map(toLayout) };
}

function subtitleFor(m: KpReviewMetrics, now: Date): string {
  if (m.scheduled === 0) return m.newCount > 0 ? "No scheduled cards" : "No cards";
  if (m.dueNow > 0) return "Due now";
  if (m.nextDueAt) return `Next in ${formatInterval(m.nextDueAt, now.getTime())}`;
  return "Scheduled";
}

/** Builds the layout tree, per-box data and parent lookup for the review graph. */
function buildGraphModel(
  subjectTitle: string,
  keyPoints: readonly KeyPoint[],
  metrics: Readonly<Record<string, KpReviewMetrics>>,
  now: Date,
) {
  const roots = buildTree(keyPoints);
  const layoutRoot: LayoutNode = { id: SUBJECT_ROOT_ID, children: roots.map(toLayout) };
  const boxes: Record<string, BoxData> = {};
  const parentOf: Record<string, string | null> = { [SUBJECT_ROOT_ID]: null };
  const empty: KpReviewMetrics = { dueNow: 0, scheduled: 0, newCount: 0, nextDueAt: null };

  const visit = (node: KeyPointNode, parentId: string) => {
    parentOf[node.id] = parentId;
    const m = metrics[node.id] ?? empty;
    boxes[node.id] = {
      id: node.id,
      title: node.title,
      subtitle: subtitleFor(m, now),
      isRoot: false,
      hasChildren: node.children.length > 0,
      metrics: m,
    };
    node.children.forEach((c) => visit(c, node.id));
  };
  roots.forEach((r) => visit(r, SUBJECT_ROOT_ID));

  boxes[SUBJECT_ROOT_ID] = {
    id: SUBJECT_ROOT_ID,
    title: subjectTitle,
    subtitle: `${keyPoints.length} key point${keyPoints.length === 1 ? "" : "s"}`,
    isRoot: true,
    hasChildren: roots.length > 0,
    metrics: metrics[SUBJECT_ROOT_ID] ?? empty,
  };
  return { layoutRoot, boxes, parentOf };
}

function Stat({
  icon: Icon,
  value,
  label,
  tone,
}: {
  icon: typeof Layers;
  value: number;
  label: string;
  tone?: "due" | "new";
}) {
  return (
    <span
      className={cn(
        "flex items-center gap-0.5",
        value > 0 && tone === "due" && "font-medium text-primary",
        value > 0 && tone === "new" && "font-medium text-foreground",
        (!tone || value === 0) && "text-muted-foreground",
      )}
      title={`${value} ${label}`}
    >
      <Icon className="size-3" aria-hidden />
      <span aria-hidden>{value}</span>
      <span className="sr-only">{`${value} ${label}`}</span>
    </span>
  );
}

function ReviewKpBox({
  boxRef,
  data,
  x,
  y,
  opacity,
  expanded,
  selected,
  onSelect,
  onToggle,
}: {
  boxRef: (id: string, el: HTMLElement | null) => void;
  data: BoxData;
  x: number;
  y: number;
  opacity: number;
  expanded: boolean;
  selected: boolean;
  onSelect: () => void;
  onToggle: () => void;
}) {
  const m = data.metrics;
  const empty = m.scheduled === 0 && m.newCount === 0;
  const ariaLabel = data.isRoot
    ? `${data.title}, ${data.subtitle}`
    : `${data.title}, ${m.dueNow} due now, ${m.newCount} new, ${m.scheduled} scheduled`;

  return (
    <div
      ref={(el) => boxRef(data.id, el)}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={ariaLabel}
      title={data.title}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      style={{ transform: `translate(${x}px, ${y}px)`, opacity, width: NODE_W, height: NODE_H }}
      className={cn(
        "graph-box absolute left-0 top-0 flex cursor-pointer select-none flex-col justify-between rounded-xl border bg-card px-3 py-2 text-sm outline-none transition-colors",
        "hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring/50",
        data.isRoot && "border-primary/30 bg-primary/5",
        expanded && data.hasChildren && "border-foreground/30",
        empty && "border-dashed bg-muted/20",
        selected && "ring-2 ring-ring/50",
      )}
    >
      <div className="flex items-center gap-1">
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 font-medium",
            data.isRoot && "text-base font-semibold",
            empty && "text-muted-foreground",
          )}
        >
          {data.isRoot && <BookOpen className="size-4 shrink-0 text-primary" aria-hidden />}
          <span className="truncate">{data.title}</span>
        </span>
        {data.hasChildren && (
          <button
            type="button"
            aria-label={`${expanded ? "Collapse" : "Expand"} ${data.title}`}
            aria-expanded={expanded}
            title={expanded ? "Collapse nested key points" : "Expand nested key points"}
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            onKeyDown={(e) => e.stopPropagation()}
            className="graph-box -mr-1 rounded-md p-0.5 text-muted-foreground hover:bg-muted"
          >
            <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} aria-hidden />
          </button>
        )}
      </div>
      <p className="truncate text-xs text-muted-foreground">{data.subtitle}</p>
      <div className="flex items-center gap-2 text-[11px]">
        <Stat icon={GraduationCap} value={m.dueNow} label="due now" tone="due" />
        <Stat icon={Sparkles} value={m.newCount} label="new cards" tone="new" />
        <Stat icon={Layers} value={m.scheduled} label="scheduled cards" />
      </div>
    </div>
  );
}

type Props = {
  subjectTitle: string;
  keyPoints: readonly KeyPoint[];
  metrics: Readonly<Record<string, KpReviewMetrics>>;
  now: Date;
  selectedId: string;
  onSelect: (id: string) => void;
};

/**
 * Read-only version of the subject graph for the review schedule. Boxes show
 * each key point's workload (and nested totals); selecting one filters the
 * detail pane, and the chevron expands or collapses nested key points.
 */
export function ReviewGraph({ subjectTitle, keyPoints, metrics, now, selectedId, onSelect }: Props) {
  const model = useMemo(
    () => buildGraphModel(subjectTitle, keyPoints, metrics, now),
    [subjectTitle, keyPoints, metrics, now],
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const layout = useMemo(
    () => layoutGraph(model.layoutRoot, (id, depth) => resolveExpanded(expanded[id], depth)),
    [model, expanded],
  );
  const { positions, registerBox, registerPath } = useGraphAnimation(layout.positions, model.parentOf);

  const depthOf = (id: string) => {
    let d = 0;
    for (let p = model.parentOf[id]; p; p = model.parentOf[p]) d++;
    return d;
  };

  const ids = Object.keys(positions).filter((id) => model.boxes[id]);

  return (
    <ZoomViewport
      width={layout.width}
      height={layout.height}
      frameClassName="h-[440px] lg:h-[520px]"
      fitOnInit
      helpText="Click a box to select a key point. Use the chevron to expand nested key points. Drag to pan, Ctrl + scroll or the buttons to zoom."
    >
      <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1} aria-hidden>
        {ids.map((id) => {
          const parent = model.parentOf[id];
          const a = parent ? positions[parent] : undefined;
          const b = positions[id];
          if (!a) return null;
          return (
            <path
              key={id}
              ref={(el) => registerPath(id, el)}
              d={connectorPath(a, b)}
              fill="none"
              stroke="currentColor"
              className="text-border"
              strokeWidth={1.5}
              opacity={Math.min(a.opacity, b.opacity)}
            />
          );
        })}
      </svg>
      {ids.map((id) => {
        const p = positions[id];
        const data = model.boxes[id];
        const depth = depthOf(id);
        const isExpanded = data.hasChildren && resolveExpanded(expanded[id], depth);
        return (
          <ReviewKpBox
            key={id}
            boxRef={registerBox}
            data={data}
            x={p.x}
            y={p.y}
            opacity={p.opacity}
            expanded={isExpanded}
            selected={selectedId === id}
            onSelect={() => onSelect(id)}
            onToggle={() => setExpanded((s) => ({ ...s, [id]: !isExpanded }))}
          />
        );
      })}
    </ZoomViewport>
  );
}
