export const NODE_W = 192;
export const NODE_H = 96;
export const PITCH_X = 240;
export const GAP_Y = 12;

export type LayoutNode = { id: string; children: readonly LayoutNode[] };

export type Point = { x: number; y: number };

export type GraphLayout = {
  positions: Record<string, Point>;
  /** Visible child id -> parent id, one entry per connector. */
  edges: { from: string; to: string }[];
  width: number;
  height: number;
};

/**
 * Tidy left-to-right tree layout. Each depth is a column; an expanded node is
 * vertically centred on the span of its visible children. Collapsed nodes
 * take one row.
 */
export function layoutGraph(root: LayoutNode, isExpanded: (id: string, depth: number) => boolean): GraphLayout {
  const positions: Record<string, Point> = {};
  const edges: GraphLayout["edges"] = [];

  const place = (node: LayoutNode, depth: number, top: number): number => {
    if (node.children.length > 0 && isExpanded(node.id, depth)) {
      let y = top;
      for (const child of node.children) {
        y += place(child, depth + 1, y) + GAP_Y;
        edges.push({ from: node.id, to: child.id });
      }
      const span = y - GAP_Y - top;
      positions[node.id] = { x: depth * PITCH_X, y: top + (span - NODE_H) / 2 };
      return Math.max(span, NODE_H);
    }
    positions[node.id] = { x: depth * PITCH_X, y: top };
    return NODE_H;
  };

  place(root, 0, 0);

  let width = 0;
  let height = 0;
  for (const p of Object.values(positions)) {
    width = Math.max(width, p.x + NODE_W);
    height = Math.max(height, p.y + NODE_H);
  }
  return { positions, edges, width, height };
}
