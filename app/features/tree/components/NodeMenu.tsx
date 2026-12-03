import { useEffect, useRef } from "react";
import { BookOpen, FileText, FolderInput, GraduationCap, Link2, Minimize2, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import type { KpSection } from "@/lib/stores/tabs";

const ITEMS: { section: KpSection; label: string; icon: typeof FileText }[] = [
  { section: "notes", label: "View notes", icon: FileText },
  { section: "sources", label: "View sources", icon: BookOpen },
  { section: "links", label: "View links", icon: Link2 },
  { section: "teach", label: "Teach me", icon: GraduationCap },
];

type Props = {
  x: number;
  y: number;
  isRoot: boolean;
  hasChildren?: boolean;
  onSelect: (section: KpSection) => void;
  onAdd: () => void;
  onGenerate?: () => void;
  generateLabel?: string;
  onCompress?: () => void;
  onEdit?: () => void;
  onMove?: () => void;
  onDelete?: () => void;
  onClose: () => void;
};

/** Floating action menu, opened by a box's ⋯ button or a right click. */
export function NodeMenu({
  x,
  y,
  isRoot,
  hasChildren = false,
  onSelect,
  onAdd,
  onGenerate,
  generateLabel,
  onCompress,
  onEdit,
  onMove,
  onDelete,
  onClose,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, true);
    ref.current?.querySelector("button")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);

  const item =
    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

  const left = Math.min(x, window.innerWidth - 190);
  const top = Math.min(y, window.innerHeight - 340);

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left, top }}
      className="fixed z-50 w-44 rounded-lg border bg-background p-1 shadow-lg"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onAdd();
          onClose();
        }}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
      >
        <Plus className="size-4 text-muted-foreground" aria-hidden />
        Add key point inside
      </button>
      {onGenerate && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onGenerate();
            onClose();
          }}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
        >
          <Sparkles className="size-4 text-muted-foreground" aria-hidden />
          {generateLabel ?? "Expand key point"}
        </button>
      )}
      {ITEMS.map(({ section, label, icon: Icon }) => (
        <button
          key={section}
          type="button"
          role="menuitem"
          onClick={() => {
            onSelect(section);
            onClose();
          }}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
        >
          <Icon className="size-4 text-muted-foreground" aria-hidden />
          {label}
        </button>
      ))}
      {!isRoot && onEdit && (
        <>
          <div className="my-1 border-t" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onEdit();
              onClose();
            }}
            className={item}
          >
            <Pencil className="size-4 text-muted-foreground" aria-hidden />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onMove?.();
              onClose();
            }}
            className={item}
          >
            <FolderInput className="size-4 text-muted-foreground" aria-hidden />
            Move to...
          </button>
          {hasChildren && onCompress && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCompress();
                onClose();
              }}
              className={item}
            >
              <Minimize2 className="size-4 text-muted-foreground" aria-hidden />
              Compress to cover...
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDelete?.();
              onClose();
            }}
            className={`${item} text-destructive`}
          >
            <Trash2 className="size-4" aria-hidden />
            Delete
          </button>
        </>
      )}
    </div>
  );
}
