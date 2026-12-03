import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { ArrowLeft, Plus, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Draft, FactCheck, FactCheckResult, Flashcard, FlashcardType } from "@/lib/api/flashcards";
import { cn } from "@/lib/utils";
import { useCheckFacts, useCreateFlashcard, useUpdateFlashcard } from "../hooks/use-flashcards";
import { RichTextField } from "./RichTextField";
import {
  EMPTY_FORM,
  FLASHCARD_TYPE_OPTIONS,
  asRecord,
  cardCountFor,
  clozeCardNumbers,
  formFromFlashcard,
  lastClozeNumber,
  nextClozeNumber,
  previewText,
  toContent,
  validateForm,
  type FormErrors,
  type FormValues,
} from "../utility/flashcard-types";

type Props = {
  kpId: string;
  /** Editing when set; creating otherwise. */
  flashcard: Flashcard | null;
  /** Create mode prefilled with a generated draft. */
  initial?: Pick<Draft, "type" | "content">;
  /** Called with the saved flashcard, before `onClose`. */
  onSaved?: (f: Flashcard) => void;
  onClose: () => void;
};

const field =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[invalid=true]:border-destructive";

/** In-tab editor for one flashcard: create (or edit) with the list hidden behind a back link. */
export function FlashcardEditor({ kpId, flashcard, initial: draft, onSaved, onClose }: Props) {
  const [baseline] = useState<FormValues>(() => {
    if (flashcard) return formFromFlashcard(flashcard.type, flashcard.content);
    if (draft) return formFromFlashcard(draft.type, asRecord(draft.content));
    return EMPTY_FORM;
  });
  const [notesBaseline] = useState(() => flashcard?.notes ?? "");
  const [values, setValues] = useState<FormValues>(baseline);
  const [notes, setNotes] = useState(notesBaseline);
  const [submitted, setSubmitted] = useState(false);
  const [check, setCheck] = useState<FactCheckResult | null>(null);
  const create = useCreateFlashcard(kpId);
  const update = useUpdateFlashcard();
  const factCheck = useCheckFacts(kpId);
  const saving = create.isPending || update.isPending;
  const errors = validateForm(values);
  const shown: FormErrors = submitted ? errors : {};
  const isDirty = JSON.stringify(values) !== JSON.stringify(baseline) || notes !== notesBaseline;
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const typeRef = useRef<HTMLButtonElement>(null);

  // Move focus into the editor so keyboard and screen-reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setCheck(null);
    setValues((v) => ({ ...v, [key]: value }));
  };

  const save = async (andAdd: boolean) => {
    setSubmitted(true);
    if (Object.keys(errors).length > 0 || saving) return;
    const type = values.type;
    const input = { type, content: toContent(values), notes };
    let saved: Flashcard;
    try {
      saved = flashcard ? await update.mutateAsync({ id: flashcard.id, input }) : await create.mutateAsync(input);
    } catch {
      /* the hook shows the error toast; keep the editor open */
      return;
    }
    if (andAdd) {
      // Keep the chosen type so a batch of similar cards is quick to enter.
      setValues({ ...EMPTY_FORM, type });
      setNotes("");
      setSubmitted(false);
      typeRef.current?.focus();
    } else {
      onSaved?.(saved);
      onClose();
    }
  };

  const runFactCheck = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length > 0 || factCheck.isPending) return;
    try {
      setCheck(await factCheck.mutateAsync({ type: values.type, content: toContent(values) }));
    } catch {
      /* the hook shows the error toast */
    }
  };

  const useSuggestion = (suggestion: Suggestion) => {
    setCheck(null);
    setValues(formFromFlashcard(suggestion.type, asRecord(suggestion.content)));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  // Escape closes the editor only when nothing would be lost.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape" || saving) return;
    // Let an open select's listbox handle Escape itself.
    if ((e.target as HTMLElement).closest('[role="listbox"]')) return;
    if (isDirty) return;
    onClose();
  };

  const typeChanged = (type: FlashcardType) => set("type", type);
  const count = cardCountFor(values);

  return (
    <div onKeyDown={onKeyDown} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose} className="gap-1.5">
          <ArrowLeft className="size-4" aria-hidden />
          Flashcards
        </Button>
        <h3 ref={headingRef} tabIndex={-1} className="text-base font-medium outline-none">
          {flashcard ? "Edit flashcard" : "New flashcard"}
        </h3>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex w-full max-w-2xl flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-type`} className="text-sm font-medium">
            Type
          </label>
          <Select value={values.type} onValueChange={(v) => typeChanged(v as FlashcardType)}>
            <SelectTrigger ref={typeRef} id={`${id}-type`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FLASHCARD_TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{FLASHCARD_TYPE_OPTIONS.find((o) => o.value === values.type)?.hint}</p>
        </div>

        {values.type === "cloze" ? (
          <ClozeFields values={values} set={set} errors={shown} idBase={id} />
        ) : values.type === "multiple_choice" ? (
          <>
            <RichTextField
              id={`${id}-front`}
              label="Question"
              value={values.front}
              onChange={(v) => set("front", v)}
              error={shown.front}
            />
            <ChoicesField
              id={`${id}-choices`}
              choices={values.choices}
              answerIndex={values.answerIndex}
              onChangeChoices={(choices) => {
                set("choices", choices);
                if (values.answerIndex >= choices.length) set("answerIndex", Math.max(0, choices.length - 1));
              }}
              onChangeAnswer={(idx) => set("answerIndex", idx)}
              error={shown.choices ?? shown.answerIndex}
            />
            <TextField
              id={`${id}-extra`}
              label="Extra note (optional, shown after answering)"
              value={values.extra}
              onChange={(v) => set("extra", v)}
              error={shown.extra}
              rows={2}
            />
          </>
        ) : (
          <>
            <RichTextField
              id={`${id}-front`}
              label={values.type === "reverse_only" ? "Front (shown as the answer)" : "Front"}
              value={values.front}
              onChange={(v) => set("front", v)}
              error={shown.front}
            />
            {values.type === "type_in" ? (
              <TextField
                id={`${id}-back`}
                label="Answer (typed in)"
                value={values.back}
                onChange={(v) => set("back", v)}
                error={shown.back}
                rows={3}
                maxLength={200}
              />
            ) : (
              <RichTextField
                id={`${id}-back`}
                label={values.type === "reverse_only" ? "Back (shown as the question)" : "Back"}
                value={values.back}
                onChange={(v) => set("back", v)}
                error={shown.back}
              />
            )}
            {values.type === "basic_optional_reverse" && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={values.addReverse}
                  onChange={(e) => set("addReverse", e.target.checked)}
                  className="size-4 accent-primary"
                />
                Also make a reversed card
              </label>
            )}
            {values.type === "type_in" && (
              <AlternativesField
                id={`${id}-alt`}
                values={values.alternatives}
                onChange={(v) => set("alternatives", v)}
                error={shown.alternatives}
              />
            )}
          </>
        )}

        <p aria-live="polite" className="text-xs text-muted-foreground">
          {values.type === "cloze" && clozeCardNumbers(values.text).length === 0
            ? "No cards yet. Add a gap first."
            : `Makes ${count} ${count === 1 ? "card" : "cards"}`}
        </p>

        <RichTextField
          id={`${id}-notes`}
          label="Notes (optional, shown on reveal)"
          value={notes}
          onChange={setNotes}
        />

        {check && <FactCheckPanel result={check} onUseSuggestion={useSuggestion} />}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void runFactCheck()}
            disabled={saving || factCheck.isPending || Object.keys(errors).length > 0}
          >
            <ShieldCheck className="size-4" aria-hidden />
            {factCheck.isPending ? "Checking…" : "Check facts"}
          </Button>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            {!flashcard && !draft && (
              <Button type="button" variant="outline" onClick={() => void save(true)} disabled={saving}>
                Save and add another
              </Button>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : flashcard ? "Save changes" : "Add flashcard"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  rows?: number;
  maxLength?: number;
}) {
  const errId = `${props.id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={props.id} className="text-sm font-medium">
        {props.label}
      </label>
      <textarea
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        rows={props.rows ?? 3}
        maxLength={props.maxLength}
        aria-invalid={!!props.error}
        aria-describedby={props.error ? errId : undefined}
        className={cn(field, "resize-y")}
      />
      {props.error && (
        <p id={errId} className="text-xs text-destructive">
          {props.error}
        </p>
      )}
    </div>
  );
}

