import { lazy, Suspense } from "react";
import DOMPurify from "dompurify";
import katex from "katex";
import "katex/dist/katex.min.css";

const ChatMarkdown = lazy(() => import("@/features/teaching/components/ChatMarkdown"));

const HTML_BLOCK_RE = /^<(p|ul|ol|pre|blockquote|h[1-6]|div|img|span|a|strong|em|code|s)\b/i;

function decodeAttr(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function renderMathNodes(html: string): string {
  return html.replace(/<(span|div)\b([^>]*)>\s*<\/\1>/gi, (match, _tag, attrs: string) => {
    const typeMatch = /data-type=["'](inline-math|block-math)["']/i.exec(attrs);
    const latexMatch = /data-latex=(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    if (!typeMatch || !latexMatch) return match;
    const displayMode = typeMatch[1] === "block-math";
    const latex = decodeAttr(latexMatch[1] ?? latexMatch[2] ?? "");
    const rendered = katex.renderToString(latex, { throwOnError: false, displayMode });
    return displayMode ? `<div class="my-2">${rendered}</div>` : rendered;
  });
}

function sanitizeHtml(html: string): string {
  const clean =
    typeof window !== "undefined"
      ? DOMPurify.sanitize(html, {
          ADD_ATTR: ["target", "rel", "data-type", "data-latex"],
        })
      : html.replace(/<script[\s\S]*?<\/script>/gi, "");

  return renderMathNodes(
    clean.replace(/<a\b(?![^>]*\btarget=)/gi, '<a target="_blank" rel="noreferrer noopener" '),
  );
}

/**
 * Renders flashcard rich text (HTML from Tiptap, including links, images, and KaTeX math)
 * or Markdown/plain text (from AI generation).
 */
export function FlashcardRichText({ text, className }: { text: string; className?: string }) {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (HTML_BLOCK_RE.test(trimmed)) {
    return (
      <div
        className={`chat-md break-words ${className ?? ""}`}
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(trimmed) }}
      />
    );
  }

  return (
    <div className={className}>
      <Suspense fallback={<span className="break-words whitespace-pre-wrap">{text}</span>}>
        <ChatMarkdown text={text} />
      </Suspense>
    </div>
  );
}
