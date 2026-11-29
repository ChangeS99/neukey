import { z } from "zod";
import { BadGatewayError } from "@/shared/errors";
import { collect, LlmError, llmErrorMessage, type LlmClient, type LlmRequest } from "./llm-client";

const badReply = () => new BadGatewayError("The AI reply could not be read");

/** Extracts candidate JSON strings from a reply (fenced code blocks first, then balanced/truncated braces). */
function extractJsonCandidates(text: string): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const add = (s: string) => {
    const trimmed = s.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      candidates.push(trimmed);
    }
  };

  for (const m of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    if (m[1]) add(m[1]);
  }

  const unfenced = text.replace(/```(?:json)?/gi, "");
  let start = -1;
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < unfenced.length; i++) {
    const ch = unfenced[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{" || ch === "[") {
      if (stack.length === 0) start = i;
      stack.push(ch === "{" ? "}" : "]");
    } else if ((ch === "}" || ch === "]") && stack.length > 0) {
      if (stack[stack.length - 1] === ch) {
        stack.pop();
        if (stack.length === 0 && start !== -1) {
          add(unfenced.slice(start, i + 1));
          start = -1;
        }
      }
    }
  }

  // Fallback for truncated JSON that opened a container without closing it.
  if (start !== -1) add(unfenced.slice(start));

  return candidates;
}

/** Repairs common LLM JSON glitches: trailing commas and truncated strings/containers. */
function repairJson(raw: string): string {
  let out = "";
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "{" || ch === "[") {
      stack.push(ch === "{" ? "}" : "]");
      out += ch;
    } else if (ch === "}" || ch === "]") {
      // Drop trailing comma immediately before a closing bracket/brace.
      out = out.replace(/,\s*$/, "");
      if (stack.length > 0 && stack[stack.length - 1] === ch) stack.pop();
      out += ch;
    } else {
      out += ch;
    }
  }

  if (inString) {
    if (escaped) out = out.slice(0, -1);
    out += '"';
  }

  // Clean up truncated tail before closing remaining containers.
  out = out.trimEnd().replace(/,\s*$/, "");
  if (stack[stack.length - 1] === "}") {
    if (out.endsWith(":")) {
      out += "null";
    } else if (/[:,{]\s*"(?:[^"\\]|\\.)*"\s*$/.test(out) && !/:\s*"(?:[^"\\]|\\.)*"\s*$/.test(out)) {
      // Dangling object key with no colon/value (e.g. `{"a":1,"b"`).
      out = out.replace(/,?\s*"(?:[^"\\]|\\.)*"\s*$/, "");
    }
  }

  while (stack.length > 0) {
    out = out.replace(/,\s*$/, "");
    out += stack.pop();
  }
  return out;
}

function tryParseJson(candidate: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(candidate) };
  } catch {
    try {
      return { ok: true, value: JSON.parse(repairJson(candidate)) };
    } catch {
      return { ok: false };
    }
  }
}

/** Reads a reply that should be one JSON object, tolerating code fences, prose, trailing commas, and truncation. */
export function parseJsonReply<T>(text: string, schema: z.ZodType<T>): T {
  const candidates = extractJsonCandidates(text);
  for (const candidate of candidates) {
    const parsedJson = tryParseJson(candidate);
    if (!parsedJson.ok) continue;
    const parsed = schema.safeParse(parsedJson.value);
    if (parsed.success) return parsed.data;
  }
  throw badReply();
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
  const history = bad.trim() ? [{ role: "assistant" as const, content: bad.slice(0, 2000) }] : [];
  return {
    ...req,
    messages: [
      ...req.messages,
      ...history,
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
