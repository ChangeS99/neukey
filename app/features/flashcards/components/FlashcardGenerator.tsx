import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ArrowLeft, Check, Pencil, ShieldCheck, Sparkles, Square, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  Citation,
  Draft,
  DraftSource,
  FactCheck,
  FlashcardType,
  GenerateFlashcardsInput,
} from "@/lib/api/flashcards";
import { cn } from "@/lib/utils";
import { useNotes } from "@/features/notes/hooks/use-notes";
import { useCreateFlashcard, useCreateFlashcardsBulk, useGenerateFlashcards, useKpFlashcards } from "../hooks/use-flashcards";
import { CLOZE_GAP_RE, FLASHCARD_TYPE_OPTIONS, asRecord, typeLabel } from "../utility/flashcard-types";
import { FlashcardEditor } from "./FlashcardEditor";
import { FlashcardRichText } from "./FlashcardRichText";

type Props = {
  kpId: string;
  /** Returns to the flashcard list. */
  onClose: () => void;
};

type SourceKey = keyof GenerateFlashcardsInput["sources"];

const SOURCE_OPTIONS: { key: SourceKey; label: string; hint: string }[] = [
  { key: "notes", label: "Notes", hint: "Your notes on this key point." },
  { key: "records", label: "Teaching records", hint: "The latest teaching session." },
  { key: "subPoints", label: "Sub-points", hint: "Notes on the sub-points under this key point." },
];

const DEFAULT_TYPES: FlashcardType[] = ["basic", "cloze", "type_in", "multiple_choice"];
const MAX_GUIDANCE = 500;
const MAX_TEXT = 50000;

const field =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[invalid=true]:border-destructive";

