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
import { useDeleteSubject } from "../../hooks/use-subjects";

type DeleteSubjectDialogProps = {
  subject: { id: string; title: string; keyPointCount: number; noteCount: number };
  open: boolean;
  onClose: () => void;
  onDeleted?: () => void;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function DeleteSubjectDialog({ subject, open, onClose, onDeleted }: DeleteSubjectDialogProps) {
  const remove = useDeleteSubject();

  const confirm = async () => {
    try {
      await remove.mutateAsync(subject.id);
      onClose();
      onDeleted?.();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete subject?</AlertDialogTitle>
          <AlertDialogDescription>
            Deleting "{subject.title}" also deletes {plural(subject.keyPointCount, "key point")} and{" "}
            {plural(subject.noteCount, "note")}. This cannot be undone.
          </AlertDialogDescription>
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
