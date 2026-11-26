import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { BloomLevel, TeachingCheckpoint, TeachingMessage, TeachingSession, TeachingStage } from "@/lib/api";
import { BLOOM_LEVELS, stageLabel } from "./BloomLadder";
import { Composer } from "./Composer";
import { ConversationOutline } from "./ConversationOutline";
import { DiscardSessionDialog } from "./dialog/DiscardSessionDialog";
import { FinishSessionDialog } from "./dialog/FinishSessionDialog";
import { MessageList } from "./MessageList";
import { SessionRail, levelProgress, progressText } from "./SessionRail";
import { useFinishSession, useSetLevel } from "../hooks/use-teaching";
import type { Turn } from "../hooks/use-teaching-stream";
import { buildQuotedMessage, type Mark } from "../utility/quote";

/** Most selections the learner can quote for one question. */
const MAX_MARKS = 6;

const isBloomLevel = (stage: string): stage is BloomLevel => BLOOM_LEVELS.some((l) => l.id === stage);
const isStage = (stage: string): stage is TeachingStage => stage === "review" || isBloomLevel(stage);

type Props = {
  subjectId: string;
  kpId: string;
  /** Null while the opening turn of a new session is still streaming. */
  session: TeachingSession | null;
  messages: TeachingMessage[];
  checkpoints: TeachingCheckpoint[];
  turn: Turn | null;
  busy: boolean;
  /** Resolves true when the message was sent and the tutor answered (or the learner stopped it). */
  onSend: (text: string) => Promise<boolean>;
  onStop: () => void;
  /** Has the tutor open a level the session just moved to for the first time. */
  onOpenLevel: () => void;
  onFinished: () => void;
  recordCount: number;
  onShowRecords: () => void;
};

/**
 * One teaching session: the conversation with its answer box, beside a session rail with the level ladder and finish or
 * discard. On a phone the rail moves into a bottom sheet, opened from a level bar above the conversation.
 */
