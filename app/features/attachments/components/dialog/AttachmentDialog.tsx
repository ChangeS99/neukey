import { Modal } from "@/components/Modal";
import type { Attachment, AttachmentKind } from "@/lib/api";
import { AttachmentForm } from "../forms/AttachmentForm";

type AttachmentDialogProps = {
  kind: AttachmentKind;
  kpId: string;
  /** Set to edit an existing item; leave out to add one. */
  attachment?: Attachment;
  open: boolean;
  onClose: () => void;
};

export function AttachmentDialog({ kind, kpId, attachment, open, onClose }: AttachmentDialogProps) {
  const noun = kind === "source" ? "source" : "link";
  const title = attachment ? `Edit ${noun}` : `Add ${noun}`;
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <AttachmentForm kind={kind} kpId={kpId} attachment={attachment} onDone={onClose} onCancel={onClose} />
    </Modal>
  );
}
