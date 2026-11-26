# Phase 6: AI tutor (River, server-side key)

Status: PLAN, owner answered the questions; waiting for "Start phase 6". Depends on: phase 0.

## Decisions (owner)
- One server-side key (the owner's). No bring-your-own-key, no per-user settings.
- Provider: River, https://docs.river.ai/guides/inference/. It is OpenAI-compatible: base URL `https://api.river.ai/v1`, `POST /chat/completions`, header `Authorization: Bearer <key>`, SSE streaming ending with `data: [DONE]`. Chat Completions suits best (the Responses API adds nothing for a plain chat, and its stateful fields are unsupported).
- Model: DeepSeek V4 Flash 1017. The docs list it as `deepseek-ai/DeepSeek-V4.1-Flash-1017` (V4.1, not V4). Confirm with `GET /v1/models` on first run.
- No usage caps or rate limits for now (development).
- Notes are sent only when the learner refers to them, never automatically.
- Scope: the tutor only. No "suggest key points" or flashcards.

## Environment (backend `.env` and `.env.example`)
| Variable | Value | Notes |
|---|---|---|
| `RIVER_API_KEY` | `rv_...` | Required when `LLM_PROVIDER=river`. Key from https://console.river.ai/keys. Server only. |
| `LLM_PROVIDER` | `mock` or `river` | Default `mock`. Replaces the `anthropic` value. |
| `RIVER_BASE_URL` | `https://api.river.ai/v1` | Default; override only if River changes it. |
| `RIVER_MODEL` | `deepseek-ai/DeepSeek-V4.1-Flash-1017` | Default. |
| `LLM_MAX_TOKENS` | `2048` | Optional. Reasoning tokens count toward it if thinking is on. |
| `LLM_REASONING_EFFORT` | `none` | Optional: `none`, `low`, `high`, `max`. Default off, which is fastest and cheapest. |

## Step 1: River client (replaces the Anthropic client)
- [x] `llm/river.client.ts` implementing `LlmClient`: `fetch` to `${RIVER_BASE_URL}/chat/completions` with `stream: true`, `stream_options: {include_usage: true}`, the system prompt as the first `system` message, the abort signal passed through. Parse SSE lines, yield `choices[0].delta.content`, ignore `reasoning_content`, stop at `[DONE]`. No new package.
- [x] `env.ts`: new variables above, key required for `river`; remove `ANTHROPIC_*` and the `@anthropic-ai/sdk` dependency; container picks mock or river; update `.env.example` and `docs/architecture.md`.
- [x] Error mapping: 401/403, 402 (balance), 404 (model), 429/503, timeout and network failures become a short SSE `error` event with a code and a plain message (for example "The AI service is busy, try again"). Log the real status and the `x-river-request-id` header with the request id. Never send provider text or the key to the browser.
- [x] Request timeout and one active stream per thread (second one gets 409).
- [ ] Manual check with the real key: stream, stop, reload (partial answer saved), bad key, long answer.

## Step 2: notes only when referred to
Decision needed from you is not required; this is the default I will build unless you object.
- [x] Stop putting notes in the system prompt. It keeps only the key point title, path and description (these are the learner's map, not notes).
- [x] The message box gets an "Attach notes" control: a small picker listing this key point's notes; chosen notes show as chips and are sent with that message as `noteIds`.
- [x] Backend: `tutorRequestDto` gets `noteIds` (uuids, max 5). The service loads them with `notesRepository`, verifies they belong to the user and this key point, and adds their text (capped per note and in total) to that user turn, clearly marked as the learner's notes.
- [x] Store `noteIds` on the user message (new nullable column on `chat_messages`, migration) so history shows what was attached and later turns can re-include the same notes within the size budget.
- [ ] Also attach automatically when the learner types the note's title in quotes or picks it with `@`? Not in this step; revisit after using it.
- [x] Update the prompt text and the "notes are sent to the provider" wording in the UI next to the attach control.

## Step 3: history and usage
- [x] Trim history by characters instead of a fixed 20 messages.
- [x] Add `input_tokens` and `output_tokens` (nullable) to `chat_messages` from the final usage chunk. No caps, only recorded.

## Step 4: tutor features
- [x] New chat button, rename thread (`PATCH /threads/:id`), delete confirm dialog.
- [x] Auto-title a thread after the first reply (same model, short prompt, `max_tokens` 20); fall back to the first message.
- [x] Regenerate last answer; edit and resend last question.
- [x] Quick actions above the input ("Explain simply", "Quiz me"): canned prompts, no new endpoint.
- [x] Message pagination (`?page&pageSize`, load older on scroll up).
- [ ] Optional: show or hide the model's reasoning if `LLM_REASONING_EFFORT` is turned on later.

## Step 5: web search and reading
- [x] TinyFish client (Search + Fetch, PDFs included) behind `WebTools`; `TINYFISH_API_KEY` optional, features off when empty; `GET /tutor/capabilities`.
- [x] Per-message "Search the web" toggle, attach saved Sources/Links, pasted URLs read automatically (max 3); `status`/`notice` SSE events; context and citations stored on the user message (migration 0005).
- [ ] Check against live TinyFish (field names, PDF read) and run migration 0005.

## Rules
- All calls go through `LlmClient`, so the mock keeps working for local runs and tests.
- The model never writes to the database; only the tutor's reply text is stored.
- Respect the abort signal so Stop really stops the spend.

## Done condition
Steps 1 and 2 checked with the real key; steps 3 and 4 as time allows. Typecheck clean; tests belong to phase 5.

## Related UI work (not tutor)
- [x] Key point page redesign (breadcrumb, counted tabs, note card grid with preview, shared empty states) and per-key-point note search (`GET /key-points/:kpId/notes?q=`). Needs owner browser check (dark mode, phone width).
