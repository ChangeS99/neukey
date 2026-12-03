import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { BookmarkPlus, Check, Loader2, Send, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { explainFlashcard, flashcardsApi, type ExplainMessage, type QueueItem } from "@/lib/api/flashcards";
import { errorMessage } from "@/lib/api";

const ChatMarkdown = lazy(() => import("@/features/teaching/components/ChatMarkdown"));

type Props = {
  item: QueueItem;
  open: boolean;
  onClose: () => void;
  onNotesSaved: (flashcardId: string, notes: string) => void;
};

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true,
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

function useExplainChat(item: QueueItem, open: boolean) {
  const [messages, setMessages] = useState<ExplainMessage[]>([]);
  const [streaming, setStreaming] = useState("");
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const startedKeyRef = useRef<string | null>(null);

  const runExplain = async (history: ExplainMessage[]) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);
    setStreaming("");
    let acc = "";
    try {
      await explainFlashcard(
        item.flashcardId,
        { cardKey: item.key, messages: history },
        {
          onDelta: (delta) => {
            acc += delta;
            setStreaming(acc);
          },
          onError: (msg) => toast.error(msg),
        },
        ac.signal,
      );
      if (!ac.signal.aborted && acc.trim()) {
        setMessages([...history, { role: "assistant", content: acc }]);
      }
    } catch (err) {
      if (!ac.signal.aborted) {
        toast.error(await errorMessage(err, "Couldn't explain this card"));
      }
    } finally {
      if (!ac.signal.aborted) {
        setStreaming("");
        setLoading(false);
      }
    }
  };

  // Start an initial explanation once per card; closing/reopening or resizing keeps the existing chat.
  const cardKey = `${item.flashcardId}:${item.key}`;
  useEffect(() => {
    if (startedKeyRef.current && startedKeyRef.current !== cardKey) {
      abortRef.current?.abort();
      startedKeyRef.current = null;
      setMessages([]);
      setStreaming("");
    }
    if (!open) return;
    if (startedKeyRef.current === cardKey) return;
    startedKeyRef.current = cardKey;
    setMessages([]);
    setStreaming("");
    void runExplain([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cardKey]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const sendMessage = (text: string) => {
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    void runExplain(next);
  };

  return { messages, streaming, loading, sendMessage };
}

type ChatBodyProps = {
  item: QueueItem;
  chat: ReturnType<typeof useExplainChat>;
  onClose: () => void;
  onNotesSaved: (flashcardId: string, notes: string) => void;
  showClose?: boolean;
};

function ExplainChatBody({ item, chat, onClose, onNotesSaved, showClose = true }: ChatBodyProps) {
  const { messages, streaming, loading, sendMessage } = chat;
  const [input, setInput] = useState("");
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [confirmIdx, setConfirmIdx] = useState<number | null>(null);
  const [savedIdx, setSavedIdx] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setConfirmIdx(null);
    setSavedIdx(null);
  }, [item.flashcardId, item.key]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length, streaming]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    sendMessage(text);
  };

  const commitNote = async (idx: number, content: string, mode: "append" | "replace") => {
    setSavingIdx(idx);
    setConfirmIdx(null);
    const nextNotes =
      mode === "append" && item.notes.trim() ? `${item.notes.trim()}\n\n---\n\n${content}` : content;
    try {
      const updated = await flashcardsApi.updateNotes(item.flashcardId, nextNotes);
      onNotesSaved(item.flashcardId, updated.notes);
      setSavedIdx(idx);
      toast.success("Saved to flashcard note");
    } catch (err) {
      toast.error(await errorMessage(err, "Couldn't save note"));
    } finally {
      setSavingIdx(null);
    }
  };

  const handleAddClick = (idx: number, content: string) => {
    if (item.notes.trim()) {
      setConfirmIdx(confirmIdx === idx ? null : idx);
    } else {
      void commitNote(idx, content, "replace");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {showClose && (
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="size-4 text-primary" aria-hidden />
            Explain card
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg, idx) =>
          msg.role === "user" ? (
            <div key={idx} className="ml-6 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
              {msg.content}
            </div>
          ) : (
            <div key={idx} className="group relative rounded-lg border bg-muted/30 p-3 text-sm">
              <Suspense fallback={<p className="whitespace-pre-wrap">{msg.content}</p>}>
                <ChatMarkdown text={msg.content} />
              </Suspense>

              <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                {confirmIdx === idx ? (
                  <>
                    <span className="text-xs text-muted-foreground">Note exists:</span>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      variant="outline"
                      disabled={savingIdx === idx}
                      onClick={() => void commitNote(idx, msg.content, "append")}
                    >
                      Append
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      variant="outline"
                      disabled={savingIdx === idx}
                      onClick={() => void commitNote(idx, msg.content, "replace")}
                    >
                      Replace
                    </Button>
                    <Button type="button" size="sm" className="h-7 px-2 text-xs" variant="ghost" onClick={() => setConfirmIdx(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    variant="outline"
                    disabled={savingIdx === idx}
                    onClick={() => handleAddClick(idx, msg.content)}
                  >
                    {savedIdx === idx ? (
                      <>
                        <Check className="size-3" aria-hidden />
                        Added
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="size-3" aria-hidden />
                        {savingIdx === idx ? "Saving…" : "Add as note"}
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          ),
        )}

        {loading && (
          <div className="rounded-lg border bg-muted/30 p-3 text-sm">
            {streaming ? (
              <Suspense fallback={<p className="whitespace-pre-wrap">{streaming}</p>}>
                <ChatMarkdown text={streaming} streaming />
              </Suspense>
            ) : (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Thinking…
              </div>
            )}
          </div>
        )}
      </div>

      <form onSubmit={send} className="flex items-center gap-2 border-t p-3">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a follow-up…"
          disabled={loading}
          className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" size="icon" className="size-9" disabled={loading || !input.trim()} aria-label="Send">
          <Send className="size-4" aria-hidden />
        </Button>
      </form>
    </div>
  );
}

/** Temporary per-card AI explanation chat: side-by-side on desktop, Sheet drawer on mobile. */
export function ExplainSidebar({ item, open, onClose, onNotesSaved }: Props) {
  const isDesktop = useIsDesktop();
  const chat = useExplainChat(item, open);

  if (!open) return null;

  if (isDesktop) {
    return (
      <aside
        aria-label="Explain flashcard"
        className="flex h-[32rem] w-[26rem] shrink-0 flex-col overflow-hidden rounded-xl border bg-card"
      >
        <ExplainChatBody item={item} chat={chat} onClose={onClose} onNotesSaved={onNotesSaved} />
      </aside>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-b px-4 py-3">
          <SheetTitle className="flex items-center gap-2 text-sm">
            <Sparkles className="size-4 text-primary" aria-hidden />
            Explain card
          </SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1">
          <ExplainChatBody item={item} chat={chat} onClose={onClose} onNotesSaved={onNotesSaved} showClose={false} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
