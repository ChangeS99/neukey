import { AnthropicLlmClient, listAnthropicModels } from "./anthropic.client";
import { listOpenAiModels, OpenAiLlmClient } from "./openai.client";
import type { LlmClient } from "./llm-client";

export const AI_PROVIDER_KINDS = ["openai", "anthropic", "gemini", "compatible"] as const;
export type AiProviderKind = (typeof AI_PROVIDER_KINDS)[number];

/** What is needed to reach a provider: its kind, the user's key, and the base URL for `compatible` providers. */
export type ProviderSpec = { kind: AiProviderKind; apiKey: string; baseUrl: string | null };

export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";

function openAiBaseUrl(spec: ProviderSpec): string | undefined {
  if (spec.kind === "gemini") return GEMINI_BASE_URL;
  if (spec.kind === "compatible") return spec.baseUrl ?? undefined;
  return undefined;
}

/** The model ids the key can use. Throws the SDK error when the key or URL is rejected. */
export function listProviderModels(spec: ProviderSpec, timeoutSeconds: number): Promise<{ id: string; name: string | null }[]> {
  if (spec.kind === "anthropic") return listAnthropicModels({ apiKey: spec.apiKey, timeoutSeconds });
  return listOpenAiModels({ apiKey: spec.apiKey, baseURL: openAiBaseUrl(spec), timeoutSeconds });
}

/** The chat client for one provider and model. */
export function createProviderClient(
  spec: ProviderSpec,
  model: string,
  limits: { maxTokens: number; timeoutSeconds: number },
): LlmClient {
  if (spec.kind === "anthropic") return new AnthropicLlmClient({ apiKey: spec.apiKey, model, ...limits });
  return new OpenAiLlmClient({ apiKey: spec.apiKey, baseURL: openAiBaseUrl(spec), model, kind: spec.kind, ...limits });
}
