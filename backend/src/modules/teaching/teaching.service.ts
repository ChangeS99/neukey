import type { Cradle } from "@/container/cradle";
import { BadRequestError, ConflictError, NotFoundError } from "@/shared/errors";
import { collectJson, collectJsonOrText, type JsonOutcome } from "@/shared/llm/json";
import { collect, type LlmClient, type LlmMessage } from "@/shared/llm/llm-client";
import { isVideoUrl, pickPages, readPages, searchWeb } from "@/shared/web/research";
import type { UserWebTools } from "@/shared/web/web-router";
import { WebToolsError, type WebFailure, type WebHit, type WebPage } from "@/shared/web/web-tools";
import type { AttachmentsRepository } from "../attachments/attachments.repository";
import type { KeyPointWithPath } from "../key-points/key-points.dto";
import type { KeyPointsService } from "../key-points/key-points.service";
import { markdownToDoc } from "../notes/markdown-to-doc";
import type { NotesRepository } from "../notes/notes.repository";
import type { NotesService } from "../notes/notes.service";
import {
  afterRolling,
  ancestorsOf,
  assembleContext,
  bloomCheckpoints,
  citationsFor,
  cut,
  formatAncestors,
  formatHits,
  formatNested,
  formatNotes,
  formatOthers,
  formatSiblings,
  formatSources,
  formatWebPages,
  learnerCount,
  levelResults,
  linkUrls,
  nestedOf,
  NUDGE_AFTER,
  OWN_RECORD_BUDGET,
  orderRecords,
  siblingsOf,
  splitForRolling,
  stageHistory,
  toLlmMessages,
  transcript,
  unfetchedHits,
  verifiedLevelOf,
  webQuery,
  withLeadingQuestion,
} from "./teaching.context";
import { ControlFilter } from "./teaching.control";
import {
  BLOOM_LEVELS,
  checkpointReply,
  reviewCheckpointReply,
  teachingRecordReply,
  type BloomLevel,
  type Citation,
  type FinishResult,
  type LatestRecordRow,
  type LevelVerdict,
  type SetLevelResult,
  type TeachingCheckpoint,
  type TeachingEvent,
  type TeachingMessage,
  type TeachingRecord,
  type TeachingSession,
  type TeachingStage,
  type TeachingView,
} from "./teaching.dto";
import {
  buildCheckpointSystemPrompt,
  buildCheckpointUserMessage,
  buildNoteSystemPrompt,
  buildNoteUserMessage,
  buildRecordFromCheckpointsMessage,
  buildRecordSystemPrompt,
  buildRecordUserMessage,
  buildReviewSystemPrompt,
  buildTeachingSystemPrompt,
  checkpointDigest,
  type NoteSource,
  type PromptCheckpoint,
  type RecordBrief,
  type ReviewBrief,
} from "./teaching.prompt";
import type { AssistantUsage, StoredSession, TeachingRepository } from "./teaching.repository";

/** Top search results whose pages are read. */
const WEB_PAGES_TO_READ = 3;

/** Characters of the session's saved context the revision note is written from. */
const NOTE_CONTEXT_CHARS = 12000;

/** Longest title a note can have (the notes API's limit). */
const NOTE_TITLE_CHARS = 200;

const NOTE_ERROR = "The revision note could not be written";

/** Characters of a checkpoint kept as its summary when the model's reply is not the required JSON. */
const CHECKPOINT_SUMMARY_CHARS = 1500;

/** Session ids with a turn, finish or delete in progress. One at a time per session. */
const active = new Set<string>();

function claim(sessionId: string): void {
  if (active.has(sessionId)) throw new ConflictError("A reply is already in progress");
  active.add(sessionId);
}

function release(sessionId: string): void {
  active.delete(sessionId);
}

/** A streamed turn. `events` runs it; `release` frees the session and is safe to call more than once. */
export type TeachingTurn = {
  sessionId: string;
  events: (signal: AbortSignal) => AsyncGenerator<TeachingEvent>;
  release: () => void;
};

