import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Combobox } from "@/components/Combobox";
import { Modal } from "@/components/Modal";
import { flattenVisible, buildTree, getDescendantIds } from "@/lib/domain/tree";
import type { KeyPoint } from "@/lib/domain/types";
import { useTreeStore } from "@/lib/stores/tree";
import { SUBJECT_ROOT_ID } from "../../utility/expansion";
import { useUpdateKeyPoint } from "../../hooks/use-key-points";

type MoveKeyPointDialogProps = {
  subjectId: string;
  subjectTitle: string;
  keyPoint: KeyPoint;
  keyPoints: readonly KeyPoint[];
  open: boolean;
  onClose: () => void;
};

/** Picks a new parent for a key point. The key point and its descendants are left out of the list. */
export function MoveKeyPointDialog({
  subjectId,
  subjectTitle,
  keyPoint,
  keyPoints,
  open,
  onClose,
}: MoveKeyPointDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title="Move key point">
      <MoveKeyPointForm
        subjectId={subjectId}
        subjectTitle={subjectTitle}
        keyPoint={keyPoint}
        keyPoints={keyPoints}
        onDone={onClose}
        onCancel={onClose}
      />
    </Modal>
  );
}

type MoveKeyPointFormProps = Omit<MoveKeyPointDialogProps, "open" | "onClose"> & {
  onDone: () => void;
  onCancel: () => void;
};

function MoveKeyPointForm({ subjectId, subjectTitle, keyPoint, keyPoints, onDone, onCancel }: MoveKeyPointFormProps) {
  const [parentId, setParentId] = useState(keyPoint.parentId ?? "");
  const update = useUpdateKeyPoint(subjectId);

  // Parents to offer, in tree order with depth shown as indentation.
  const options = useMemo(() => {
    const excluded = new Set([keyPoint.id, ...getDescendantIds(keyPoints, keyPoint.id)]);
    const rows = flattenVisible(buildTree(keyPoints), () => true).filter((row) => !excluded.has(row.node.id));
    return [
      { value: "", label: `Top level of ${subjectTitle}` },
      ...rows.map(({ node, depth }) => ({ value: node.id, label: node.title, depth })),
    ];
  }, [keyPoints, keyPoint.id, subjectTitle]);

  const unchanged = parentId === (keyPoint.parentId ?? "");
  const disabled = unchanged || update.isPending;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    const target = parentId || null;
    try {
      await update.mutateAsync({ id: keyPoint.id, input: { parentId: target } });
      useTreeStore.getState().setExpanded(target ?? SUBJECT_ROOT_ID, true);
      onDone();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Moving "{keyPoint.title}" to a new place. Its nested key points and notes move with it.
      </p>
      <Combobox
        aria-label="New parent"
        options={options}
        value={parentId}
        onChange={setParentId}
        searchPlaceholder="Search key points..."
        emptyText="No matching key points."
      />
      <div className="mt-1 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-md border bg-background px-3 text-sm hover:bg-accent"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={disabled}
          className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60"
        >
          {update.isPending ? "Moving..." : "Move"}
        </button>
      </div>
    </form>
  );
}
