import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FlashcardEditor } from "@/features/flashcards/components/FlashcardEditor";
import type { FlashcardType } from "@/lib/api/flashcards";

export type CardSelectionRequest = {
  type: FlashcardType;
  text: string;
};

type Props = {
  kpId: string;
  request: CardSelectionRequest | null;
  onClose: () => void;
};

function initialContentForSelection(type: FlashcardType, text: string): Record<string, unknown> {
  if (type === "cloze") return { text };
  return { front: text };
}

/** Modal wrapping `FlashcardEditor` prefilled from selected note text. */
export function CreateFlashcardFromSelectionDialog({ kpId, request, onClose }: Props) {
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create flashcard from note</DialogTitle>
          <DialogDescription>
            Selected text has been prefilled. Adjust the card type or fields before saving.
          </DialogDescription>
        </DialogHeader>
        {request && (
          <FlashcardEditor
            key={`${request.type}:${request.text}`}
            kpId={kpId}
            flashcard={null}
            initial={{
              type: request.type,
              content: initialContentForSelection(request.type, request.text),
            }}
            onSaved={() => toast.success("Flashcard created")}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
