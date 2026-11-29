import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, MessageSquareQuote } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TeachingMessage } from "@/lib/api";
import ChatMarkdown from "./ChatMarkdown";
import { CopyButton } from "./CopyButton";
import type { Turn } from "../hooks/use-teaching-stream";
import { splitQuotedMessage, selectionToMarkdown, type Mark } from "../utility/quote";

type Props = {
  messages: TeachingMessage[];
  turn: Turn | null;
  /** The spans the learner has quoted for the next question. */
  marks: Mark[];
  onAddMark: (mark: Mark) => void;
};

/** A selection the learner can quote: its range, and where the "Ask about this" button sits in the wrapper. */
type Floating = { range: Range; top: number; left: number };

/** Within this distance of the bottom the view follows new text; beyond FAR the "Jump to latest" button shows. */
const NEAR_PX = 80;
const FAR_PX = 200;
/** Height of the floating button plus its gap above the selection, and half its width for side clamping. */
const BUTTON_RISE_PX = 36;
const BUTTON_HALF_PX = 64;

const USER_BUBBLE = "ml-auto max-w-[85%] rounded-2xl bg-muted px-3 py-2 text-sm [&_p]:whitespace-pre-wrap";
const ASSISTANT_BLOCK = "max-w-full pl-6 text-sm";

/** A learner's message: any quoted blocks it starts with, shown small above the text. Memoised so saved messages skip re-rendering. */
const UserBubble = memo(function UserBubble({ text }: { text: string }) {
  const { items, body } = splitQuotedMessage(text);
  return (
    <div className={USER_BUBBLE}>
      {items.map((item, i) => (
        <div key={i}>
          <div className="mb-2 max-h-16 overflow-hidden border-l-2 border-primary/40 pl-2 text-xs whitespace-normal text-muted-foreground [mask-image:linear-gradient(to_bottom,black_55%,transparent)] [&_pre]:my-0 [&_pre]:p-1.5">
            <ChatMarkdown text={item.quote} />
          </div>
          {item.question && <p className="mb-2 text-sm">{item.question}</p>}
        </div>
      ))}
      {body && <ChatMarkdown text={body} />}
    </div>
  );
});

/** A saved tutor reply, with a copy button. Its id lets the outline scroll to it. Memoised so a streaming turn does not re-render it. */
const AssistantMessage = memo(function AssistantMessage({ message }: { message: TeachingMessage }) {
  return (
    <div id={`msg-${message.id}`} data-quotable="" className={cn(ASSISTANT_BLOCK, "group scroll-mt-4")}>
      <ChatMarkdown text={message.text} />
      {/* Copy shows on hover or keyboard focus on wide screens; touch screens have no hover, so it stays visible there. */}
      <div className="mt-1 md:opacity-0 md:transition-opacity md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <CopyButton text={message.text} />
      </div>
    </div>
  );
});

