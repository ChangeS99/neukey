import type { LlmClient, LlmRequest } from "./llm-client";

/** Canned JSON replies for `request.json`, one per kind. */
const JSON_REPLIES = {
  outline:
    '{"items":[{"title":"Foundations","description":"Core ideas and vocabulary.","children":[{"title":"Key terms","description":"The words used everywhere.","children":[]},{"title":"History","description":"How the field started.","children":[]}]},{"title":"Core methods","description":"The main techniques.","children":[{"title":"Method A","description":"","children":[]}]},{"title":"Applications","description":"Where it is used.","children":[]}]}',
  expand:
    '{"items":[{"title":"Mock subtopic 1","description":"First part.","children":[]},{"title":"Mock subtopic 2","description":"Second part.","children":[]},{"title":"Mock subtopic 3","description":"Third part.","children":[]}],"depth":{"verdict":"expand","reason":"Mock reason: there is more to learn inside this key point."}}',
  record:
    '{"summary":"Mock summary of the session.","bloomLevel":"apply","misconceptions":["Mock misconception"],"gaps":["Mock gap"]}',
  checkpoint:
    '{"summary":"Mock checkpoint summary.","misconceptions":["Mock misconception"],"gaps":["Mock gap"]}',
  review:
    '{"summary":"Mock review summary.","misconceptions":[],"gaps":["Mock gap"],"levels":[{"level":"remember","verdict":"solid","summary":"Mock remember summary."},{"level":"understand","verdict":"shaky","summary":"Mock understand summary."}]}',
  flashcards:
    '{"cards":[{"type":"basic","content":{"front":"What is the capital of France?","back":"Paris"},"source":"N1"},{"type":"cloze","content":{"text":"{{c1::Paris}} is the capital of France."},"source":"N1"},{"type":"type_in","content":{"front":"Name the capital city of France.","back":"Paris"},"source":"N1"}]}',
  factcheck:
    '{"checks":[{"index":0,"verdict":"ok","note":"Mock check: the answer matches the notes.","suggestion":null,"citations":[]},{"index":1,"verdict":"ok","note":"Mock check: the cloze matches the notes.","suggestion":null,"citations":[]},{"index":2,"verdict":"unsure","note":"Mock check: could not verify this card.","suggestion":null,"citations":[]}]}',
} as const;

/** Canned revision note, with every section the teaching note asks for. */
const NOTE_REPLY = [
  "## Overview",
  "A mock revision note for this key point.",
  "",
  "## Key ideas",
  "- Mock idea one",
  "- Mock idea two",
  "",
  "## Worked examples",
  "Mock worked example.",
  "",
  "## Common mistakes",
  "Mock misconception, corrected.",
  "",
  "## Check yourself",
  "1. Mock question one?",
  "   Answer: Mock answer one.",
  "2. Mock question two?",
  "   Answer: Mock answer two.",
  "",
  "## Gaps to revisit",
  "- Mock gap",
].join("\n");

/** Dev and test provider: streams a canned Markdown answer that echoes the question, or canned JSON or note when asked for it. */
export class MockLlmClient implements LlmClient {
  async *stream({ messages, signal, onUsage, json, document }: LlmRequest): AsyncIterable<string> {
    const last = messages.at(-1)?.content ?? "";
    const text = json
      ? JSON_REPLIES[json.kind]
      : document === "note"
        ? NOTE_REPLY
        : `This is a **mock** tutor reply. You asked: "${last}".\n\n` +
          `- Maths works: $x^2 + y^2 = z^2$\n- So does code:\n\n` +
          "```bash\nls -l /etc/passwd\n```\n\n" +
          `Add an AI provider in Settings to get real answers.\n<<level: understand>>`;
    const delay = json ? 5 : 15;
    for (const word of text.split(/(?<=\s)/)) {
      if (signal?.aborted) return;
      await new Promise((r) => setTimeout(r, delay));
      yield word;
    }
    onUsage?.({ inputTokens: 0, outputTokens: 0 });
  }
}
