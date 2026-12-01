import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { ChevronDown, Layers, Sparkles } from "lucide-react";
import { FLASHCARD_TYPE_OPTIONS } from "@/features/flashcards/utility/flashcard-types";
import type { FlashcardType } from "@/lib/api/flashcards";

type Props = {
  editor: Editor;
  containerRef: React.RefObject<HTMLDivElement | null>;
  enabled: boolean;
  onCreateCard: (type: FlashcardType, selectedText: string) => void;
  onGenerateCards: (selectedText: string) => void;
};

type Position = { top: number; left: number; text: string };

/** Reads the selected text from Tiptap, preserving newlines between blocks. */
export function getSelectedEditorText(editor: Editor): string {
  const { from, to, empty } = editor.state.selection;
  if (empty) return "";
  return editor.state.doc.textBetween(from, to, "\n").trim();
}

/** Floating action pill shown near selected note text to create a flashcard of any type. */
export function NoteSelectionCardMenu({ editor, containerRef, enabled, onCreateCard, onGenerateCards }: Props) {
  const [pos, setPos] = useState<Position | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) {
      setPos(null);
      setMenuOpen(false);
      return;
    }

    const update = () => {
      const text = getSelectedEditorText(editor);
      if (!text) {
        setPos(null);
        setMenuOpen(false);
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      const { from, to } = editor.state.selection;
      try {
        const start = editor.view.coordsAtPos(from);
        const end = editor.view.coordsAtPos(to);
        const rect = container.getBoundingClientRect();
        const midX = (start.left + end.right) / 2 - rect.left;
        const left = Math.max(12, Math.min(midX, Math.max(12, rect.width - 280)));
        const top = Math.max(8, start.top - rect.top - 42);
        setPos({ top, left, text });
      } catch {
        setPos(null);
      }
    };

    const onBlur = ({ event }: { event: FocusEvent }) => {
      const next = event.relatedTarget as Node | null;
      if (next && menuRef.current?.contains(next)) return;
      setPos(null);
      setMenuOpen(false);
    };

    editor.on("selectionUpdate", update);
    editor.on("blur", onBlur);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("blur", onBlur);
    };
  }, [editor, containerRef, enabled]);

  if (!enabled || !pos) return null;

  const pick = (type: FlashcardType) => {
    const text = pos.text;
    setMenuOpen(false);
    setPos(null);
    onCreateCard(type, text);
  };

  const pickAi = () => {
    const text = pos.text;
    setMenuOpen(false);
    setPos(null);
    onGenerateCards(text);
  };

  return (
    <div
      ref={menuRef}
      style={{ top: pos.top, left: pos.left }}
      onMouseDown={(e) => e.preventDefault()}
      className="absolute z-40"
    >
      <div className="inline-flex items-center overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md">
        <button
          type="button"
          onClick={() => pick("basic")}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
        >
          <Layers className="size-3.5" aria-hidden />
          Create card
        </button>
        <button
          type="button"
          aria-label="Choose card type"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="border-l px-1.5 py-1.5 hover:bg-muted"
        >
          <ChevronDown className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={pickAi}
          className="inline-flex items-center gap-1.5 border-l px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
        >
          <Sparkles className="size-3.5" aria-hidden />
          AI Generate
        </button>
      </div>

      {menuOpen && (
        <div
          role="menu"
          className="mt-1 flex w-56 flex-col gap-0.5 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {FLASHCARD_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="menuitem"
              onClick={() => pick(opt.value)}
              className="flex flex-col rounded-sm px-2 py-1.5 text-left hover:bg-muted"
            >
              <span className="text-xs font-medium">{opt.label}</span>
              <span className="text-[11px] text-muted-foreground">{opt.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
