import { z } from "zod";

export const ATTACHMENT_KINDS = ["source", "link"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

/** Source and link counts for one key point. */
export type KindCounts = { source: number; link: number };

const httpUrlMessage = "URL must start with http:// or https://";

function isHttpUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === "http:" || protocol === "https:";
}

/** Empty string means no URL. */
const createUrl = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .transform((v) => v || undefined)
  .refine((v) => v === undefined || isHttpUrl(v), httpUrlMessage);

export const createAttachmentDto = z
  .object({
    kind: z.enum(ATTACHMENT_KINDS),
    title: z.string().trim().min(1).max(300),
    url: createUrl,
    note: z.string().max(5000).optional(),
  })
  .refine((v) => v.kind !== "link" || v.url !== undefined, { message: "A link needs a URL", path: ["url"] });
export type CreateAttachmentDto = z.infer<typeof createAttachmentDto>;

/** Empty string clears the URL (null). */
const updateUrl = z
  .string()
  .trim()
  .max(2000)
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? undefined : v || null))
  .refine((v) => v === undefined || v === null || isHttpUrl(v), httpUrlMessage);

/** `kind` is not updatable; strict() turns an attempt to send it into a 400. */
export const updateAttachmentDto = z
  .object({
    title: z.string().trim().min(1).max(300),
    url: updateUrl,
    note: z.string().max(5000),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateAttachmentDto = z.infer<typeof updateAttachmentDto>;

export const attachmentKindQuery = z.enum(ATTACHMENT_KINDS).optional();

export type Attachment = {
  id: string;
  kpId: string;
  kind: AttachmentKind;
  title: string;
  url: string | null;
  note: string;
  createdAt: Date;
  updatedAt: Date;
};
