import { Check, ClipboardCheck, Loader2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BloomLevel, TeachingStage } from "@/lib/api";

export const BLOOM_LEVELS: { id: BloomLevel; label: string }[] = [
  { id: "remember", label: "Remember" },
  { id: "understand", label: "Understand" },
  { id: "apply", label: "Apply" },
  { id: "analyze", label: "Analyze" },
  { id: "evaluate", label: "Evaluate" },
  { id: "create", label: "Create" },
];

/** The suggested level to reach before finishing a session. */
export const BLOOM_TARGET: BloomLevel = "apply";

/** The display name of a Bloom level, or of Review. */
export const stageLabel = (stage: TeachingStage) =>
  stage === "review" ? "Review" : (BLOOM_LEVELS.find((l) => l.id === stage)?.label ?? stage);

/** Shared state of one step, the same for both orientations. */
type StepInfo = {
  stage: TeachingStage;
  label: string;
  isCurrent: boolean;
  isSaving: boolean;
  isSaved: boolean;
  isVisited: boolean;
  target: boolean;
  locked: boolean;
  title: string;
};

/**
 * Six steps of Bloom's taxonomy, then Review. The learner picks the stage the tutor teaches at; the suggested target is
 * marked. Levels up to `current` are reached, and every level is reached once `current` is the review. With `onSelect`,
 * each step is a button. `saved` and `visited` mark stages with a saved summary or with messages; `saving` marks the
 * stage whose summary is being written. `reviewLocked` keeps the Review step disabled until a level has a saved summary.
 * `orientation="vertical"` draws the steps as a column of rows for the session rail.
 */
