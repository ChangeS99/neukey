import Anthropic from "@anthropic-ai/sdk";
import { anthropicJsonSchema } from "./json-schema";
import type { LlmClient, LlmRequest } from "./llm-client";
import { isRejectedRequest, providerFailure } from "./provider-errors";

export type AnthropicConfig = {
  apiKey: string;
  model: string;
  maxTokens: number;
  timeoutSeconds: number;
};

function client(cfg: Pick<AnthropicConfig, "apiKey" | "timeoutSeconds">): Anthropic {
  return new Anthropic({ apiKey: cfg.apiKey, timeout: cfg.timeoutSeconds * 1000, maxRetries: 2 });
}

/** The Claude Messages API, streamed. */
export class AnthropicLlmClient implements LlmClient {
  constructor(private readonly cfg: AnthropicConfig) {}

  async *stream({ system, messages, signal, maxTokens, onUsage, json }: LlmRequest): AsyncIterable<string> {
    const { cfg } = this;
    // Try native structured outputs first, then the prompt-only request for models that don't support them.
    const outputConfigs: ({ format: { type: "json_schema"; schema: Record<string, unknown> } } | undefined)[] = json?.schema
      ? [{ format: { type: "json_schema", schema: anthropicJsonSchema(json.schema) } }, undefined]
      : [undefined];

    for (let attempt = 0; attempt < outputConfigs.length; attempt++) {
      const outputConfig = outputConfigs[attempt];
      let yielded = false;
      try {
        const stream = client(cfg).messages.stream(
          {
            model: cfg.model,
            max_tokens: maxTokens ?? cfg.maxTokens,
            system,
            messages,
            ...(outputConfig ? { output_config: outputConfig } : {}),
          },
          { signal },
        );
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta" && event.delta.text !== "") {
            yielded = true;
            yield event.delta.text;
          }
        }
        const final = await stream.finalMessage();
        onUsage?.({ inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens });
        return;
      } catch (err) {
        if (!yielded && !signal?.aborted && isRejectedRequest(err) && attempt < outputConfigs.length - 1) continue;
        const failure = providerFailure(err, "anthropic", signal);
        if (failure) throw failure;
        return;
      }
    }
  }
}

/** Model ids the key can use, with their display names, sorted by id. Throws the SDK error when the key is rejected. */
export async function listAnthropicModels(cfg: Pick<AnthropicConfig, "apiKey" | "timeoutSeconds">): Promise<{ id: string; name: string | null }[]> {
  const models: { id: string; name: string | null }[] = [];
  for await (const model of client(cfg).models.list()) models.push({ id: model.id, name: model.display_name ?? null });
  return models.sort((a, b) => a.id.localeCompare(b.id));
}
