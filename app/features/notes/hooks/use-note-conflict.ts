import { create } from "zustand";
import type { Note, NoteContent } from "@/lib/api";

/** A save that the server rejected because the note changed elsewhere. */
export type NoteConflict = {
  noteId: string;
  kpId: string;
  mine: { title: string; content: NoteContent };
  theirs: Note;
};

type NoteConflictState = {
  conflict: NoteConflict | null;
  /** Per note, bumped on every resolution so the editor remounts with the chosen content. */
  revisions: Record<string, number>;
  setConflict: (conflict: NoteConflict) => void;
  /** Ends the conflict and bumps the revision of its note. */
  clear: () => void;
};

export const useNoteConflict = create<NoteConflictState>((set) => ({
  conflict: null,
  revisions: {},
  setConflict: (conflict) => set({ conflict }),
  clear: () =>
    set((s) => {
      if (!s.conflict) return { conflict: null };
      const id = s.conflict.noteId;
      return { conflict: null, revisions: { ...s.revisions, [id]: (s.revisions[id] ?? 0) + 1 } };
    }),
}));
