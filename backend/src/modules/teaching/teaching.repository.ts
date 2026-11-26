import type {
  BloomLevel,
  Citation,
  LatestRecordRow,
  LevelResult,
  TeachingCheckpoint,
  TeachingMessage,
  TeachingRecord,
  TeachingSession,
  TeachingStage,
} from "./teaching.dto";

/** A session with its stored context. The context stays on the server. */
export type StoredSession = TeachingSession & { context: string };

export type FinishInput = {
  sessionId: string;
  userId: string;
  kpId: string;
  summary: string;
  bloomLevel: BloomLevel;
  misconceptions: string[];
  gaps: string[];
  verifiedLevel?: BloomLevel | null;
  levels?: LevelResult[];
  noteId: string | null;
};

export type ProgressInput = { level?: TeachingStage };

export type AssistantUsage = { inputTokens: number; outputTokens: number };

export interface TeachingRepository {
  /** The user's active session on a key point, if any. */
  findActiveSession(userId: string, kpId: string): Promise<StoredSession | null>;
  /** Finds a session only if it belongs to the user. */
  findSessionForUser(userId: string, id: string): Promise<StoredSession | null>;
  /** Creates an active session; null when the key point already has one. */
  createSession(userId: string, kpId: string): Promise<StoredSession | null>;
  /** Stores the context and citations gathered when the session started. */
  saveContext(sessionId: string, context: string, citations: Citation[]): Promise<void>;
  /** Sets the level. */
  updateProgress(sessionId: string, progress: ProgressInput): Promise<void>;
  /** The session's messages, oldest first. With `level`, only the messages sent in that stage. */
  listMessages(sessionId: string, level?: TeachingStage): Promise<TeachingMessage[]>;
  addMessage(
    sessionId: string,
    role: "user" | "assistant",
    text: string,
    level: TeachingStage,
    usage?: AssistantUsage,
  ): Promise<TeachingMessage>;
  /** The session's checkpoints, least recently updated first. */
  listCheckpoints(sessionId: string): Promise<TeachingCheckpoint[]>;
  /** Inserts the stage's checkpoint, or replaces the existing one for (session, stage). Sets updatedAt to now. */
  upsertCheckpoint(sessionId: string, checkpoint: Omit<TeachingCheckpoint, "updatedAt">): Promise<TeachingCheckpoint>;
  /** Marks the session finished, saves its record, and deletes its messages and checkpoints in one transaction. Null if it was not active. */
  finishSession(input: FinishInput): Promise<TeachingRecord | null>;
  /** Deletes a session and, with it, its messages. */
  deleteSession(id: string): Promise<void>;
  /** Every record of one key point, newest first. */
  listRecords(userId: string, kpId: string): Promise<TeachingRecord[]>;
  /** The newest record of each key point in the subject that has one. */
  latestRecordsForSubject(userId: string, subjectId: string): Promise<LatestRecordRow[]>;
}
