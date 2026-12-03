import { useCallback, useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileText,
  Layers,
  Link2,
  MoreHorizontal,
  Network,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { buildTree, countDescendants } from "@/lib/domain/tree";
import type { KeyPoint, KeyPointNode } from "@/lib/domain/types";
import type { KpSection } from "@/lib/stores/tabs";
import { cn } from "@/lib/utils";
import { NodeMenu } from "./NodeMenu";

type Props = {
  subjectTitle: string;
  keyPoints: readonly KeyPoint[];
  onOpenKp: (kpId: string, section: KpSection) => void;
  onAddChild: (parentId: string | null) => void;
  onGenerate: (parentId: string | null) => void;
  onEditKp: (kpId: string) => void;
  onMoveKp: (kpId: string) => void;
  onDeleteKp: (kpId: string) => void;
  onCompressKp?: (kpId: string) => void;
};

function collectBranchIds(nodes: readonly KeyPointNode[]): string[] {
  const ids: string[] = [];
  for (const n of nodes) {
    if (n.children.length > 0) ids.push(n.id, ...collectBranchIds(n.children));
  }
  return ids;
}

function filterTree(nodes: readonly KeyPointNode[], query: string): KeyPointNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...nodes];
  const walk = (list: readonly KeyPointNode[]): KeyPointNode[] => {
    const out: KeyPointNode[] = [];
    for (const node of list) {
      const children = walk(node.children);
      const selfMatches =
        node.title.toLowerCase().includes(q) ||
        node.description.toLowerCase().includes(q) ||
        node.covers.some((c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q));
      if (selfMatches || children.length > 0) {
        out.push({ ...node, children });
      }
    }
    return out;
  };
  return walk(nodes);
}

type NodeRowProps = {
  node: KeyPointNode;
  depth: number;
  expandedIds: ReadonlySet<string>;
  forceExpand: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
  onMenu: (id: string, x: number, y: number) => void;
};

