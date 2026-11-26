import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, SyntheticEvent } from "react";
import { ArrowUp, Eye, EyeOff, Sigma, Square, SquareCode, SquareSigma, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Mark } from "../utility/quote";
import { previewText } from "../utility/quote";
import { indent, insideCodeFence, outdent, wrap } from "../utility/composer-edit";
import type { Edit } from "../utility/composer-edit";
import ChatMarkdown from "./ChatMarkdown";

const MAX_FIELD_PX = 160;

const ROUND_BUTTON =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

const ICON_BUTTON =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

/** Markdown the toolbar wraps around the selection, and the text it inserts when nothing is selected. */
const FORMATS = [
  { label: "Code block", icon: SquareCode, before: "```\n", after: "\n```", placeholder: "code", block: true },
  { label: "Inline maths", icon: Sigma, before: "$", after: "$", placeholder: "x^2", block: false },
  { label: "Block maths", icon: SquareSigma, before: "$$\n", after: "\n$$", placeholder: "\\int_0^1 x\\,dx", block: true },
];

type Format = (typeof FORMATS)[number];

type Props = {
  busy: boolean;
  /** Receives the typed answer; the composer clears its own draft after the call. */
  onSubmit: (text: string) => void;
  onStop: () => void;
  /** Spans the learner quoted from the tutor's replies; each goes out with its own question. */
  marks: Mark[];
  onRemoveMark: (key: string) => void;
  onChangeQuestion: (key: string, question: string) => void;
  onClearMarks: () => void;
};

type ToolbarProps = {
  busy: boolean;
  preview: boolean;
  onFormat: (format: Format) => void;
  onTogglePreview: () => void;
};

