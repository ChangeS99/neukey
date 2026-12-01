import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Check, Sparkles, Square, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useCreateFlashcardsBulk, useGenerateFlashcards } from "@/features/flashcards/hooks/use-flashcards";
import { FLASHCARD_TYPE_OPTIONS, asRecord, previewText, typeLabel } from "@/features/flashcards/utility/flashcard-types";
import type { Draft, FlashcardType } from "@/lib/api/flashcards";

type Props = {
  kpId: string;
  selection: string | null;
  onClose: () => void;
};

const DEFAULT_TYPES: FlashcardType[] = ["basic", "cloze", "type_in", "multiple_choice"];
const MAX_GUIDANCE = 500;

function draftBackPreview(draft: Draft): string {
  const c = asRecord(draft.content);
  if (draft.type === "multiple_choice" && Array.isArray(c.choices) && typeof c.answerIndex === "number") {
    const ans = c.choices[c.answerIndex];
    return typeof ans === "string" ? ans : "";
  }
  if (typeof c.back === "string") return c.back;
  if (typeof c.extra === "string") return c.extra;
  return "";
}

/** Modal to generate flashcards with AI from highlighted note text, with count/guidance options and draft preview. */
export function GenerateFlashcardsFromSelectionDialog({ kpId, selection, onClose }: Props) {
  return (
    <Dialog open={selection !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Generate flashcards from selection</DialogTitle>
          <DialogDescription>
            Choose how many cards to generate, card types, and any extra instructions.
          </DialogDescription>
        </DialogHeader>
        {selection !== null && <Body kpId={kpId} selection={selection} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ kpId, selection, onClose }: { kpId: string; selection: string; onClose: () => void }) {
  const gen = useGenerateFlashcards(kpId);
  const createAll = useCreateFlashcardsBulk(kpId);
  const [countMode, setCountMode] = useState<"exact" | "auto">("auto");
  const [count, setCount] = useState("5");
  const [types, setTypes] = useState<FlashcardType[]>(DEFAULT_TYPES);
  const [guidance, setGuidance] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const countModeName = useId();
  const guidanceId = useId();

  const toggleType = (type: FlashcardType) => {
    setFormError(null);
    setTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
  };

  const start = (e: FormEvent) => {
    e.preventDefault();
    if (types.length === 0) {
      setFormError("Pick at least one card type.");
      return;
    }
    const parsedCount = Number.parseInt(count, 10);
    if (countMode === "exact" && (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 30)) {
      setFormError("Enter a number from 1 to 30.");
      return;
    }
    setFormError(null);
    setDismissedIds(new Set());
    gen.start({
      sources: { notes: false, records: false, subPoints: false },
      selection,
      count: countMode === "auto" ? "auto" : parsedCount,
      types,
      ...(guidance.trim() ? { guidance: guidance.trim() } : {}),
    });
  };

  const drafts = (gen.drafts ?? []).filter((d) => !dismissedIds.has(d.id));

  const acceptAll = async () => {
    if (drafts.length === 0) return;
    try {
      await createAll.mutateAsync(drafts.map((d) => ({ type: d.type, content: d.content })));
      toast.success(`Added ${drafts.length} ${drafts.length === 1 ? "flashcard" : "flashcards"}`);
      onClose();
    } catch {
      /* the hook shows the error toast */
    }
  };

  if (gen.running) {
    return (
      <div className="flex flex-col gap-3 py-2">
        <p className="text-sm font-medium">{gen.steps[gen.steps.length - 1] ?? "Generating flashcards…"}</p>
        {gen.notices.map((n, i) => (
          <p key={i} className="text-xs text-muted-foreground">
            {n}
          </p>
        ))}
        <div>
          <Button type="button" variant="outline" size="sm" onClick={gen.stop} className="gap-1.5">
            <Square className="size-3.5" aria-hidden />
            Stop
          </Button>
        </div>
      </div>
    );
  }

  if (gen.drafts !== null) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Preview ({drafts.length} {drafts.length === 1 ? "card" : "cards"})
          </p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={gen.reset}>
              Back
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={drafts.length === 0 || createAll.isPending}
              onClick={() => void acceptAll()}
              className="gap-1.5"
            >
              <Check className="size-4" aria-hidden />
              {createAll.isPending ? "Saving…" : `Accept all (${drafts.length})`}
            </Button>
          </div>
        </div>

        {drafts.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">All drafts dismissed.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {drafts.map((d) => {
              const front = previewText(d.type, d.content) || "(empty)";
              const back = draftBackPreview(d);
              return (
                <li key={d.id} className="flex items-start justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      {typeLabel(d.type)}
                    </span>
                    <p className="font-medium break-words whitespace-pre-wrap">{front}</p>
                    {back && <p className="text-muted-foreground break-words whitespace-pre-wrap">{back}</p>}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Discard draft"
                    onClick={() => setDismissedIds((prev) => new Set(prev).add(d.id))}
                  >
                    <X className="size-4" aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={start} className="flex flex-col gap-4">
      <div className="rounded-md border bg-muted/40 p-2.5 text-xs text-muted-foreground">
        <p className="line-clamp-3 whitespace-pre-wrap">{selection}</p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Number of cards</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name={countModeName}
            checked={countMode === "auto"}
            onChange={() => setCountMode("auto")}
            className="size-4 accent-primary"
          />
          <span>Let AI decide (up to 30)</span>
        </label>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={countModeName}
              checked={countMode === "exact"}
              onChange={() => setCountMode("exact")}
              className="size-4 accent-primary"
            />
            <span>Exact number</span>
          </label>
          <Input
            type="number"
            min={1}
            max={30}
            value={count}
            disabled={countMode !== "exact"}
            onFocus={() => setCountMode("exact")}
            onChange={(e) => setCount(e.target.value)}
            aria-label="Exact number of cards"
            className="h-8 w-20"
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Card types</legend>
        <div className="flex flex-wrap gap-1.5">
          {FLASHCARD_TYPE_OPTIONS.map((opt) => {
            const active = types.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleType(opt.value)}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  active ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={guidanceId} className="text-sm font-medium">
          Additional instructions <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id={guidanceId}
          rows={2}
          maxLength={MAX_GUIDANCE}
          value={guidance}
          onChange={(e) => setGuidance(e.target.value)}
          placeholder='e.g. "I want cards that are practical examples"'
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </div>

      {gen.error && <p className="text-sm text-destructive">{gen.error.message}</p>}
      {formError && <p className="text-sm text-destructive">{formError}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" className="gap-1.5">
          <Sparkles className="size-4" aria-hidden />
          Generate
        </Button>
      </div>
    </form>
  );
}
