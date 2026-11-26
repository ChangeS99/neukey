import { Plus } from "lucide-react";
import { useUiStore } from "@/lib/stores/ui";
import { CreateSubjectForm } from "../forms/CreateSubjectForm";

/** "Start a new subject" tile that turns into a one-field form. */
export function NewSubjectCard() {
  const open = useUiStore((s) => s.creatingSubject);
  const setOpen = useUiStore((s) => s.setCreatingSubject);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-30 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed p-4 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent hover:text-accent-foreground"
      >
        <Plus className="size-5" aria-hidden />
        Start a new subject
      </button>
    );
  }
  return <CreateSubjectForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />;
}
