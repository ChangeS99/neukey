import { useEffect, useState } from "react";
import { Check, Circle, Layers, Loader2, Minus, RotateCcw, Sparkles, Square } from "lucide-react";
import { Modal } from "@/components/Modal";
import type { ExpandDepth, KeyPointTreeItem } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCreateKeyPointTree, useGenerateStream } from "../../hooks/use-key-points";
import { GeneratedTreeForm } from "../forms/GeneratedTreeForm";

type GenerateKeyPointsDialogProps = {
  subjectId: string;
  subjectTitle: string;
  parentId: string | null;
  parentTitle?: string;
  isOutline: boolean;
  open: boolean;
  onClose: () => void;
  onAccepted: (parentId: string | null) => void;
};

/** Drafts key points with the LLM, previews them, and saves the ones the user keeps. */
export function GenerateKeyPointsDialog({
  open,
  onClose,
  subjectId,
  subjectTitle,
  parentId,
  parentTitle,
  isOutline,
  onAccepted,
}: GenerateKeyPointsDialogProps) {
  const title = isOutline ? `Generate outline for ${subjectTitle}` : `Expand ${parentTitle ?? subjectTitle}`;
  const stream = useGenerateStream(subjectId);
  const create = useCreateKeyPointTree(subjectId);
  const { reset } = stream;
  const busy = stream.running || create.isPending;

  // Each opening starts fresh: the last draft and its progress are dropped on close.
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  return (
    <Modal open={open} onClose={onClose} title={title} className="sm:max-w-2xl" locked={busy}>
      <GenerateKeyPointsForm
        isOutline={isOutline}
        parentId={parentId}
        onClose={onClose}
        onAccepted={onAccepted}
        stream={stream}
        create={create}
      />
    </Modal>
  );
}

type GenerateStream = ReturnType<typeof useGenerateStream>;
type CreateTree = ReturnType<typeof useCreateKeyPointTree>;

type GenerateKeyPointsFormProps = {
  isOutline: boolean;
  parentId: string | null;
  onClose: () => void;
  onAccepted: (parentId: string | null) => void;
  stream: GenerateStream;
  create: CreateTree;
};

const OUTLINE_COPY =
  "Drafts a syllabus for this subject from the web and the key points you already have. Nothing is saved until you accept.";
const EXPAND_COPY = "Suggests subtopics one level below this key point. Nothing is saved until you accept.";

const primaryButton =
  "inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60";
const secondaryButton =
  "inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm hover:bg-accent disabled:opacity-60";
const field = "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/50";

function GenerateKeyPointsForm({ isOutline, parentId, onClose, onAccepted, stream, create }: GenerateKeyPointsFormProps) {
  const [guidance, setGuidance] = useState("");
  const { running, steps, notices, result, error, elapsed, run, stop } = stream;
  const busy = running || create.isPending;

  const generate = () => void run({ parentId, guidance: guidance.trim() || undefined });

  const accept = async (items: KeyPointTreeItem[]) => {
    try {
      await create.mutateAsync({ parentId, items });
      onAccepted(parentId);
      onClose();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  const guidanceInput = (
    <textarea
      value={guidance}
      onChange={(e) => setGuidance(e.target.value)}
      disabled={running}
      maxLength={500}
      rows={2}
      placeholder="e.g. focus on exam topics, skip history"
      className={`resize-none disabled:opacity-60 ${field}`}
    />
  );

  if (running) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex justify-end text-sm tabular-nums text-muted-foreground">{elapsed}s</div>
        <ol className="flex flex-col gap-2 rounded-md border p-3">
          {buildRows(steps, running).map((row, i) => (
            <StepRow key={`${i}-${row.label}`} row={row} />
          ))}
        </ol>
        {notices.map((text, i) => (
          <p key={i} className="text-xs text-muted-foreground">
            {text}
          </p>
        ))}
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Guidance (optional)
          {guidanceInput}
        </label>
        <div className="flex justify-end">
          <button type="button" onClick={stop} className={secondaryButton}>
            <Square className="size-4" aria-hidden />
            Stop
          </button>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{isOutline ? OUTLINE_COPY : EXPAND_COPY}</p>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Guidance (optional)
          {guidanceInput}
        </label>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end">
          <button type="button" onClick={generate} disabled={busy} className={primaryButton}>
            <Sparkles className="size-4" aria-hidden />
            Generate
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {notices.map((text, i) => (
        <p key={i} className="text-xs text-muted-foreground">
          {text}
        </p>
      ))}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Guidance</summary>
        <div className="mt-2">{guidanceInput}</div>
      </details>
      {result.depth && <DepthVerdict depth={result.depth} />}
      {result.items.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            {result.depth?.verdict === "basic"
              ? "No deeper key points are worth adding. You can close this, or regenerate with guidance."
              : "No new key points were suggested."}
          </p>
          <button type="button" onClick={generate} disabled={busy} className={secondaryButton}>
            <RotateCcw className="size-4" aria-hidden />
            Regenerate
          </button>
        </div>
      ) : (
        <GeneratedTreeForm items={result.items} pending={busy} onRegenerate={generate} onAccept={accept} />
      )}
    </div>
  );
}

