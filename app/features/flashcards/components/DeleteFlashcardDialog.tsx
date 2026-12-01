import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useBulkDeleteFlashcards, useDeleteFlashcard } from "../hooks/use-flashcards";

type Props = { flashcardId: string | null; onClose: () => void };

/** Confirms before deleting a flashcard and all of its review history. */
export function DeleteFlashcardDialog({ flashcardId, onClose }: Props) {
  const remove = useDeleteFlashcard();

  return (
    <AlertDialog open={flashcardId !== null} onOpenChange={(open) => !open && !remove.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this flashcard?</AlertDialogTitle>
          <AlertDialogDescription>
            Its cards and their review history will be removed. This can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: "destructive" })}
            disabled={remove.isPending}
            onClick={async (e) => {
              // Keep the dialog open until the delete succeeds.
              e.preventDefault();
              if (!flashcardId) return;
              try {
                await remove.mutateAsync(flashcardId);
                onClose();
              } catch {
                /* the hook shows the error toast */
              }
            }}
          >
            {remove.isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type BulkProps = { ids: string[] | null; onClose: () => void; onDeleted: () => void };

/** Confirms before deleting multiple selected flashcards and their review history. */
export function BulkDeleteFlashcardsDialog({ ids, onClose, onDeleted }: BulkProps) {
  const bulkRemove = useBulkDeleteFlashcards();
  const count = ids?.length ?? 0;

  return (
    <AlertDialog open={ids !== null && count > 0} onOpenChange={(open) => !open && !bulkRemove.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {count} {count === 1 ? "flashcard" : "flashcards"}?</AlertDialogTitle>
          <AlertDialogDescription>
            All selected flashcards and their review history will be removed. This can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={bulkRemove.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: "destructive" })}
            disabled={bulkRemove.isPending}
            onClick={async (e) => {
              e.preventDefault();
              if (!ids || ids.length === 0) return;
              try {
                await bulkRemove.mutateAsync(ids);
                onDeleted();
                onClose();
              } catch {
                /* the hook shows the error toast */
              }
            }}
          >
            {bulkRemove.isPending ? "Deleting…" : `Delete ${count}`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
