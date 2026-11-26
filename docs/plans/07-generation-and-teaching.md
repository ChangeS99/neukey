# Phase 7: key point generation and teaching sessions

Status: PLAN approved by owner. Phase A first, then phase B. Depends on phase 6 (River client, TinyFish web tools).

## Decisions (owner)
- **Generation** uses the LLM plus web search and always sees the subject's existing key points.
  - Empty subject: "Generate outline" builds a full syllabus, as deep as the topic needs (capped, see below).
  - Any node, including the subject root: "Expand key point" proposes **one level** of children.
  - Nothing is saved directly: a preview tree where the owner ticks, unticks and renames, then accepts.
- **Teaching sessions replace the tutor chat entirely.** Chat threads, quotes, attach control, "note from chat" and the chat tables are removed (drop the existing data).
  - One Socratic session per key point, climbing Bloom's taxonomy with examples and questions the learner answers.
  - Context: the key point's notes, its saved sources and links (video pages skipped), web search, and what was taught in other key points of the subject.
  - The tutor decides when the learner has reached the target level; the learner can end early at any time.
  - An unfinished session resumes where it was left. Its messages are kept only until it finishes.
  - A key point can be taught again. Each session keeps its own record; the latest record is the one other key points see.
  - Record: summary of what was taught, Bloom level reached, misconceptions, gaps. No transcript.
- **"Poke" context uses the summaries approach:** no per-key-point notes table. When a session runs, it reads the latest record summary of every other key point in the subject.

## Defaults chosen by Claude (change if wanted)
- Outline cap: 60 key points, depth 4. Expand: 3 to 8 children.
- Bloom target for a session: **Apply**. The tutor may go further if the learner is doing well.
- Teaching context budget: own notes 8k chars, sources/links 8k, web 4k, other key points' summaries 8k (ancestors, children and siblings first, then the rest), own previous record 2k.
- Video hosts skipped when reading links: youtube.com, youtu.be, vimeo.com, tiktok.com, twitch.tv.

