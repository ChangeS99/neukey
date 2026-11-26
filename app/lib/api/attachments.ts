import { api } from "./client";
import { unwrap } from "./envelope";

export type AttachmentKind = "source" | "link";

export type Attachment = {
  id: string;
  kpId: string;
  kind: AttachmentKind;
  title: string;
  /** Null for a source without a link. Always set for a link. */
  url: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateAttachmentInput = { kind: AttachmentKind; title: string; url?: string; note?: string };

export type UpdateAttachmentInput = { title?: string; url?: string | null; note?: string };

export const attachmentsApi = {
  /** Newest first. */
  list: (kpId: string, kind: AttachmentKind) =>
    unwrap<Attachment[]>(api.get(`key-points/${kpId}/attachments`, { searchParams: { kind } })),
  create: (kpId: string, input: CreateAttachmentInput) =>
    unwrap<Attachment>(api.post(`key-points/${kpId}/attachments`, { json: input })),
  update: (id: string, input: UpdateAttachmentInput) =>
    unwrap<Attachment>(api.patch(`attachments/${id}`, { json: input })),
  remove: (id: string) => unwrap<null>(api.delete(`attachments/${id}`)),
};
