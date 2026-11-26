import { Modal } from "@/components/Modal";
import { RenameSubjectForm } from "../forms/RenameSubjectForm";

type RenameSubjectDialogProps = {
  subject: { id: string; title: string; emoji: string | null; color: string | null };
  open: boolean;
  onClose: () => void;
};

export function RenameSubjectDialog({ subject, open, onClose }: RenameSubjectDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title="Edit subject">
      <RenameSubjectForm subject={subject} onDone={onClose} onCancel={onClose} />
    </Modal>
  );
}
