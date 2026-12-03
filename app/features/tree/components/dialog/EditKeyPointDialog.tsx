import { Modal } from "@/components/Modal";
import type { KpCoverItem, KpPriority } from "@/lib/api/key-points";
import { EditKeyPointForm } from "../forms/EditKeyPointForm";

type EditKeyPointDialogProps = {
  subjectId: string;
  keyPoint: { id: string; title: string; description: string; covers?: KpCoverItem[]; priority?: KpPriority };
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
