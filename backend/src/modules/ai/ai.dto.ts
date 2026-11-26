import { z } from "zod";
import { AI_OPERATIONS, type AiOperation } from "@/shared/llm/llm-client";
import { AI_PROVIDER_KINDS, type AiProviderKind } from "@/shared/llm/provider-models";
import { WEB_PROVIDER_CAN_READ, WEB_PROVIDER_KINDS, type WebProviderKind } from "@/shared/web/web-providers";

const kind = z.enum(AI_PROVIDER_KINDS);
const label = z.string().trim().min(1).max(60);
const apiKey = z.string().min(1).max(500);
const baseUrl = z
  .string()
  .trim()
  .url()
  .refine((url) => /^https?:\/\//.test(url), "Must be an http or https URL");

/** `baseUrl` is required for `compatible` providers and ignored for the others. */
export const createProviderDto = z.object({
  kind,
  label,
  baseUrl: baseUrl.nullish(),
  apiKey,
});
export type CreateProviderDto = z.infer<typeof createProviderDto>;

export const updateProviderDto = z
  .object({ label: label.optional(), baseUrl: baseUrl.nullable().optional(), apiKey: apiKey.optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update");
export type UpdateProviderDto = z.infer<typeof updateProviderDto>;

export const aiSlotDto = z.object({
  operation: z.enum(AI_OPERATIONS),
  providerId: z.string().uuid(),
  model: z.string().trim().min(1).max(200),
});

export const replaceSlotsDto = z.object({
  slots: z.array(aiSlotDto).superRefine((slots, ctx) => {
    const seen = new Set<string>();
    slots.forEach((slot, i) => {
      if (seen.has(slot.operation)) ctx.addIssue({ code: "custom", path: [i, "operation"], message: "Each operation may appear once" });
      seen.add(slot.operation);
    });
  }),
});
export type ReplaceSlotsDto = z.infer<typeof replaceSlotsDto>;

export type AiProvider = {
  id: string;
  kind: AiProviderKind;
  label: string;
  baseUrl: string | null;
  keyHint: string;
  createdAt: string;
  updatedAt: string;
};
export type AiSlot = { operation: AiOperation; providerId: string; model: string };
export type AiModel = { id: string; name: string | null };

export const putWebProviderDto = z.object({
  kind: z.enum(WEB_PROVIDER_KINDS),
  apiKey: apiKey,
});
export type PutWebProviderDto = z.infer<typeof putWebProviderDto>;

export type WebProvider = {
  kind: WebProviderKind;
  keyHint: string;
  canRead: (typeof WEB_PROVIDER_CAN_READ)[WebProviderKind];
  createdAt: string;
  updatedAt: string;
};
