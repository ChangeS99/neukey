import { useEffect, useState } from "react";
import { Check, Circle, Layers, Loader2, Minus, RotateCcw, Sparkles, Square } from "lucide-react";
import { Modal } from "@/components/Modal";
import type { ExpandDepth, GenerateCoverage, GenerateTarget, GeneratedCover, KeyPointTreeItem, KpCoverItem } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCreateKeyPointTree, useGenerateStream, useUpdateKeyPoint } from "../../hooks/use-key-points";
import { GeneratedTreeForm } from "../forms/GeneratedTreeForm";

type GenerateKeyPointsDialogProps = {
  subjectId: string;
  subjectTitle: string;
  parentId: string | null;
  parentTitle?: string;
  parentCovers?: KpCoverItem[];
  initialGuidance?: string;
  initialTarget?: GenerateTarget;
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
  parentCovers = [],
  initialGuidance,
  initialTarget,
  isOutline,
  onAccepted,
}: GenerateKeyPointsDialogProps) {
  const title = isOutline ? `Generate outline for ${subjectTitle}` : `Expand ${parentTitle ?? subjectTitle}`;
  const stream = useGenerateStream(subjectId);
  const create = useCreateKeyPointTree(subjectId);
  const update = useUpdateKeyPoint(subjectId);
  const { reset } = stream;
  const busy = stream.running || create.isPending || update.isPending;

  // Each opening starts fresh: the last draft and its progress are dropped on close.
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  return (
    <Modal open={open} onClose={onClose} title={title} className="sm:max-w-2xl" locked={busy}>
      <GenerateKeyPointsForm
        isOutline={isOutline}
        parentId={parentId}
        parentCovers={parentCovers}
        initialGuidance={initialGuidance}
        initialTarget={initialTarget}
        onClose={onClose}
        onAccepted={onAccepted}
        stream={stream}
        create={create}
        update={update}
      />
    </Modal>
  );
}

type GenerateStream = ReturnType<typeof useGenerateStream>;
type CreateTree = ReturnType<typeof useCreateKeyPointTree>;
type UpdateKeyPoint = ReturnType<typeof useUpdateKeyPoint>;

type GenerateKeyPointsFormProps = {
  isOutline: boolean;
  parentId: string | null;
  parentCovers: KpCoverItem[];
  initialGuidance?: string;
  initialTarget?: GenerateTarget;
  onClose: () => void;
  onAccepted: (parentId: string | null) => void;
  stream: GenerateStream;
  create: CreateTree;
  update: UpdateKeyPoint;
};

const OUTLINE_COPY =
  "Drafts a syllabus for this subject from the web and the key points you already have. Nothing is saved until you accept.";
const EXPAND_COPY = "Suggests subtopics one level below this key point. Nothing is saved until you accept.";

const primaryButton =
  "inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60";
const secondaryButton =
  "inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm hover:bg-accent disabled:opacity-60";
const field = "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/50";

const COVERAGE_OPTIONS: { value: GenerateCoverage; label: string; hint: string }[] = [
  { value: "standard", label: "Standard", hint: "3–8 core subtopics for this level." },
  { value: "comprehensive", label: "Comprehensive", hint: "6–16 subtopics covering principles, nuances, exceptions, and applications." },
  { value: "gaps", label: "Find gaps", hint: "Audits existing children and suggests only missing topics." },
];

const FOCUS_CHIPS = [
  "Core principles",
  "Examples & applications",
  "Common misconceptions",
  "Prerequisites",
];

