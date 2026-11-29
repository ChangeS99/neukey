import { useEffect, useId, useState } from "react";
import { Check, Code2, Copy, GitBranch } from "lucide-react";

type MermaidBlockProps = {
  code: string;
  streaming?: boolean;
};

/** Renders a fenced `mermaid` block to SVG via a lazy-loaded Mermaid instance, with a Code toggle and streaming fallback. */
export function MermaidBlock({ code, streaming = false }: MermaidBlockProps) {
  const rawId = useId();
  const renderId = `mermaid-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [view, setView] = useState<"diagram" | "code">("diagram");
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (streaming) return;
    let cancelled = false;
    setError(null);

    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        if (cancelled) return;
        const isDark = document.documentElement.classList.contains("dark");
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "default",
        });
        const { svg: rendered } = await mermaid.render(renderId, code);
        if (!cancelled) {
          setSvg(rendered);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setSvg(null);
          setError("Couldn't render diagram");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, renderId, streaming]);

  const copy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const showCode = streaming || view === "code" || Boolean(error) || !svg;

  return (
    <div className="my-3 overflow-hidden rounded-md border bg-background">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">Mermaid</span>
          {streaming && <span>Rendering diagram…</span>}
          {!streaming && error && <span>{error}</span>}
        </div>
        <div className="flex items-center gap-1">
          {!streaming && !error && svg && (
            <button
              type="button"
              onClick={() => setView((v) => (v === "diagram" ? "code" : "diagram"))}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-accent hover:text-foreground"
            >
              {view === "diagram" ? (
                <>
                  <Code2 className="size-3.5" aria-hidden />
                  Code
                </>
              ) : (
                <>
                  <GitBranch className="size-3.5" aria-hidden />
                  Diagram
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-accent hover:text-foreground"
          >
            {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {showCode ? (
        <pre className="m-0 overflow-x-auto p-3 text-xs leading-relaxed">
          <code>{code}</code>
        </pre>
      ) : (
        <div
          className="overflow-x-auto p-3 [&_svg]:mx-auto [&_svg]:max-w-full"
          // SVG is produced by mermaid with securityLevel: "strict".
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
}
