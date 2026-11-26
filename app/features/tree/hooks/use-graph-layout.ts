import { useMemo } from "react";
import { layoutGraph } from "@/lib/domain/graph-layout";
import type { LayoutNode } from "@/lib/domain/graph-layout";
import { useTreeStore } from "@/lib/stores/tree";
import { resolveExpanded } from "../utility/expansion";

/** Layout for the currently expanded branches (explicit choices, else depth default). */
export function useGraphLayout(root: LayoutNode) {
  const expanded = useTreeStore((s) => s.expanded);
  return useMemo(() => layoutGraph(root, (id, depth) => resolveExpanded(expanded[id], depth)), [root, expanded]);
}
