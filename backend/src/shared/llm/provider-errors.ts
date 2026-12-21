import * as anthropic from "@anthropic-ai/sdk";
import * as openai from "openai";
import { LlmError, llmErrorMessage } from "./llm-client";

const statusCodes: Partial<Record<number, LlmError["code"]>> = {
  401: "auth",
  403: "auth",
  402: "billing",
  404: "model",
  429: "busy",
  503: "busy",
  529: "busy",
};

/** The HTTP status on an SDK failure, when there is one. */
export function providerStatus(err: unknown): number | undefined {
  return err instanceof openai.APIError || err instanceof anthropic.APIError ? (err.status ?? undefined) : undefined;
}

/** True when the provider rejected the request itself (for example an unsupported response format). */
export function isRejectedRequest(err: unknown): boolean {
  const status = providerStatus(err);
  return status === 400 || status === 422;
}

/**
 * Maps an SDK failure to a user-safe LlmError. Returns null when the caller aborted, so the stream ends quietly.
 * Provider messages and keys are never kept; only the status is logged.
 */
export function providerFailure(err: unknown, kind: string, signal: AbortSignal | undefined): LlmError | null {
  if (signal?.aborted) return null;
  if (err instanceof openai.APIConnectionTimeoutError || err instanceof anthropic.APIConnectionTimeoutError) {
    return new LlmError("timeout", llmErrorMessage.timeout);
  }
  if (err instanceof openai.APIConnectionError || err instanceof anthropic.APIConnectionError) {
    return new LlmError("network", llmErrorMessage.network);
  }
  const status = providerStatus(err);
  console.error(JSON.stringify({ level: "error", source: kind, status }));
  const code = (status !== undefined && statusCodes[status]) || "unknown";
  return new LlmError(code, llmErrorMessage[code], status);
}
