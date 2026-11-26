import { create } from "zustand";

type UiState = {
  selectedNodeId: string | null;
  sidebarOpen: boolean;
  search: string;
  /** Set by the top bar's "New subject" button; the subjects page opens its form. */
  creatingSubject: boolean;
  setCreatingSubject: (open: boolean) => void;
  selectNode: (id: string | null) => void;
  toggleSidebar: () => void;
  setSearch: (search: string) => void;
};

export const useUiStore = create<UiState>((set) => ({
  selectedNodeId: null,
  sidebarOpen: true,
  search: "",
  creatingSubject: false,
  setCreatingSubject: (creatingSubject) => set({ creatingSubject }),
  selectNode: (id) => set({ selectedNodeId: id }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSearch: (search) => set({ search }),
}));