export function BloomLadder({
  current,
  onSelect,
  disabled,
  reviewLocked = false,
  saved = [],
  visited = [],
  saving = null,
  orientation = "horizontal",
}: {
  current: TeachingStage;
  onSelect?: (stage: TeachingStage) => void;
  disabled?: boolean;
  reviewLocked?: boolean;
  saved?: TeachingStage[];
  visited?: TeachingStage[];
  saving?: TeachingStage | null;
  orientation?: "horizontal" | "vertical";
}) {
  const currentIndex =
    current === "review" ? BLOOM_LEVELS.length - 1 : BLOOM_LEVELS.findIndex((l) => l.id === current);

  /** The state and text of one step, shared by both orientations. */
  const info = (stage: TeachingStage, label: string, target = false, locked = false): StepInfo => {
    const isSaved = saved.includes(stage);
    const title = locked
      ? "Review unlocks once a level has a saved summary"
      : stage === "review"
        ? "Check the levels you covered"
        : `Teach at the ${label} level${isSaved ? " (summary saved)" : ""}`;
    return {
      stage,
      label,
      target,
      locked,
      title,
      isCurrent: stage === current,
      isSaving: saving === stage,
      isSaved,
      isVisited: visited.includes(stage),
    };
  };

  /** The screen-reader and visual status marks that follow a step's label. */
  const statusMarks = (s: StepInfo, withCheck: boolean) => (
    <>
      {s.target && <span className="sr-only"> (target)</span>}
      {withCheck && !s.isSaving && s.isSaved && <span className="sr-only"> (summary saved)</span>}
      {!s.isSaving && !s.isSaved && s.isVisited && (
        <>
          <span aria-hidden className="size-1 rounded-full bg-current opacity-70" />
          <span className="sr-only"> (visited)</span>
        </>
      )}
    </>
  );

  /** One step as a horizontal pill. */
  const pillStep = (s: StepInfo, reached: boolean) => {
    const pill = cn(
      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
      s.isCurrent
        ? "border-primary bg-primary text-primary-foreground"
        : reached
          ? "border-primary/40 bg-primary/10 text-primary"
          : "text-muted-foreground",
      s.target && "ring-1 ring-primary/60 ring-offset-1 ring-offset-background",
    );
    const content = (
      <>
        {s.isSaving && <Loader2 className="size-3 animate-spin" aria-hidden />}
        {s.isSaving ? `Saving ${s.label}...` : s.label}
        {!s.isSaving && s.isSaved && <Check className="size-3" aria-hidden />}
        {statusMarks(s, true)}
      </>
    );
    return (
      <li key={s.stage} aria-current={s.isCurrent ? "step" : undefined} className={cn(s.stage === "review" && "ml-1")}>
        {onSelect ? (
          <button
            type="button"
            onClick={() => !s.isCurrent && onSelect(s.stage)}
            disabled={disabled || s.locked}
            aria-pressed={s.isCurrent}
            aria-busy={s.isSaving || undefined}
            title={s.title}
            className={cn(
              pill,
              !s.isCurrent && "hover:border-primary/60 hover:text-primary",
              "cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            {content}
          </button>
        ) : (
          <span className={pill} aria-busy={s.isSaving || undefined}>
            {content}
          </span>
        )}
      </li>
    );
  };

  /** One step as a row: a numbered dot, the label, and a connector down to the next step. */
  const rowStep = (s: StepInfo, reached: boolean, ordinal: number | null, connector: boolean) => {
    const dot = cn(
      "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums",
      s.isCurrent
        ? "border-primary bg-primary text-primary-foreground"
        : reached
          ? "border-primary/40 bg-accent text-accent-foreground"
          : "border-border text-muted-foreground",
      s.target && !s.isCurrent && "border-dashed border-primary",
    );
    const dotContent = s.isSaving ? (
      <Loader2 className="size-3.5 animate-spin" aria-hidden />
    ) : s.isSaved ? (
      <Check className="size-3.5" aria-hidden />
    ) : ordinal === null ? (
      s.locked ? (
        <Lock className="size-3.5" aria-hidden />
      ) : (
        <ClipboardCheck className="size-3.5" aria-hidden />
      )
    ) : (
      ordinal
    );
    const body = (
      <>
        <span className={dot} aria-hidden>
          {dotContent}
        </span>
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 text-sm",
            s.isCurrent ? "font-semibold text-foreground" : reached ? "text-foreground" : "text-muted-foreground",
          )}
        >
          <span className="truncate">{s.isSaving ? `Saving ${s.label}...` : s.label}</span>
          {statusMarks(s, true)}
          {s.isCurrent && (
            <span className="rounded-full bg-primary px-1.5 text-[10px] font-medium text-primary-foreground">Now</span>
          )}
          {s.target && !s.isCurrent && (
            <span className="rounded-full bg-accent px-1.5 text-[10px] font-medium text-accent-foreground">Goal</span>
          )}
        </span>
      </>
    );
    const row = "flex w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-left";
    return (
      <li key={s.stage} aria-current={s.isCurrent ? "step" : undefined} className="flex flex-col">
        {onSelect ? (
          <button
            type="button"
            onClick={() => !s.isCurrent && onSelect(s.stage)}
            disabled={disabled || s.locked}
            aria-pressed={s.isCurrent}
            aria-busy={s.isSaving || undefined}
            title={s.title}
            className={cn(
              row,
              "cursor-pointer transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            {body}
          </button>
        ) : (
          <div className={row} aria-busy={s.isSaving || undefined}>
            {body}
          </div>
        )}
        {connector && (
          <span
            aria-hidden
            className={cn(
              "ml-[17.25px] block h-1.5 w-[1.5px]",
              s.isCurrent || reached ? "bg-primary/50" : "bg-border",
            )}
          />
        )}
      </li>
    );
  };

  if (orientation === "vertical") {
    const levelCount = BLOOM_LEVELS.length;
    return (
      <ol aria-label="Bloom's taxonomy level" className="flex flex-col">
        {BLOOM_LEVELS.map((level, i) =>
          rowStep(
            info(level.id, level.label, level.id === BLOOM_TARGET),
            i <= currentIndex,
            i + 1,
            i < levelCount - 1,
          ),
        )}
        {(onSelect || current === "review") && (
          <>
            <li role="separator" className="my-1 border-t" />
            {rowStep(info("review", "Review", false, reviewLocked), false, null, false)}
          </>
        )}
      </ol>
    );
  }

  return (
    <ol aria-label="Bloom's taxonomy level" className="flex flex-wrap items-center gap-1.5">
      {BLOOM_LEVELS.map((level, i) =>
        pillStep(info(level.id, level.label, level.id === BLOOM_TARGET), i <= currentIndex),
      )}
      {(onSelect || current === "review") && pillStep(info("review", "Review", false, reviewLocked), false)}
    </ol>
  );
}

/** A small label for the stage a session or record reached. */
export function BloomBadge({ level }: { level: TeachingStage }) {
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      {stageLabel(level)}
    </span>
  );
}
