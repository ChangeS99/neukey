import { randomUUID } from "node:crypto";
import OpenAI from "openai";
import type { LlmClient, LlmRequest } from "./llm-client";
import { providerFailure, isRejectedRequest } from "./provider-errors";

export type OpenAiKind = "openai" | "gemini" | "opencode" | "opencode_go" | "compatible";

export type OpenAiConfig = {
  apiKey: string;
  baseURL?: string;
  model: string;
  kind: OpenAiKind;
  maxTokens: number;
  timeoutSeconds: number;
};

export type ChatResponseFormat =
  | { type: "json_schema"; json_schema: { name: string; strict: boolean; schema: Record<string, unknown> } }
  | { type: "json_object" };

/**
 * Response formats to try in order for a JSON reply. A format the provider rejects falls back to the next,
 * so older models and gateways without structured outputs still work. OpenCode's gateway only gets JSON
 * mode: its docs don't promise structured outputs and `json_schema` is flaky on some of its models.
 */
export function openAiResponseFormats(kind: OpenAiKind, json: LlmRequest["json"]): (ChatResponseFormat | undefined)[] {
  if (!json) return [undefined];
  const formats: (ChatResponseFormat | undefined)[] = [];
  if (json.schema && kind !== "opencode" && kind !== "opencode_go") {
    const strict = kind === "openai" || kind === "gemini";
    formats.push({ type: "json_schema", json_schema: { name: json.schema.name, strict, schema: json.schema.schema } });
  }
  formats.push({ type: "json_object" });
  formats.push(undefined);
  return formats;
}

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

  async *stream({ system, messages, signal, maxTokens, sessionId, onUsage, json }: LlmRequest): AsyncIterable<string> {
    const { cfg } = this;
    const tokens = cfg.kind === "openai" ? { max_completion_tokens: maxTokens ?? cfg.maxTokens } : { max_tokens: maxTokens ?? cfg.maxTokens };
    const headers = cfg.kind === "opencode_go" ? { "x-opencode-session": sessionId ?? randomUUID() } : undefined;
    const formats = openAiResponseFormats(cfg.kind, json);

    for (let attempt = 0; attempt < formats.length; attempt++) {
      const responseFormat = formats[attempt];
      let yielded = false;
      try {
        const stream = await client(cfg).chat.completions.create(
          {
            model: cfg.model,
            messages: [{ role: "system", content: system }, ...messages],
            stream: true,
            stream_options: { include_usage: true },
            ...tokens,
            ...(responseFormat ? { response_format: responseFormat } : {}),
          },
          { signal, ...(headers ? { headers } : {}) },
        );
        for await (const chunk of stream) {
          if (chunk.usage) {
            onUsage?.({ inputTokens: chunk.usage.prompt_tokens ?? 0, outputTokens: chunk.usage.completion_tokens ?? 0 });
          }
          const content = chunk.choices[0]?.delta?.content;
          if (typeof content === "string" && content !== "") {
            yielded = true;
            yield content;
          }
        }
        return;
      } catch (err) {
        if (!yielded && !signal?.aborted && isRejectedRequest(err) && attempt < formats.length - 1) continue;
        const failure = providerFailure(err, cfg.kind, signal);
        if (failure) throw failure;
        return;
      }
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
