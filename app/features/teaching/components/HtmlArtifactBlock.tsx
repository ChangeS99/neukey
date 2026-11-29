import { useEffect, useId, useMemo, useState } from "react";
import { Check, Code2, Copy, Eye, Maximize2 } from "lucide-react";
import { Modal } from "@/components/Modal";

type HtmlArtifactBlockProps = {
  code: string;
  streaming?: boolean;
};

const CSP_META =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:;">`;

function buildSrcDoc(code: string, id: string, isDark: boolean): string {
  const baseStyle = `<style>
    :root { color-scheme: ${isDark ? "dark" : "light"}; }
    html, body {
      margin: 0;
      padding: 12px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      background: transparent;
      color: ${isDark ? "#e5e7eb" : "#111827"};
    }
  </style>`;
  const resizeScript = `<script>
    (function () {
      var id = ${JSON.stringify(id)};
      function postHeight() {
        var h = Math.max(document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
        window.parent.postMessage({ type: "neukey-artifact-height", id: id, height: h }, "*");
      }
      window.addEventListener("load", postHeight);
      if (typeof ResizeObserver !== "undefined") {
        new ResizeObserver(postHeight).observe(document.documentElement);
      }
      setTimeout(postHeight, 50);
    })();
  </script>`;
  return `<!doctype html><html><head><meta charset="utf-8">${CSP_META}${baseStyle}</head><body>${code}${resizeScript}</body></html>`;
}

/**
 * Renders a fenced `html` block inside a sandboxed iframe (`sandbox="allow-scripts"` without `allow-same-origin`)
 * with a strict CSP and a Preview / Code / Expand toggle.
 */
export function HtmlArtifactBlock({ code, streaming = false }: HtmlArtifactBlockProps) {
  const id = useId();
  const [view, setView] = useState<"preview" | "code">("preview");
  const [expanded, setExpanded] = useState(false);
  const [height, setHeight] = useState(240);
  const [copied, setCopied] = useState(false);

  const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const srcDoc = useMemo(() => buildSrcDoc(code, id, isDark), [code, id, isDark]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; id?: unknown; height?: unknown } | null;
      if (!data || data.type !== "neukey-artifact-height" || data.id !== id) return;
      if (typeof data.height === "number" && Number.isFinite(data.height)) {
        setHeight(Math.min(480, Math.max(120, Math.ceil(data.height))));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id]);

  const copy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const showCode = streaming || view === "code";

  return (
    <div className="my-3 overflow-hidden rounded-md border bg-background">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">HTML</span>
          {streaming && <span>Rendering preview…</span>}
        </div>
        <div className="flex items-center gap-1">
          {!streaming && (
            <>
              <button
                type="button"
                onClick={() => setView((v) => (v === "preview" ? "code" : "preview"))}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-accent hover:text-foreground"
              >
                {view === "preview" ? (
                  <>
                    <Code2 className="size-3.5" aria-hidden />
                    Code
                  </>
                ) : (
                  <>
                    <Eye className="size-3.5" aria-hidden />
                    Preview
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-accent hover:text-foreground"
              >
                <Maximize2 className="size-3.5" aria-hidden />
                Expand
              </button>
            </>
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
        <iframe
          title="HTML artifact preview"
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          style={{ height }}
          className="w-full border-0 bg-transparent"
        />
      )}

      <Modal open={expanded} onClose={() => setExpanded(false)} title="HTML Preview" className="sm:max-w-4xl">
        <iframe
          title="HTML artifact expanded preview"
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="h-[70vh] w-full rounded-md border bg-transparent"
        />
      </Modal>
    </div>
  );
}