function GenerateKeyPointsForm({ isOutline, parentId, parentCovers, initialGuidance, initialTarget, onClose, onAccepted, stream, create, update }: GenerateKeyPointsFormProps) {
  const [guidance, setGuidance] = useState(initialGuidance ?? "");
  const [coverage, setCoverage] = useState<GenerateCoverage>("standard");
  const [target, setTarget] = useState<GenerateTarget>(initialTarget ?? "nested");
  const { running, steps, notices, result, error, elapsed, run, stop } = stream;
  const busy = running || create.isPending || update.isPending;

  const generate = () =>
    void run({
      parentId,
      guidance: guidance.trim() || undefined,
      ...(isOutline ? {} : { coverage, ...(parentId ? { target } : {}) }),
    });

  const addFocusChip = (chip: string) => {
    setGuidance((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return prev;
      return `${trimmed}, ${chip}`;
    });
  };

  const accept = async (items: KeyPointTreeItem[]) => {
    try {
      await create.mutateAsync({ parentId, items });
      onAccepted(parentId);
      onClose();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  const updateDescription = parentId
    ? async (description: string) => {
        try {
          await update.mutateAsync({ id: parentId, input: { description } });
          onClose();
        } catch {
          // The mutation's onError already shows a toast.
        }
      }
    : undefined;

  const acceptCovers = async (covers: GeneratedCover[]) => {
    if (!parentId || covers.length === 0) return;
    try {
      const merged: KpCoverItem[] = [
        ...parentCovers,
        ...covers.map((c) => ({ id: crypto.randomUUID(), title: c.title, description: c.description })),
      ];
      await update.mutateAsync({ id: parentId, input: { covers: merged } });
      onClose();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  const targetSelector = !isOutline && parentId !== null && (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">Output</span>
      <div className="inline-flex w-fit rounded-md border bg-muted/40 p-0.5">
        {(
          [
            { value: "nested", label: "Nested key points" },
            { value: "cover", label: "KP cover" },
          ] as const
        ).map((opt) => {
          const active = target === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={running}
              onClick={() => setTarget(opt.value)}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60",
                active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {target === "cover"
          ? "Adds structured cover items inside this key point without deepening the graph."
          : "Adds child key points below this key point in the graph."}
      </p>
    </div>
  );

  const coverageSelector = !isOutline && (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">Coverage</span>
      <div className="inline-flex w-fit rounded-md border bg-muted/40 p-0.5">
        {COVERAGE_OPTIONS.map((opt) => {
          const active = coverage === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={running}
              onClick={() => setCoverage(opt.value)}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60",
                active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{COVERAGE_OPTIONS.find((o) => o.value === coverage)?.hint}</p>
    </div>
  );

  const focusChips = !isOutline && (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">Focus:</span>
      {FOCUS_CHIPS.map((chip) => (
        <button
          key={chip}
          type="button"
          disabled={running}
          onClick={() => addFocusChip(chip)}
          className="rounded-full border bg-background px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-60"
        >
          + {chip}
        </button>
      ))}
    </div>
  );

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
        {targetSelector}
        {coverageSelector}
        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Guidance (optional)
            {guidanceInput}
          </label>
          {focusChips}
        </div>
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
        <summary className="cursor-pointer text-muted-foreground">Coverage & guidance</summary>
        <div className="mt-2 flex flex-col gap-3">
          {targetSelector}
          {coverageSelector}
          {guidanceInput}
          {focusChips}
        </div>
      </details>
      {result.opinion && (
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-xs leading-relaxed text-foreground">
          <span className="font-medium">AI opinion: </span>
          {result.opinion}
        </div>
      )}
      {result.depth && <DepthVerdict depth={result.depth} busy={busy} onUpdateDescription={updateDescription} />}
      {result.target === "cover" ? (
        <GeneratedCoversForm
          covers={result.covers ?? []}
          pending={busy}
          onRegenerate={generate}
          onAccept={acceptCovers}
        />
      ) : result.items.length === 0 ? (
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
function DepthVerdict({
  depth,
  busy,
  onUpdateDescription,
}: {
  depth: ExpandDepth;
  busy: boolean;
  onUpdateDescription?: (description: string) => void;
}) {
  const basic = depth.verdict === "basic";
  const suggested = depth.suggestedDescription;
  return (
    <div className={cn("flex items-start gap-2 rounded-md border p-3 text-sm", basic && "border-primary/40 bg-primary/5")}>
      {basic ? (
        <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      ) : (
        <Layers className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">{basic ? "Basic enough, no need to expand" : "Worth expanding"}</p>
          {depth.reason && <p className="text-muted-foreground">{depth.reason}</p>}
        </div>
        {suggested && (
          <div className="flex flex-col items-start gap-2 rounded-md border bg-background/80 p-2.5">
            <p className="text-xs font-medium text-muted-foreground">Suggested description for this key point:</p>
            <p className="text-xs leading-relaxed text-foreground">{suggested}</p>
            {onUpdateDescription && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onUpdateDescription(suggested)}
                className={secondaryButton}
              >
                Update description
              </button>
            )}
          </div>
        )}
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

function GeneratedCoversForm({
  covers,
  pending,
  onRegenerate,
  onAccept,
}: {
  covers: GeneratedCover[];
  pending: boolean;
  onRegenerate: () => void;
  onAccept: (covers: GeneratedCover[]) => void;
}) {
  const [selected, setSelected] = useState<boolean[]>(() => covers.map(() => true));
  const chosen = covers.filter((_, i) => selected[i]);

  if (covers.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">No new cover items were suggested.</p>
        <button type="button" onClick={onRegenerate} disabled={pending} className={secondaryButton}>
          <RotateCcw className="size-4" aria-hidden />
          Regenerate
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
        {covers.map((c, i) => (
          <li key={i} className="flex items-start gap-2 rounded-lg border bg-background px-3 py-2">
            <input
              type="checkbox"
              checked={selected[i] ?? false}
              onChange={() => setSelected((s) => s.map((v, j) => (j === i ? !v : v)))}
              className="mt-1 size-4 shrink-0 accent-primary"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug">{c.title}</p>
              {c.description && <p className="mt-0.5 text-xs text-muted-foreground">{c.description}</p>}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onRegenerate} disabled={pending} className={secondaryButton}>
          <RotateCcw className="size-4" aria-hidden />
          Regenerate
        </button>
        <button type="button" onClick={() => onAccept(chosen)} disabled={pending || chosen.length === 0} className={primaryButton}>
          <Check className="size-4" aria-hidden />
          {pending ? "Saving…" : `Add to covers (${chosen.length})`}
        </button>
      </div>
    </div>
  );
}
