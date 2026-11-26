import { Modal } from "@/components/Modal";
import { EditKeyPointForm } from "../forms/EditKeyPointForm";

type EditKeyPointDialogProps = {
  subjectId: string;
  keyPoint: { id: string; title: string; description: string };
  open: boolean;
  onClose: () => void;
};

export function EditKeyPointDialog({ subjectId, keyPoint, open, onClose }: EditKeyPointDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title="Edit key point">
      <EditKeyPointForm keyPoint={keyPoint} subjectId={subjectId} onDone={onClose} onCancel={onClose} />
    </Modal>
  );
}
