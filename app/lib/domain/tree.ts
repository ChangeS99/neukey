import type { KeyPoint, KeyPointNode } from "./types";

export type FlatRow = {
  node: KeyPointNode;
  depth: number;
  parentId: string | null;
  hasChildren: boolean;
  isExpanded: boolean;
};

export type ExpandedPredicate = (node: KeyPointNode, depth: number) => boolean;

function compareNodes(a: KeyPointNode, b: KeyPointNode) {
  return a.position - b.position || a.title.localeCompare(b.title);
}

/**
 * Builds a forest from a flat adjacency list (the shape of the SQL table).
 * Siblings are ordered by `position`, then title. A key point whose parent is
 * missing from the list is treated as a root so it never silently disappears.
 * Key points that form a cycle have no root path and are left out.
 */
export function buildTree(keyPoints: readonly KeyPoint[]): KeyPointNode[] {
  const nodes = new Map<string, KeyPointNode>();
  for (const kp of keyPoints) nodes.set(kp.id, { ...kp, children: [] });

  const roots: KeyPointNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    (parent && parent !== node ? parent.children : roots).push(node);
  }

  roots.sort(compareNodes);
  for (const node of nodes.values()) node.children.sort(compareNodes);
  return roots;
}

/**
 * Flattens the forest into the rows that are currently visible, in display
 * order. `maxDepth` (0-based) hides everything deeper and is the hook for
 * semantic zoom: a node at `maxDepth` still reports `hasChildren` but is never
 * expanded.
 */
export function flattenVisible(
  roots: readonly KeyPointNode[],
  isExpanded: ExpandedPredicate,
  maxDepth = Number.POSITIVE_INFINITY,
): FlatRow[] {
  const rows: FlatRow[] = [];

  const walk = (nodes: readonly KeyPointNode[], depth: number, parentId: string | null) => {
    for (const node of nodes) {
      const hasChildren = node.children.length > 0;
      const expanded = hasChildren && depth < maxDepth && isExpanded(node, depth);
      rows.push({ node, depth, parentId, hasChildren, isExpanded: expanded });
      if (expanded) walk(node.children, depth + 1, node.id);
    }
  };

  walk(roots, 0, null);
  return rows;
}

/** Ids from the root down to (and excluding) the key point itself. */
export function getAncestorIds(keyPoints: readonly KeyPoint[], id: string): string[] {
  const byId = new Map(keyPoints.map((kp) => [kp.id, kp]));
  const ancestors: string[] = [];
  const seen = new Set<string>([id]);

  let parentId = byId.get(id)?.parentId ?? null;
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    ancestors.unshift(parentId);
    parentId = byId.get(parentId)?.parentId ?? null;
  }
  return ancestors;
}

/** Ids of every key point that has at least one child. */
export function getBranchIds(keyPoints: readonly KeyPoint[]): string[] {
  const ids = new Set(keyPoints.map((kp) => kp.id));
  const branches = new Set<string>();
  for (const kp of keyPoints) {
    if (kp.parentId && kp.parentId !== kp.id && ids.has(kp.parentId)) branches.add(kp.parentId);
  }
  return [...branches];
}

export function countDescendants(node: KeyPointNode): number {
  let count = 0;
  for (const child of node.children) count += 1 + countDescendants(child);
  return count;
}

/** Ids of every key point below `id` in the flat list, not including `id` itself. */
export function getDescendantIds(keyPoints: readonly KeyPoint[], id: string): string[] {
  const seen = new Set<string>([id]);
  const stack = [id];
  while (stack.length) {
    const parentId = stack.pop() as string;
    for (const kp of keyPoints) {
      if (kp.parentId === parentId && !seen.has(kp.id)) {
        seen.add(kp.id);
        stack.push(kp.id);
      }
    }
  }
  seen.delete(id);
  return [...seen];
}
