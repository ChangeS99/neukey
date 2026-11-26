import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Image from "@tiptap/extension-image";
import { Mathematics } from "@tiptap/extension-mathematics";
import { common, createLowlight } from "lowlight";
import { Bold, Code, Image as ImageIcon, Italic, Link2, List, ListOrdered, Sigma, SquareCode, SquareSigma, Strikethrough } from "lucide-react";
import { EditPanel } from "@/features/notes/components/EditPanel";
import type { PanelRequest } from "@/features/notes/utility/edit-panel";
import { cn } from "@/lib/utils";
import "katex/dist/katex.min.css";

const lowlight = createLowlight(common);

type Props = {
  id: string;
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  minHeightClass?: string;
};

/** Compact Tiptap rich-text field for flashcard front/back/choice sides, with links, images, and KaTeX math. */
export function RichTextField({ id, label, hideLabel = false, value, onChange, error, minHeightClass = "min-h-24" }: Props) {
  const errorId = `${id}-err`;
  const editorRef = useRef<Editor | null>(null);
  const [panel, setPanel] = useState<PanelRequest | null>(null);

  const editMath = (kind: "inline" | "block") => (node: { attrs: { latex?: string } }, pos: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    setPanel({
      kind: kind === "inline" ? "inline-math" : "block-math",
      value: node.attrs.latex ?? "",
      apply: (latex) => {
        const c = ed.chain().focus();
        (kind === "inline" ? c.updateInlineMath({ latex, pos }) : c.updateBlockMath({ latex, pos })).run();
      },
      remove: () => {
        const c = ed.chain().focus();
        (kind === "inline" ? c.deleteInlineMath({ pos }) : c.deleteBlockMath({ pos })).run();
      },
    });
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        link: { openOnClick: false, autolink: true },
      }),
      CodeBlockLowlight.configure({ lowlight }),
      Image.configure({ HTMLAttributes: { class: "max-w-full rounded-md my-2" } }),
      Mathematics.configure({
        inlineOptions: { onClick: editMath("inline") },
        blockOptions: { onClick: editMath("block") },
        katexOptions: { throwOnError: false },
      }),
    ],
    content: value || "",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        id,
        "aria-labelledby": `${id}-label`,
        ...(error ? { "aria-invalid": "true", "aria-describedby": errorId } : {}),
        class: cn("note-editor chat-md w-full px-3 py-2 text-sm outline-none", minHeightClass),
      },
    },
    onUpdate: ({ editor: e }) => {
      onChange(e.isEmpty ? "" : e.getHTML());
    },
  });

  editorRef.current = editor;

  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if (value !== current) {
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
  }, [editor, value]);

  const setLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes("link").href as string | undefined;
    const c = () => editor.chain().focus();
    setPanel({
      kind: "link",
      value: prev ?? "",
      apply: (href) => {
        if (editor.state.selection.empty && !editor.isActive("link")) {
          c()
            .insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] })
            .run();
        } else {
          c().extendMarkRange("link").setLink({ href }).run();
        }
      },
      remove: prev ? () => c().extendMarkRange("link").unsetLink().run() : undefined,
    });
  };

  const addMath = (block: boolean) => {
    if (!editor) return;
    const c = () => editor.chain().focus();
    setPanel({
      kind: block ? "block-math" : "inline-math",
      value: "",
      apply: (latex) => (block ? c().insertBlockMath({ latex }).run() : c().insertInlineMath({ latex }).run()),
    });
  };

  const setImage = () => {
    if (!editor) return;
    setPanel({
      kind: "image",
      value: "",
      apply: (src) => editor.chain().focus().setImage({ src }).run(),
    });
  };

  const tools = editor
    ? [
        { label: "Bold", icon: Bold, active: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
        { label: "Italic", icon: Italic, active: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
        { label: "Strikethrough", icon: Strikethrough, active: editor.isActive("strike"), run: () => editor.chain().focus().toggleStrike().run() },
        { label: "Inline code", icon: Code, active: editor.isActive("code"), run: () => editor.chain().focus().toggleCode().run() },
        { label: "Code block", icon: SquareCode, active: editor.isActive("codeBlock"), run: () => editor.chain().focus().toggleCodeBlock().run() },
        { label: "Bullet list", icon: List, active: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
        { label: "Numbered list", icon: ListOrdered, active: editor.isActive("orderedList"), run: () => editor.chain().focus().toggleOrderedList().run() },
        { label: "Link", icon: Link2, active: editor.isActive("link"), run: setLink },
        { label: "Image from URL", icon: ImageIcon, active: editor.isActive("image"), run: setImage },
        { label: "Inline maths", icon: Sigma, active: false, run: () => addMath(false) },
        { label: "Block maths", icon: SquareSigma, active: false, run: () => addMath(true) },
      ]
    : [];

  return (
    <div className="flex flex-col gap-1.5">
      <label id={`${id}-label`} htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-medium"}>
        {label}
      </label>
      <div
        className={cn(
          "overflow-hidden rounded-md border bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
          error ? "border-destructive" : "border-input",
        )}
      >
        <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/30 px-1.5 py-1" role="toolbar" aria-label={`${label} formatting`}>
          {tools.map(({ label: toolLabel, icon: Icon, active, run }) => (
            <button
              key={toolLabel}
              type="button"
              aria-label={toolLabel}
              aria-pressed={active}
              title={toolLabel}
              onMouseDown={(e) => e.preventDefault()}
              onClick={run}
              className={cn(
                "inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground",
                active && "bg-muted text-foreground",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
            </button>
          ))}
        </div>
        <EditorContent editor={editor} />
      </div>
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
      {panel && <EditPanel request={panel} onClose={() => setPanel(null)} />}
    </div>
  );
}
