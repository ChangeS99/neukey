import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useDeleteFlashcard } from "../hooks/use-flashcards";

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
