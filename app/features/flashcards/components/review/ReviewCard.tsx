import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FormEvent } from "react";
import { MoreHorizontal, Pencil, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { CardResponse, GradeResult, QueueItem, Rating, ReviewResult, Segment } from "@/lib/api/flashcards";
import { kpHref } from "@/lib/stores/tabs";
import { cn } from "@/lib/utils";
import { useCheckAnswer, useReviewCard } from "../../hooks/use-flashcards";
import { formatInterval } from "../../utility/interval";
import { FlashcardRichText } from "../FlashcardRichText";

const RATINGS: { rating: Rating; label: string }[] = [
  { rating: 1, label: "Again" },
  { rating: 2, label: "Hard" },
  { rating: 3, label: "Good" },
  { rating: 4, label: "Easy" },
];

const MAX_DURATION_MS = 3_600_000;

function shuffledIndices(length: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

type NextDueKey = keyof QueueItem["nextDue"];

type Props = {
  item: QueueItem;
  /** Called with the saved review once the server accepts it. Unused in read-only revise, which saves nothing. */
  onAnswered?: (item: QueueItem, result: ReviewResult) => void;
  /** Revise mode: never POST a rating — advancing calls onNext instead, ratings are hidden. */
  readOnly?: boolean;
  onNext?: () => void;
  nextLabel?: string;
  onEdit?: () => void;
  onExplain?: () => void;
  explaining?: boolean;
};

/** One card: reveal mode (show, then rate 1 to 4), type mode (type, check, continue), or choice mode (pick, continue). */
export function ReviewCard({ item, onAnswered, readOnly = false, onNext, nextLabel, onEdit, onExplain, explaining = false }: Props) {
  const { render } = item;
  const isType = render.mode === "type";
  const isChoice = render.mode === "choice";
  const startedAt = useRef(Date.now());
  const [phase, setPhase] = useState<"question" | "shown" | "checked">("question");
  const [answers, setAnswers] = useState<string[]>(() => Array.from({ length: render.blanks }, () => ""));
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [grade, setGrade] = useState<GradeResult | null>(null);
  // Shuffle choice display order once per card while keeping original indices for server grading.
  const choiceOrder = useMemo(
    () => (isChoice ? shuffledIndices(render.choices?.length ?? 0) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.cardId, isChoice, render.choices?.length],
  );
  const check = useCheckAnswer();
  const review = useReviewCard();
  const busy = check.isPending || review.isPending;

  const submit = async (response: CardResponse, easy = false) => {
    if (readOnly) {
      onNext?.();
      return;
    }
    if (busy) return;
    try {
      const result = await review.mutateAsync({
        cardId: item.cardId,
        input: {
          response,
          durationMs: Math.min(MAX_DURATION_MS, Math.max(0, Date.now() - startedAt.current)),
          ...(easy ? { easy: true } : {}),
        },
      });
      onAnswered?.(item, result);
    } catch {
      /* the hook shows the error toast; the learner can try again */
    }
  };

  const onCheck = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    try {
      const result = await check.mutateAsync({ cardId: item.cardId, answers });
      setGrade(result);
      setPhase("checked");
    } catch {
      /* toast shown by the hook */
    }
  };

  const onPickChoice = async (index: number) => {
    if (busy || phase !== "question") return;
    const nextAnswers = [String(index)];
    setSelectedChoice(index);
    setAnswers(nextAnswers);
    try {
      const result = await check.mutateAsync({ cardId: item.cardId, answers: nextAnswers });
      setGrade(result);
      setPhase("checked");
    } catch {
      setSelectedChoice(null);
      /* toast shown by the hook */
    }
  };

  // Keyboard: Space reveals, 1 to 4 rate (or 1..6 pick choice), Enter continues after a check. Inputs keep their own keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || busy) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      const onControl = !!target?.closest("button, a");
      if (isChoice && phase === "question" && /^[1-6]$/.test(e.key)) {
        const displayIdx = Number(e.key) - 1;
        const origIdx = choiceOrder[displayIdx];
        if (origIdx !== undefined) {
          e.preventDefault();
          void onPickChoice(origIdx);
        }
        return;
      }
      if (!isType && !isChoice && phase === "question" && e.key === " ") {
        if (onControl) return; // Let the focused control handle Space natively.
        e.preventDefault();
        setPhase("shown");
        return;
      }
      if (!readOnly && !isType && !isChoice && phase === "shown" && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        void submit({ kind: "reveal", rating: Number(e.key) as Rating });
        return;
      }
      if ((isType || isChoice) && phase === "checked" && e.key === "Enter" && !onControl) {
        e.preventDefault();
        void submit({ kind: "type", answers });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // submit reads the latest answers and busy state through the closure on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isType, isChoice, phase, busy, answers, render.choices, readOnly]);

  const shownAnswer = phase === "shown" || phase === "checked";
  const liveText =
    phase === "checked" && grade
      ? grade.grade === "correct"
        ? "Correct."
        : grade.grade === "almost"
          ? "Almost. Check the spelling of the highlighted answers."
          : "Not quite. Review the expected answers."
      : "";

  return (
    <article aria-label="Flashcard" className="flex flex-col gap-6 rounded-xl border bg-card p-5 sm:p-8">
      <div className="flex items-start justify-between gap-2">
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground"
        >
          <a
            href={`/subjects/${encodeURIComponent(item.subjectId)}`}
            className="max-w-full truncate hover:text-foreground hover:underline"
            title={item.subjectTitle}
          >
            {item.subjectTitle}
          </a>
          {item.kpPath.map((node) => (
            <span key={node.id} className="inline-flex min-w-0 max-w-full items-center gap-1">
              <span aria-hidden className="shrink-0">›</span>
              <a
                href={kpHref(item.subjectId, node.id, "flashcards")}
                className={cn(
                  "max-w-full truncate hover:text-foreground hover:underline",
                  node.id === item.kpId && "font-medium text-foreground/80",
                )}
                title={node.title}
              >
                {node.title}
              </a>
            </span>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1">
          {shownAnswer && onExplain && (
            <Button type="button" variant={explaining ? "secondary" : "outline"} size="sm" className="h-7 px-2 text-xs" onClick={onExplain}>
              <Sparkles className="size-3.5" aria-hidden />
              Explain
            </Button>
          )}
          {onEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Card options"
                  className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <MoreHorizontal className="size-4" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil className="size-4" aria-hidden />
                  Edit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {isType ? (
        <form onSubmit={onCheck} className="flex flex-col gap-6" aria-describedby={`${item.cardId}-help`}>
          <QuestionText segments={render.question} inputs={{ answers, setAnswers, disabled: phase === "checked" }} />
          {phase === "question" && (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy} className="min-h-11 px-5">
                {check.isPending ? "Checking…" : "Check"}
              </Button>
            </div>
          )}
          <p id={`${item.cardId}-help`} className="sr-only">
            Type your answer in each box, then press Enter to check.
          </p>
        </form>
      ) : isChoice ? (
        <div className="flex flex-col gap-5">
          <QuestionText segments={render.question} />
          <div className="flex flex-col gap-2" role="group" aria-label="Choices">
            {choiceOrder.map((origIdx, displayIdx) => {
              const choice = render.choices?.[origIdx] ?? "";
              const picked = selectedChoice === origIdx;
              const isCorrect = render.answerIndex === origIdx;
              const checked = phase === "checked";
              return (
                <button
                  key={origIdx}
                  type="button"
                  disabled={busy || checked}
                  onClick={() => void onPickChoice(origIdx)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default",
                    !checked && "hover:bg-accent",
                    checked && isCorrect && "border-emerald-500 bg-emerald-500/15 font-medium text-emerald-700 dark:text-emerald-300",
                    checked && picked && !isCorrect && "border-destructive bg-destructive/15 text-destructive",
                    checked && !picked && !isCorrect && "opacity-60",
                  )}
                >
                  <kbd className="inline-flex size-6 shrink-0 items-center justify-center rounded border bg-background text-xs font-medium text-muted-foreground">
                    {displayIdx + 1}
                  </kbd>
                  <FlashcardRichText text={choice} className="min-w-0 flex-1" />
                </button>
              );
            })}
          </div>
          {phase === "checked" && render.extra && (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{render.extra}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <QuestionText segments={render.question} />
        </div>
      )}

      {isType && phase === "checked" && grade && <TypeResults grade={grade} />}

      {!isChoice && shownAnswer && (
        <div className="flex flex-col gap-3 border-t pt-5">
          <div className="text-lg leading-relaxed break-words">
            <SegmentsView segments={render.answer} />
          </div>
          {render.extra && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{render.extra}</p>}
        </div>
      )}

      {shownAnswer && item.notes.trim() !== "" && (
        <div className="rounded-lg border bg-muted/30 px-4 py-3">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Note</p>
          <FlashcardRichText text={item.notes} className="text-sm" />
        </div>
      )}

      <p role="status" aria-live="polite" className="sr-only">
        {liveText}
      </p>

      {!isType && !isChoice && phase === "question" && (
        <div className="flex justify-center">
          <Button onClick={() => setPhase("shown")} disabled={busy} className="min-h-11 px-6" aria-keyshortcuts="Space">
            Show answer <kbd className="ml-2 hidden rounded border border-primary-foreground/40 px-1 text-xs sm:inline">Space</kbd>
          </Button>
        </div>
      )}

      {!isType && !isChoice && phase === "shown" && readOnly && (
        <div className="flex justify-end">
          <Button onClick={() => onNext?.()} className="min-h-11 px-6">
            {nextLabel ?? "Next card"}
          </Button>
        </div>
      )}

      {!isType && !isChoice && phase === "shown" && !readOnly && (
        <RatingButtons item={item} disabled={busy} onRate={(rating) => void submit({ kind: "reveal", rating })} />
      )}

      {(isType || isChoice) && phase === "checked" && (
        <div className="flex flex-wrap justify-end gap-2">
          {!readOnly && grade?.grade === "correct" && (
            <Button variant="outline" onClick={() => void submit({ kind: "type", answers }, true)} disabled={busy} className="min-h-11">
              Easy
            </Button>
          )}
          <Button onClick={() => void submit({ kind: "type", answers })} disabled={busy} className="min-h-11 px-6" aria-keyshortcuts="Enter">
            {readOnly ? (nextLabel ?? "Next card") : review.isPending ? "Saving…" : "Continue"}{" "}
            <kbd className="ml-2 hidden rounded border border-primary-foreground/40 px-1 text-xs sm:inline">Enter</kbd>
          </Button>
        </div>
      )}
    </article>
  );
}

/** Question text with inline inputs for type mode, or dashed boxes for reveal mode. */
function QuestionText({
  segments,
  inputs,
}: {
  segments: Segment[];
  inputs?: { answers: string[]; setAnswers: (a: string[]) => void; disabled: boolean };
}) {
  if (segments.every((s) => s.kind !== "blank")) {
    const combined = segments.map((s) => (s.kind === "text" || s.kind === "mark" ? s.text : "")).join("");
    return <FlashcardRichText text={combined} className="text-lg leading-relaxed" />;
  }
  const nodes: ReactNode[] = [];
  let blank = 0;
  segments.forEach((s, i) => {
    if (s.kind === "text") nodes.push(<span key={i}>{s.text}</span>);
    else if (s.kind === "mark") nodes.push(<span key={i}>{s.text}</span>);
    else if (inputs) {
      const n = blank++;
      const hint = s.hint;
      nodes.push(
        <input
          key={i}
          value={inputs.answers[n] ?? ""}
          disabled={inputs.disabled}
          onChange={(e) => inputs.setAnswers(inputs.answers.map((a, j) => (j === n ? e.target.value : a)))}
          aria-label={`Answer ${n + 1}${hint ? `, hint: ${hint}` : ""}`}
          placeholder={hint ?? "Type here"}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus={n === 0}
          className="mx-1 inline-block min-w-[6rem] rounded-md border border-input bg-background px-2 py-1 align-baseline outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-80"
        />,
      );
    } else {
      nodes.push(
        <span key={i} aria-label="Hidden answer" className="mx-0.5 rounded border border-dashed px-2 text-muted-foreground">
          {s.hint ? `[${s.hint}]` : "[…]"}
        </span>,
      );
    }
  });
  return <p className="text-lg leading-relaxed break-words whitespace-pre-wrap">{nodes}</p>;
}

function SegmentsView({ segments }: { segments: Segment[] }) {
  if (segments.every((s) => s.kind !== "blank")) {
    const combined = segments.map((s) => (s.kind === "text" || s.kind === "mark" ? s.text : "")).join("");
    return <FlashcardRichText text={combined} />;
  }
  return (
    <>
      {segments.map((s, i) =>
        s.kind === "mark" ? (
          <mark key={i} className="rounded bg-amber-200/80 px-0.5 font-medium text-foreground dark:bg-amber-500/35">
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.kind === "blank" ? "[…]" : s.text}</span>
        ),
      )}
    </>
  );
}

const GRADE_LABEL = { correct: "Correct", almost: "Almost", wrong: "Incorrect" } as const;

/** Per-blank result, with the expected answer, so the learner sees what was wrong. */
function TypeResults({ grade }: { grade: GradeResult }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-sm">
      {grade.blanks.map((b, i) => (
        <div key={i} className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{GRADE_LABEL[b.result]}</span>
          <span className="text-muted-foreground">
            You wrote {b.given ? <q className="text-foreground">{b.given}</q> : "nothing"}
          </span>
          {b.result !== "correct" && (
            <span className="text-muted-foreground">
              Expected <q className="text-foreground">{b.expected}</q>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function RatingButtons({ item, disabled, onRate }: { item: QueueItem; disabled: boolean; onRate: (r: Rating) => void }) {
  const now = Date.now();
  return (
    <div role="group" aria-label="Rate how well you knew it" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {RATINGS.map(({ rating, label }) => (
        <Button
          key={rating}
          variant={rating === 1 ? "outline" : rating === 3 ? "default" : "secondary"}
          disabled={disabled}
          onClick={() => onRate(rating)}
          aria-label={`${label}, next review in ${formatInterval(item.nextDue[String(rating) as NextDueKey], now)}, key ${rating}`}
          className={cn("h-auto min-h-14 flex-col gap-0.5 py-2")}
        >
          <span className="font-medium">{label}</span>
          <span className="text-xs opacity-80">
            {formatInterval(item.nextDue[String(rating) as NextDueKey], now)} <span className="hidden sm:inline">· {rating}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}
