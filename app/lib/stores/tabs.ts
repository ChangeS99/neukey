import { create } from "zustand";

export type KpSection = "notes" | "flashcards" | "sources" | "links" | "teach";

export const KP_SECTIONS: readonly KpSection[] = ["notes", "flashcards", "sources", "links", "teach"];

export const isKpSection = (value: string): value is KpSection => (KP_SECTIONS as readonly string[]).includes(value);

export type KpTab = { kpId: string; section: KpSection };

/**
 * Which key-point tabs are open, and the section each was last on. The URL is
 * the source of truth for which tab is active: `/subjects/:id` is the graph,
 * `/subjects/:id/kp/:kpId/:section` is a key point. Visiting a key point route
 * opens (or updates) its tab; closing removes it.
 */
type TabsState = {
  tabs: KpTab[];
  openKp: (kpId: string, section: KpSection) => void;
  closeTab: (kpId: string) => void;
  reset: () => void;
};

export const useTabsStore = create<TabsState>((set) => ({
  tabs: [],
  openKp: (kpId, section) =>
    set((s) => {
      const existing = s.tabs.find((t) => t.kpId === kpId);
      if (existing?.section === section) return s;
      return {
        tabs: existing ? s.tabs.map((t) => (t.kpId === kpId ? { ...t, section } : t)) : [...s.tabs, { kpId, section }],
      };
    }),
  closeTab: (kpId) => set((s) => ({ tabs: s.tabs.filter((t) => t.kpId !== kpId) })),
  reset: () => set({ tabs: [] }),
}));

export const kpHref = (subjectId: string, kpId: string, section: KpSection) =>
  `/subjects/${subjectId}/kp/${kpId}/${section}`;

/** The Notes tab of a key point with one note opened. */
export const noteHref = (subjectId: string, kpId: string, noteId: string) =>
  `${kpHref(subjectId, kpId, "notes")}?note=${encodeURIComponent(noteId)}`;
