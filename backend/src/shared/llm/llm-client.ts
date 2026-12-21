import type { JsonSchemaSpec } from "./json-schema";

export type LlmMessage = { role: "user" | "assistant"; content: string };

/** The AI operations a user can give their own model. `default` is the fallback for the others. */
export const AI_OPERATIONS = [
  "default",
  "tutor",
  "outline",
  "expand",
  "record",
  "checkpoint",
  "review",
  "note",
  "flashcards",
  "factcheck",
] as const;
export type AiOperation = (typeof AI_OPERATIONS)[number];

export type LlmRequest = {
  /** The user whose provider and models answer this call. */
  userId: string;
  /** Optional stable session identifier (used by providers like OpenCode Go for routing/caching). */
  sessionId?: string;
  system: string;
  messages: LlmMessage[];
  signal?: AbortSignal;
  maxTokens?: number;
  /** Called once, when the provider reports token usage (the final chunk of a stream). */
  onUsage?: (u: { inputTokens: number; outputTokens: number }) => void;
  /** The caller expects a JSON-only reply. `schema` lets providers enforce the shape; the mock returns canned JSON for `kind`. */
  json?: { kind: "outline" | "expand" | "record" | "checkpoint" | "review" | "flashcards" | "factcheck"; schema?: JsonSchemaSpec };
  /** The caller expects a Markdown document, not a tutor reply. The mock returns a canned document for it. */
  document?: "note";
};

/** The operation a request belongs to, which picks the model that answers it. */
export function operationOf(req: LlmRequest): AiOperation {
  if (req.json) return req.json.kind;
  if (req.document === "note") return "note";
  return "tutor";
}

/** A language-model provider. Implementations stream the reply as text chunks. */
export interface LlmClient {
  stream(request: LlmRequest): AsyncIterable<string>;
}

export class LlmError extends Error {
  constructor(
    public code: "auth" | "billing" | "model" | "busy" | "timeout" | "network" | "setup" | "unknown",
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** Short, user-safe texts. Provider messages and keys never reach the browser. */
export const llmErrorMessage: Record<LlmError["code"], string> = {
  auth: "The AI service key was rejected",
  billing: "The AI service account is out of balance",
  model: "The AI model is not available",
  busy: "The AI service is busy, please try again in a moment",
  timeout: "The AI service took too long to answer",
  network: "Could not reach the AI service",
  setup: "No AI model is set up yet. The admin can add one in Settings",
  unknown: "The reply could not be finished",
};

/** Runs a stream to the end and returns the whole reply as one string. */
export async function collect(llm: LlmClient, req: LlmRequest): Promise<string> {
  let text = "";
  for await (const chunk of llm.stream(req)) text += chunk;
  return text;
}