type GatheredContext = { context: string; citations: Citation[] };

/** The fields a checkpoint reply carries. `levels` is only in review replies. */
type CheckpointParts = { summary: string; misconceptions: string[]; gaps: string[]; levels?: LevelVerdict[] };

/** The note's outcome as finishing reports it: the saved note's id, or why it was not written. */
type NoteOutcome = { noteId?: string; noteError?: string };

const publicSession = ({ context: _context, ...session }: StoredSession): TeachingSession => session;
const isBloomLevel = (stage: string): stage is BloomLevel => (BLOOM_LEVELS as readonly string[]).includes(stage);
/** The checkpoints the client sees: every stage's, without the rolling summaries. */
const clientCheckpoints = (checkpoints: TeachingCheckpoint[]): TeachingCheckpoint[] =>
  checkpoints.filter((c) => !c.stage.startsWith("rolling:"));
const toBrief = (row: LatestRecordRow): RecordBrief => ({ title: row.title, summary: row.summary, bloomLevel: row.bloomLevel });

/** The highest Bloom level that has a checkpoint or a learner message, or null when there is neither. */
function highestLevel(checkpointStages: BloomLevel[], messages: TeachingMessage[]): BloomLevel | null {
  const reached = new Set<string>([...checkpointStages, ...messages.filter((m) => m.role === "user").map((m) => m.level)]);
  return BLOOM_LEVELS.findLast((level) => reached.has(level)) ?? null;
}

/** "<key point title>: revision notes", cut to the notes API's title limit. */
const noteTitle = (kpTitle: string): string =>
  Array.from(`${kpTitle}: revision notes`).slice(0, NOTE_TITLE_CHARS).join("");

