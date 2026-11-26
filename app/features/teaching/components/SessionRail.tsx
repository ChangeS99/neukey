import { Check, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TeachingStage } from "@/lib/api";
import { BLOOM_LEVELS, BLOOM_TARGET, BloomLadder, stageLabel } from "./BloomLadder";

/** Where the current level stands against the suggested target. */
export function levelProgress(current: TeachingStage) {
  const levelIndex =
    current === "review" ? BLOOM_LEVELS.length - 1 : BLOOM_LEVELS.findIndex((l) => l.id === current);
  const targetIndex = BLOOM_LEVELS.findIndex((l) => l.id === BLOOM_TARGET);
  return {
    n: levelIndex + 1,
    t: targetIndex + 1,
    reached: current === "review" || levelIndex >= targetIndex,
    targetLabel: stageLabel(BLOOM_TARGET),
  };
}

/** The progress sentence for a level, such as "2 of 3 to Apply". */
export function progressText(progress: ReturnType<typeof levelProgress>) {
  return progress.reached ? "Goal reached" : `${progress.n} of ${progress.t} to ${progress.targetLabel}`;
}

type Props = {
  current: TeachingStage;
  onSelect: (stage: TeachingStage) => void;
  disabled: boolean;
  reviewLocked: boolean;
  saved: TeachingStage[];
  visited: TeachingStage[];
  saving: TeachingStage | null;
  canFinish: boolean;
  canDiscard: boolean;
  finishing: boolean;
  onFinish: () => void;
  onDiscard: () => void;
  recordCount: number;
  onShowRecords: () => void;
};

/** The session's side panel: the level ladder, finish and discard, and a link to past records. The caller provides the box. */
export function SessionRail({
  current,
  onSelect,
  disabled,
  reviewLocked,
  saved,
  visited,
  saving,
  canFinish,
  canDiscard,
  finishing,
  onFinish,
  onDiscard,
  recordCount,
  onShowRecords,
}: Props) {
  const progress = levelProgress(current);

  return (
    <div className="flex flex-col">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Session</h3>
          <span className="text-xs text-muted-foreground">{progressText(progress)}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">Pick the level the tutor teaches at.</p>
        <div className="mt-3">
          <BloomLadder
            orientation="vertical"
            current={current}
            onSelect={onSelect}
            disabled={disabled}
            reviewLocked={reviewLocked}
            saved={saved}
            visited={visited}
            saving={saving}
          />
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-1.5 border-t pt-3">
        <Button className="w-full gap-2" disabled={!canFinish} onClick={onFinish}>
          <Check aria-hidden />
          {finishing ? "Saving..." : "Finish session"}
        </Button>
        <Button variant="ghost" className="w-full gap-2" disabled={!canDiscard} onClick={onDiscard}>
          <X aria-hidden />
          Discard
        </Button>
      </div>

      <div className="mt-3 border-t pt-3">
        <button
          type="button"
          onClick={onShowRecords}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Past records
          <span className="flex items-center gap-1.5">
            <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{recordCount}</span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </span>
        </button>
      </div>
    </div>
  );
}
