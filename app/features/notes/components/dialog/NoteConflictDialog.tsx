import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { errorMessage, notesApi, type Note } from "@/lib/api";
import { invalidateNoteSearches, noteKeys } from "../../hooks/use-notes";
import { useNoteConflict, type NoteConflict } from "../../hooks/use-note-conflict";

/** Shown when a save was rejected because the note changed elsewhere. The user picks which version wins. */
export function NoteConflictDialog({ conflict }: { conflict: NoteConflict }) {
  const qc = useQueryClient();
  const clear = useNoteConflict((s) => s.clear);
  const [pending, setPending] = useState(false);
  const key = noteKeys.byKp(conflict.kpId);

  const keepMine = async () => {
    setPending(true);
    try {
      // Saving with the server's version overwrites its copy with ours.
      const saved = await notesApi.save(conflict.noteId, { ...conflict.mine, version: conflict.theirs.version });
      qc.setQueryData<Note[]>(key, (old) => old?.map((n) => (n.id === conflict.noteId ? { ...n, ...saved } : n)));
      invalidateNoteSearches(qc, conflict.kpId);
      clear();
    } catch (err) {
      toast.error(await errorMessage(err, "Could not save the note"));
      // Reload the list first so the editor remounts with the server's latest content.
      await qc.invalidateQueries({ queryKey: key });
      clear();
    } finally {
      setPending(false);
    }
  };

  const takeTheirs = () => {
    qc.setQueryData<Note[]>(key, (old) => old?.map((n) => (n.id === conflict.noteId ? conflict.theirs : n)));
    invalidateNoteSearches(qc, conflict.kpId);
    clear();
  };

  return (
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Note changed elsewhere</AlertDialogTitle>
          <AlertDialogDescription>
            This note was changed somewhere else (another tab or device). Keep mine saves your version over theirs. Take
            theirs discards your unsaved edits.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              void keepMine();
            }}
            className={buttonVariants({ variant: "outline" })}
          >
            Keep mine
          </AlertDialogAction>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              takeTheirs();
            }}
          >
            Take theirs
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
