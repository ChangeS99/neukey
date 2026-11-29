import { Children, isValidElement, memo, useMemo, type HTMLAttributes, type ReactNode } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import "katex/dist/katex.min.css";
import { HtmlArtifactBlock } from "./HtmlArtifactBlock";
import { MermaidBlock } from "./MermaidBlock";

const languages = { bash, sh: bash, shell: bash, json, python, sql, typescript, ts: typescript, js: typescript };

/** Extracts plain text from React children (handling `<span>` tokens added by rehype-highlight). */
function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return extractText(node.props.children);
  return "";
}

function makeComponents(streaming: boolean): Components {
  return {
    a: (p: HTMLAttributes<HTMLAnchorElement> & ExtraProps) => <a {...p} target="_blank" rel="noreferrer noopener" />,
    pre: ({ children, ...props }) => {
      const child = Children.toArray(children)[0];
      if (isValidElement<{ className?: string; children?: ReactNode }>(child)) {
        const className = child.props.className ?? "";
        if (className.includes("language-mermaid")) {
          return <MermaidBlock code={extractText(child.props.children).replace(/\n$/, "")} streaming={streaming} />;
        }
        if (className.includes("language-html")) {
          return <HtmlArtifactBlock code={extractText(child.props.children).replace(/\n$/, "")} streaming={streaming} />;
        }
      }
      return <pre {...props}>{children}</pre>;
    },
  };
}

/**
 * Renders a tutor reply or a saved summary: GitHub-flavoured Markdown, `$…$` / `$$…$$` maths,
 * highlighted code, Mermaid diagrams (` ```mermaid `), and sandboxed HTML previews (` ```html `).
 * Loaded lazily, so KaTeX, highlight.js and Mermaid stay out of the main bundle.
 */
/** Memoised on its text and streaming flag, so typing in the composer does not re-parse every reply. */
export default memo(function ChatMarkdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const components = useMemo(() => makeComponents(streaming), [streaming]);

  return (
    <div className="chat-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { throwOnError: false }],
          [rehypeHighlight, { languages, detect: false }],
        ]}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
