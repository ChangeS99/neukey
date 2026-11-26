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
import type { Attachment, AttachmentKind } from "@/lib/api";
import { useDeleteAttachment } from "../../hooks/use-attachments";

type DeleteAttachmentDialogProps = {
  kind: AttachmentKind;
  kpId: string;
  attachment: Attachment;
  open: boolean;
  onClose: () => void;
};

export function DeleteAttachmentDialog({ kind, kpId, attachment, open, onClose }: DeleteAttachmentDialogProps) {
  const remove = useDeleteAttachment(kpId, kind);
  const noun = kind === "source" ? "source" : "link";

  const confirm = async () => {
    try {
      await remove.mutateAsync(attachment.id);
      onClose();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`Delete ${noun}?`}</AlertDialogTitle>
          <AlertDialogDescription>Deleting "{attachment.title}" cannot be undone.</AlertDialogDescription>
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