export function SessionView({
  subjectId,
  kpId,
  session,
  messages,
  checkpoints,
  turn,
  busy,
  onSend,
  onOpenLevel,
  onStop,
  onFinished,
  recordCount,
  onShowRecords,
}: Props) {
  const [discarding, setDiscarding] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const finish = useFinishSession(subjectId, kpId);
  const setLevel = useSetLevel(kpId);
  // Lets addMark read the current count without depending on marks, so MessageList keeps a stable callback.
  const marksRef = useRef(marks);
  useLayoutEffect(() => {
    marksRef.current = marks;
  }, [marks]);

  // Marks point at one session's replies, so they go when the session changes.
  useEffect(() => {
    setMarks((m) => (m.length ? [] : m));
  }, [session?.id]);

  const hasAnswer = messages.some((m) => m.role === "user") || !!turn?.userText;
  const canFinish = session !== null && !busy && !finish.isPending && hasAnswer;
  const saved = checkpoints.map((c) => c.stage).filter(isStage);
  const visited = [...new Set(messages.map((m) => m.level).filter(isStage))];
  const reviewLocked = !checkpoints.some((c) => isBloomLevel(c.stage));
  const reviewCheckpoint = checkpoints.find((c) => c.stage === "review");
  const reached = new Set<TeachingStage>([...visited, ...(session ? [session.level] : [])]);
  const workedLevel: BloomLevel = [...BLOOM_LEVELS].reverse().find((l) => reached.has(l.id))?.id ?? "remember";

  const current: TeachingStage = session?.level ?? "remember";
  const progress = levelProgress(current);

  const addMark = useCallback((mark: Omit<Mark, "question"> & { question?: string }) => {
    if (marksRef.current.length >= MAX_MARKS) {
      toast("You can quote up to 6 selections");
      return;
    }
    setMarks((ms) => (ms.length >= MAX_MARKS ? ms : [...ms, { ...mark, question: mark.question ?? "" }]));
  }, []);

  const changeQuestion = (key: string, question: string) => {
    setMarks((ms) => ms.map((m) => (m.key === key ? { ...m, question } : m)));
  };

  const submit = async (draft: string) => {
    const asksSomething = marks.some((m) => m.question.trim() !== "");
    if (!session || busy || (!draft.trim() && !asksSomething)) return;
    const text = buildQuotedMessage(marks, draft);
    // Marks stay put when the send fails, so the learner can try again.
    if (await onSend(text)) setMarks([]);
  };

  const finishSession = async (note: boolean) => {
    if (!session) return;
    try {
      await finish.mutateAsync({ sessionId: session.id, note });
      setFinishing(false);
      onFinished();
    } catch {
      // The mutation's onError already shows a toast; the dialog stays open so the learner can retry.
    }
  };

  // The rail is shown twice (in the sheet on a phone, in the column on wider screens). Actions from the sheet close it first.
  const railProps: ComponentProps<typeof SessionRail> = {
    current,
    disabled: !session || setLevel.isPending || busy,
    onSelect: (stage) => {
      setSheetOpen(false);
      if (!session) return;
      // A level with no messages yet opens with the tutor's first question, so the learner does not have to ask for it.
      const fresh = stage !== session.level && !visited.includes(stage);
      setLevel.mutate({ sessionId: session.id, level: stage }, { onSuccess: () => fresh && onOpenLevel() });
    },
    reviewLocked,
    saved,
    visited,
    saving: session && setLevel.isPending ? session.level : null,
    canFinish,
    canDiscard: !!session && !busy,
    finishing: finish.isPending,
    onFinish: () => {
      setSheetOpen(false);
      setFinishing(true);
    },
    onDiscard: () => {
      setSheetOpen(false);
      setDiscarding(true);
    },
    recordCount,
    onShowRecords: () => {
      setSheetOpen(false);
      onShowRecords();
    },
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="m-2 flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-left md:hidden"
          >
            <span className="shrink-0 rounded-full bg-accent px-2 text-[11px] font-medium text-accent-foreground">
              {stageLabel(current)}
            </span>
            <span className="flex shrink-0 gap-1" aria-hidden>
              {Array.from({ length: progress.t }, (_, i) => {
                const filled = i < progress.n;
                const last = i === progress.t - 1;
                return (
                  <span
                    key={i}
                    className={cn(
                      "h-1.5 w-3 rounded-full",
                      filled ? "bg-primary" : last ? "border border-dashed border-primary" : "bg-border",
                    )}
                  />
                );
              })}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{progressText(progress)}</span>
            <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary">
              <span className="hidden sm:inline">Session</span>
              <span className="sr-only sm:hidden">Open session panel</span>
              <ChevronDown className="size-3.5" aria-hidden />
            </span>
          </button>

          <MessageList messages={messages} turn={turn} marks={marks} onAddMark={addMark} />

          <Composer
            busy={busy || !session}
            onSubmit={(text) => void submit(text)}
            onStop={onStop}
            marks={marks}
            onRemoveMark={(key) => setMarks(marks.filter((m) => m.key !== key))}
            onChangeQuestion={changeQuestion}
            onClearMarks={() => setMarks([])}
          />
        </div>

        <div className="hidden min-h-0 flex-col gap-4 overflow-y-auto md:flex">
          <div className="shrink-0 rounded-xl border bg-card p-4">
            <SessionRail {...railProps} />
          </div>
          <div className="flex min-h-64 flex-1 flex-col rounded-xl border bg-card p-4">
            <ConversationOutline messages={messages} />
          </div>
        </div>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom">
          <SheetTitle className="sr-only">Session</SheetTitle>
          <SheetDescription className="sr-only">
            Pick a level, finish or discard the session, or open past records.
          </SheetDescription>
          <SessionRail {...railProps} />
          <div className="mt-3 flex flex-col border-t pt-3">
            <ConversationOutline messages={messages} onNavigate={() => setSheetOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      {discarding && session && (
        <DiscardSessionDialog kpId={kpId} sessionId={session.id} open onClose={() => setDiscarding(false)} />
      )}

      {finishing && (
        <FinishSessionDialog
          open
          onClose={() => setFinishing(false)}
          pending={finish.isPending}
          level={workedLevel}
          review={reviewCheckpoint?.verdicts ?? null}
          onConfirm={(note) => void finishSession(note)}
        />
      )}
    </div>
  );
}
