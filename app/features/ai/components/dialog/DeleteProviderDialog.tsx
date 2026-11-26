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
import type { AiProvider } from "@/lib/api";
import { useDeleteAiProvider } from "../../hooks/use-ai-providers";

type DeleteProviderDialogProps = {
  provider: AiProvider | null;
  onClose: () => void;
};

export function DeleteProviderDialog({ provider, onClose }: DeleteProviderDialogProps) {
  const remove = useDeleteAiProvider();

  const confirm = async () => {
    if (!provider) return;
    try {
      await remove.mutateAsync(provider.id);
      onClose();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <AlertDialog open={provider !== null} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete provider?</AlertDialogTitle>
          <AlertDialogDescription>
            Deleting "{provider?.label}" removes its key from Neukey. Models that use it will be cleared.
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