/** Formatting buttons for the answer, and the preview toggle. Buttons keep the textarea's selection on press. */
function ComposerToolbar({ busy, preview, onFormat, onTogglePreview }: ToolbarProps) {
  const keepSelection = (e: SyntheticEvent) => e.preventDefault();
  return (
    <div className="flex items-center gap-1 px-2 pt-1.5">
      {FORMATS.map((f) => {
        const Icon = f.icon;
        return (
          <button
            key={f.label}
            type="button"
            aria-label={f.label}
            title={f.label}
            disabled={busy}
            onMouseDown={keepSelection}
            onClick={() => onFormat(f)}
            className={ICON_BUTTON}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        );
      })}
      <div className="ml-auto flex items-center gap-2">
        <span className="hidden sm:inline text-[11px] text-muted-foreground">Markdown · $maths$ · Esc then Tab to leave</span>
        <button
          type="button"
          aria-label="Preview"
          aria-pressed={preview}
          title="Preview"
          onMouseDown={keepSelection}
          onClick={onTogglePreview}
          className={ICON_BUTTON}
        >
          {preview ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}

/** The learner's answer box for a teaching session, with the selections it will quote and a question for each. */
export function Composer({
  busy,
  onSubmit,
  onStop,
  marks,
  onRemoveMark,
  onChangeQuestion,
  onClearMarks,
}: Props) {
  const [draft, setDraft] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const questions = useRef(new Map<string, HTMLInputElement>());
  const prevCount = useRef(marks.length);
  // Set by Escape, so the next Tab moves focus out instead of indenting.
  const escapeTab = useRef(false);
  // The edit to apply to the textarea once it shows the new value.
  const pending = useRef<Edit | null>(null);
  // Last known caret, kept so toolbar buttons can act while the preview hides the textarea.
  const caret = useRef({ start: 0, end: 0 });
  const [preview, setPreview] = useState(false);
  const [inFence, setInFence] = useState(false);
  const hintId = useId();

  // Grow with the text up to a cap, then scroll.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_FIELD_PX)}px`;
    el.style.overflowY = el.scrollHeight > MAX_FIELD_PX ? "auto" : "hidden";
  }, [draft, preview]);

  // A sent message clears the draft, so the preview and code-fence state go with it.
  useEffect(() => {
    if (draft !== "") return;
    setPreview(false);
    setInFence(false);
  }, [draft]);

  // Restores the selection an edit left behind, once the textarea is showing the edited text.
  useLayoutEffect(() => {
    const el = field.current;
    const edit = pending.current;
    if (!el || !edit) return;
    pending.current = null;
    el.focus();
    el.setSelectionRange(edit.selStart, edit.selEnd);
    remember(el);
  }, [draft, preview]);

  // A newly added quote gets focus on its question field.
  useEffect(() => {
    if (marks.length > prevCount.current) questions.current.get(marks[marks.length - 1].key)?.focus();
    prevCount.current = marks.length;
  }, [marks]);

  const canSend = !busy && (draft.trim() !== "" || marks.some((m) => m.question.trim() !== ""));

  const send = () => {
    if (!canSend) return;
    onSubmit(draft);
    setDraft("");
  };

  const remember = (el: HTMLTextAreaElement) => {
    caret.current = { start: el.selectionStart, end: el.selectionEnd };
    setInFence(insideCodeFence(el.value, el.selectionStart));
  };

  const apply = (edit: Edit) => {
    if (edit.value !== draft) {
      pending.current = edit;
      setDraft(edit.value);
      return;
    }
    const el = field.current;
    if (!el) return;
    el.setSelectionRange(edit.selStart, edit.selEnd);
    remember(el);
  };

  const format = (f: Format) => {
    const start = Math.min(caret.current.start, draft.length);
    const end = Math.min(caret.current.end, draft.length);
    setPreview(false);
    // A fence only counts at the start of a line.
    const before = f.block && start > 0 && draft[start - 1] !== "\n" ? `\n${f.before}` : f.before;
    apply(wrap(draft, start, end, before, f.after, f.placeholder));
  };

  const onFieldKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    const leaving = escapeTab.current;
    escapeTab.current = e.key === "Escape";
    const el = e.currentTarget;
    if (e.key === "Tab" && !leaving) {
      e.preventDefault();
      apply((e.shiftKey ? outdent : indent)(el.value, el.selectionStart, el.selectionEnd));
    } else if (e.key === "Enter" && !e.shiftKey && !insideCodeFence(el.value, el.selectionStart)) {
      e.preventDefault();
      send();
    }
  };

  const onQuestionKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t px-3 pt-2 pb-3">
      {marks.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{`${marks.length} quote${marks.length === 1 ? "" : "s"}`}</span>
            <button
              type="button"
              onClick={onClearMarks}
              className="rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Clear
            </button>
          </div>
          <ul className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
            {marks.map((m, i) => (
              <li key={m.key} className="flex items-start gap-2 rounded-md bg-muted/50 py-1.5 pr-1 pl-2 text-xs">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="truncate border-l-2 border-primary/40 pl-2 text-muted-foreground">{previewText(m.text)}</p>
                  <input
                    ref={(el) => {
                      if (el) questions.current.set(m.key, el);
                      else questions.current.delete(m.key);
                    }}
                    value={m.question}
                    onChange={(e) => onChangeQuestion(m.key, e.target.value)}
                    onKeyDown={onQuestionKey}
                    disabled={busy}
                    placeholder="Your question about this…"
                    aria-label={`Question about quote ${i + 1}`}
                    className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveMark(m.key)}
                  aria-label="Remove quote"
                  className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex flex-col rounded-2xl border bg-background shadow-sm focus-within:ring-2 focus-within:ring-ring/50"
      >
        <ComposerToolbar
          busy={busy}
          preview={preview}
          onFormat={format}
          onTogglePreview={() => setPreview((p) => !p)}
        />
        <div className="flex items-end gap-2 pr-2">
          {preview ? (
            <div className="max-h-[160px] min-h-11 w-full overflow-y-auto px-3 py-3 text-sm [&_p]:whitespace-pre-wrap">
              {draft.trim() === "" ? <p className="text-muted-foreground">Nothing to preview</p> : <ChatMarkdown text={draft} />}
            </div>
          ) : (
            <>
              <textarea
                ref={field}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  remember(e.target);
                }}
                onKeyDown={onFieldKey}
                onKeyUp={(e) => remember(e.currentTarget)}
                onClick={(e) => remember(e.currentTarget)}
                onSelect={(e) => remember(e.currentTarget)}
                onBlur={() => {
                  escapeTab.current = false;
                }}
                rows={1}
                disabled={busy}
                placeholder={
                  marks.length > 0
                    ? "Anything else? (optional)"
                    : "Answer in your own words. Enter to send, Shift+Enter for a new line"
                }
                aria-label="Your answer"
                aria-describedby={hintId}
                className={cn(
                  "block min-h-11 w-full resize-none bg-transparent px-3 pt-3 pb-3 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60",
                  inFence && "font-mono",
                )}
              />
              <span id={hintId} className="sr-only">
                Tab inserts an indent. Press Escape then Tab to move focus out.
              </span>
            </>
          )}
          {busy ? (
            <button type="button" onClick={onStop} aria-label="Stop" className={`${ROUND_BUTTON} mb-1.5`}>
              <Square className="size-3.5 fill-current" aria-hidden />
            </button>
          ) : (
            <button type="submit" aria-label="Send" disabled={!canSend} className={`${ROUND_BUTTON} mb-1.5`}>
              <ArrowUp className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
