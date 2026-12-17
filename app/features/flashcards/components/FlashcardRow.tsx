import { ChevronDown, ChevronUp, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CardSummary, Flashcard } from "@/lib/api/flashcards";
import { cn } from "@/lib/utils";
import { useSetCardSuspended } from "../hooks/use-flashcards";
import { formatDue } from "../utility/interval";
import { previewText, typeLabel } from "../utility/flashcard-types";

type Props = {
  flashcard: Flashcard;
  selected: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Move within the key point's deck order; undefined at the ends (button disabled). */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
};

/** Human name for a card key, used in labels and screen-reader text. */
export function cardKeyLabel(key: string): string {
  if (key === "fwd") return "Front to back";
  if (key === "rev") return "Back to front";
  const gap = /^c(\d+)$/.exec(key);
  return gap ? `Gap ${gap[1]}` : key;
}

/** Earliest due time among active cards, or null when every card is suspended. */
function nextDueOf(cards: CardSummary[]): string | null {
  const active = cards.filter((c) => !c.suspended).map((c) => c.dueAt);
  if (active.length === 0) return null;
  return active.reduce((a, b) => (new Date(a) <= new Date(b) ? a : b));
}

export function FlashcardRow({ flashcard, selected, onToggleSelect, onEdit, onDelete, onMoveUp, onMoveDown }: Props) {
  const suspend = useSetCardSuspended();
  const preview = previewText(flashcard.type, flashcard.content) || "(empty)";
  const next = nextDueOf(flashcard.cards);

  return (
    <li className={cn("flex flex-col gap-2 rounded-xl border bg-card p-3 transition-colors", selected && "border-primary/50 bg-accent/30")}>
      <div className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggleSelect}
          aria-label={`Select flashcard: ${preview}`}
          className="mt-1 size-4 shrink-0 cursor-pointer rounded border-input accent-primary"
        />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm break-words whitespace-pre-wrap">{preview}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{typeLabel(flashcard.type)}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
              {flashcard.cards.length} {flashcard.cards.length === 1 ? "card" : "cards"}
            </span>
            {next ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5",
                  new Date(next) <= new Date() ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-muted text-muted-foreground",
                )}
              >
                {formatDue(next)}
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">All suspended</span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground"
            onClick={onMoveUp}
            disabled={!onMoveUp}
            aria-label={`Move flashcard up: ${preview}`}
            title="Move up"
          >
            <ChevronUp className="size-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground"
            onClick={onMoveDown}
            disabled={!onMoveDown}
            aria-label={`Move flashcard down: ${preview}`}
            title="Move down"
          >
            <ChevronDown className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit flashcard: ${preview}`}>
            <Pencil className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" onClick={onDelete} aria-label={`Delete flashcard: ${preview}`}>
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <ul className="flex flex-wrap gap-1.5" aria-label="Cards">
        {flashcard.cards.map((card) => {
          const label = cardKeyLabel(card.key);
          return (
            <li key={card.id}>
              <button
                type="button"
                disabled={suspend.isPending}
                aria-pressed={card.suspended}
                aria-label={`${label}: ${card.suspended ? "suspended, resume" : "active, suspend"}`}
                onClick={() => suspend.mutate({ cardId: card.id, suspended: !card.suspended })}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60",
                  card.suspended ? "border-dashed text-muted-foreground line-through" : "hover:bg-accent",
                )}
              >
                {label}
                <span className="no-underline text-muted-foreground" aria-hidden>
                  {card.suspended ? "· suspended" : card.state === "new" ? "· new" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </li>
  );
}
