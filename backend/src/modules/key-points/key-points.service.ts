import { randomUUID } from "node:crypto";
import type { Cradle } from "@/container/cradle";
import { BadRequestError, NotFoundError } from "@/shared/errors";
import type { AttachmentsRepository } from "../attachments/attachments.repository";
import type { NotesRepository } from "../notes/notes.repository";
import type { SubjectsRepository } from "../subjects/subjects.repository";
import type { CompressKeyPointsDto, CreateKeyPointDto, KeyPoint, KeyPointListItem, KeyPointWithPath, RecentKeyPoint, UpdateKeyPointDto } from "./key-points.dto";
import type { KeyPointsRepository } from "./key-points.repository";

export class KeyPointsService {
  private readonly repo: KeyPointsRepository;
  private readonly subjects: SubjectsRepository;
  private readonly notes: NotesRepository;
  private readonly attachments: AttachmentsRepository;

  constructor({
    keyPointsRepository,
    subjectsRepository,
    notesRepository,
    attachmentsRepository,
  }: Pick<Cradle, "keyPointsRepository" | "subjectsRepository" | "notesRepository" | "attachmentsRepository">) {
    this.repo = keyPointsRepository;
    this.notes = notesRepository;
    this.subjects = subjectsRepository;
    this.attachments = attachmentsRepository;
  }

  async listBySubject(userId: string, subjectId: string): Promise<KeyPointListItem[]> {
    await this.requireSubject(userId, subjectId);
    const [all, noteCounts, attachmentCounts] = await Promise.all([
      this.repo.listBySubject(subjectId),
      this.notes.countByKp(userId, subjectId),
      this.attachments.countByKp(userId, subjectId),
    ]);
    return all.map((kp) => ({
      ...kp,
      noteCount: noteCounts[kp.id] ?? 0,
      sourceCount: attachmentCounts[kp.id]?.source ?? 0,
      linkCount: attachmentCounts[kp.id]?.link ?? 0,
    }));
  }

  async listRecent(userId: string, limit: number): Promise<RecentKeyPoint[]> {
    const rows = await this.repo.listRecent(userId, limit);
    const linkCounts = await this.attachments.countForKps(
      userId,
      rows.map((r) => r.kp.id),
    );
    const bySubject = new Map<string, KeyPoint[]>();
    for (const { kp } of rows) {
      if (!bySubject.has(kp.subjectId)) bySubject.set(kp.subjectId, await this.repo.listBySubject(kp.subjectId));
    }
    return rows.map(({ kp, subjectTitle, noteCount, editedAt }) => ({
      id: kp.id,
      subjectId: kp.subjectId,
      subjectTitle,
      title: kp.title,
      path: [subjectTitle, ...pathTo(bySubject.get(kp.subjectId) ?? [], kp.id)],
      noteCount,
      linkCount: linkCounts[kp.id]?.link ?? 0,
      editedAt,
    }));
  }

  async get(userId: string, id: string): Promise<KeyPointWithPath> {
    const kp = await this.repo.findForUser(userId, id);
    if (!kp) throw new NotFoundError("Key point");
    const all = await this.repo.listBySubject(kp.subjectId);
    return { ...kp, path: pathTo(all, kp.id) };
  }

  async create(userId: string, subjectId: string, input: CreateKeyPointDto): Promise<KeyPoint> {
    await this.requireSubject(userId, subjectId);
    const all = await this.repo.listBySubject(subjectId);
    const parentId = input.parentId ?? null;
    if (parentId && !all.some((k) => k.id === parentId)) throw new BadRequestError("Parent key point not found in this subject");
    return this.repo.create({
      subjectId,
      parentId,
      title: input.title,
      description: input.description ?? "",
      covers: input.covers ?? [],
      priority: input.priority ?? "standard",
      position: nextPosition(all, parentId),
    });
  }

