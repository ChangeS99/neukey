import { z } from "zod";
import { jsonSchema, type JsonSchemaSpec } from "@/shared/llm/json-schema";

/** Bloom's taxonomy, lowest first. */
export const BLOOM_LEVELS = ["remember", "understand", "apply", "analyze", "evaluate", "create"] as const;
export type BloomLevel = (typeof BLOOM_LEVELS)[number];

/** The level every teaching session climbs toward. */
export const TARGET_LEVEL: BloomLevel = "apply";

/** The stages a message can be sent in: each Bloom level, then the review. */
export const TEACHING_STAGES = [...BLOOM_LEVELS, "review"] as const;
export type TeachingStage = (typeof TEACHING_STAGES)[number];

export const VERDICTS = ["solid", "shaky", "missing"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** The verdict on one Bloom level, with a short reason. */
export type LevelVerdict = { level: BloomLevel; verdict: Verdict; summary: string };

/** A level result as a record stores it: the level's summary, with Review's verdict when Review judged the level (else null). */
export type LevelResult = { level: BloomLevel; verdict: Verdict | null; summary: string };

/** A source, link or web result a session's context was built from. */
export type Citation = { title: string; url: string };

/** A teaching session as the client sees it. The stored context is never included. */
export type TeachingSession = {
  id: string;
  kpId: string;
  status: "active" | "finished";
  level: TeachingStage;
  citations: Citation[];
  createdAt: Date;
  updatedAt: Date;
};

export type TeachingMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** The stage the message was sent in. */
  level: TeachingStage;
  createdAt: Date;
};

export type TeachingRecord = {
  id: string;
  kpId: string;
  sessionId: string | null;
  summary: string;
  bloomLevel: BloomLevel;
  misconceptions: string[];
  gaps: string[];
  /** Highest level Review judged solid, or null when Review did not run. */
  verifiedLevel: BloomLevel | null;
  /** Per-level results. */
  levels: LevelResult[];
  /** The revision note written when the session finished, or null when there is none (or it was deleted). */
  noteId: string | null;
  createdAt: Date;
};

/** A rolling summary of one stage of a session. */
export type TeachingCheckpoint = {
  stage: string;
  summary: string;
  misconceptions: string[];
  gaps: string[];
  verdicts: LevelVerdict[];
  coversUntil: Date;
  updatedAt: Date;
};

/** A key point's open session with its messages and checkpoints, if any, and its records, newest first. */
export type TeachingView = {
  active: { session: TeachingSession; messages: TeachingMessage[]; checkpoints: TeachingCheckpoint[] } | null;
  records: TeachingRecord[];
};

/** What setting a level returns: the session at its new level, its checkpoints, and a notice when the old stage's summary was not saved. */
export type SetLevelResult = { session: TeachingSession; checkpoints: TeachingCheckpoint[]; notice?: string };

/** The newest record of one key point, with the key point's title. */
export type LatestRecordRow = { kpId: string; title: string; summary: string; bloomLevel: BloomLevel; gaps: string[] };

/** Finish body. Empty or missing means the defaults: write a revision note. */
export const finishTeachingDto = z.object({ note: z.boolean().default(true) });
export type FinishTeachingDto = z.infer<typeof finishTeachingDto>;

/** Level body: the Bloom level the learner picks for the session's next replies. */
export const setTeachingLevelDto = z.object({ level: z.enum(TEACHING_STAGES) });
export type SetTeachingLevelDto = z.infer<typeof setTeachingLevelDto>;

/** What finishing returns: the saved record, and the revision note's id or the reason it was not written. */
export type FinishResult = { record: TeachingRecord; noteId?: string; noteError?: string };

export const teachingReplyDto = z.object({ text: z.string().trim().min(1).max(12000) });
export type TeachingReplyDto = z.infer<typeof teachingReplyDto>;

/** The model's record reply. Lenient about empty lists and the level, which the service computes from the checkpoints. */
export const teachingRecordReply = z.object({
  summary: z.string().trim().min(1).max(2000),
  bloomLevel: z.enum(BLOOM_LEVELS).optional(),
  misconceptions: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  gaps: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
});

/** The model's checkpoint reply for one Bloom level. */
export const checkpointReply = z.object({
  summary: z.string().trim().min(1).max(1500),
  misconceptions: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  gaps: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
});

/** The model's checkpoint reply for the review: the overall picture, plus a verdict per covered level. */
export const reviewCheckpointReply = checkpointReply.extend({
  levels: z
    .array(z.object({ level: z.enum(BLOOM_LEVELS), verdict: z.enum(VERDICTS), summary: z.string().trim().min(1).max(600) }))
    .max(6)
    .default([]),
});

const teachingRecordWireSchema = z.object({
  summary: z.string(),
  bloomLevel: z.enum(BLOOM_LEVELS),
  misconceptions: z.array(z.string()),
  gaps: z.array(z.string()),
});

const checkpointWireSchema = z.object({
  summary: z.string(),
  misconceptions: z.array(z.string()),
  gaps: z.array(z.string()),
});

const reviewCheckpointWireSchema = checkpointWireSchema.extend({
  levels: z.array(z.object({ level: z.enum(BLOOM_LEVELS), verdict: z.enum(VERDICTS), summary: z.string() })),
});

export const teachingRecordJson: JsonSchemaSpec = jsonSchema("teaching_record", teachingRecordWireSchema);
export const checkpointJson: JsonSchemaSpec = jsonSchema("checkpoint", checkpointWireSchema);
export const reviewCheckpointJson: JsonSchemaSpec = jsonSchema("review_checkpoint", reviewCheckpointWireSchema);

/** What a teaching stream sends. Each variant's fields are its SSE payload. */
export type TeachingEvent =
  | { type: "session"; session: TeachingSession }
  | { type: "status"; text: string }
  | { type: "notice"; text: string }
  | { type: "delta"; text: string }
  | { type: "done"; messageId: string | null };
