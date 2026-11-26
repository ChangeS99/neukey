import { create } from "zustand";

/**
 * Whether the graph is zoomed out far enough that boxes drop to title only.
 * Only this derived flag is stored (not the raw scale) so boxes re-render when
 * the threshold is crossed, not on every zoom frame.
 */
type ViewportState = {
  compact: boolean;
  setCompact: (compact: boolean) => void;
};

export const useViewportStore = create<ViewportState>((set) => ({
  compact: false,
  setCompact: (compact) => set({ compact }),
}));
