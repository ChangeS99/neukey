import type { Cradle } from "@/container/cradle";
import { BadRequestError, NotFoundError } from "@/shared/errors";
import type { KeyPointsRepository } from "../key-points/key-points.repository";
import type { Attachment, AttachmentKind, CreateAttachmentDto, UpdateAttachmentDto } from "./attachments.dto";
import type { AttachmentsRepository } from "./attachments.repository";

export class AttachmentsService {
  private readonly repo: AttachmentsRepository;
  private readonly keyPoints: KeyPointsRepository;

  constructor({
    attachmentsRepository,
    keyPointsRepository,
  }: Pick<Cradle, "attachmentsRepository" | "keyPointsRepository">) {
    this.repo = attachmentsRepository;
    this.keyPoints = keyPointsRepository;
  }

  async listByKp(userId: string, kpId: string, kind?: AttachmentKind): Promise<Attachment[]> {
    await this.requireKeyPoint(userId, kpId);
    return this.repo.listByKp(userId, kpId, kind);
  }

  async create(userId: string, kpId: string, input: CreateAttachmentDto): Promise<Attachment> {
    await this.requireKeyPoint(userId, kpId);
    return this.repo.create({
      userId,
      kpId,
      kind: input.kind,
      title: input.title,
      url: input.url ?? null,
      note: input.note ?? "",
    });
  }

  async update(userId: string, id: string, patch: UpdateAttachmentDto): Promise<Attachment> {
    const current = await this.repo.findForUser(userId, id);
    if (!current) throw new NotFoundError("Attachment");
    if (current.kind === "link" && patch.url === null) throw new BadRequestError("A link needs a URL");
    const updated = await this.repo.update(userId, id, patch);
    if (!updated) throw new NotFoundError("Attachment");
    return updated;
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(userId, id))) throw new NotFoundError("Attachment");
  }

  private async requireKeyPoint(userId: string, kpId: string) {
    if (!(await this.keyPoints.findForUser(userId, kpId))) throw new NotFoundError("Key point");
  }
}
