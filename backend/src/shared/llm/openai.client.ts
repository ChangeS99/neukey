import OpenAI from "openai";
import { providerFailure } from "./provider-errors";
import type { LlmClient, LlmRequest } from "./llm-client";

export type OpenAiKind = "openai" | "gemini" | "compatible";

export type OpenAiConfig = {
  apiKey: string;
  baseURL?: string;
  model: string;
  kind: OpenAiKind;
  maxTokens: number;
  timeoutSeconds: number;
};

function client(cfg: Pick<OpenAiConfig, "apiKey" | "baseURL" | "timeoutSeconds">): OpenAI {
  return new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: cfg.timeoutSeconds * 1000, maxRetries: 2 });
}

/** Chat Completions over the `openai` SDK. Also serves Gemini's and other OpenAI-compatible endpoints. */
export class OpenAiLlmClient implements LlmClient {
  constructor(private readonly cfg: OpenAiConfig) {}

  async *stream({ system, messages, signal, maxTokens, onUsage }: LlmRequest): AsyncIterable<string> {
    const { cfg } = this;
    const tokens = cfg.kind === "openai" ? { max_completion_tokens: maxTokens ?? cfg.maxTokens } : { max_tokens: maxTokens ?? cfg.maxTokens };
    try {
      const stream = await client(cfg).chat.completions.create(
        {
          model: cfg.model,
          messages: [{ role: "system", content: system }, ...messages],
          stream: true,
          stream_options: { include_usage: true },
          ...tokens,
        },
        { signal },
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
export async function listOpenAiModels(cfg: Pick<OpenAiConfig, "apiKey" | "baseURL" | "timeoutSeconds">): Promise<{ id: string; name: null }[]> {
  const models: { id: string; name: null }[] = [];
  for await (const model of client(cfg).models.list()) models.push({ id: model.id, name: null });
  return models.sort((a, b) => a.id.localeCompare(b.id));
}
