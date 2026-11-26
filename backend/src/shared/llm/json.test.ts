import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { collectJsonOrText } from "./json";
import type { LlmClient, LlmRequest } from "./llm-client";

const schema = z.object({ n: z.number() });

const request: LlmRequest = { userId: "user-1", system: "system", messages: [{ role: "user", content: "question" }], json: { kind: "checkpoint" } };

/** A client that answers each call with the next canned reply and records the requests. */
function fakeLlm(replies: string[]): { llm: LlmClient; requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  const llm: LlmClient = {
    stream(req) {
      requests.push(req);
      const reply = replies.shift() ?? "";
      return (async function* () {
        yield reply;
      })();
    },
  };
  return { llm, requests };
}

describe("collectJsonOrText", () => {
  test("returns the value when the first reply is valid", async () => {
    const { llm, requests } = fakeLlm(['{"n":1}']);
    expect(await collectJsonOrText(llm, request, schema)).toEqual({ ok: true, value: { n: 1 } });
    expect(requests).toHaveLength(1);
  });

  test("retries once with the bad reply shown back", async () => {
    const { llm, requests } = fakeLlm(["not json", '{"n":2}']);
    expect(await collectJsonOrText(llm, request, schema)).toEqual({ ok: true, value: { n: 2 } });
    expect(requests).toHaveLength(2);
    expect(requests[1]?.messages).toHaveLength(3);
  });

  test("returns the second reply as text when it is still invalid", async () => {
    const { llm, requests } = fakeLlm(["not json", "```json\n still bad \n```"]);
    expect(await collectJsonOrText(llm, request, schema)).toEqual({ ok: false, text: "still bad" });
    expect(requests).toHaveLength(2);
  });

  test("lets provider failures throw", async () => {
    const llm: LlmClient = {
      stream() {
        return (async function* () {
          throw new Error("network down");
        })();
      },
    };
    await expect(collectJsonOrText(llm, request, schema)).rejects.toThrow("network down");
  });
});
