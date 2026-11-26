import type { SSEStreamingApi } from "hono/streaming";

/** Writes one named server-sent event with a JSON payload. */
export const sendEvent = (stream: SSEStreamingApi, event: string, data: unknown) =>
  stream.writeSSE({ event, data: JSON.stringify(data) });
