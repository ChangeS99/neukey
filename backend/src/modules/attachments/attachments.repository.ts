import type { Attachment, AttachmentKind, KindCounts } from "./attachments.dto";

export interface AttachmentsRepository {
  listByKp(userId: string, kpId: string, kind?: AttachmentKind): Promise<Attachment[]>;
  /** Source and link counts per key point, for every key point in a subject that has any. */
  countByKp(userId: string, subjectId: string): Promise<Record<string, KindCounts>>;
  /** Source and link counts per key point, for the given key point ids only. */
  countForKps(userId: string, kpIds: string[]): Promise<Record<string, KindCounts>>;
  /** Finds an attachment only if it belongs to the user. */
  findForUser(userId: string, id: string): Promise<Attachment | null>;
  create(input: {
    userId: string;
    kpId: string;
    kind: AttachmentKind;
    title: string;
    url: string | null;
    note: string;
  }): Promise<Attachment>;
  update(
    userId: string,
    id: string,
    patch: { title?: string; url?: string | null; note?: string },
  ): Promise<Attachment | null>;
  delete(userId: string, id: string): Promise<boolean>;
}
