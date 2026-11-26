import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import type { Note } from "@/lib/api";
import { useDeleteNote } from "../../hooks/use-notes";

type DeleteNoteDialogProps = {
  kpId: string;
  note: Note;
  open: boolean;
  onClose: () => void;
};

export function DeleteNoteDialog({ kpId, note, open, onClose }: DeleteNoteDialogProps) {
  const remove = useDeleteNote(kpId);

  const confirm = async () => {
    try {
      await remove.mutateAsync(note.id);
      onClose();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete note?</AlertDialogTitle>
          <AlertDialogDescription>Deleting "{note.title}" cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={remove.isPending}
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
            className={buttonVariants({ variant: "destructive" })}
          >
            {remove.isPending ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
