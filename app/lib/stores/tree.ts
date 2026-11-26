import { create } from "zustand";

/**
 * Expansion state for the outliner. Only explicit user choices are stored; a
 * node with no entry falls back to the default for its depth (see
 * features/tree/utility/expansion.ts). That keeps server and client renders
 * identical without seeding the store in an effect.
 */
type TreeState = {
  expanded: Record<string, boolean>;
  setExpanded: (id: string, value: boolean) => void;
  setManyExpanded: (ids: readonly string[], value: boolean) => void;
};

export const useTreeStore = create<TreeState>((set) => ({
  expanded: {},
  setExpanded: (id, value) => set((s) => ({ expanded: { ...s.expanded, [id]: value } })),
  setManyExpanded: (ids, value) =>
    set((s) => {
      const next = { ...s.expanded };
      for (const id of ids) next[id] = value;
      return { expanded: next };
    }),
}));
