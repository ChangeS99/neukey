import { useMemo, useState } from "react";
import { ArrowUpRight, BookOpen, ChevronDown, ChevronRight, FileText, Layers, Link2, Minimize2, Network } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { errorMessage, keyPointsApi, type KpCoverItem } from "@/lib/api";
import { buildTree } from "@/lib/domain/tree";
import type { KeyPoint, KeyPointNode } from "@/lib/domain/types";
import { SUBJECT_ROOT_ID } from "../../utility/expansion";
import { treeKeys } from "../../utility/tree-keys";
import type { BoxData } from "../KeyPointBox";

type KeyPointDetailsDialogProps = {
  box: BoxData;
  keyPoints: readonly KeyPoint[];
  open: boolean;
  onClose: () => void;
  onCompress?: () => void;
};

function findNode(nodes: readonly KeyPointNode[], id: string): KeyPointNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return undefined;
}

function collectBranchIds(nodes: readonly KeyPointNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    if (node.children.length > 0) {
      ids.push(node.id, ...collectBranchIds(node.children));
    }
  }
  return ids;
}

type NestedKeyPointListProps = {
  nodes: readonly KeyPointNode[];
  expandedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
};

function NestedKeyPointList({ nodes, expandedIds, onToggle }: NestedKeyPointListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {nodes.map((node) => {
        const hasChildren = node.children.length > 0;
        const expanded = hasChildren && expandedIds.has(node.id);
        return (
          <li key={node.id} className="flex flex-col gap-1.5">
            <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2">
              {hasChildren ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={`${expanded ? "Collapse" : "Expand"} ${node.title}`}
                  onClick={() => onToggle(node.id)}
                  className="mt-0.5 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {expanded ? (
                    <ChevronDown className="size-3.5" aria-hidden />
                  ) : (
                    <ChevronRight className="size-3.5" aria-hidden />
                  )}
                </button>
              ) : (
                <span className="w-4.5 shrink-0" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium leading-snug">{node.title}</p>
                  {hasChildren && (
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {node.children.length}
                    </span>
                  )}
                </div>
                {node.description && (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{node.description}</p>
                )}
              </div>
            </div>
            {expanded && (
              <div className="ml-3 border-l pl-3">
                <NestedKeyPointList nodes={node.children} expandedIds={expandedIds} onToggle={onToggle} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Displays the full title, description, covers, counts, and nested key points of a graph box. */
export function KeyPointDetailsDialog({ box, keyPoints, open, onClose, onCompress }: KeyPointDetailsDialogProps) {
  const qc = useQueryClient();
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const currentKp = useMemo(() => (box.isRoot ? undefined : keyPoints.find((k) => k.id === box.id)), [box.id, box.isRoot, keyPoints]);

  const promoteCover = async (cover: KpCoverItem) => {
    if (!currentKp || promotingId) return;
    setPromotingId(cover.id);
    try {
      await keyPointsApi.create(currentKp.subjectId, {
        parentId: currentKp.id,
        title: cover.title,
        description: cover.description,
      });
      await keyPointsApi.update(currentKp.id, {
        covers: currentKp.covers.filter((c) => c.id !== cover.id),
      });
      await qc.invalidateQueries({ queryKey: treeKeys.bySubject(currentKp.subjectId) });
      toast.success(`Promoted "${cover.title}" to a key point`);
    } catch (err) {
      toast.error(await errorMessage(err, "Couldn't promote cover item"));
    } finally {
      setPromotingId(null);
    }
  };
  const nestedChildren = useMemo(() => {
    const roots = buildTree(keyPoints);
    if (box.id === SUBJECT_ROOT_ID) return roots;
    return findNode(roots, box.id)?.children ?? [];
  }, [box.id, keyPoints]);

  const branchIds = useMemo(() => collectBranchIds(nestedChildren), [nestedChildren]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const toggle = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allExpanded = branchIds.length > 0 && branchIds.every((id) => expandedIds.has(id));
  const toggleAll = () => {
    setExpandedIds(allExpanded ? new Set() : new Set(branchIds));
  };

  return (
    <Modal open={open} onClose={onClose} title={box.title} className="sm:max-w-xl">
      <div className="flex flex-col gap-4">
        {!box.isRoot && (
          <div className="flex flex-col gap-2">
            {currentKp && currentKp.priority !== "standard" && (
              <span className="w-fit rounded-full border bg-muted/50 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {currentKp.priority} priority
              </span>
            )}
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
              {box.description || "No description."}
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          {box.hasChildren && (
            <span className="flex items-center gap-1.5">
              <Network className="size-3.5" aria-hidden />
              {box.childCount} {box.childCount === 1 ? "key point" : "key points"} inside
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <FileText className="size-3.5" aria-hidden />
            {box.noteCount} {box.noteCount === 1 ? "note" : "notes"}
          </span>
          <span className="flex items-center gap-1.5">
            <BookOpen className="size-3.5" aria-hidden />
            {box.sourceCount} {box.sourceCount === 1 ? "source" : "sources"}
          </span>
          <span className="flex items-center gap-1.5">
            <Link2 className="size-3.5" aria-hidden />
            {box.linkCount} {box.linkCount === 1 ? "link" : "links"}
          </span>
        </div>

        {currentKp && currentKp.covers.length > 0 && (
          <div className="flex flex-col gap-2 border-t pt-3">
            <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Layers className="size-3.5" aria-hidden />
              Covers ({currentKp.covers.length})
            </h3>
            <ul className="flex flex-col gap-1.5">
              {currentKp.covers.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug">{c.title}</p>
                    {c.description && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{c.description}</p>}
                  </div>
                  <button
                    type="button"
                    title="Promote to nested key point"
                    aria-label={`Promote ${c.title} to key point`}
                    disabled={promotingId === c.id}
                    onClick={() => void promoteCover(c)}
                    className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                  >
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {nestedChildren.length > 0 && (
          <div className="flex flex-col gap-2 border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {box.isRoot ? "Key points" : "Nested key points"} ({box.childCount})
              </h3>
              <div className="flex items-center gap-2">
                {!box.isRoot && onCompress && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onClose();
                      onCompress();
                    }}
                  >
                    <Minimize2 className="size-3.5" aria-hidden />
                    Compress to cover
                  </Button>
                )}
                {branchIds.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    {allExpanded ? "Collapse all" : "Expand all"}
                  </button>
                )}
              </div>
            </div>
            <NestedKeyPointList nodes={nestedChildren} expandedIds={expandedIds} onToggle={toggle} />
          </div>
        )}
      </div>
    </Modal>
  );
}