/** The AI's opinion on whether this key point needs expanding, so the learner can stop here. */
function DepthVerdict({ depth }: { depth: ExpandDepth }) {
  const basic = depth.verdict === "basic";
  return (
    <div className={cn("flex items-start gap-2 rounded-md border p-3 text-sm", basic && "border-primary/40 bg-primary/5")}>
      {basic ? (
        <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      ) : (
        <Layers className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <div className="flex flex-col gap-0.5">
        <p className="font-medium">{basic ? "Basic enough, no need to expand" : "Worth expanding"}</p>
        {depth.reason && <p className="text-muted-foreground">{depth.reason}</p>}
      </div>
    </div>
  );
}

type StepState = "done" | "current" | "pending" | "skipped";
type StepRowData = { label: string; text: string | null; state: StepState };

/** The fixed steps, in the order the server runs them. */
const STEP_LABELS = [
  "Reading your key points",
  "Searching the web",
  "Reading pages",
  "Drafting key points",
  "Checking the draft",
];

/** Which fixed step a server status belongs to, or -1 for an unknown text. */
function stepIndex(text: string): number {
  if (/^Reading your/i.test(text)) return 0;
  if (/^Searching/i.test(text)) return 1;
  if (/^Reading/i.test(text)) return 2;
  if (/^(Drafting|Retrying)/i.test(text)) return 3;
  if (/^Checking/i.test(text)) return 4;
  return -1;
}

/**
 * One row per fixed step. A step is done once a later status arrived, current when it is the latest,
 * skipped when it never ran but a later step did, and pending otherwise.
 */
function buildRows(steps: string[], running: boolean): StepRowData[] {
  const last = steps.length - 1;
  const furthest = steps.reduce((max, s) => Math.max(max, stepIndex(s)), -1);
  const rows: StepRowData[] = STEP_LABELS.map((label, i) => {
    let pos = -1;
    steps.forEach((s, j) => {
      if (stepIndex(s) === i) pos = j;
    });
    if (pos !== -1) {
      return { label, text: steps[pos], state: running && pos === last ? "current" : "done" };
    }
    if (running && last === -1 && i === 0) return { label, text: null, state: "current" };
    return { label, text: null, state: i < furthest ? "skipped" : "pending" };
  });
  // An unknown latest status still shows, as an extra current row.
  if (running && last >= 0 && stepIndex(steps[last]) === -1) {
    rows.push({ label: steps[last], text: steps[last], state: "current" });
  }
  return rows;
}

function StepRow({ row }: { row: StepRowData }) {
  const { state } = row;
  return (
    <li
      className={cn(
        "flex items-center gap-2 text-sm",
        state === "pending" && "text-muted-foreground",
        state === "skipped" && "text-muted-foreground line-through",
        state === "current" && "font-medium text-foreground",
      )}
    >
      {state === "done" && <Check className="size-4 shrink-0" aria-hidden />}
      {state === "current" && <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden />}
      {state === "pending" && <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
      {state === "skipped" && <Minus className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
      <span>{row.text ?? row.label}</span>
    </li>
  );
}
