import { Modal } from "@/components/Modal";
import { ChangePasswordForm } from "../forms/ChangePasswordForm";

type ChangePasswordDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function ChangePasswordDialog({ open, onClose }: ChangePasswordDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title="Change password">
      <ChangePasswordForm onDone={onClose} onCancel={onClose} />
    </Modal>
  );
}
