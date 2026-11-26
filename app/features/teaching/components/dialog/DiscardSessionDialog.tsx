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
import { useDiscardSession } from "../../hooks/use-teaching";

type Props = {
  kpId: string;
  sessionId: string;
  open: boolean;
  onClose: () => void;
};

export function DiscardSessionDialog({ kpId, sessionId, open, onClose }: Props) {
  const discard = useDiscardSession(kpId);

  const confirm = async () => {
    try {
      await discard.mutateAsync(sessionId);
      onClose();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard this session?</AlertDialogTitle>
          <AlertDialogDescription>
            Its messages are deleted and nothing is saved to the records. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={discard.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={discard.isPending}
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
            className={buttonVariants({ variant: "destructive" })}
          >
            {discard.isPending ? "Discarding..." : "Discard"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
