import { z } from "zod";
import { BadGatewayError } from "@/shared/errors";
import { collect, LlmError, llmErrorMessage, type LlmClient, type LlmRequest } from "./llm-client";

const badReply = () => new BadGatewayError("The AI reply could not be read");

/** Reads a reply that should be one JSON object, tolerating code fences and prose around it. */
export function parseJsonReply<T>(text: string, schema: z.ZodType<T>): T {
  const unfenced = text.replace(/```(?:json)?/g, "");
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start === -1 || end <= start) throw badReply();
  let raw: unknown;
  try {
    raw = JSON.parse(unfenced.slice(start, end + 1));
  } catch {
    throw badReply();
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw badReply();
  return parsed.data;
}

/** Runs the stream; provider failures become a 502 with the safe message. */
async function collectText(llm: LlmClient, req: LlmRequest): Promise<string> {
  try {
    return await collect(llm, req);
  } catch (err) {
    if (err instanceof LlmError) throw new BadGatewayError(llmErrorMessage[err.code]);
    throw err;
  }
}

/** The request again, with the unreadable reply shown back and a request to reply with only the JSON. */
function retryRequest(req: LlmRequest, bad: string): LlmRequest {
  return {
    ...req,
    messages: [
      ...req.messages,
      { role: "assistant", content: bad.slice(0, 2000) },
      { role: "user", content: "That reply was not valid JSON in the required shape. Reply again with only the JSON object." },
    ],
  };
}

/**
 * Asks for a JSON reply and parses it. An unreadable reply is retried once, with the bad reply shown back to the model.
 * Yields "retry" before the second attempt, so callers can show progress; the parsed reply is the return value.
 */
export async function* collectJsonSteps<T>(llm: LlmClient, req: LlmRequest, schema: z.ZodType<T>): AsyncGenerator<"retry", T> {
  const first = await collectText(llm, req);
  try {
    return parseJsonReply(first, schema);
  } catch (err) {
    if (!(err instanceof BadGatewayError)) throw err;
  }
  yield "retry";
  return parseJsonReply(await collectText(llm, retryRequest(req, first)), schema);
}

/** Like `collectJsonSteps`, without progress. */
export async function collectJson<T>(llm: LlmClient, req: LlmRequest, schema: z.ZodType<T>): Promise<T> {
  const steps = collectJsonSteps(llm, req, schema);
  for (;;) {
    const step = await steps.next();
    if (step.done) return step.value;
  }
}

/** The parsed value, or the second reply as text when it is still not the required JSON. */
export type JsonOutcome<T> = { ok: true; value: T } | { ok: false; text: string };

/**
 * Like `collectJson`, with the same single retry. When the retry is unreadable too, returns its text (code fences
 * removed and trimmed) instead of throwing. Provider failures still throw.
 */
export async function collectJsonOrText<T>(llm: LlmClient, req: LlmRequest, schema: z.ZodType<T>): Promise<JsonOutcome<T>> {
  const first = await collectText(llm, req);
  try {
    return { ok: true, value: parseJsonReply(first, schema) };
  } catch (err) {
    if (!(err instanceof BadGatewayError)) throw err;
  }
  const second = await collectText(llm, retryRequest(req, first));
  try {
    return { ok: true, value: parseJsonReply(second, schema) };
  } catch (err) {
    if (!(err instanceof BadGatewayError)) throw err;
  }
  return { ok: false, text: second.replace(/```(?:json)?/g, "").trim() };
}