/** A Markdown list of the session's sources. Only http(s) links are kept; empty when there are none. */
function sourcesSection(citations: Citation[]): string {
  const links = citations
    .filter((c) => /^https?:\/\//i.test(c.url))
    .map((c) => `- [${c.title.replace(/[[\]]/g, "").trim() || c.url}](${c.url.replace(/[ ()<>]/g, encodeURIComponent)})`);
  return links.length > 0 ? `## Sources\n${links.join("\n")}` : "";
}

export class TeachingService {
  private readonly repo: TeachingRepository;
  private readonly keyPoints: KeyPointsService;
  private readonly notes: NotesRepository;
  private readonly notesService: NotesService;
  private readonly attachments: AttachmentsRepository;
  private readonly llm: LlmClient;
  private readonly webTools: UserWebTools;

  constructor({
    teachingRepository,
    keyPointsService,
    notesRepository,
    notesService,
    attachmentsRepository,
    llmClient,
    webTools,
  }: Pick<
    Cradle,
    "teachingRepository" | "keyPointsService" | "notesRepository" | "notesService" | "attachmentsRepository" | "llmClient" | "webTools"
  >) {
    this.repo = teachingRepository;
    this.keyPoints = keyPointsService;
    this.notes = notesRepository;
    this.notesService = notesService;
    this.attachments = attachmentsRepository;
    this.llm = llmClient;
    this.webTools = webTools;
  }

  async capabilities(userId: string) {
    return { webSearch: (await this.webTools.forUser(userId)).enabled };
  }

  /** The key point's active session with its messages, and every record, newest first. */
  async view(userId: string, kpId: string): Promise<TeachingView> {
    await this.keyPoints.get(userId, kpId);
    const session = await this.repo.findActiveSession(userId, kpId);
    const current = session
      ? {
          session: publicSession(session),
          messages: await this.repo.listMessages(session.id),
          checkpoints: clientCheckpoints(await this.repo.listCheckpoints(session.id)),
        }
      : null;
    return { active: current, records: await this.repo.listRecords(userId, kpId) };
  }

  /** Starts a session on a key point that has none active. Context is gathered once, then the opening question streams. */
  async start(userId: string, kpId: string): Promise<TeachingTurn> {
    const kp = await this.keyPoints.get(userId, kpId);
    const existing = await this.repo.findActiveSession(userId, kpId);
    if (existing) throw new ConflictError("This key point already has an active session");
    const session = await this.repo.createSession(userId, kpId);
    if (!session) throw new ConflictError("This key point already has an active session");
    claim(session.id);
    return {
      sessionId: session.id,
      release: () => release(session.id),
      events: (signal) => this.runStart(userId, kp, session, signal),
    };
  }

  /** Sends the learner's message and streams the tutor's reply, using the context stored at start. */
  async reply(userId: string, sessionId: string, text: string): Promise<TeachingTurn> {
    const session = await this.repo.findSessionForUser(userId, sessionId);
    if (!session) throw new NotFoundError("Teaching session");
    if (session.status !== "active") throw new ConflictError("This session is finished");
    claim(sessionId);
    return {
      sessionId,
      release: () => release(sessionId),
      events: (signal) => this.runReply(userId, session, text, signal),
    };
  }

  /** Streams the tutor's first message at the session's level, for a level the learner has just moved to and that has no messages yet. */
  async open(userId: string, sessionId: string): Promise<TeachingTurn> {
    const session = await this.repo.findSessionForUser(userId, sessionId);
    if (!session) throw new NotFoundError("Teaching session");
    if (session.status !== "active") throw new ConflictError("This session is finished");
    claim(sessionId);
    try {
      if ((await this.repo.listMessages(sessionId, session.level)).length > 0) {
        throw new ConflictError("This level has already started");
      }
    } catch (err) {
      release(sessionId);
      throw err;
    }
    return {
      sessionId,
      release: () => release(sessionId),
      events: (signal) => this.runOpen(userId, session, signal),
    };
  }

  /**
   * Sets the Bloom level the learner chose. The stage being left is summarised first, so the level only switches once
   * its checkpoint is saved; if that fails, the level still switches and `notice` says so. A reply already streaming is not affected.
   */
  async setLevel(userId: string, sessionId: string, level: TeachingStage): Promise<SetLevelResult> {
    const session = await this.repo.findSessionForUser(userId, sessionId);
    if (!session) throw new NotFoundError("Teaching session");
    if (session.status !== "active") throw new ConflictError("This session is finished");
    claim(sessionId);
    try {
      let notice: string | undefined;
      if (session.level !== level) {
        const kp = await this.keyPoints.get(userId, session.kpId);
        const saved = await this.checkpointStage(userId, session, kp, session.level);
        const learnerSpoke = (await this.repo.listMessages(sessionId, session.level)).some((m) => m.role === "user");
        if (!saved && learnerSpoke) {
          const label = session.level.charAt(0).toUpperCase() + session.level.slice(1);
          notice = `Could not save a summary of the ${label} stage; it will be retried on the next change.`;
        }
      }
      if (level === "review" && session.level !== "review") {
        const saved = await this.repo.listCheckpoints(sessionId);
        if (!saved.some((c) => isBloomLevel(c.stage))) {
          throw new BadRequestError("Review unlocks once a level has a saved summary");
        }
      }
      await this.repo.updateProgress(sessionId, { level });
      const checkpoints = clientCheckpoints(await this.repo.listCheckpoints(sessionId));
      return { session: publicSession({ ...session, level }), checkpoints, ...(notice ? { notice } : {}) };
    } finally {
      release(sessionId);
    }
  }

  /** Summarises one stage of an active session into its checkpoint. Returns the saved checkpoint, the unchanged one when nothing new happened, or null when there is nothing to summarise or the model call failed. */
  async saveCheckpoint(userId: string, sessionId: string, stage: TeachingStage): Promise<TeachingCheckpoint | null> {
    const session = await this.repo.findSessionForUser(userId, sessionId);
    if (!session) throw new NotFoundError("Teaching session");
    if (session.status !== "active") throw new ConflictError("This session is finished");
    claim(sessionId);
    try {
      const kp = await this.keyPoints.get(userId, session.kpId);
      return await this.checkpointStage(userId, session, kp, stage);
    } finally {
      release(sessionId);
    }
  }

  /**
   * Writes the teaching record and, when `withNote`, a revision note; saves the record as the key point's newest
   * record and deletes the session's messages. The current stage is checkpointed first, and the record and note are
   * written from the Bloom checkpoints (and the review), or from the transcript when there are none. The note is
   * written before that save, so a failed note still leaves the record saved, with `noteError` set.
   */
  async finish(userId: string, sessionId: string, withNote: boolean): Promise<FinishResult> {
    const session = await this.repo.findSessionForUser(userId, sessionId);
    if (!session) throw new NotFoundError("Teaching session");
    if (session.status !== "active") throw new ConflictError("This session is already finished");
    claim(sessionId);
    try {
      const messages = await this.repo.listMessages(sessionId);
      if (!messages.some((m) => m.role === "user")) throw new BadRequestError("Answer at least one question before finishing");
      const kp = await this.keyPoints.get(userId, session.kpId);
      const keyPoint = { title: kp.title, description: kp.description, path: kp.path };
      try {
        await this.checkpointStage(userId, session, kp, session.level);
      } catch (err) {
        console.error(`Checkpoint for teaching session ${sessionId} before finishing failed`, err);
      }

      const stored = await this.repo.listCheckpoints(sessionId);
      const checkpoints = bloomCheckpoints(stored);
      const storedReview = stored.find((c) => c.stage === "review") ?? null;
      const verdicts = storedReview?.verdicts ?? [];
      const review: ReviewBrief | null = storedReview
        ? { summary: storedReview.summary, gaps: storedReview.gaps, verdicts }
        : null;
      const text = transcript(messages);
      const prior = (await this.repo.latestRecordsForSubject(userId, kp.subjectId))
        .filter((r) => r.kpId !== kp.id)
        .map(toBrief);
      const record = await collectJson(
        this.llm,
        {
          userId,
          system: buildRecordSystemPrompt(),
          messages: [
            {
              role: "user",
              content:
                checkpoints.length > 0
                  ? buildRecordFromCheckpointsMessage({ keyPoint, prior, checkpoints, review })
                  : buildRecordUserMessage({ keyPoint, prior, transcript: text }),
            },
          ],
          json: { kind: "record" },
        },
        teachingRecordReply,
      );
      const sessionBloom = isBloomLevel(session.level) ? session.level : "remember";
      const bloomLevel = highestLevel(
        checkpoints.map((c) => c.stage),
        messages,
      ) ??
        record.bloomLevel ??
        sessionBloom;
      const source: NoteSource = checkpoints.length > 0 ? { checkpoints: checkpointDigest(checkpoints, review) } : { transcript: text };
      const note: NoteOutcome = withNote ? await this.writeNote({ userId, session, kp, source }) : {};
      const saved = await this.repo.finishSession({
        sessionId,
        userId,
        kpId: kp.id,
        summary: record.summary,
        bloomLevel,
        misconceptions: record.misconceptions,
        gaps: record.gaps,
        verifiedLevel: verifiedLevelOf(verdicts),
        levels: levelResults(checkpoints, verdicts),
        noteId: note.noteId ?? null,
      });
      if (!saved) throw new ConflictError("This session is already finished");
      return { record: saved, ...note };
    } finally {
      release(sessionId);
    }
  }

  /**
   * Writes the revision note from the stage summaries (or the transcript) and the session's context, and saves it as a
   * note on the key point. Failures are logged and returned as `noteError`; they never throw.
   */
  private async writeNote(input: {
    userId: string;
    session: StoredSession;
    kp: KeyPointWithPath;
    source: NoteSource;
  }): Promise<NoteOutcome> {
    const { userId, session, kp } = input;
    try {
      const reply = await collect(this.llm, {
        userId,
        system: buildNoteSystemPrompt(),
        messages: [
          {
            role: "user",
            content: buildNoteUserMessage({
              keyPoint: { title: kp.title, description: kp.description, path: kp.path },
              context: cut(session.context, NOTE_CONTEXT_CHARS),
              source: input.source,
            }),
          },
        ],
        document: "note",
      });
      const body = reply.trim();
      if (!body) throw new Error("The note reply was empty");
      const markdown = [body, sourcesSection(session.citations)].filter(Boolean).join("\n\n");
      const note = await this.notesService.create(userId, kp.id, {
        title: noteTitle(kp.title),
        content: markdownToDoc(markdown, { keepTitle: true }).doc,
      });
      return { noteId: note.id };
    } catch (err) {
      console.error(`Revision note for teaching session ${session.id} failed`, err);
      return { noteError: NOTE_ERROR };
    }
  }

  /** Discards an active session and its messages. Records are kept. */
  async delete(userId: string, sessionId: string): Promise<void> {
    const session = await this.repo.findSessionForUser(userId, sessionId);
    if (!session) throw new NotFoundError("Teaching session");
    if (session.status !== "active") throw new ConflictError("Only an active session can be discarded");
    claim(sessionId);
    try {
      await this.repo.deleteSession(sessionId);
    } finally {
      release(sessionId);
    }
  }

  /**
   * Summarises the messages of one stage sent since its checkpoint, folding them into the rolling summary when there is
   * one. A review also sees the checkpoints of the levels it covers. A stage that opens with the learner's answer is
   * summarised with the tutor's question in front of it. See `saveCheckpoint`.
   */
  private async checkpointStage(userId: string, session: StoredSession, kp: KeyPointWithPath, stage: TeachingStage): Promise<TeachingCheckpoint | null> {
    const [messages, all, checkpoints] = await Promise.all([
      this.repo.listMessages(session.id, stage),
      this.repo.listMessages(session.id),
      this.repo.listCheckpoints(session.id),
    ]);
    const existing = checkpoints.find((c) => c.stage === stage) ?? null;
    const last = messages.at(-1);
    if (!last || !messages.some((m) => m.role === "user")) return existing;
    if (existing && last.createdAt.getTime() <= existing.coversUntil.getTime()) return existing;

    const rolling = checkpoints.find((c) => c.stage === `rolling:${stage}`);
    const fresh = rolling ? messages.filter((m) => m.createdAt.getTime() > rolling.coversUntil.getTime()) : messages;
    if (fresh.length === 0) return existing;

    const covered = stage === "review" ? BLOOM_LEVELS.flatMap((level) => checkpoints.filter((c) => c.stage === level)) : [];
    const outcome = await this.summarise(userId, session.id, kp, stage, rolling ? rolling.summary : null, withLeadingQuestion(all, fresh), covered);
    if (!outcome) return null;
    if (!outcome.ok && !outcome.text) return existing;
    return this.saveSummary(session.id, stage, outcome, last.createdAt, covered.map((c) => c.stage));
  }

  /**
   * Folds the older messages of a stage into its `rolling:<stage>` summary, updated in place. Returns the saved summary,
   * or null when it could not be written; the turn then goes on without it.
   */
  private async rollStage(
    userId: string,
    session: StoredSession,
    kp: KeyPointWithPath,
    stage: TeachingStage,
    older: TeachingMessage[],
    rolling: TeachingCheckpoint | undefined,
  ): Promise<TeachingCheckpoint | null> {
    const last = older.at(-1);
    if (!last) return null;
    const outcome = await this.summarise(userId, session.id, kp, stage, rolling?.summary ?? null, older, []);
    if (!outcome || (!outcome.ok && !outcome.text)) return null;
    return this.saveSummary(session.id, `rolling:${stage}`, outcome, last.createdAt, []);
  }

  /** One summarise call for a stage's messages. Null when the call throws; the error is logged. */
  private async summarise(
    userId: string,
    sessionId: string,
    kp: KeyPointWithPath,
    stage: TeachingStage,
    earlier: string | null,
    messages: TeachingMessage[],
    covered: TeachingCheckpoint[],
  ): Promise<JsonOutcome<CheckpointParts> | null> {
    const review = stage === "review";
    try {
      return await collectJsonOrText<CheckpointParts>(
        this.llm,
        {
          userId,
          system: buildCheckpointSystemPrompt(review ? "review" : "level"),
          messages: [
            {
              role: "user",
              content: buildCheckpointUserMessage({
                keyPoint: { title: kp.title, description: kp.description, path: kp.path },
                stage,
                earlier,
                transcript: transcript(messages),
                checkpoints: covered.map((c) => ({ stage: c.stage, summary: c.summary })),
              }),
            },
          ],
          json: { kind: review ? "review" : "checkpoint" },
        },
        review ? reviewCheckpointReply : checkpointReply,
      );
    } catch (err) {
      console.error(`Checkpoint for teaching session ${sessionId} (${stage}) failed`, err);
      return null;
    }
  }

  /** Upserts a summary. A reply that was not the JSON shape is kept as text, cut, with empty lists. */
  private saveSummary(
    sessionId: string,
    stage: string,
    outcome: JsonOutcome<CheckpointParts>,
    coversUntil: Date,
    coveredStages: string[],
  ): Promise<TeachingCheckpoint> {
    if (!outcome.ok) {
      return this.repo.upsertCheckpoint(sessionId, {
        stage,
        summary: cut(outcome.text, CHECKPOINT_SUMMARY_CHARS),
        misconceptions: [],
        gaps: [],
        verdicts: [],
        coversUntil,
      });
    }
    const { value } = outcome;
    return this.repo.upsertCheckpoint(sessionId, {
      stage,
      summary: value.summary,
      misconceptions: value.misconceptions,
      gaps: value.gaps,
      verdicts: (value.levels ?? []).filter((v) => coveredStages.includes(v.level)),
      coversUntil,
    });
  }

  private async *runStart(userId: string, kp: KeyPointWithPath, session: StoredSession, signal: AbortSignal): AsyncGenerator<TeachingEvent> {
    yield { type: "session", session: publicSession(session) };
    const gathered = yield* this.gatherContext(userId, kp, signal);
    await this.repo.saveContext(session.id, gathered.context, gathered.citations);
    yield* this.tutorTurn({
      kp,
      userId,
      sessionId: session.id,
      context: gathered.context,
      level: session.level,
      history: [],
      checkpoints: [],
      movedFrom: null,
      rolling: null,
      nudge: false,
      signal,
    });
  }

  private async *runOpen(userId: string, session: StoredSession, signal: AbortSignal): AsyncGenerator<TeachingEvent> {
    const kp = await this.keyPoints.get(userId, session.kpId);
    const [all, stored] = await Promise.all([this.repo.listMessages(session.id), this.repo.listCheckpoints(session.id)]);
    const checkpoints = stored.flatMap((c) =>
      isBloomLevel(c.stage) && c.stage !== session.level
        ? [{ stage: c.stage, summary: c.summary, misconceptions: c.misconceptions, gaps: c.gaps }]
        : [],
    );
    const from = all.at(-1)?.level;
    // The previous stage is in the checkpoints; the tutor opens this one fresh rather than answering a reply.
    const opening = from
      ? `(The learner moved here from the ${from} stage. Start this stage with your first question.)`
      : undefined;
    yield* this.tutorTurn({
      kp,
      userId,
      sessionId: session.id,
      context: session.context,
      level: session.level,
      history: [],
      checkpoints,
      movedFrom: null,
      rolling: null,
      nudge: false,
      opening,
      signal,
    });
  }

  private async *runReply(userId: string, session: StoredSession, text: string, signal: AbortSignal): AsyncGenerator<TeachingEvent> {
    const kp = await this.keyPoints.get(userId, session.kpId);
    await this.repo.addMessage(session.id, "user", text, session.level);
    const [all, stored] = await Promise.all([this.repo.listMessages(session.id), this.repo.listCheckpoints(session.id)]);
    const rolling = stored.find((c) => c.stage === `rolling:${session.level}`);
    const { history: visible, movedFrom } = stageHistory(afterRolling(all, session.level, rolling?.coversUntil ?? null), session.level);
    const checkpoints = stored.flatMap((c) =>
      isBloomLevel(c.stage) && c.stage !== session.level
        ? [{ stage: c.stage, summary: c.summary, misconceptions: c.misconceptions, gaps: c.gaps }]
        : [],
    );
    const split = splitForRolling(visible, session.level);
    let history = visible;
    let summary = rolling?.summary ?? null;
    if (split.older.length > 0) {
      yield { type: "status", text: "Summarising earlier messages..." };
      const saved = await this.rollStage(userId, session, kp, session.level, split.older, rolling);
      if (saved) {
        summary = saved.summary;
        history = split.recent;
      }
    }
    const nudge = session.level !== "review" && learnerCount(all, session.level) === NUDGE_AFTER;
    yield* this.tutorTurn({
      kp,
      userId,
      sessionId: session.id,
      context: session.context,
      level: session.level,
      history,
      checkpoints,
      movedFrom,
      rolling: summary,
      nudge,
      signal,
    });
  }

  /**
   * Gathers the context a session runs on: notes, saved sources and links, a web search with its top pages read,
   * the key point's own last record and the other key points' summaries. Web failures are
   * notices, and the session goes on without them.
   */
  private async *gatherContext(userId: string, kp: KeyPointWithPath, signal: AbortSignal): AsyncGenerator<TeachingEvent, GatheredContext> {
    yield { type: "status", text: "Gathering notes and sources" };
    const [notes, attachments, own, tree, subjectRecords] = await Promise.all([
      this.notes.listByKp(userId, kp.id),
      this.attachments.listByKp(userId, kp.id),
      this.repo.listRecords(userId, kp.id),
      this.keyPoints.listBySubject(userId, kp.subjectId),
      this.repo.latestRecordsForSubject(userId, kp.subjectId),
    ]);
    const sources = attachments.filter((a) => !(a.url && isVideoUrl(a.url)));

    const web = await this.webTools.forUser(userId);
    let pages: WebPage[] = [];
    let failed: WebFailure[] = [];
    const links = web.canRead ? linkUrls(sources) : [];
    if (links.length > 0) {
      yield { type: "status", text: "Reading saved links" };
      try {
        ({ pages, failed } = await web.fetchPages(links, signal));
      } catch (err) {
        if (!(err instanceof WebToolsError)) throw err;
        yield { type: "notice", text: `Reading saved links failed: ${err.message}` };
      }
    }

    let hits: WebHit[] = [];
    let webPages: WebPage[] = [];
    if (web.enabled) {
      yield { type: "status", text: "Searching the web" };
      try {
        hits = await searchWeb(web, webQuery(kp), signal);
      } catch (err) {
        if (!(err instanceof WebToolsError)) throw err;
        yield { type: "notice", text: `Web search failed: ${err.message}` };
      }
      const urls = web.canRead ? pickPages(hits, { pages: WEB_PAGES_TO_READ, skip: links }) : [];
      if (urls.length > 0) {
        yield { type: "status", text: `Reading ${urls.length} pages` };
        const read = await readPages(web, urls, signal);
        webPages = read.pages;
        if (read.failed.length > 0) yield { type: "notice", text: `Could not read ${read.failed.length} web pages` };
      }
    }

    const excludedFromOthers = new Set([
      kp.id,
      ...ancestorsOf(kp, tree).map((a) => a.id),
      ...siblingsOf(kp, tree).map((s) => s.id),
      ...nestedOf(kp, tree).map((n) => n.item.id),
    ]);
    const others = orderRecords(
      subjectRecords.filter((r) => !excludedFromOthers.has(r.kpId)),
      kp,
      tree,
    );
    const context = assembleContext([
      {
        title: "Earlier record of this key point",
        body: own[0] ? `Level reached: ${own[0].bloomLevel}\n${cut(own[0].summary, OWN_RECORD_BUDGET)}` : "",
      },
      { title: "Ancestor key points (from top to immediate parent)", body: formatAncestors(kp, tree, subjectRecords) },
      { title: "Sibling key points, in order (this key point among them)", body: formatSiblings(kp, tree, subjectRecords) },
      { title: "Nested key points under this key point (covered in their own sessions)", body: formatNested(kp, tree, subjectRecords) },
      { title: "Other finished key points in this subject", body: formatOthers(others) },
      { title: "Learner's notes", body: formatNotes(notes) },
      { title: "Saved sources and links", body: formatSources(sources, pages, failed) },
      { title: "Web pages", body: formatWebPages(webPages) },
      { title: "Web search", body: formatHits(unfetchedHits(hits, webPages)) },
    ]);
    return { context, citations: citationsFor(sources, hits) };
  }

  /**
   * Streams one tutor reply at the session's chosen level. Stray control lines are stripped.
   * Whatever was streamed is kept if the turn fails or the client leaves.
   */
  private async *tutorTurn(input: {
    kp: KeyPointWithPath;
    sessionId: string;
    context: string;
    level: TeachingStage;
    history: TeachingMessage[];
    checkpoints: PromptCheckpoint[];
    movedFrom: TeachingStage | null;
    rolling: string | null;
    nudge: boolean;
    userId: string;
    /** Overrides the user message that opens the conversation when the history has none. */
    opening?: string;
    signal: AbortSignal;
  }): AsyncGenerator<TeachingEvent> {
    const { userId, kp, sessionId, context, level, history, checkpoints, movedFrom, rolling, nudge, signal } = input;
    const keyPoint = { title: kp.title, description: kp.description, path: kp.path };
    const system =
      level === "review"
        ? buildReviewSystemPrompt({ keyPoint, context, checkpoints, movedFrom, rolling })
        : buildTeachingSystemPrompt({ keyPoint, context, level, checkpoints, movedFrom, rolling, nudge });
    // After a roll the kept messages can start with a tutor reply; the opening must not ask the tutor to start over.
    const opening = input.opening ?? (rolling
      ? "(Earlier messages of this stage are summarised in the system prompt.)"
      : movedFrom
        ? `(The learner moved here from the ${movedFrom} stage.)`
        : undefined);
    const messages: LlmMessage[] = toLlmMessages(history, opening);

    const control = new ControlFilter();
    let usage: AssistantUsage | undefined;
    let reply = "";
    let persisted: string | null | undefined;

    const persist = async (): Promise<string | null> => {
      if (persisted !== undefined) return persisted;
      const text = reply.trimEnd();
      const messageId = text ? (await this.repo.addMessage(sessionId, "assistant", text, level, usage)).id : null;
      persisted = messageId;
      return messageId;
    };

    try {
      for await (const chunk of this.llm.stream({ userId, system, messages, signal, onUsage: (u) => { usage = u; } })) {
        if (signal.aborted) break;
        const visible = control.push(chunk);
        if (visible) {
          reply += visible;
          yield { type: "delta", text: visible };
        }
      }
      const tail = control.flush();
      if (tail) {
        reply += tail;
        yield { type: "delta", text: tail };
      }
      const messageId = await persist();
      yield { type: "done", messageId };
    } finally {
      await persist();
    }
  }
}
