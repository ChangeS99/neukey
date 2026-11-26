import type { QueueParams } from "@/lib/api/flashcards";
export const flashcardKeys = {
  /** Prefix for every flashcard query. Invalidating it refreshes lists, counts and queues. */
  all: ["flashcards"] as const,
  byKp: (kpId: string) => ["flashcards", "kp", kpId] as const,
  counts: (subjectId: string) => ["flashcards", "counts", subjectId] as const,
  schedule: (subjectId: string) => ["flashcards", "schedule", subjectId] as const,
  stats: (subjectId: string) => ["flashcards", "stats", subjectId] as const,
  queue: (params: QueueParams) =>
    ["flashcards", "queue", params] as const,
};