function OutlineNode({ node, depth, expandedIds, forceExpand, onToggle, onOpen, onMenu }: NodeRowProps) {
  const hasChildren = node.children.length > 0;
  const expanded = hasChildren && (forceExpand || expandedIds.has(node.id));
  const descendants = useMemo(() => (hasChildren ? countDescendants(node) : 0), [hasChildren, node]);

  return (
    <li className="flex flex-col gap-1.5">
      <div className="group flex items-start gap-2 rounded-xl border bg-card px-3 py-2.5 transition-colors hover:border-foreground/30">
        {hasChildren ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${expanded ? "Collapse" : "Expand"} ${node.title}`}
            onClick={() => onToggle(node.id)}
            className="mt-0.5 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
          </button>
        ) : (
          <span className="w-5 shrink-0" aria-hidden />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpen(node.id)}
              className="text-left text-sm font-medium leading-snug hover:underline"
            >
              {node.title}
            </button>
            {node.priority !== "standard" && (
              <span
                className={cn(
                  "rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                  node.priority === "core"
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "bg-muted/50 text-muted-foreground",
                )}
              >
                {node.priority}
              </span>
            )}
          </div>

          {node.description && (
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{node.description}</p>
          )}

          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            {hasChildren && (
              <span className="inline-flex items-center gap-1">
                <Network className="size-3" aria-hidden />
                {descendants} inside
              </span>
            )}
            {node.covers.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Layers className="size-3" aria-hidden />
                {node.covers.length} {node.covers.length === 1 ? "cover" : "covers"}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3" aria-hidden />
              {node.noteCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <BookOpen className="size-3" aria-hidden />
              {node.sourceCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Link2 className="size-3" aria-hidden />
              {node.linkCount}
            </span>
          </div>

          {node.covers.length > 0 && (
            <details className="mt-2 rounded-lg border bg-muted/20 px-2.5 py-1.5">
              <summary className="cursor-pointer select-none text-[11px] font-medium text-muted-foreground hover:text-foreground">
                Covers ({node.covers.length})
              </summary>
              <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
                {node.covers.map((c) => (
                  <li key={c.id} className="rounded border bg-background px-2 py-1">
                    <p className="text-xs font-medium leading-snug">{c.title}</p>
                    {c.description && <p className="mt-0.5 text-[11px] text-muted-foreground">{c.description}</p>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <button
          type="button"
          aria-label={`Options for ${node.title}`}
          aria-haspopup="menu"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onMenu(node.id, r.left, r.bottom + 4);
          }}
          className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
      </div>

      {expanded && (
        <ul className="ml-4 flex flex-col gap-1.5 border-l pl-3">
          {node.children.map((child) => (
            <OutlineNode
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              forceExpand={forceExpand}
              onToggle={onToggle}
              onOpen={onOpen}
              onMenu={onMenu}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Hierarchical, searchable document/outline view of all key points in a subject. */
export function KeyPointOutline({
  subjectTitle,
  keyPoints,
  onOpenKp,
  onAddChild,
  onGenerate,
  onEditKp,
  onMoveKp,
  onDeleteKp,
  onCompressKp,
}: Props) {
  const roots = useMemo(() => buildTree(keyPoints), [keyPoints]);
  const [query, setQuery] = useState("");
  const visibleRoots = useMemo(() => filterTree(roots, query), [roots, query]);
  const branchIds = useMemo(() => collectBranchIds(roots), [roots]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(roots.map((r) => r.id)));
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const toggle = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allExpanded = branchIds.length > 0 && branchIds.every((id) => expandedIds.has(id));
  const toggleAll = () => setExpandedIds(allExpanded ? new Set() : new Set(branchIds));

  if (keyPoints.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-muted/20 p-8 text-center">
        <h2 className="text-base font-semibold">Start {subjectTitle}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          Draft a syllabus from the web, or add key points yourself.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => onGenerate(null)}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/90"
          >
            <Sparkles className="size-4" aria-hidden />
            Generate outline
          </button>
          <button
            type="button"
            onClick={() => onAddChild(null)}
            className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm hover:bg-accent"
          >
            <Plus className="size-4" aria-hidden />
            Add key point
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter key points or covers…"
            className="h-9 w-full rounded-md border bg-background pl-8 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {branchIds.length > 0 && !query.trim() && (
          <button
            type="button"
            onClick={toggleAll}
            className="h-9 rounded-md border bg-background px-3 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {allExpanded ? "Collapse all" : "Expand all"}
          </button>
        )}
        <button
          type="button"
          onClick={() => onAddChild(null)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium hover:bg-accent"
        >
          <Plus className="size-3.5" aria-hidden />
          Add top-level
        </button>
        <button
          type="button"
          onClick={() => onGenerate(null)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium hover:bg-accent"
        >
          <Sparkles className="size-3.5" aria-hidden />
          Expand top-level
        </button>
      </div>

      {visibleRoots.length === 0 ? (
        <p className="rounded-xl border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
          No key points match "{query}".
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visibleRoots.map((node) => (
            <OutlineNode
              key={node.id}
              node={node}
              depth={0}
              expandedIds={expandedIds}
              forceExpand={query.trim().length > 0}
              onToggle={toggle}
              onOpen={(id) => onOpenKp(id, "notes")}
              onMenu={(id, x, y) => setMenu({ id, x, y })}
            />
          ))}
        </ul>
      )}

      {menu && (
        <NodeMenu
          x={menu.x}
          y={menu.y}
          isRoot={false}
          hasChildren={keyPoints.some((k) => k.parentId === menu.id)}
          onSelect={(section) => onOpenKp(menu.id, section)}
          onAdd={() => onAddChild(menu.id)}
          onGenerate={() => onGenerate(menu.id)}
          onCompress={onCompressKp ? () => onCompressKp(menu.id) : undefined}
          onEdit={() => onEditKp(menu.id)}
          onMove={() => onMoveKp(menu.id)}
          onDelete={() => onDeleteKp(menu.id)}
          onClose={closeMenu}
        />
      )}
    </div>
  );
}