  async compress(userId: string, id: string, input: CompressKeyPointsDto): Promise<KeyPoint> {
    const kp = await this.repo.findForUser(userId, id);
    if (!kp) throw new NotFoundError("Key point");
    const nextCovers = [
      ...kp.covers,
      ...input.covers.map((c) => ({ id: randomUUID(), title: c.title, description: c.description })),
    ];
    const updated = await this.repo.compressChildren(id, nextCovers);
    if (!updated) throw new NotFoundError("Key point");
    return updated;
  }

  async update(userId: string, id: string, patch: UpdateKeyPointDto): Promise<KeyPoint> {
    const kp = await this.repo.findForUser(userId, id);
    if (!kp) throw new NotFoundError("Key point");
    const { title, description, covers, priority, parentId, position } = patch;
    const parentChanged = parentId !== undefined && parentId !== kp.parentId;
    let result: KeyPoint = kp;

    if (parentChanged || position !== undefined) {
      const all = await this.repo.listBySubject(kp.subjectId);
      const newParentId = parentId !== undefined ? parentId : kp.parentId;
      if (parentChanged) {
        if (newParentId !== null && !all.some((k) => k.id === newParentId)) {
          throw new BadRequestError("Parent key point not found in this subject");
        }
        if (newParentId !== null && (newParentId === id || isDescendant(all, id, newParentId))) {
          throw new BadRequestError("A key point cannot be moved under itself or its own descendants");
        }
      }
      const moved = await this.repo.move(id, newParentId, position ?? nextPosition(all, newParentId));
      if (!moved) throw new NotFoundError("Key point");
      result = moved;
    }

    if (title !== undefined || description !== undefined || covers !== undefined || priority !== undefined) {
      const updated = await this.repo.update(id, { title, description, covers, priority });
      if (!updated) throw new NotFoundError("Key point");
      result = updated;
    }
    return result;
  }

  /** Deletes the key point and returns how many descendants went with it. */
  async delete(userId: string, id: string): Promise<number> {
    if (!(await this.repo.findForUser(userId, id))) throw new NotFoundError("Key point");
    const removed = await this.repo.deleteWithCount(id);
    if (removed === null) throw new NotFoundError("Key point");
    return removed;
  }

  private async requireSubject(userId: string, subjectId: string) {
    if (!(await this.subjects.findForUser(userId, subjectId))) throw new NotFoundError("Subject");
  }
}

export const nextPosition = (all: KeyPoint[], parentId: string | null) =>
  all.filter((k) => k.parentId === parentId).reduce((max, k) => Math.max(max, k.position + 1), 0);

/** True if `candidateId` sits anywhere below `ancestorId`. */
function isDescendant(all: KeyPoint[], ancestorId: string, candidateId: string): boolean {
  const byId = new Map(all.map((k) => [k.id, k]));
  for (let cur = byId.get(candidateId); cur; cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
    if (cur.parentId === ancestorId) return true;
  }
  return false;
}

/** Titles of the ancestors, top first (the key point itself is not included). */
export function pathTo(all: KeyPoint[], id: string): string[] {
  const byId = new Map(all.map((k) => [k.id, k]));
  const path: string[] = [];
  for (let cur = byId.get(id)?.parentId; cur; cur = byId.get(cur)?.parentId) {
    const k = byId.get(cur);
    if (!k) break;
    path.unshift(k.title);
  }
  return path;
}

/** The key point and its ancestors, top first, each as `{ id, title }`. Empty when `id` is missing. */
export function pathNodesTo(all: KeyPoint[], id: string): { id: string; title: string }[] {
  const byId = new Map(all.map((k) => [k.id, k]));
  const self = byId.get(id);
  if (!self) return [];
  const path: { id: string; title: string }[] = [{ id: self.id, title: self.title }];
  const seen = new Set<string>([id]);
  let parentId = self.parentId;
  while (parentId && !seen.has(parentId)) {
    const parent = byId.get(parentId);
    if (!parent) break;
    seen.add(parentId);
    path.unshift({ id: parent.id, title: parent.title });
    parentId = parent.parentId;
  }
  return path;
}
