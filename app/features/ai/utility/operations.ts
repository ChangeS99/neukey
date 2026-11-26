import type { AiOperation } from "@/lib/api";

export type OperationInfo = { value: AiOperation; label: string; description: string };

/** Model slots in the order the settings page lists them. `default` comes first. */
export const AI_OPERATIONS: readonly OperationInfo[] = [
  {
    value: "default",
    label: "Default",
    description: "Used by any operation below that has no model of its own",
  },
  { value: "tutor", label: "Tutor chat", description: "The conversation in a teaching session" },
  { value: "outline", label: "Key-point outline", description: "Drafts the key-point tree for a subject" },
  { value: "expand", label: "Key-point expansion", description: "Breaks one key point into sub-points" },
  { value: "record", label: "Progress record", description: "Summarises what the learner showed at a stage" },
  { value: "checkpoint", label: "Checkpoint", description: "Grades the learner at the end of a stage" },
  { value: "review", label: "Review", description: "Grades the Review stage at the end of a session" },
  { value: "note", label: "Notes", description: "Writes the study note for a key point" },
  {
    value: "flashcards",
    label: "Flashcard generation",
    description: "Drafts flashcards from your notes and teaching records",
  },
  { value: "factcheck", label: "Fact check", description: "Checks flashcards against your notes and the web" },
];

export const DEFAULT_OPERATION: AiOperation = "default";
