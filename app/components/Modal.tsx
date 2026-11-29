import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Extra classes for the panel, e.g. `sm:max-w-2xl` to widen it. */
  className?: string;
  /** Blocks closing while work is running: hides the X, ignores Esc, outside clicks and onClose. */
  locked?: boolean;
  children: ReactNode;
};

/** Shared dialog shell on shadcn's Dialog. Esc, backdrop and the X button call onClose. */
export function Modal({ open, onClose, title, className, locked = false, children }: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !locked && onClose()}>
      <DialogContent
        className={cn("max-h-[90vh] max-w-md overflow-y-auto", locked && "[&>button.absolute]:hidden", className)}
        aria-describedby={undefined}
        onEscapeKeyDown={(e) => locked && e.preventDefault()}
        onPointerDownOutside={(e) => locked && e.preventDefault()}
        onInteractOutside={(e) => locked && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
