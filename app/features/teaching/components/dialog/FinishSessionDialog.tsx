import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/Modal";
import type { BloomLevel, LevelVerdict } from "@/lib/api";
import { BLOOM_LEVELS, BloomBadge } from "../BloomLadder";
import ChatMarkdown from "../ChatMarkdown";
import { VerdictChip } from "../VerdictChip";

type Props = {
  open: boolean;
  onClose: () => void;
  /** True while the finish request runs: the dialog locks and the button shows a spinner. */
  pending: boolean;
  /** The highest Bloom level the learner worked at. */
  level: BloomLevel;
  /** Review's verdicts, or null when no review checkpoint exists. */
  review: LevelVerdict[] | null;
  onConfirm: (note: boolean) => void;
};

const primaryButton =
  "inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60";
const secondaryButton =
  "inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm hover:bg-accent disabled:opacity-60";

/** The highest reviewed level that is solid with every lower reviewed level also solid. Unreviewed levels are skipped. */
export function verifiedLevelOf(review: LevelVerdict[]): BloomLevel | null {
  let verified: BloomLevel | null = null;
  for (const { id } of BLOOM_LEVELS) {
    const verdict = review.find((v) => v.level === id)?.verdict;
    if (verdict === undefined) continue;
    if (verdict !== "solid") break;
    verified = id;
  }
  return verified;
}

/** Confirms finishing a session: the levels reached and verified, and whether to also write a revision note. */
export function FinishSessionDialog({ open, onClose, pending, level, review, onConfirm }: Props) {
  const [note, setNote] = useState(true);

  const verified = review ? verifiedLevelOf(review) : null;
  const label = pending
    ? note
      ? "Writing record and note…"
      : "Writing record…"
    : review
      ? "Finish"
      : "Finish anyway";

  return (
    <Modal open={open} onClose={onClose} title="Finish session" locked={pending}>
      <p className="text-sm text-muted-foreground">The tutor will save a summary of what you covered.</p>

      <div className="flex flex-col gap-2 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <span>Level you worked at:</span>
          <BloomBadge level={level} />
        </p>

        {review ? (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <span>Verified level:</span>
              {verified ? (
                <BloomBadge level={verified} />
              ) : (
                <span className="text-xs text-muted-foreground">none yet</span>
              )}
            </p>
            <ul aria-label="Review verdicts" className="flex flex-col gap-2">
              {BLOOM_LEVELS.flatMap(({ id, label: name }) => {
                const item = review.find((v) => v.level === id);
                if (!item) return [];
                return [
                  <li key={id} className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium">{name}</span>
                      <VerdictChip verdict={item.verdict} />
                    </div>
                    {item.summary && (
                      <div className="line-clamp-2 text-xs text-muted-foreground">
                        <ChatMarkdown text={item.summary} />
                      </div>
                    )}
                  </li>,
                ];
              })}
            </ul>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">Run Review to check your levels before finishing.</p>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={note}
          disabled={pending}
          onChange={(e) => setNote(e.target.checked)}
          className="size-4 rounded border accent-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
        Write a revision note from this session
      </label>

      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onClose} disabled={pending} className={secondaryButton}>
          Cancel
        </button>
        <button type="button" onClick={() => onConfirm(note)} disabled={pending} className={primaryButton}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {label}
        </button>
      </div>
    </Modal>
  );
}
