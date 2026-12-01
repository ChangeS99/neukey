import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Code, Heading1, Heading2, Image as ImageIcon, Italic, Layers, Link2, List, ListChecks, ListOrdered, Quote, Sigma, SquareSigma } from "lucide-react";
import type { ReactNode } from "react";
import type { OpenPanel } from "../utility/edit-panel";
import { cn } from "@/lib/utils";

function Btn({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "rounded p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-30 disabled:hover:bg-transparent",
        active && "bg-muted text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function EditorToolbar({
  editor,
  openPanel,
  onCreateCard,
}: {
  editor: Editor;
  openPanel: OpenPanel;
  onCreateCard?: () => void;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      link: e.isActive("link"),
      image: e.isActive("image"),
      hasSelection: !e.state.selection.empty,
      textAlign: (["center","right","justify"].find((a) => e.isActive({ textAlign: a })) ?? "left"),
      align: (e.getAttributes("image").align as string | undefined) ?? "left",
    }),
  });
  const c = () => editor.chain().focus();

  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    openPanel({
      kind: "link",
      value: prev ?? "",
      apply: (href) => {
        // No selection and not inside a link: insert the URL itself as linked text.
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
  const setImage = () =>
    openPanel({ kind: "image", value: "", apply: (src) => c().setImage({ src }).run() });
  const addMath = (block: boolean) =>
    openPanel({
      kind: block ? "block-math" : "inline-math",
      value: "",
      apply: (latex) => (block ? c().insertBlockMath({ latex }).run() : c().insertInlineMath({ latex }).run()),
    });

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5 border-b p-1">
      <Btn label="Bold" active={s.bold} onClick={() => c().toggleBold().run()}><Bold className="size-4" /></Btn>
      <Btn label="Italic" active={s.italic} onClick={() => c().toggleItalic().run()}><Italic className="size-4" /></Btn>
      <Btn label="Heading 1" active={s.h1} onClick={() => c().toggleHeading({ level: 1 }).run()}><Heading1 className="size-4" /></Btn>
      <Btn label="Heading 2" active={s.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></Btn>
      <Btn label="Bullet list" active={s.bullet} onClick={() => c().toggleBulletList().run()}><List className="size-4" /></Btn>
      <Btn label="Numbered list" active={s.ordered} onClick={() => c().toggleOrderedList().run()}><ListOrdered className="size-4" /></Btn>
      <Btn label="Task list" active={s.task} onClick={() => c().toggleTaskList().run()}><ListChecks className="size-4" /></Btn>
      <Btn label="Quote" active={s.quote} onClick={() => c().toggleBlockquote().run()}><Quote className="size-4" /></Btn>
      <Btn label="Code block" active={s.code} onClick={() => c().toggleCodeBlock().run()}><Code className="size-4" /></Btn>
      <Btn label="Inline maths" onClick={() => addMath(false)}><Sigma className="size-4" /></Btn>
      <Btn label="Block maths" onClick={() => addMath(true)}><SquareSigma className="size-4" /></Btn>
      <Btn label="Link" active={s.link} onClick={setLink}><Link2 className="size-4" /></Btn>
      <Btn label="Image from URL" onClick={setImage}><ImageIcon className="size-4" /></Btn>
      <span className="mx-1 w-px self-stretch bg-border" aria-hidden />
      <Btn label="Text align left" active={!s.image && s.textAlign === "left"} disabled={s.image} onClick={() => c().setTextAlign("left").run()}><AlignLeft className="size-4" /></Btn>
      <Btn label="Text align centre" active={!s.image && s.textAlign === "center"} disabled={s.image} onClick={() => c().setTextAlign("center").run()}><AlignCenter className="size-4" /></Btn>
      <Btn label="Text align right" active={!s.image && s.textAlign === "right"} disabled={s.image} onClick={() => c().setTextAlign("right").run()}><AlignRight className="size-4" /></Btn>
      <Btn label="Text justify" active={!s.image && s.textAlign === "justify"} disabled={s.image} onClick={() => c().setTextAlign("justify").run()}><AlignJustify className="size-4" /></Btn>
      <span className="mx-1 w-px self-stretch bg-border" aria-hidden />
      <Btn label="Align image left" active={s.image && s.align === "left"} disabled={!s.image} onClick={() => c().updateAttributes("image", { align: "left" }).run()}><AlignLeft className="size-4" /></Btn>
      <Btn label="Align image centre" active={s.image && s.align === "center"} disabled={!s.image} onClick={() => c().updateAttributes("image", { align: "center" }).run()}><AlignCenter className="size-4" /></Btn>
      <Btn label="Align image right" active={s.image && s.align === "right"} disabled={!s.image} onClick={() => c().updateAttributes("image", { align: "right" }).run()}><AlignRight className="size-4" /></Btn>
      {onCreateCard && (
        <>
          <span className="mx-1 w-px self-stretch bg-border" aria-hidden />
          <Btn label="Create flashcard from selection" disabled={!s.hasSelection} onClick={onCreateCard}>
            <Layers className="size-4" />
          </Btn>
        </>
      )}
    </div>
  );
}