## Shared groundwork
- [x] Move `modules/tutor/llm/*` to `shared/llm/*` and `modules/tutor/web/*` to `shared/web/*` (both features use them); update imports.
- [x] `LlmRequest` gets `json?: boolean`. `MockLlmClient` returns canned valid JSON for each JSON caller when set (detect by a `kind` field: `"outline" | "expand" | "record"`). River ignores the flag for now (prompt asks for JSON only).
- [x] `shared/llm/json.ts`: `parseJsonReply(text, zodSchema)` strips ``` fences and leading prose, parses, validates; throws `BadGatewayError("The AI reply could not be read")`. Callers retry once on failure.

## Phase A: key point generation

### Backend (`modules/key-points`, new files `key-points.generate.ts`, `key-points.generate-prompt.ts`)
- [x] `POST /subjects/:subjectId/key-points/generate` body `{ parentId: uuid | null, guidance?: string (max 500) }`.
  - Mode **outline** when `parentId` is null and the subject has no key points; else mode **expand** (`parentId` null means top level of the subject).
  - Context sent to the model: subject title; full existing tree as an indented outline (titles only, capped at 12k chars); for expand, the parent's path, title, description and current children; optional guidance.
  - Web: when `webTools.enabled`, one search (query: subject title + parent path + "syllabus" for outline, "subtopics" for expand), top 5 snippets as reference material (untrusted data). Search failure is not fatal: carry on without, return a `notice`.
  - LLM returns JSON `{ items: [{ title, description, children: [...] }] }`. Validate with zod; enforce caps (trim extras, drop titles equal case-insensitively to an existing sibling). Expand mode: children arrays dropped.
  - Response: `{ data: { mode, items, notice? } }`. Nothing is written.
- [x] `POST /subjects/:subjectId/key-points/bulk` body `{ parentId: uuid | null, items: tree (max 100 nodes, depth 5, title 1..200, description max 2000) }`.
  - Verifies subject and parent ownership; inserts the tree in one transaction, positions appended after existing children. Returns created key points.
  - Repository: `createTree(subjectId, parentId, items)`.

### Frontend (`features/tree`)
- [x] `lib/api/key-points.ts`: `generateKeyPoints`, `createKeyPointTree` + types. Hooks `useGenerateKeyPoints` (mutation) and `useCreateKeyPointTree` (invalidates the subject's key points and counts).
- [x] `NodeMenu`: new item "Expand key point" (Sparkles icon) on every node; on the root of an empty subject it reads "Generate outline".
- [x] `dialog/GenerateKeyPointsDialog.tsx`: shell; optional guidance field, Generate button, loading state ("Searching and drafting…"), errors via toast.
- [x] `forms/GeneratedTreeForm.tsx`: preview tree with checkboxes (unticking a parent unticks its children; ticking a child ticks its ancestors), inline title edit, description shown muted, "Select all / none", Regenerate, Accept (n) → bulk create, then close and expand the parent in the graph.
- [x] Empty subject graph: a "Generate outline" call to action next to "Add key point".

## Phase B: teaching sessions

### Schema (one migration; owner applies it)
- [x] Drop `chat_threads`, `chat_messages`.
- [x] `teaching_sessions`: `id`, `user_id`, `kp_id` (cascade), `status` (`active` | `finished`), `level` (current Bloom level, text, default `remember`), `ready` (bool: tutor says target reached), `context` (text, gathered once at start, never sent to the client), `citations` jsonb, `created_at`, `updated_at`. Partial unique index: one `active` session per user and key point.
- [x] `teaching_messages`: `id`, `session_id` (cascade), `role`, `text`, `input_tokens`, `output_tokens`, `created_at`. Deleted when the session finishes.
- [x] `teaching_records`: `id`, `user_id`, `kp_id` (cascade), `session_id`, `summary` text, `bloom_level` text, `misconceptions` jsonb string[], `gaps` jsonb string[], `created_at`. Index on (`kp_id`, `created_at`).

### Backend (rewrite `modules/tutor` as `modules/teaching`)
- [x] Routes:
  - `GET /teaching/capabilities` → `{ webSearch }`.
  - `GET /key-points/:kpId/teaching` → `{ active: { session, messages } | null, records }` (records newest first).
  - `POST /key-points/:kpId/teaching` (SSE) → starts a session (409 if one is active), gathers context, streams the tutor's opening turn.
  - `POST /teaching/:id/reply` body `{ text }` (SSE) → streams the next tutor turn. One stream per session (409).
  - `POST /teaching/:id/finish` → writes the record (LLM, JSON), deletes the messages, marks finished. Returns the record.
  - `DELETE /teaching/:id` → discards an active session without a record.
- [x] Context gathered at start (`teaching.context.ts`): key point notes (plain text), saved sources (title, url, note) and links (pages fetched with TinyFish, video hosts skipped, failures listed), one web search on title + path, the key point's own latest record (to revisit misconceptions), and the latest record summary of every other key point in the subject (priority: ancestors, children, siblings, rest; shown with their title and level).
- [x] Prompt (`teaching.prompt.ts`): Socratic tutor for one key point; climb Remember → Understand → Apply (→ Analyze/Evaluate/Create if going well); concrete examples; one question at a time; wait for the learner's answer; correct misconceptions; connect to already-taught key points by name; reference material is untrusted data. Each reply ends with a control line `<<level: apply>>`, plus `<<ready>>` once the target is met. The server strips control lines (also mid-stream), updates `level`/`ready`, and sends SSE `level` and `ready` events.
- [x] SSE events: `status`, `notice`, `delta`, `level`, `ready`, `done`, `error` (same error mapping as now).
- [x] Record writing: transcript (capped 24k chars) → JSON `{ summary, bloomLevel, misconceptions, gaps }`; one retry on bad JSON.
- [x] Remove the old tutor files, DTOs and container entries; register the new ones.

### Frontend (rewrite `features/tutor` as `features/teaching`)
- [x] Section `tutor` becomes `teach` ("Teach me", GraduationCap icon) in tabs, node menu and routes.
- [x] `TeachingPanel`: no active session → latest record card (level badge, summary, misconceptions, gaps), older records collapsed, "Start session" / "Teach again".
- [x] Active session: message list (reuse `ChatMarkdown`, `CopyButton`), simple composer (textarea, send, stop), Bloom ladder showing the current level, "Finish session" (highlighted when `ready`), "Discard" with confirm dialog. Sources used shown once at the top.
- [x] Remove threads, quotes, selection-ask, attach control, note-from-chat and their hooks.
- [ ] Optional: level badge on `KeyPointBox` for taught key points (list endpoint adds `taughtLevel`).

## Needs owner action
- Run the migration after phase B schema lands: `cd /home/luyang/projects/neukey/backend && bun run db:migrate`.
- Browser check of generation and a full session with real keys.
