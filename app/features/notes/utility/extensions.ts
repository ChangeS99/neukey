import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { Mathematics } from "@tiptap/extension-mathematics";
import { createLowlight } from "lowlight";
import { Extension, type Editor } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { OpenPanel } from "./edit-panel";
import bash from "highlight.js/lib/languages/bash";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import "katex/dist/katex.min.css";

const lowlight = createLowlight();
lowlight.register({ bash, sql, typescript, python, json });
lowlight.registerAlias({ bash: ["sh", "shell", "zsh"], typescript: ["ts", "js", "javascript"] });

export type ImageAlign = "left" | "center" | "right";

/** Image with a left/centre/right alignment stored as `attrs.align` (rendered as `data-align`). */
const ImageWithAlign = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "left" as ImageAlign,
        parseHTML: (el: HTMLElement) => (el.getAttribute("data-align") as ImageAlign | null) ?? "left",
        renderHTML: (attrs: { align?: ImageAlign }) => ({ "data-align": attrs.align ?? "left" }),
      },
    };
  },
});

const selectionHighlightKey = new PluginKey("selectionHighlight");

/** Keeps selected text visually highlighted in read-only mode even when focus moves to menus or dialogs. */
const SelectionHighlight = Extension.create({
  name: "selectionHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: selectionHighlightKey,
        props: {
          decorations: (state) => {
            if (this.editor.isEditable || state.selection.empty) return DecorationSet.empty;
            const { from, to } = state.selection;
            return DecorationSet.create(state.doc, [
              Decoration.inline(from, to, { class: "note-selection-highlight" }),
            ]);
          },
        },
      }),
    ];
  },
});

/** Editor schema for notes. Adding node types changes the stored JSON: bump schema_version when a backend exists. */
export function createNoteExtensions(getEditor: () => Editor | null, openPanel: OpenPanel) {
  // Clicking an existing formula opens the edit panel for it.
  const edit = (kind: "inline" | "block") => (node: { attrs: { latex?: string } }, pos: number) => {
    const editor = getEditor();
    if (!editor) return;
    openPanel({
      kind: kind === "inline" ? "inline-math" : "block-math",
      value: node.attrs.latex ?? "",
      apply: (latex) => {
        const c = editor.chain().focus();
        (kind === "inline" ? c.updateInlineMath({ latex, pos }) : c.updateBlockMath({ latex, pos })).run();
      },
      remove: () => {
        const c = editor.chain().focus();
        (kind === "inline" ? c.deleteInlineMath({ pos }) : c.deleteBlockMath({ pos })).run();
      },
    });
  };
  return [
    StarterKit.configure({ codeBlock: false, link: { openOnClick: false, autolink: true } }),
    CodeBlockLowlight.configure({ lowlight }),
    ImageWithAlign.configure({
      resize: {
        enabled: true,
        directions: ["bottom-right", "bottom-left", "top-right", "top-left"],
        minWidth: 48,
        minHeight: 32,
        alwaysPreserveAspectRatio: true,
      },
    }),
    TaskList,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    TaskItem.configure({ nested: true }),
    Placeholder.configure({ placeholder: "Start writing…  Use $x^2$ for inline maths or $$ … $$ for a block." }),
    Mathematics.configure({
      inlineOptions: { onClick: edit("inline") },
      blockOptions: { onClick: edit("block") },
      katexOptions: { throwOnError: false },
    }),
    SelectionHighlight,
  ];
}
