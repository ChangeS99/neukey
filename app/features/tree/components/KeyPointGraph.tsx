import { toast } from "sonner";
import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { LayoutNode } from "@/lib/domain/graph-layout";
import { buildTree, countDescendants } from "@/lib/domain/tree";
import type { KeyPoint, KeyPointNode } from "@/lib/domain/types";
import { useTreeStore } from "@/lib/stores/tree";
import type { KpSection } from "@/lib/stores/tabs";
import { useGraphLayout } from "../hooks/use-graph-layout";
import { connectorPath, useGraphAnimation } from "../hooks/use-graph-animation";
import { resolveExpanded, SUBJECT_ROOT_ID } from "../utility/expansion";
import { KeyPointDetailsDialog } from "./dialog/KeyPointDetailsDialog";
import { KeyPointBox } from "./KeyPointBox";
import type { BoxData } from "./KeyPointBox";
import { NodeMenu } from "./NodeMenu";
import { ZoomViewport } from "./ZoomViewport";

type Props = {
  subjectTitle: string;
  keyPoints: readonly KeyPoint[];
  onOpenKp: (kpId: string, section: KpSection) => void;
  /** Start adding a key point; `parentId` is null for the subject root. */
  onAddChild: (parentId: string | null) => void;
  /** Ask the LLM to draft key points under `parentId` (null for the subject root). */
  onGenerate: (parentId: string | null) => void;
  onEditKp: (kpId: string) => void;
  onMoveKp: (kpId: string) => void;
  onDeleteKp: (kpId: string) => void;
  onCompressKp?: (kpId: string) => void;
  /** Floating UI drawn over the canvas, such as the empty-state card or the add panel. */
  overlay?: ReactNode;
};

function toLayout(node: KeyPointNode): LayoutNode {
  return { id: node.id, children: node.children.map(toLayout) };
}

/** Builds the layout tree, per-box data and parent lookup for a subject. */
function buildGraphModel(subjectTitle: string, keyPoints: readonly KeyPoint[]) {
  const roots = buildTree(keyPoints);
  const layoutRoot: LayoutNode = { id: SUBJECT_ROOT_ID, children: roots.map(toLayout) };

  const boxes: Record<string, BoxData> = {};
  const parentOf: Record<string, string | null> = { [SUBJECT_ROOT_ID]: null };
  const totals = { noteCount: 0, sourceCount: 0, linkCount: 0 };

  const visit = (node: KeyPointNode, parentId: string) => {
    parentOf[node.id] = parentId;
    boxes[node.id] = {
      id: node.id,
      title: node.title,
      description: node.description,
      childCount: countDescendants(node),
      noteCount: node.noteCount,
      sourceCount: node.sourceCount,
      linkCount: node.linkCount,
      isRoot: false,
      hasChildren: node.children.length > 0,
    };
    totals.noteCount += node.noteCount;
    totals.sourceCount += node.sourceCount;
    totals.linkCount += node.linkCount;
    node.children.forEach((c) => visit(c, node.id));
  };
  roots.forEach((r) => visit(r, SUBJECT_ROOT_ID));

  boxes[SUBJECT_ROOT_ID] = {
    id: SUBJECT_ROOT_ID,
    title: subjectTitle,
    description: `${keyPoints.length} key points`,
    childCount: keyPoints.length,
    ...totals,
    isRoot: true,
    hasChildren: roots.length > 0,
  };
  return { layoutRoot, boxes, parentOf };
}

/**
 * The subject as a zoomable graph: the subject box on the left, key points
 * expanding out to the right with connectors. Clicking a box opens or closes
 * its children; the ⋯ menu opens a key point's notes, sources or links.
 */
export function KeyPointGraph({
  subjectTitle,
  keyPoints,
  onOpenKp,
  onAddChild,
  onGenerate,
  onEditKp,
  onMoveKp,
  onDeleteKp,
  onCompressKp,
  overlay,
}: Props) {
  const model = useMemo(() => buildGraphModel(subjectTitle, keyPoints), [subjectTitle, keyPoints]);
  const layout = useGraphLayout(model.layoutRoot);
  const { positions, registerBox, registerPath } = useGraphAnimation(layout.positions, model.parentOf);

  const expandedMap = useTreeStore((s) => s.expanded);
  const setExpanded = useTreeStore((s) => s.setExpanded);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const inspectedBox = inspectId ? model.boxes[inspectId] : undefined;

  const depthOf = (id: string) => {
    let d = 0;
    for (let p = model.parentOf[id]; p; p = model.parentOf[p]) d++;
    return d;
  };

  const ids = Object.keys(positions).filter((id) => model.boxes[id]);

  return (
    <>
      <ZoomViewport width={layout.width} height={layout.height} overlay={overlay}>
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
          const expanded = data.hasChildren && resolveExpanded(expandedMap[id], depth);
          return (
            <KeyPointBox
              key={id}
              boxRef={registerBox}
              data={data}
              x={p.x}
              y={p.y}
              opacity={p.opacity}
              expanded={expanded}
              onToggle={() => setExpanded(id, !expanded)}
              onLeaf={() => toast(`"${model.boxes[id].title}" is the last key point on this branch`, { id: "leaf-kp" })}
              onInspect={() => setInspectId(id)}
              onMenu={(x, y) => setMenu({ id, x, y })}
            />
          );
        })}
      </ZoomViewport>
      {menu && (
        <NodeMenu
          x={menu.x}
          y={menu.y}
          isRoot={menu.id === SUBJECT_ROOT_ID}
          hasChildren={model.boxes[menu.id]?.hasChildren}
          onSelect={(section) => onOpenKp(menu.id, section)}
          onAdd={() => onAddChild(menu.id === SUBJECT_ROOT_ID ? null : menu.id)}
          onGenerate={() => onGenerate(menu.id === SUBJECT_ROOT_ID ? null : menu.id)}
          generateLabel={menu.id === SUBJECT_ROOT_ID && keyPoints.length === 0 ? "Generate outline" : undefined}
          onCompress={onCompressKp ? () => onCompressKp(menu.id) : undefined}
          onEdit={() => onEditKp(menu.id)}
          onMove={() => onMoveKp(menu.id)}
          onDelete={() => onDeleteKp(menu.id)}
          onClose={closeMenu}
        />
      )}
      {inspectedBox && (
        <KeyPointDetailsDialog
          box={inspectedBox}
          keyPoints={keyPoints}
          open
          onClose={() => setInspectId(null)}
          onCompress={onCompressKp ? () => onCompressKp(inspectedBox.id) : undefined}
        />
      )}
    </>
  );
}
