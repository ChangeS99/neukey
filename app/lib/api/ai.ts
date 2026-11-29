import { api } from "./client";
import { unwrap } from "./envelope";

export type AiProviderKind = "openai" | "anthropic" | "gemini" | "opencode" | "opencode_go" | "compatible";

export type AiOperation = "default" | "tutor" | "outline" | "expand" | "record" | "checkpoint" | "review" | "note" | "flashcards" | "factcheck";

/** The key itself is never returned; `keyHint` is the last few characters of it. */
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

export type CreateAiProviderInput = { kind: AiProviderKind; label: string; baseUrl?: string; apiKey: string };

/** Only the fields that change. Leave `apiKey` out to keep the stored key. */
export type UpdateAiProviderInput = { label?: string; baseUrl?: string; apiKey?: string };

export const aiApi = {
  listProviders: () => unwrap<{ providers: AiProvider[] }>(api.get("ai/providers")).then((r) => r.providers),
  createProvider: (input: CreateAiProviderInput) =>
    unwrap<{ provider: AiProvider }>(api.post("ai/providers", { json: input })).then((r) => r.provider),
  updateProvider: (id: string, input: UpdateAiProviderInput) =>
    unwrap<{ provider: AiProvider }>(api.patch(`ai/providers/${id}`, { json: input })).then((r) => r.provider),
  /** Slots that used the provider are removed too. */
  removeProvider: (id: string) => api.delete(`ai/providers/${id}`),
  listModels: (providerId: string) =>
    unwrap<{ models: AiModel[] }>(api.get(`ai/providers/${providerId}/models`)).then((r) => r.models),
  listSlots: () => unwrap<{ slots: AiSlot[] }>(api.get("ai/slots")).then((r) => r.slots),
  /** Replaces every slot of the user with `slots`. */
  replaceSlots: (slots: AiSlot[]) =>
    unwrap<{ slots: AiSlot[] }>(api.put("ai/slots", { json: { slots } })).then((r) => r.slots),
};
