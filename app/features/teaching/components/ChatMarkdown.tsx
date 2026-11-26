import { memo, type HTMLAttributes } from "react";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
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

const languages = { bash, sh: bash, shell: bash, json, python, sql, typescript, ts: typescript, js: typescript };

/** Links open in a new tab. Module-level so their identity is stable across renders. */
const plainComponents = {
  a: (p: HTMLAttributes<HTMLAnchorElement> & ExtraProps) => <a {...p} target="_blank" rel="noreferrer noopener" />,
};

/**
 * Renders a tutor reply or a saved summary: GitHub-flavoured Markdown, `$…$` / `$$…$$` maths and
 * highlighted code. Raw HTML is not rendered (react-markdown's default), so
 * model output can't inject markup. Loaded lazily, so KaTeX and highlight.js
 * stay out of the main bundle.
 */
/** Memoised on its text, so typing in the composer does not re-parse every reply (KaTeX and highlighting are slow). */
export default memo(function ChatMarkdown({ text }: { text: string }) {
  return (
    <div className="chat-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { throwOnError: false }],
          [rehypeHighlight, { languages, detect: false }],
        ]}
        components={plainComponents}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
