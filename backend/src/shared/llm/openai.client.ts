import { randomUUID } from "node:crypto";
import OpenAI from "openai";
import { providerFailure } from "./provider-errors";
import type { LlmClient, LlmRequest } from "./llm-client";

export type OpenAiKind = "openai" | "gemini" | "opencode" | "opencode_go" | "compatible";

export type OpenAiConfig = {
  apiKey: string;
  baseURL?: string;
  model: string;
  kind: OpenAiKind;
  maxTokens: number;
  timeoutSeconds: number;
};

function client(cfg: Pick<OpenAiConfig, "apiKey" | "baseURL" | "timeoutSeconds">, defaultHeaders?: Record<string, string>): OpenAI {
  return new OpenAI({
    apiKey: cfg.apiKey,
    baseURL: cfg.baseURL,
    timeout: cfg.timeoutSeconds * 1000,
    maxRetries: 2,
    ...(defaultHeaders ? { defaultHeaders } : {}),
  });
}

/** Chat Completions over the `openai` SDK. Also serves Gemini's and other OpenAI-compatible endpoints. */
export class OpenAiLlmClient implements LlmClient {
  constructor(private readonly cfg: OpenAiConfig) {}

  async *stream({ system, messages, signal, maxTokens, sessionId, onUsage }: LlmRequest): AsyncIterable<string> {
    const { cfg } = this;
    const tokens = cfg.kind === "openai" ? { max_completion_tokens: maxTokens ?? cfg.maxTokens } : { max_tokens: maxTokens ?? cfg.maxTokens };
    const headers = cfg.kind === "opencode_go" ? { "x-opencode-session": sessionId ?? randomUUID() } : undefined;
    try {
      const stream = await client(cfg).chat.completions.create(
        {
          model: cfg.model,
          messages: [{ role: "system", content: system }, ...messages],
          stream: true,
          stream_options: { include_usage: true },
          ...tokens,
        },
        { signal, ...(headers ? { headers } : {}) },
      );
      for await (const chunk of stream) {
        if (chunk.usage) {
          onUsage?.({ inputTokens: chunk.usage.prompt_tokens ?? 0, outputTokens: chunk.usage.completion_tokens ?? 0 });
        }
        const content = chunk.choices[0]?.delta?.content;
        if (typeof content === "string" && content !== "") yield content;
      }
    } catch (err) {
      const failure = providerFailure(err, cfg.kind, signal);
      if (failure) throw failure;
    }
  }
}

/** Model ids the key can use, sorted. Throws the SDK error when the key or URL is rejected. */
export async function listOpenAiModels(
  cfg: Pick<OpenAiConfig, "apiKey" | "baseURL" | "timeoutSeconds"> & { kind?: OpenAiKind },
): Promise<{ id: string; name: null }[]> {
  const defaultHeaders = cfg.kind === "opencode_go" ? { "x-opencode-session": randomUUID() } : undefined;
  const models: { id: string; name: null }[] = [];
  for await (const model of client(cfg, defaultHeaders).models.list()) models.push({ id: model.id, name: null });
  return models.sort((a, b) => a.id.localeCompare(b.id));
}
