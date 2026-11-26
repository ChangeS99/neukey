import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import type { Note, NoteContent } from "@/lib/api";
import { createNoteExtensions } from "../utility/extensions";
import type { PanelRequest } from "../utility/edit-panel";
import { EditPanel } from "./EditPanel";
import { EditorToolbar } from "./EditorToolbar";
import { useNoteConflict } from "../hooks/use-note-conflict";

const SAVE_DELAY_MS = 400;
const UNTITLED = "Untitled note";
const TITLE_MAX = 200;

type Props = {
  note: Note;
  onSave: (id: string, patch: { title: string; content: NoteContent }) => void;
};

/** Rich-text editor for one note. Autosaves the editor JSON after a short pause. */
export function NoteEditor({ note, onSave }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const [panel, setPanel] = useState<PanelRequest | null>(null);
  const openPanel = useCallback((request: PanelRequest) => setPanel(request), []);
  // "Untitled note" is the placeholder the server stores for a note with no title.
  const [title, setTitle] = useState(note.title === UNTITLED ? "" : note.title);
  const titleRef = useRef(title);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  // A conflict resolution remounts this editor; that unmount must not save the old content.
  const revisionAtMount = useRef(useNoteConflict.getState().revisions[note.id] ?? 0);

  const saveNow = useCallback(
    (e: Editor) => {
      onSaveRef.current(note.id, { title: titleRef.current.trim() || UNTITLED, content: e.getJSON() as NoteContent });
    },
    [note.id],
  );

  const schedule = useCallback(
    (e: Editor) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        saveNow(e);
      }, SAVE_DELAY_MS);
    },
    [saveNow],
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: createNoteExtensions(() => editorRef.current, openPanel),
    content: note.content ?? undefined,
    editorProps: { attributes: { class: "note-editor", "aria-label": "Note body" } },
    onUpdate: ({ editor: e }) => schedule(e),
  });

  editorRef.current = editor;

  // Flush a pending save when leaving the note.
  useEffect(
    () => () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      timer.current = null;
      const resolved = (useNoteConflict.getState().revisions[note.id] ?? 0) !== revisionAtMount.current;
      if (resolved || !editor || editor.isDestroyed) return;
      saveNow(editor);
    },
    [editor, note.id, saveNow],
  );

  if (!editor) return <div className="h-40 rounded-lg border" />;
  return (
    <div className="rounded-lg border bg-background">
      <input
        value={title}
        maxLength={TITLE_MAX}
        placeholder="Note title"
        aria-label="Note title"
        onChange={(e) => {
          setTitle(e.target.value);
          titleRef.current = e.target.value;
          schedule(editor);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            editor.commands.focus("start");
          }
        }}
        className="w-full border-b bg-transparent px-4 py-3 text-xl font-semibold outline-none placeholder:text-muted-foreground"
      />
      <EditorToolbar editor={editor} openPanel={openPanel} />
      {panel && (
        <EditPanel
          key={panel.kind + panel.value}
          request={panel}
          onClose={() => {
            setPanel(null);
            editor.commands.focus();
          }}
        />
      )}
      <EditorContent editor={editor} />
    </div>
  );
}

export default NoteEditor;