/** In-tab generator: pick sources and types, stream drafts, then accept, edit or discard them. */
export function FlashcardGenerator({ kpId, onClose }: Props) {
  const gen = useGenerateFlashcards(kpId);
  const createOne = useCreateFlashcard(kpId);
  const createAll = useCreateFlashcardsBulk(kpId);
  const notes = useNotes(kpId);
  const { data: existingFlashcards } = useKpFlashcards(kpId);
  const existingCount = existingFlashcards?.length ?? 0;
  const [sources, setSources] = useState<Record<SourceKey, boolean>>({ notes: true, records: true, subPoints: false });
  // Notes the learner unticked. Tracking the excluded ones keeps new notes ticked by default.
  const [skippedNotes, setSkippedNotes] = useState<Set<string>>(() => new Set());
  const [count, setCount] = useState("10");
  const [countMode, setCountMode] = useState<"exact" | "auto">("exact");
  const [types, setTypes] = useState<FlashcardType[]>(DEFAULT_TYPES);
  const [text, setText] = useState("");
  const [guidance, setGuidance] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const lastBody = useRef<GenerateFlashcardsInput | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const countId = useId();
  const countModeName = useId();
  const textId = useId();
  const guidanceId = useId();
  const formErrorId = useId();

  // Focus the heading on open and again after the draft editor closes.
  useEffect(() => {
    if (editingId === null) headingRef.current?.focus();
  }, [editingId]);

  const editing = gen.drafts?.find((d) => d.id === editingId) ?? null;
  if (editing) {
    return (
      <FlashcardEditor
        kpId={kpId}
        flashcard={null}
        initial={{ type: editing.type, content: editing.content }}
        onSaved={() => gen.removeDraft(editing.id)}
        onClose={() => setEditingId(null)}
      />
    );
  }

  const busy = createOne.isPending || createAll.isPending;

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(count);
    const trimmedText = text.trim();
    const trimmedGuidance = guidance.trim();
    const anySource = sources.notes || sources.records || sources.subPoints;
    if (!anySource && !trimmedText && !trimmedGuidance) {
      setFormError("Pick a source, paste some text, or enter a direction.");
      return;
    }
    if (countMode === "exact" && (!Number.isInteger(n) || n < 1 || n > 30)) {
      setFormError("Enter a whole number from 1 to 30.");
      return;
    }
    const picked = FLASHCARD_TYPE_OPTIONS.map((o) => o.value).filter((t) => types.includes(t));
    if (picked.length === 0) {
      setFormError("Pick at least one card type.");
      return;
    }
    const allNotes = notes.data ?? [];
    const noteIds = allNotes.filter((note) => !skippedNotes.has(note.id)).map((note) => note.id);
    if (sources.notes && allNotes.length > 0 && noteIds.length === 0) {
      setFormError("Pick at least one note, or untick Notes.");
      return;
    }
    const body: GenerateFlashcardsInput = {
      sources: { ...sources },
      ...(sources.notes && noteIds.length < allNotes.length ? { noteIds } : {}),
      ...(trimmedText ? { text: trimmedText } : {}),
      count: countMode === "auto" ? "auto" : n,
      types: picked,
      ...(trimmedGuidance ? { guidance: trimmedGuidance } : {}),
    };
    setFormError(null);
    lastBody.current = body;
    void gen.start(body);
  }

  function toggleType(type: FlashcardType, checked: boolean) {
    setTypes((list) => (checked ? [...list, type] : list.filter((t) => t !== type)));
  }

  async function acceptOne(draft: Draft) {
    try {
      await createOne.mutateAsync({ type: draft.type, content: asRecord(draft.content) });
      gen.removeDraft(draft.id);
    } catch {
      // The hook has already shown the error.
    }
  }

  async function acceptAll(drafts: Draft[]) {
    try {
      await createAll.mutateAsync(drafts.map((d) => ({ type: d.type, content: asRecord(d.content) })));
      onClose();
    } catch {
      // The hook has already shown the error.
    }
  }

  let body: ReactNode;
  if (gen.running) {
    const current = gen.steps[gen.steps.length - 1] ?? "Starting…";
    body = (
      <div className="flex flex-col gap-4">
        <p role="status" aria-live="polite" className="text-sm font-medium">
          {current}
        </p>
        {gen.steps.length > 1 && (
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
            {gen.steps.slice(0, -1).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        )}
        <Notices notices={gen.notices} />
        <div>
          <Button variant="outline" onClick={gen.stop}>
            <Square />
            Stop
          </Button>
        </div>
      </div>
    );
  } else if (gen.error) {
    body = (
      <div className="flex flex-col gap-4">
        <div role="alert" className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <div className="flex flex-col gap-1">
            <p>{gen.error.message}</p>
            {gen.error.code === "no_material" && (
              <p className="text-muted-foreground">
                Add a note, finish a teaching session, paste some text, or enter a direction, then try again.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => lastBody.current && void gen.start(lastBody.current)}>Try again</Button>
          <Button variant="outline" onClick={gen.reset}>
            Change settings
          </Button>
        </div>
      </div>
    );
  } else if (gen.drafts && gen.drafts.length === 0) {
    body = (
      <div className="flex flex-col items-start gap-4">
        <p className="text-sm font-medium">All done</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={gen.reset}>
            <Sparkles />
            Generate more
          </Button>
          <Button variant="outline" onClick={onClose}>
            Back to flashcards
          </Button>
        </div>
      </div>
    );
  } else if (gen.drafts) {
    const drafts = gen.drafts;
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            {drafts.length} {drafts.length === 1 ? "draft" : "drafts"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={gen.reset} disabled={busy}>
              Discard all
            </Button>
            <Button onClick={() => void acceptAll(drafts)} disabled={busy}>
              Accept all ({drafts.length})
            </Button>
          </div>
        </div>
        <Notices notices={gen.notices} />
        <ul className="flex flex-col gap-3">
          {drafts.map((draft) => (
            <li key={draft.id}>
              <DraftCard
                draft={draft}
                busy={busy}
                onAccept={() => void acceptOne(draft)}
                onEdit={() => setEditingId(draft.id)}
                onDiscard={() => gen.removeDraft(draft.id)}
                onUseSuggestion={(suggestion) =>
                  gen.replaceDraft({ ...draft, type: suggestion.type, content: suggestion.content, check: null })
                }
              />
            </li>
          ))}
        </ul>
      </div>
    );
  } else {
    body = (
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">Sources</legend>
          {SOURCE_OPTIONS.map((o) => (
            <label key={o.key} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={sources[o.key]}
                onChange={(e) => setSources((s) => ({ ...s, [o.key]: e.target.checked }))}
              />
              <span className="flex flex-col">
                <span>{o.label}</span>
                <span className="text-xs text-muted-foreground">{o.hint}</span>
              </span>
            </label>
          ))}
          {sources.notes && (
            <NotePicker
              notes={notes.data ?? []}
              loading={notes.isPending}
              failed={notes.isError}
              skipped={skippedNotes}
              onChange={setSkippedNotes}
            />
          )}
          <div className="ml-6 flex flex-col gap-2">
            <label htmlFor={textId} className="text-sm font-medium">
              Text <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id={textId}
              rows={4}
              maxLength={MAX_TEXT}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste notes, an article, or any text to make cards from"
              className={cn(field, "resize-y")}
            />
            <p className="text-xs text-muted-foreground">
              Used alongside any ticked sources. {text.length}/{MAX_TEXT}
            </p>
          </div>
          {existingCount > 0 && (
            <p className="text-xs text-muted-foreground">
              Aware of {existingCount} existing {existingCount === 1 ? "flashcard" : "flashcards"} in this key point — duplicates will be avoided.
            </p>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">Number of cards</legend>
          <div className="flex flex-col gap-2">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name={countModeName}
                value="exact"
                className="mt-0.5 size-4 accent-primary"
                checked={countMode === "exact"}
                onChange={() => setCountMode("exact")}
              />
              <span className="flex flex-col">
                <span>Exact number</span>
                <span className="text-xs text-muted-foreground">Makes this many cards, from 1 to 30.</span>
              </span>
            </label>
            <Input
              id={countId}
              type="number"
              min={1}
              max={30}
              step={1}
              inputMode="numeric"
              value={count}
              disabled={countMode === "auto"}
              aria-label="Exact number of cards"
              onFocus={() => setCountMode("exact")}
              onChange={(e) => {
                setCount(e.target.value);
                setCountMode("exact");
              }}
              className="ml-6 w-28"
              aria-describedby={formError ? formErrorId : undefined}
            />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name={countModeName}
              value="auto"
              className="mt-0.5 size-4 accent-primary"
              checked={countMode === "auto"}
              onChange={() => setCountMode("auto")}
            />
            <span className="flex flex-col">
              <span>Let AI decide</span>
              <span className="text-xs text-muted-foreground">As many as your sources or direction support, up to 30.</span>
            </span>
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">Card types</legend>
          {FLASHCARD_TYPE_OPTIONS.map((o) => (
            <label key={o.value} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={types.includes(o.value)}
                onChange={(e) => toggleType(o.value, e.target.checked)}
              />
              <span className="flex flex-col">
                <span>{o.label}</span>
                <span className="text-xs text-muted-foreground">{o.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="flex flex-col gap-2">
          <label htmlFor={guidanceId} className="text-sm font-medium">
            Direction or guidance <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id={guidanceId}
            rows={3}
            maxLength={MAX_GUIDANCE}
            value={guidance}
            onChange={(e) => setGuidance(e.target.value)}
            placeholder="For example: focus on definitions, not history"
            className={cn(field, "resize-y")}
          />
          <p className="text-xs text-muted-foreground">
            With no sources or pasted text, cards are written from this direction and the key point.{" "}
            {guidance.length}/{MAX_GUIDANCE}
          </p>
        </div>

        {formError && (
          <p id={formErrorId} role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        <div>
          <Button type="submit">
            <Sparkles />
            Generate
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft />
          Flashcards
        </Button>
      </div>
      <h3 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
        Generate flashcards
      </h3>
      {body}
    </div>
  );
}

/** Ticks for each of the key point's notes, shown under the Notes source. */
function NotePicker({
  notes,
  loading,
  failed,
  skipped,
  onChange,
}: {
  notes: { id: string; title: string }[];
  loading: boolean;
  failed: boolean;
  skipped: Set<string>;
  onChange: (skipped: Set<string>) => void;
}) {
  const box = "ml-6 flex flex-col gap-2 rounded-md border bg-muted/30 p-3";
  if (loading) return <p className={cn(box, "text-xs text-muted-foreground")}>Loading notes…</p>;
  if (failed) return <p className={cn(box, "text-xs text-destructive")}>Couldn&apos;t load your notes.</p>;
  if (notes.length === 0) return <p className={cn(box, "text-xs text-muted-foreground")}>This key point has no notes yet.</p>;

  const chosen = notes.filter((n) => !skipped.has(n.id)).length;
  const toggle = (id: string, checked: boolean) => {
    const next = new Set(skipped);
    if (checked) next.delete(id);
    else next.add(id);
    onChange(next);
  };

  return (
    <div role="group" aria-label="Notes to use" className={box}>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {chosen} of {notes.length} {notes.length === 1 ? "note" : "notes"}
        </span>
        <span className="flex gap-3">
          <button type="button" className="underline-offset-2 hover:underline" onClick={() => onChange(new Set())}>
            All
          </button>
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={() => onChange(new Set(notes.map((n) => n.id)))}
          >
            None
          </button>
        </span>
      </div>
      <ul className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
        {notes.map((note) => (
          <li key={note.id}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                checked={!skipped.has(note.id)}
                onChange={(e) => toggle(note.id, e.target.checked)}
              />
              <span className="truncate">{note.title || "Untitled note"}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Notices({ notices }: { notices: string[] }) {
  if (notices.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
      {notices.map((n, i) => (
        <li key={i}>{n}</li>
      ))}
    </ul>
  );
}

function sourceText(source: DraftSource | null): string | null {
  if (!source) return null;
  if (source.kind === "record") return "From your teaching record";
  if (source.kind === "subpoint") return `From sub-point: ${source.title}`;
  if (source.kind === "text") return "From pasted text";
  return `From note: ${source.title}`;
}

function DraftCard({
  draft,
  busy,
  onAccept,
  onEdit,
  onDiscard,
  onUseSuggestion,
}: {
  draft: Draft;
  busy: boolean;
  onAccept: () => void;
  onEdit: () => void;
  onDiscard: () => void;
  onUseSuggestion: (suggestion: NonNullable<FactCheck["suggestion"]>) => void;
}) {
  const source = sourceText(draft.source);
  const suggestion = draft.check?.suggestion ?? null;
  return (
    <article aria-label={`${typeLabel(draft.type)} draft`} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{typeLabel(draft.type)}</span>
        {source && <span className="text-xs text-muted-foreground">{source}</span>}
      </div>
      <DraftPreview type={draft.type} content={asRecord(draft.content)} />
      <CheckBadge
        check={draft.check}
        onUseSuggestion={suggestion ? () => onUseSuggestion(suggestion) : undefined}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onAccept} disabled={busy}>
          <Check />
          Accept
        </Button>
        <Button size="sm" variant="outline" onClick={onEdit} disabled={busy}>
          <Pencil />
          Edit
        </Button>
        <Button size="sm" variant="ghost" onClick={onDiscard} disabled={busy}>
          <X />
          Discard
        </Button>
      </div>
    </article>
  );
}

function DraftPreview({ type, content }: { type: FlashcardType; content: Record<string, unknown> }) {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (type === "cloze") {
    const extra = str(content.extra);
    return (
      <div className="flex flex-col gap-2 text-sm">
        <ClozePreview text={str(content.text)} />
        {extra && <p className="text-xs text-muted-foreground">{extra}</p>}
      </div>
    );
  }
  if (type === "multiple_choice") {
    const choices = Array.isArray(content.choices)
      ? content.choices.filter((c): c is string => typeof c === "string")
      : [];
    const answerIndex = typeof content.answerIndex === "number" ? content.answerIndex : -1;
    const extra = str(content.extra);
    return (
      <div className="flex flex-col gap-2 text-sm">
        <FlashcardRichText text={str(content.front)} />
        <ul className="flex flex-col gap-1">
          {choices.map((choice, idx) => (
            <li
              key={idx}
              className={cn(
                "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs",
                idx === answerIndex
                  ? "border-emerald-500/50 bg-emerald-500/10 font-medium text-emerald-700 dark:text-emerald-300"
                  : "text-muted-foreground",
              )}
            >
              {idx === answerIndex && <Check className="size-3.5 shrink-0" aria-hidden />}
              <FlashcardRichText text={choice} className="min-w-0 flex-1" />
            </li>
          ))}
        </ul>
        {extra && <p className="text-xs text-muted-foreground">{extra}</p>}
      </div>
    );
  }
  const alternatives = Array.isArray(content.alternatives)
    ? content.alternatives.filter((a): a is string => typeof a === "string")
    : [];
  return (
    <dl className="flex flex-col gap-2 text-sm">
      <div>
        <dt className="text-xs text-muted-foreground">Front</dt>
        <dd>
          <FlashcardRichText text={str(content.front)} />
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Back</dt>
        <dd>
          <FlashcardRichText text={str(content.back)} />
        </dd>
      </div>
      {alternatives.length > 0 && (
        <div>
          <dt className="text-xs text-muted-foreground">Also accepted</dt>
          <dd className="break-words">{alternatives.join(", ")}</dd>
        </div>
      )}
    </dl>
  );
}

/** Shows the cloze text with each gap's answer highlighted. */
function ClozePreview({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(CLOZE_GAP_RE)) {
    const start = m.index ?? 0;
    parts.push(text.slice(last, start));
    parts.push(
      <mark key={start} className="rounded bg-amber-200/80 px-0.5 font-medium text-foreground dark:bg-amber-500/35">
        {m[2]}
      </mark>,
    );
    last = start + m[0].length;
  }
  parts.push(text.slice(last));
  return <p className="break-words whitespace-pre-wrap">{parts}</p>;
}

function CheckBadge({ check, onUseSuggestion }: { check: FactCheck | null; onUseSuggestion?: () => void }) {
  if (!check) return <p className="text-xs text-muted-foreground">Not checked</p>;

  if (check.verdict === "ok") {
    return (
      <div className="flex flex-col gap-1 text-sm">
        <p className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="size-4" aria-hidden />
          Checked
        </p>
        {check.note && <p className="text-xs text-muted-foreground">{check.note}</p>}
      </div>
    );
  }

  if (check.verdict === "issue") {
    return (
      <div className="flex flex-col gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/10">
        <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
          <TriangleAlert className="size-4" aria-hidden />
          Possible issue
        </p>
        {check.note && <p>{check.note}</p>}
        <Citations items={check.citations} />
        {onUseSuggestion && (
          <div>
            <Button size="sm" variant="outline" onClick={onUseSuggestion}>
              Use suggestion
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="font-medium text-muted-foreground">Couldn&apos;t verify</p>
      {check.note && <p className="text-xs text-muted-foreground">{check.note}</p>}
      <Citations items={check.citations} />
    </div>
  );
}

function Citations({ items }: { items: Citation[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs">
      {items.map((c) => (
        <li key={c.url}>
          <a
            href={c.url}
            target="_blank"
            rel="noreferrer"
            className="break-all underline underline-offset-2 hover:text-foreground"
          >
            {c.title || c.url}
          </a>
        </li>
      ))}
    </ul>
  );
}
