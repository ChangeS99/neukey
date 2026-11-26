import type { Cradle } from "@/container/cradle";
import { NotFoundError, VersionConflictError } from "@/shared/errors";
import type { KeyPointsRepository } from "../key-points/key-points.repository";
import type { SubjectsRepository } from "../subjects/subjects.repository";
import { extractText } from "./extract-text";
import type { CreateNoteDto, Note, NoteSearchResult, NoteView, UpdateNoteDto } from "./notes.dto";
import type { NotesRepository } from "./notes.repository";

const SNIPPET_LENGTH = 120;
const PREVIEW_LENGTH = 160;

/** The first ~160 characters of `text` with whitespace collapsed, ending in "…" when cut. */
function buildPreview(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  // Array.from splits by code point, so an emoji is never cut in half.
  const chars = Array.from(flat);
  if (chars.length <= PREVIEW_LENGTH) return flat;
  return `${chars.slice(0, PREVIEW_LENGTH).join("").trimEnd()}…`;
}

function toView({ contentText, ...note }: Note): NoteView {
  return { ...note, preview: buildPreview(contentText) };
}

/** ~120 chars of `text` around the first case-insensitive match of `q`, or its start if there is no match. */
function buildSnippet(text: string, q: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(escaped, "i").exec(flat);
  const idx = match ? match.index : 0;
  const start = Math.max(0, Math.min(idx - 40, flat.length - SNIPPET_LENGTH));
  const end = Math.min(flat.length, start + SNIPPET_LENGTH);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

export class NotesService {
  private readonly repo: NotesRepository;
  private readonly keyPoints: KeyPointsRepository;
  private readonly subjects: SubjectsRepository;

  constructor({
    notesRepository,
    keyPointsRepository,
    subjectsRepository,
  }: Pick<Cradle, "notesRepository" | "keyPointsRepository" | "subjectsRepository">) {
    this.repo = notesRepository;
    this.keyPoints = keyPointsRepository;
    this.subjects = subjectsRepository;
  }

  async listByKp(userId: string, kpId: string, q?: string): Promise<NoteView[]> {
    await this.requireKeyPoint(userId, kpId);
    return (await this.repo.listByKp(userId, kpId, q)).map(toView);
  }

  async search(userId: string, subjectId: string, q: string, limit: number): Promise<NoteSearchResult[]> {
    if (!(await this.subjects.findForUser(userId, subjectId))) throw new NotFoundError("Subject");
    const rows = await this.repo.search(userId, subjectId, q, limit);
    return rows.map(({ contentText, ...row }) => ({ ...row, snippet: buildSnippet(contentText, q) }));
  }

  async create(userId: string, kpId: string, input: CreateNoteDto): Promise<NoteView> {
    await this.requireKeyPoint(userId, kpId);
    const content = input.content ?? null;
    return toView(
      await this.repo.create({
        userId,
        kpId,
        title: input.title || "Untitled note",
        content,
        contentText: extractText(content),
      }),
    );
  }

  async update(userId: string, id: string, input: UpdateNoteDto): Promise<NoteView> {
    const saved = await this.repo.updateIfVersion(userId, id, input.version, {
      title: input.title,
      content: input.content,
      contentText: extractText(input.content),
    });
    if (saved) return toView(saved);
    // Nothing saved: either the note doesn't exist or someone else saved first.
    if (!(await this.repo.findForUser(userId, id))) throw new NotFoundError("Note");
    throw new VersionConflictError();
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(userId, id))) throw new NotFoundError("Note");
  }

  private async requireKeyPoint(userId: string, kpId: string) {
    if (!(await this.keyPoints.findForUser(userId, kpId))) throw new NotFoundError("Key point");
  }
}
