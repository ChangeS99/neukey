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
import type { KeyPoint } from "@/lib/domain/types";
import { getDescendantIds } from "@/lib/domain/tree";
import { useDeleteKeyPoint } from "../../hooks/use-key-points";

type DeleteKeyPointDialogProps = {
  subjectId: string;
  keyPoint: KeyPoint;
  /** The whole subject's key points, to count what sits below this one. */
  keyPoints: readonly KeyPoint[];
  open: boolean;
  onClose: () => void;
  /** Called after a successful delete with the deleted key point's parent (null at the top level). */
  onDeleted: (parentId: string | null) => void;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function DeleteKeyPointDialog({
  subjectId,
  keyPoint,
  keyPoints,
  open,
  onClose,
  onDeleted,
}: DeleteKeyPointDialogProps) {
  const remove = useDeleteKeyPoint(subjectId);
  const nested = getDescendantIds(keyPoints, keyPoint.id).length;

  const confirm = async () => {
    try {
      await remove.mutateAsync(keyPoint.id);
      onClose();
      onDeleted(keyPoint.parentId);
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete key point?</AlertDialogTitle>
          <AlertDialogDescription>
            Deleting "{keyPoint.title}" also deletes {plural(nested, "nested key point")} and{" "}
            {plural(keyPoint.noteCount, "note")}. This cannot be undone.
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