function AlternativesField(props: { id: string; values: string[]; onChange: (v: string[]) => void; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">Other accepted answers (optional)</legend>
      {props.values.map((alt, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            aria-label={`Alternative answer ${i + 1}`}
            value={alt}
            maxLength={200}
            onChange={(e) => props.onChange(props.values.map((v, j) => (j === i ? e.target.value : v)))}
            className={cn(field, "h-9")}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => props.onChange(props.values.filter((_, j) => j !== i))}
            aria-label={`Remove alternative ${i + 1}`}
          >
            Remove
          </Button>
        </div>
      ))}
      {props.values.length < 10 && (
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => props.onChange([...props.values, ""])}>
          Add alternative
        </Button>
      )}
      {props.error && <p className="text-xs text-destructive">{props.error}</p>}
    </fieldset>
  );
}

/** Cloze fields: the text, the gap tools, the typeIn option, the extra note and the preview. */
function ClozeFields({
  values,
  set,
  errors,
  idBase,
}: {
  values: FormValues;
  set: <K extends keyof FormValues>(key: K, value: FormValues[K]) => void;
  errors: FormErrors;
  idBase: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [sameNumber, setSameNumber] = useState(false);
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null);
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);

  // After a "Make gap", put the caret back inside the new gap so the learner can keep typing.
  useEffect(() => {
    if (pendingCaret === null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(pendingCaret, pendingCaret);
    setPendingCaret(null);
  }, [pendingCaret, values.text]);

  const readSelection = () => {
    const el = ref.current;
    if (!el) return;
    setSelection(el.selectionStart !== el.selectionEnd ? { start: el.selectionStart, end: el.selectionEnd } : null);
  };

  const makeGap = (altKey: boolean) => {
    if (!selection) return;
    const { start, end } = selection;
    const selected = values.text.slice(start, end);
    const useSame = sameNumber || altKey;
    const number = useSame ? (lastClozeNumber(values.text) ?? nextClozeNumber(values.text)) : nextClozeNumber(values.text);
    const gap = `{{c${number}::${selected}}}`;
    set("text", values.text.slice(0, start) + gap + values.text.slice(end));
    setSelection(null);
    setPendingCaret(start + gap.length - 2);
  };

  const gapNumbers = clozeCardNumbers(values.text);
  const hasSelection = !!selection && values.text.length > 0;

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${idBase}-text`} className="text-sm font-medium">
          Text
        </label>
        <textarea
          id={`${idBase}-text`}
          ref={ref}
          value={values.text}
          onChange={(e) => set("text", e.target.value)}
          onSelect={readSelection}
          onKeyUp={readSelection}
          onMouseUp={readSelection}
          onBlur={readSelection}
          rows={5}
          aria-invalid={!!errors.text}
          aria-describedby={`${idBase}-text-help${errors.text ? ` ${idBase}-text-error` : ""}`}
          placeholder="The capital of France is {{c1::Paris}}."
          className={cn(field, "resize-y font-mono")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!hasSelection}
            onClick={(e) => makeGap(e.altKey)}
            onMouseDown={(e) => e.preventDefault()}
            aria-label="Make gap from the selected text"
          >
            Make gap
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={sameNumber}
              onChange={(e) => setSameNumber(e.target.checked)}
              className="size-3.5 accent-primary"
            />
            Same number as last gap
          </label>
        </div>
        <p id={`${idBase}-text-help`} className="text-xs text-muted-foreground">
          Select words, then Make gap. Alt-click reuses the last number. Gaps with the same number are hidden together on one card. Use {"{{c1::answer::hint}}"} for a hint.
          {gapNumbers.length > 0 && ` Gap numbers in use: ${gapNumbers.join(", ")}.`}
        </p>
        {errors.text && (
          <p id={`${idBase}-text-error`} className="text-xs text-destructive">
            {errors.text}
          </p>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={values.typeIn}
          onChange={(e) => set("typeIn", e.target.checked)}
          className="size-4 accent-primary"
        />
        Type the hidden answers
      </label>

      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">Preview</p>
        <p className="rounded-md border border-input bg-muted/40 px-3 py-2 text-sm whitespace-pre-wrap">
          {values.text.trim() ? previewText("cloze", { text: values.text }) : "Your cloze text appears here."}
        </p>
      </div>

      <TextField
        id={`${idBase}-extra`}
        label="Extra note (optional, shown after the answer)"
        value={values.extra}
        onChange={(v) => set("extra", v)}
        error={errors.extra}
        rows={2}
      />
    </>
  );
}

type Suggestion = NonNullable<FactCheck["suggestion"]>;

const VERDICT_LABEL = {
  ok: { text: "Looks correct", tone: "text-emerald-700 dark:text-emerald-400" },
  issue: { text: "Possible issue", tone: "text-amber-700 dark:text-amber-400" },
  unsure: { text: "Couldn't verify", tone: "text-muted-foreground" },
} as const;

/** Verdict, note, sources and the optional corrected card from a fact check. */
function FactCheckPanel({
  result,
  onUseSuggestion,
}: {
  result: FactCheckResult;
  onUseSuggestion: (suggestion: Suggestion) => void;
}) {
  const { check, usedWeb } = result;
  const verdict = VERDICT_LABEL[check.verdict];
  const suggestion = check.suggestion;
  return (
    <section aria-label="Fact check" className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3 text-sm">
      <p className={cn("font-medium", verdict.tone)}>{verdict.text}</p>
      {check.note && <p className="whitespace-pre-wrap">{check.note}</p>}
      {check.citations.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Sources</p>
          <ul className="flex flex-col gap-1">
            {check.citations.map((c) => (
              <li key={c.url}>
                <a href={c.url} target="_blank" rel="noreferrer" className="break-all text-primary underline-offset-4 hover:underline">
                  {c.title || c.url}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!usedWeb && <p className="text-xs text-muted-foreground">Checked against your notes only.</p>}
      {suggestion && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => onUseSuggestion(suggestion)}>
            Use suggestion
          </Button>
        </div>
      )}
    </section>
  );
}

function ChoicesField({
  id,
  choices,
  answerIndex,
  onChangeChoices,
  onChangeAnswer,
  error,
}: {
  id: string;
  choices: string[];
  answerIndex: number;
  onChangeChoices: (choices: string[]) => void;
  onChangeAnswer: (index: number) => void;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Choices (pick the right answer)</span>
        {choices.length < 6 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChangeChoices([...choices, ""])}
            className="h-7 px-2 text-xs"
          >
            <Plus className="size-3.5" aria-hidden />
            Add choice
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-3" role="radiogroup" aria-label="Correct choice">
        {choices.map((choice, idx) => (
          <div key={idx} className="flex items-start gap-2">
            <input
              type="radio"
              name={`${id}-correct`}
              checked={answerIndex === idx}
              onChange={() => onChangeAnswer(idx)}
              aria-label={`Mark choice ${idx + 1} as correct`}
              className="mt-3 size-4 shrink-0 accent-primary"
            />
            <div className="min-w-0 flex-1">
              <RichTextField
                id={`${id}-${idx}`}
                label={`Choice ${idx + 1}`}
                hideLabel
                value={choice}
                onChange={(v) => onChangeChoices(choices.map((c, j) => (j === idx ? v : c)))}
                minHeightClass="min-h-11"
              />
            </div>
            {choices.length > 2 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-1.5"
                aria-label={`Remove choice ${idx + 1}`}
                onClick={() => {
                  const next = choices.filter((_, j) => j !== idx);
                  onChangeChoices(next);
                  if (answerIndex === idx) onChangeAnswer(0);
                  else if (answerIndex > idx) onChangeAnswer(answerIndex - 1);
                }}
              >
                <X className="size-4" aria-hidden />
              </Button>
            )}
          </div>
        ))}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