/** The conversation of a teaching session, with the turn in progress at the end. Only this list scrolls. */
export const MessageList = memo(function MessageList({ messages, turn, marks, onAddMark }: Props) {
  const log = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  // Whether the view was near the bottom before the latest update. Only scroll events change it, so growing content does not.
  const nearBottom = useRef(true);
  const lastUserText = useRef<string | undefined>(undefined);
  const [showJump, setShowJump] = useState(false);
  const [floating, setFloating] = useState<Floating | null>(null);

  const distance = (el: HTMLDivElement) => el.scrollHeight - el.scrollTop - el.clientHeight;

  const onScroll = () => {
    const el = log.current;
    if (!el) return;
    setFloating(null);
    const d = distance(el);
    nearBottom.current = d <= NEAR_PX;
    if (d > FAR_PX) setShowJump(true);
    else if (d <= NEAR_PX) setShowJump(false);
  };

  // Shows the "Ask about this" button when a span inside one saved reply is selected.
  const onSelect = () => {
    const el = log.current;
    const box = wrap.current;
    const sel = window.getSelection();
    if (!el || !box || !sel || sel.isCollapsed || sel.rangeCount === 0) return setFloating(null);

    const range = sel.getRangeAt(0);
    const quotable = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest("[data-quotable]") ?? null;
    const block = quotable(range.startContainer);
    if (!block || block !== quotable(range.endContainer) || !el.contains(block)) return setFloating(null);
    if (!selectionToMarkdown(range)) return setFloating(null);

    const rect = range.getBoundingClientRect();
    const origin = box.getBoundingClientRect();
    const center = rect.left + rect.width / 2 - origin.left;
    setFloating({
      range: range.cloneRange(),
      top: Math.max(4, rect.top - origin.top - BUTTON_RISE_PX),
      left: Math.min(Math.max(center, BUTTON_HALF_PX), origin.width - BUTTON_HALF_PX),
    });
  };

  // Escape dismisses the button wherever the focus is.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFloating(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Keep the newest text in view while it streams, but only for a reader who was already at the bottom.
  // The learner's own new message always scrolls to the bottom.
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    const sent = !!turn?.userText && turn.userText !== lastUserText.current;
    lastUserText.current = turn?.userText;
    if (sent) nearBottom.current = true;
    if (nearBottom.current) el.scrollTop = el.scrollHeight;
    setShowJump(distance(el) > FAR_PX);
  }, [messages.length, turn?.assistantText, turn?.userText]);

  // Paints every quoted span with the CSS Custom Highlight API, so the marks stay visible while the learner reads on.
  useEffect(() => {
    if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
    const ranges = marks.flatMap((m) => (m.range ? [m.range] : []));
    if (ranges.length) CSS.highlights.set("teach-mark", new Highlight(...ranges));
    else CSS.highlights.delete("teach-mark");
    return () => {
      CSS.highlights.delete("teach-mark");
    };
  }, [marks]);

  const addSelection = () => {
    if (!floating) return;
    onAddMark({ key: crypto.randomUUID(), text: selectionToMarkdown(floating.range), range: floating.range, question: "" });
    window.getSelection()?.removeAllRanges();
    setFloating(null);
  };

  const jump = () => log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });

  const empty = messages.length === 0 && !turn;

  return (
    <div ref={wrap} className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={log}
        data-message-log=""
        onScroll={onScroll}
        onMouseUp={onSelect}
        onKeyUp={onSelect}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
      >
        {empty && (
          <p className="m-auto text-center text-sm text-muted-foreground">
            The tutor will open with a question about this key point.
          </p>
        )}

        {messages.map((m) =>
          m.role === "user" ? <UserBubble key={m.id} text={m.text} /> : <AssistantMessage key={m.id} message={m} />,
        )}

        {turn?.userText && <UserBubble text={turn.userText} />}

        {turn && (
          <div className={ASSISTANT_BLOCK} aria-live="polite">
            {turn.assistantText ? (
              <ChatMarkdown text={turn.assistantText} streaming />
            ) : (
              <p className="text-muted-foreground">{turn.status ?? "Thinking..."}</p>
            )}
            {turn.assistantText && turn.status && <p className="mt-1 text-xs text-muted-foreground">{turn.status}</p>}
            {turn.notices.map((n, i) => (
              <p key={i} className="mt-1 text-xs text-muted-foreground">
                {n}
              </p>
            ))}
          </div>
        )}
      </div>

      {floating && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={addSelection}
          style={{ top: floating.top, left: floating.left }}
          className="absolute z-10 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs shadow-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <MessageSquareQuote className="size-3.5" aria-hidden />
          Ask about this
        </button>
      )}

      {showJump && (
        <button
          type="button"
          aria-label="Jump to latest"
          onClick={jump}
          className="absolute bottom-3 left-1/2 inline-flex size-8 -translate-x-1/2 items-center justify-center rounded-full border bg-background shadow-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <ArrowDown className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
});
