import { useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import type { PanelRequest } from "../utility/edit-panel";

const COPY = {
  link: { title: "Link", label: "URL", placeholder: "https://example.com", math: false },
  image: { title: "Image", label: "Image URL", placeholder: "https://example.com/picture.png", math: false },
  "inline-math": { title: "Inline maths", label: "LaTeX", placeholder: "x^2 + y^2 = z^2", math: true },
  "block-math": { title: "Block maths", label: "LaTeX", placeholder: "\\int_0^1 x^2\\,dx", math: true },
} as const;

type Props = { request: PanelRequest; onClose: () => void };

/**
 * Inline form shown under the toolbar for links, images and formulas.
 * Enter applies, Escape cancels. Maths shows a live KaTeX preview.
 */
export function EditPanel({ request, onClose }: Props) {
  const copy = COPY[request.kind];
  const [value, setValue] = useState(request.value);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  const preview = useMemo(() => {
    if (!copy.math || value.trim() === "") return null;
    try {
      return katex.renderToString(value, {
        displayMode: request.kind === "block-math",
        throwOnError: true,
      });
    } catch (e) {
      return e instanceof Error ? e.message.replace(/^KaTeX parse error: /, "") : "Invalid LaTeX";
    }
  }, [copy.math, request.kind, value]);
  const invalid = copy.math && value.trim() !== "" && preview !== null && !preview.startsWith("<span");

  const canApply = value.trim() !== "" && !invalid;
  const submit = () => {
    if (!canApply) return;
    request.apply(value.trim());
    onClose();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const fieldClass =
    "w-full rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-ring/50";
  const btn = "rounded-md border px-2.5 py-1 text-sm hover:bg-muted";

  return (
    <div
      role="group"
      aria-label={copy.title}
      className="flex flex-col gap-2 border-b bg-muted/30 p-2"
    >
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {`${copy.title}: ${copy.label}`}
        {copy.math ? (
          <textarea
            ref={field}
            rows={request.kind === "block-math" ? 3 : 1}
            value={value}
            placeholder={copy.placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            spellCheck={false}
            className={`${fieldClass} resize-y font-mono`}
          />
        ) : (
          <input
            ref={field}
            type="url"
            value={value}
            placeholder={copy.placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            className={fieldClass}
          />
        )}
      </label>

      {copy.math && value.trim() !== "" && (
        <div aria-live="polite" className="min-h-8 overflow-x-auto rounded-md border bg-background px-2 py-1.5">
          {invalid ? (
            <span className="text-xs text-destructive">{preview}</span>
          ) : (
            <span dangerouslySetInnerHTML={{ __html: preview ?? "" }} />
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={!canApply}
          onClick={submit}
          className={`${btn} bg-foreground text-background hover:bg-foreground/90 disabled:opacity-50`}
        >
          {request.remove ? "Update" : "Insert"}
        </button>
        <button type="button" onClick={onClose} className={btn}>
          Cancel
        </button>
        {request.remove && (
          <button
            type="button"
            onClick={() => {
              request.remove?.();
              onClose();
            }}
            className={`${btn} ml-auto text-destructive`}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
